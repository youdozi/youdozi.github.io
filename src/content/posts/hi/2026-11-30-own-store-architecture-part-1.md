---
{
  "title": "अपने ऑनलाइन स्टोर का आर्किटेक्चर, भाग 1। एक ऐप और PostgreSQL से प्रोटोटाइप",
  "description": "उत्पाद और बिक्री योग्य SKU अलग रखें, कार्ट की कीमत फिर जाँचें और ऑर्डर का स्नैपशॉट सहेजें।",
  "language": "hi",
  "translationKey": "2026-11-30-own-store-architecture-part-1",
  "routeSlug": "2026-11-30-own-store-architecture-part-1",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/ddl-constraints.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PostgreSQL 17 के डेटा प्रतिबंध देखे और अलग डेटाबेस में शुरुआती डेटा, ऑर्डर स्नैपशॉट और त्रुटियों की जाँच की।"
}
---

प्रोटोटाइप में पहले जाँचें कि **खरीदार ऑर्डर दे और देख सकता है, और संचालन टीम उसी ऑर्डर को ढूँढकर संभाल सकती है**। काल्पनिक स्टोर में एक विक्रेता भौतिक सामान बेचता है। उसका एक गोदाम और एक मुद्रा है। एक ऐप खरीदार और प्रशासन, दोनों के इंटरफ़ेस चलाता है और एक प्रबंधित PostgreSQL डेटाबेस में लिखता है। परीक्षण डेटाबेस को प्रोडक्शन से अलग रखें। ऐप का सिम्युलेटर भुगतान की मंज़ूरी, अस्वीकृति और टाइमआउट दिखाता है।

## डेटा और बनाने का क्रम

उत्पाद 10, **Canvas Tote**, के दो बिक्री योग्य रूप हैं: SKU 101 `TOTE-NVY` और SKU 102 `TOTE-NAT`। हर SKU की एक इकाई स्टॉक में है और कीमत 18,000 KRW है। कार्ट 301 में SKU 101 की एक इकाई है। रकम को KRW की सबसे छोटी इकाई वॉन में पूर्णांक के रूप में रखें। एक SKU की मात्रा 1 से 99 और इकाई की कीमत 0 से 100000000 वॉन तक हो सकती है। कुल रकम हर ऑर्डर लाइन की सहेजी हुई इकाई कीमत × मात्रा का योग है। उदाहरण में शिपिंग, कर और छूट शामिल नहीं हैं।

| चरण | कार्यान्वयन और जाँच |
|---|---|
| कैटलॉग → कार्ट | संचालन टीम उत्पाद और हर SKU का स्टॉक व कीमत दर्ज करती है। खरीदार विकल्प और मात्रा चुनता है। अज्ञात SKU और सीमा से बाहर की मात्रा अस्वीकार करें। |
| कीमत की पुष्टि → ऑर्डर | सर्वर बिक्री की स्थिति, कीमत और स्टॉक फिर पढ़ता है और SKU कोड, इकाई कीमत और मात्रा ऑर्डर में सहेजता है। कीमत बदली हो तो संशोधित रकम दिखाकर दोबारा पुष्टि लें। |
| नकली भुगतान → ऑर्डर की खोज | मंज़ूरी, अस्वीकृति और टाइमआउट आज़माएँ। खरीदार परिणाम देखता है। संचालन टीम ऑर्डर 9001 ढूँढकर तय रकम की पुष्टि करती है। |

दोनों SQL ब्लॉक एक खाली PostgreSQL 17 परीक्षण डेटाबेस में क्रम से चलाएँ। प्राइमरी कुंजी पंक्ति की पहचान करती है। फ़ॉरेन कुंजी मौजूदा उत्पाद, SKU, कार्ट और ऑर्डर जोड़ती है। संयुक्त प्राइमरी कुंजी एक SKU की दोहराई गई लाइन रोकती है। एक कार्ट से एक ऑर्डर बन सकता है। उसके बाद ऐप कार्ट बंद करता है।

```sql
CREATE TABLE product (
  id bigint PRIMARY KEY,
  title text NOT NULL
);
CREATE TABLE sku (
  id bigint PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES product(id),
  code text NOT NULL UNIQUE,
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  listed boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL
);
CREATE TABLE inventory (
  sku_id bigint PRIMARY KEY REFERENCES sku(id),
  on_hand integer NOT NULL CHECK (on_hand >= 0)
);
CREATE TABLE cart (
  id bigint PRIMARY KEY
);
CREATE TABLE cart_item (
  cart_id bigint REFERENCES cart(id),
  sku_id bigint REFERENCES sku(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku_id)
);
CREATE TABLE shop_order (
  id bigint PRIMARY KEY,
  cart_id bigint NOT NULL UNIQUE REFERENCES cart(id),
  currency text NOT NULL CHECK (currency = 'KRW'),
  status text NOT NULL CHECK (status IN ('pending', 'reserved', 'confirmed', 'cancelled'))
);
CREATE TABLE order_item (
  order_id bigint REFERENCES shop_order(id),
  sku_id bigint REFERENCES sku(id),
  sku_code text NOT NULL,
  unit_minor bigint NOT NULL CHECK (unit_minor BETWEEN 0 AND 100000000),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (order_id, sku_id)
);

INSERT INTO product VALUES (10, 'Canvas Tote');
INSERT INTO sku VALUES
  (101, 10, 'TOTE-NVY', 18000, true, '2026-11-01 00:00:00+00'),
  (102, 10, 'TOTE-NAT', 18000, true, '2026-11-01 00:00:00+00');
INSERT INTO inventory VALUES (101, 1), (102, 1);
INSERT INTO cart VALUES (301);
INSERT INTO cart_item VALUES (301, 101, 1);
```

