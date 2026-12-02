---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "PostgreSQL स्कीमा बदलने के बाद Spring Boot रोलबैक की जाँच",
  "description": "माइग्रेट किए गए PostgreSQL पर उसी रोलबैक बिल्ड को चलाएँ। देखें कि पुराना ऐप नए ऐप की लिखी पंक्ति को पढ़ और बदल सकता है, और गणना से बना मान भी जाँचें।",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "851077bd4a15521cf7e7916d139df0164e2f71f416b952f3f349d8f779d989d9",
  "draftSha256": "e196c910c6a9d968bb977dd2350c366f13780f5cd308c6e152eef9539f6ce375",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "59de271265a6f906f1c2b562083f0526491b57b3cd98aa49567791adc3f48a01",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-12-02T00:51:50Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic. The original publication approval remains on record. The owner-requested editorial revision and its revised hashes are subject to a separate PR review."
  }
}
---

Spring Boot की पुरानी इमेज पर लौटने से PostgreSQL का कमिट किया हुआ स्कीमा और डेटा बने रहते हैं। रोलबैक तभी मंज़ूर करें जब तय किया गया पुराना बिल्ड माइग्रेट किए गए डेटाबेस में नए ऐप की लिखी पंक्ति पढ़ और अपडेट कर सके, और अपडेट के बाद संग्रहीत और उससे निकला मान, दोनों अपेक्षा के अनुरूप हों। [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## दो माइग्रेशन, दो नतीजे

कृत्रिम डेटा वाले स्थानीय परीक्षण परिवेश में दो HTTP इंटीग्रेशन टेस्ट पास हुए। इसके लिए macOS arm64 पर Java 21, Docker, Spring Boot 3.5.16 और PostgreSQL 17.12 इस्तेमाल किए गए। दोनों परिदृश्यों में `items` टेबल की अलग-अलग नई प्रतियाँ ली गईं, जिनमें `name` कॉलम था। हर परिदृश्य में नीचे का एक माइग्रेशन लागू करके कमिट किया गया।

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

कॉलम का नाम बदलने पर पहले से संग्रहीत मान बने रहे। पुराने ऐप के SQL में अब भी `name` था, इसलिए GET और PUT दोनों ने HTTP 500 लौटाया। [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

जनरेटेड कॉलम जोड़ने पर पुराने ऐप के पढ़ने और लिखने वाले अनुरोधों ने HTTP 200 लौटाया। दोनों संस्करणों ने `name` में लिखा और PostgreSQL ने `display_name` का मान निकालकर संग्रहीत किया। नए ऐप के पंक्ति लिखने के बाद पुराने ऐप को फिर से शुरू किया गया और वह उस पंक्ति को पढ़ और अपडेट कर सका। जनरेटेड कॉलम वाले उदाहरण में जब तक रोलबैक संभव है, ऐप के दोनों वर्शन को `name` में लिखते रहना होगा। PostgreSQL, `display_name` की गणना करता है और उस कॉलम के लिए सीधे दिया गया मान अस्वीकार करता है। नए ऐप को सीधे `display_name` में लिखना हो, तो यह माइग्रेशन उस ज़रूरत को पूरा नहीं करता। [PostgreSQL 17 में जनरेटेड कॉलम](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![सीधे नाम बदलने पर पुराने ऐप के GET और PUT अनुरोध HTTP 500 लौटाते हैं। name को रखने और जनरेटेड कॉलम जोड़ने पर पुराना ऐप नए ऐप की लिखी पंक्ति को पढ़ और अपडेट कर सकता है।](/assets/diagrams/technical/hi-2026-11-29-spring-postgres-rollback.svg)

दोनों रास्ते मूल स्कीमा से शुरू होते हैं। जनरेटेड कॉलम वाले रास्ते में नया ऐप एक पंक्ति लिखता है और फिर से शुरू किया गया पुराना ऐप उसी पंक्ति को पढ़ता और अपडेट करता है।

## रिलीज़ से पहले क्या जाँचें

1. टेस्ट डेटाबेस में तय माइग्रेशन लागू करें और कमिट करें। जाँचें कि रोलबैक आर्टिफ़ैक्ट शुरू होने पर स्कीमा इनिशियलाइज़ेशन की कौन-सी सेटिंग लागू होंगी और कौन-से माइग्रेशन टूल चलेंगे। [Spring Boot 3.5 में डेटाबेस इनिशियलाइज़ेशन](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. नए ऐप से एक पंक्ति लिखें। उसी माइग्रेट किए गए डेटाबेस से जोड़कर ठीक वही आर्टिफ़ैक्ट शुरू करें जो रोलबैक में इस्तेमाल होगा।
3. पुराने API से उसी पंक्ति को पढ़ें और अपडेट करें। HTTP रिस्पॉन्स जाँचें, फिर पंक्ति दोबारा पढ़कर सहेजा गया और गणना से बना मान सत्यापित करें।

जनरेटेड कॉलम वाला रास्ता जाँचने के लिए नीचे का SQL खाली टेस्ट डेटाबेस में चलाएँ। अपडेट के बाद अपेक्षित पंक्ति `42 | after | after` है। SQL सिर्फ़ PostgreSQL का व्यवहार जाँचता है। ऊपर के HTTP नतीजे Spring Boot के अभ्यास से आए हैं। PGlite में PostgreSQL 17.5 पर SQL चलाने से यही पंक्ति मिली।

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
INSERT INTO items (id, name) VALUES (42, 'before');
UPDATE items SET name = 'after' WHERE id = 42;
SELECT id, name, display_name FROM items WHERE id = 42;
ROLLBACK;
```

इस प्रयोग ने इन कार्रवाइयों की स्थानीय संगतता की पुष्टि की। प्रोडक्शन में लॉक और टेबल दोबारा लिखने के असर, बड़ी टेबल, बैकअप से बहाली और बिना डाउनटाइम के संचालन को टेस्ट में शामिल नहीं किया गया था। [डाइजेस्ट से ऐप इमेज बदलने का अभ्यास](../2026-12-02-spring-docker-rehearsal/)
