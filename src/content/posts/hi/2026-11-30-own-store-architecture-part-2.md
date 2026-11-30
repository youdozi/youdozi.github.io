---
{
  "title": "अपने ऑनलाइन स्टोर का आर्किटेक्चर, भाग 2। पहली प्रोडक्शन रिलीज़ में स्टॉक और भुगतान",
  "description": "मॉड्यूलर मोनोलिथ में आरक्षण, बाहरी भुगतान, शिपमेंट और रिफ़ंड अलग-अलग संभालें।",
  "language": "hi",
  "translationKey": "2026-11-30-own-store-architecture-part-2",
  "routeSlug": "2026-11-30-own-store-architecture-part-2",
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
    "https://www.postgresql.org/docs/17/explicit-locking.html",
    "https://docs.stripe.com/api/idempotent_requests",
    "https://docs.stripe.com/webhooks"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PostgreSQL के पंक्ति लॉक और Stripe के आइडेम्पोटेंसी तथा वेबहुक अनुबंध देखे। होड़, दोबारा कॉल और कई SKU के रोलबैक को स्थानीय डेटाबेस में चलाया।"
}
---

पहली प्रोडक्शन रिलीज़ में उत्पाद, ऑर्डर, स्टॉक, भुगतान और शिपमेंट के मॉड्यूल एक ऐप में रखें। PostgreSQL मूल डेटाबेस बना रहता है। बैकग्राउंड वर्कर भुगतान सेवा को कॉल करते हैं, आरक्षण की अवधि संभालते हैं, भुगतान का मिलान करते हैं और सूचनाएँ भेजते हैं। काल्पनिक ऑर्डर 9001 में `TOTE-NVY` की एक इकाई है जिसकी कीमत 18,000 KRW है। स्टॉक की पुष्टि डेटाबेस और भुगतान की पुष्टि भुगतान सेवा करती है।

## पहले डेटाबेस स्कीमा बढ़ाएँ

| नया डेटा | प्रतिबंध और ज़िम्मेदारी |
|---|---|
| स्टॉक आरक्षण | `inventory.reserved` शून्य से `on_hand` तक है। बिक्री के इस शेष में वे इकाइयाँ नहीं हैं जिनकी रकम मिल चुकी है, भले ही उनकी शिपमेंट बाकी हो। `stock_hold` में हर ऑर्डर और SKU के लिए एक पंक्ति, मात्रा और समाप्ति समय है। |
| चेकआउट अनुरोध और भुगतान प्रयास | `checkout_request` ग्राहक और अनुरोध कुंजी के यूनिक जोड़े पर अनुरोध का हैश और ऑर्डर ID रखता है। `payment_attempt` में ऑर्डर की फ़ॉरेन कुंजी, यूनिक ऑपरेशन कुंजी, रकम, मुद्रा और सेवा खाते व भुगतान ID का यूनिक जोड़ा है। |
| वेबहुक, शिपमेंट और रिफ़ंड | `webhook_inbox` में सेवा खाता और इवेंट ID का जोड़ा यूनिक है। `shipment` की ऑर्डर फ़ॉरेन कुंजी और अलग स्थिति है। `refund` में भुगतान की फ़ॉरेन कुंजी, धनात्मक रकम, यूनिक ऑपरेशन कुंजी और सेवा खाते व रिफ़ंड ID का यूनिक जोड़ा है। |
| आउटबॉक्स और ऑडिट | उदाहरण में `outbox` हर ऑर्डर और इवेंट प्रकार के लिए एक पंक्ति रखता है। ऑडिट में ऑपरेटर, बदली गई चीज़, समय और कारण दर्ज हैं। |

ऑर्डर की लंबित, आरक्षित, पुष्ट और रद्द स्थितियाँ अलग हैं। भुगतान प्रयास की अनुरोधित, अज्ञात, सफल और विफल स्थितियाँ अलग हैं। शिपमेंट की तैयारी या भेजे जाने की स्थिति है। रिफ़ंड स्वीकृत, जारी, अज्ञात, पूरा या विफल हो सकता है। प्रोडक्शन में कीमत और लाइनें तय करने के बाद ऑर्डर और अनुरोध कुंजी एक साथ कमिट करें। समान ग्राहक, कुंजी और हैश पर पुराना ऑर्डर लौटाएँ। हैश बदले तो टकराव बताकर अनुरोध अस्वीकार करें। आरक्षण के लिए भेजी गई लाइनें अपरिवर्तनीय हैं।

