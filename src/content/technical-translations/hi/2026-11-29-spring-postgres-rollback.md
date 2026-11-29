---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "क्या PostgreSQL स्कीमा बदलने के बाद Spring Boot ऐप को रोलबैक कर सकते हैं?",
  "description": "माइग्रेट किए गए PostgreSQL डेटाबेस पर Spring Boot रोलबैक की रिहर्सल करें और नए ऐप की लिखी पंक्ति को पढ़कर और अपडेट करके देखें।",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "07bbab3de5c44fd2f2c9f7d5b2fb37fd1f83b154306e2ebb1e465561721d93ea",
  "draftSha256": "0c57f0825c827f973f0353a7b1565970a24ceeecd28e55582ce0b0369217b05f",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "bd71f12d582f16b42590b0bdf8f11481a79d3f1edb4d4d28ae2ede42426f8c81",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-11-29T13:12:20.818Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic."
  }
}
---

PostgreSQL में स्कीमा बदलाव कमिट होने के बाद Spring Boot ऐप का रोलबैक करने पर भी माइग्रेट किया हुआ स्कीमा बना रहता है। रिलीज़ से पहले ठीक उसी बिल्ड आर्टिफ़ैक्ट से माइग्रेट किए गए डेटाबेस पर पढ़ने और लिखने की रिहर्सल करें, जिसे आप रोलबैक के लिए इस्तेमाल करेंगे। नए ऐप से एक पंक्ति लिखें और जाँचें कि पुराना ऐप उसे पढ़ और अपडेट कर सकता है। [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

जनरेटेड कॉलम जोड़ने पर पुराने ऐप के पढ़ने और लिखने वाले अनुरोधों ने HTTP 200 लौटाया। दोनों संस्करणों ने `name` में लिखा और PostgreSQL ने `display_name` का मान निकालकर संग्रहीत किया। नए ऐप के पंक्ति लिखने के बाद पुराने ऐप को फिर से शुरू किया गया और वह उस पंक्ति को पढ़ और अपडेट कर सका। [PostgreSQL 17 में जनरेटेड कॉलम](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![सीधे नाम बदलने पर पुराने ऐप के GET और PUT अनुरोध HTTP 500 लौटाते हैं। name को रखने और जनरेटेड कॉलम जोड़ने पर पुराना ऐप नए ऐप की लिखी पंक्ति को पढ़ और अपडेट कर सकता है।](/assets/diagrams/technical/hi-2026-11-29-spring-postgres-rollback.svg)

दोनों रास्ते मूल स्कीमा से शुरू होते हैं। जनरेटेड कॉलम वाले रास्ते में नया ऐप एक पंक्ति लिखता है और फिर से शुरू किया गया पुराना ऐप उसी पंक्ति को पढ़ता और अपडेट करता है।

## रिलीज़ से पहले क्या जाँचें

1. टेस्ट डेटाबेस में तय माइग्रेशन लागू करें और कमिट करें। जाँचें कि रोलबैक आर्टिफ़ैक्ट शुरू होने पर स्कीमा इनिशियलाइज़ेशन की कौन-सी सेटिंग लागू होंगी और कौन-से माइग्रेशन टूल चलेंगे। [Spring Boot 3.5 में डेटाबेस इनिशियलाइज़ेशन](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. नए ऐप से एक पंक्ति लिखें। उसी माइग्रेट किए गए डेटाबेस से जोड़कर ठीक वही आर्टिफ़ैक्ट शुरू करें जो रोलबैक में इस्तेमाल होगा।
3. पुराने API से उसी पंक्ति को पढ़ें और अपडेट करें। जाँचें कि HTTP जवाब अपेक्षा के मुताबिक हैं और मान फिर से पढ़कर पुष्टि करें कि बदलाव संग्रहीत हुआ है।

इस प्रयोग ने इन कार्रवाइयों की स्थानीय संगतता की पुष्टि की। प्रोडक्शन में लॉक और टेबल दोबारा लिखने के असर, बड़ी टेबल, बैकअप से बहाली और बिना डाउनटाइम के संचालन को टेस्ट में शामिल नहीं किया गया था।