### कार्ट से ऑर्डर सहेजें

![कार्ट 301 · SKU 101 × 1 → बिक्री की स्थिति, कीमत और स्टॉक जाँचें → ऑर्डर 9001 सहेजें / नई कीमत दिखाएँ](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-hi.svg)

चित्र कार्ट 301 का एक-SKU ऑर्डर दिखाता है। SQL में `301`, `101`, `9001` और `18000` परीक्षण इनपुट हैं। ऐप कार्ट के मालिक की पहचान जाँचता है और सर्वर पर ऑर्डर ID बनाता है। खरीदार की स्वीकार की हुई कीमत सिर्फ़ तुलना के लिए है। लॉक की गई SKU पंक्ति की कीमत ऑर्डर में सहेजी जाती है। यहाँ `pending` का मतलब भुगतान की प्रतीक्षा है। स्टॉक अभी आरक्षित या कम नहीं होता।

```sql
BEGIN;
DO $$
DECLARE
  line record;
  expected_price constant bigint := 18000;
BEGIN
  SELECT s.id, s.code, s.price_minor, c.quantity, i.on_hand
    INTO line
    FROM cart_item c
    JOIN sku s ON s.id = c.sku_id
    JOIN inventory i ON i.sku_id = s.id
   WHERE c.cart_id = 301 AND s.id = 101 AND s.listed
     FOR UPDATE OF c, s, i;

  IF NOT FOUND OR line.price_minor <> expected_price
               OR line.on_hand < line.quantity THEN
    RAISE EXCEPTION 'refresh_quote';
  END IF;

  INSERT INTO shop_order VALUES (9001, 301, 'KRW', 'pending');
  INSERT INTO order_item VALUES
    (9001, line.id, line.code, line.price_minor, line.quantity);
END $$;
COMMIT;

SELECT o.id, o.currency, sum(i.unit_minor * i.quantity) AS total_minor
FROM shop_order o JOIN order_item i ON i.order_id = o.id
WHERE o.id = 9001
GROUP BY o.id, o.currency;
```

अपेक्षित परिणाम `9001 | KRW | 18000` है। बिक्री बंद हो, कीमत बदले या स्टॉक कम हो, तो `refresh_quote` त्रुटि ऑर्डर और लाइन को रोलबैक करती है। यूनिक प्रतिबंध कार्ट का दोबारा उपयोग रोकता है। स्थानीय PostgreSQL 17.12 में सही परिणाम, बदली कीमत, कम स्टॉक, दोबारा उपयोग, फ़ॉरेन कुंजी, यूनिक, सीमा और मुद्रा के प्रतिबंध जाँचे। कीमत बदलने के बाद स्नैपशॉट भी सुरक्षित रहा।

## पहली बार प्रोडक्शन में कब जाएँ

खरीदार और संचालन टीम मंज़ूरी, अस्वीकृति और लंबित भुगतान को अलग पहचान सकें और वही ऑर्डर ढूँढ सकें। परीक्षण ऑर्डर, ग्राहक, भुगतान कुंजियाँ और वेबहुक पते अलग परिवेश में रखें और प्रोडक्शन में आयात से बाहर रखें। असली भुगतान लेने से पहले स्टॉक की होड़, दोबारा अनुरोध, भुगतान मिलान, संचालन अनुमतियाँ और बैकअप बहाली जाँचें। अगला भाग उसी परीक्षण ऑर्डर 9001 का स्टॉक आरक्षित करता है।

## संबंधित लेख

- [ई-कॉमर्स डेटाबेस की डिज़ाइन](../2026-11-22-commerce-database-design/)
- [खरीदार के इंटरफ़ेस की डिज़ाइन](../2026-11-23-commerce-storefront-design/)

## आधिकारिक दस्तावेज़

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

अगला लेख — [अपने ऑनलाइन स्टोर का आर्किटेक्चर, भाग 2। पहली प्रोडक्शन रिलीज़ में स्टॉक और भुगतान](../2026-11-30-own-store-architecture-part-2/)