## छोटे ट्रांज़ैक्शन में स्टॉक आरक्षित करें

![ऑर्डर 9001 · pending → ऑर्डर लॉक → SKU क्रम में आरक्षण → आरक्षण और आउटबॉक्स / त्रुटि पर रोलबैक](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-hi.svg)

भाग 1 के PostgreSQL 17 परीक्षण डेटाबेस में आरक्षण का DDL और कॉल चलाएँ। इनपुट ऑर्डर ID `9001` है। पहले ऑर्डर लॉक करें, फिर स्थायी संख्यात्मक SKU ID के बढ़ते क्रम में हर SKU लॉक करें। समाप्ति, इस्तेमाल और रद्द होने पर यही क्रम रखें। चित्र `pending` ऑर्डर का पहला आरक्षण दिखाता है।

```sql
ALTER TABLE inventory ADD COLUMN reserved integer NOT NULL DEFAULT 0
  CHECK (reserved BETWEEN 0 AND on_hand);

CREATE TABLE stock_hold (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  sku_id bigint NOT NULL REFERENCES inventory(sku_id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'consumed', 'released')),
  PRIMARY KEY (order_id, sku_id)
);
CREATE TABLE outbox (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  event_type text NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (order_id, event_type)
);

CREATE FUNCTION reserve_order(p_order_id bigint) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  current_status text;
  item record;
  deadline timestamptz := statement_timestamp() + interval '15 minutes';
BEGIN
  SELECT status INTO current_status FROM shop_order
    WHERE id = p_order_id FOR UPDATE;
  IF current_status = 'reserved' THEN
    RETURN current_status;
  END IF;
  IF current_status IS DISTINCT FROM 'pending' OR NOT EXISTS (
    SELECT 1 FROM order_item WHERE order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'order_not_reservable';
  END IF;

  FOR item IN
    SELECT sku_id, quantity FROM order_item
      WHERE order_id = p_order_id ORDER BY sku_id
  LOOP
    UPDATE inventory SET reserved = reserved + item.quantity
      WHERE sku_id = item.sku_id AND on_hand - reserved >= item.quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'insufficient_stock for SKU %', item.sku_id;
    END IF;
    INSERT INTO stock_hold VALUES
      (p_order_id, item.sku_id, item.quantity, deadline, 'active');
  END LOOP;

  UPDATE shop_order SET status = 'reserved' WHERE id = p_order_id;
  INSERT INTO outbox (order_id, event_type) VALUES (p_order_id, 'stock_reserved');
  RETURN 'reserved';
END $$;

BEGIN;
SELECT reserve_order(9001);
COMMIT;
```

अपेक्षित परिणाम `reserved` है और SKU 101 की एक इकाई आरक्षित होगी। आरक्षण और आउटबॉक्स इवेंट साथ कमिट होते हैं। आरक्षित ऑर्डर पर दोबारा कॉल वर्तमान स्थिति लौटाती है। न मिलने वाले या अनुपयुक्त ऑर्डर पर `order_not_reservable` आता है। स्टॉक कम हो तो `insufficient_stock` आता है और पिछले SKU के बदलाव भी रोलबैक होते हैं। उदाहरण में अवधि 15 मिनट है। प्रोडक्शन में लॉक और स्टेटमेंट के टाइमआउट छोटे रखें। वर्कर समाप्ति समय दोबारा जाँचता है। स्थानीय 17.12 में सफलता, दोबारा कॉल, अंतिम इकाई के लिए दो सेशन की होड़ और दूसरे SKU की कमी पर पूरा रोलबैक जाँचा।

## भुगतान और शिपमेंट जोड़ें

वर्कर कमिट के बाद आउटबॉक्स पढ़ता है। वह ऑर्डर लॉक करके जाँचता है कि आरक्षण वैध है और भुगतान की स्थिति क्या है। सफल भुगतान छोड़ दें। चल रहे या अज्ञात प्रयास को उसी ऑपरेशन से आगे बढ़ाएँ या उसका मिलान करें। यह फ़ैसला और नए प्रयास की एंट्री उसी ट्रांज़ैक्शन में हों जो ऑर्डर लॉक रखता है। भुगतान की रकम ऑर्डर के स्नैपशॉट से लें। छोटे ट्रांज़ैक्शन में भुगतान प्रयास और सेवा की स्थायी आइडेम्पोटेंसी कुंजी सहेजता है। सेवा को **डेटाबेस ट्रांज़ैक्शन के बाहर** कॉल करता है और परिणाम अलग ट्रांज़ैक्शन में सहेजता है। भेजने के बाद काम रुक जाए तो उसी ऑपरेशन ID से फिर शुरू करें। एक इवेंट दोबारा आने पर असर न दोहराने के लिए उपभोक्ता स्थिति और कुंजी जाँचते हैं। टाइमआउट के बाद मूल ऑपरेशन का मिलान होने तक परिणाम अज्ञात है। सेवा की कुंजी समाप्त होने पर बिना जाँच दोबारा कॉल से फिर पैसे कट सकते हैं।

वेबहुक के मूल बॉडी, हस्ताक्षर और अनुमत खाते व परिवेश को सत्यापित करें। जवाब देने से पहले इवेंट ID टिकाऊ रूप से सहेजें। ऑर्डर, भुगतान ID, रकम और मुद्रा का मिलान करें। डुप्लिकेट या क्रम से बाहर की डिलीवरी पर सहेजी स्थिति देखें या सेवा से पूछें। ब्राउज़र का सफलता पृष्ठ परिणाम दिखाने के लिए है। Stripe के दस्तावेज़ कुंजी और हस्ताक्षर का एक सेवा-विशिष्ट उदाहरण देते हैं।

समाप्ति और भुगतान पुष्टि एक ही ऑर्डर को लॉक करते हैं। वैध आरक्षण पर रकम प्राप्त हो तो आरक्षित मात्रा `reserved` और `on_hand` दोनों से घटाएँ, आरक्षण इस्तेमाल किया हुआ दर्ज करें और ऑर्डर की पुष्टि उसी कमिट में करें। फिर शिपमेंट की अनुमति दें। समय समाप्त होने पर केवल आरक्षण छोड़ें। आरक्षण छोड़ने के बाद भुगतान की पुष्टि आए तो शिपमेंट रोकें और मिलान करें। स्थायी ऑपरेशन ID से ऐसा प्राधिकरण रद्द करें जिसकी रकम अभी नहीं ली गई है। रकम ली जा चुकी है तो रिफ़ंड दें। आंशिक रिफ़ंड के लिए भुगतान पंक्ति लॉक करें। नया ऑपरेशन सहेजने से पहले **पूरे, चल रहे और अज्ञात रिफ़ंड का योग + नई रकम ≤ प्राप्त रकम** जाँचें। जवाब खो जाए तो नया रिफ़ंड बनाने से पहले पुराना खोजें।

## प्रोडक्शन में जाने का क्रम

पहले नई तालिकाएँ और प्रतिबंध लगाएँ। फिर परीक्षण परिवेश में वर्कर और हस्ताक्षर जाँचने वाला वेबहुक रिसीवर जोड़ें। कीमत और स्टॉक बदलने, शिपमेंट और रिफ़ंड मंज़ूरी के लिए अलग-अलग भूमिकाएँ रखें। ऑर्डर तक पहुँच सर्वर पर जाँचें। ऑर्डर और रिफ़ंड का ऑडिट रखें। अलग परिवेश में बैकअप बहाल करके रिकवरी पॉइंट और समय लिखें। थोड़े असली ऑर्डर लेने से पहले आखिरी इकाई की होड़, दोहराए गए या क्रम से बाहर इवेंट, देर से भुगतान और साथ-साथ रिफ़ंड की रिहर्सल करें। यहाँ आरक्षण का SQL चलाया गया है। भुगतान, वेबहुक, शिपमेंट और बहाली डिज़ाइन और लॉन्च से पहले की जाँच का हिस्सा हैं।

## संबंधित लेख

- [स्टॉक की आखिरी इकाई](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [प्रशासन इंटरफ़ेस की डिज़ाइन](../2026-11-23-commerce-admin-screen/)

## आधिकारिक दस्तावेज़

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

पिछला लेख — [अपने ऑनलाइन स्टोर का आर्किटेक्चर, भाग 1। एक ऐप और PostgreSQL से प्रोटोटाइप](../2026-11-30-own-store-architecture-part-1/)

अगला लेख — [अपने ऑनलाइन स्टोर का आर्किटेक्चर, भाग 3। बाधाएँ मापें और ट्रैफ़िक के साथ क्षमता बढ़ाएँ](../2026-11-30-own-store-architecture-part-3/)
