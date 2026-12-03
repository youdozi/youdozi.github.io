---
{
  "title": "Spring Boot में रिस्पॉन्स कंप्रेशन और क्लाइंट के gzip अनुरोध — किसकी बॉडी छोटी होती है?",
  "description": "समझें कि दोनों HTTP हेडर किस बॉडी पर लागू होते हैं, Spring Boot में रिस्पॉन्स कंप्रेशन कैसे चालू करें और gzip में JSON अनुरोध कैसे भेजें और जाँचें।",
  "language": "hi",
  "translationKey": "2026-12-03-spring-http-compression",
  "routeSlug": "2026-12-03-spring-http-compression",
  "kind": "post",
  "publishedAt": "2026-12-03T15:16:35+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "http",
    "gzip"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "RFC 9110 और Spring Boot व curl के आधिकारिक दस्तावेज़ देखे गए। Python 3 में gzip कंप्रेशन और डीकंप्रेशन दोहराकर बाइटों का मिलान किया गया। HTTP उदाहरण चलाए नहीं गए।",
  "reviewSources": [
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5",
    "https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression",
    "https://curl.se/docs/manpage.html#--compressed",
    "https://curl.se/docs/manpage.html#--data-binary"
  ]
}
---

अनुरोध में `Accept-Encoding: gzip` बताता है कि क्लाइंट gzip से कंप्रेस किया हुआ **रिस्पॉन्स** ले सकता है। **अनुरोध** की बॉडी को gzip में भेजने के लिए क्लाइंट JSON की बाइटों को कंप्रेस करता है और `Content-Encoding: gzip` जोड़ता है। Spring Boot की `server.compression.enabled` सेटिंग सर्वर से भेजे जाने वाले रिस्पॉन्स पर लागू होती है। [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Spring Boot में रिस्पॉन्स कंप्रेशन](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| लक्ष्य | अनुरोध का हेडर | बॉडी कौन कंप्रेस करता है? |
| --- | --- | --- |
| उत्पादों की सूची कम बाइटों में पाना | `Accept-Encoding: gzip` | सर्वर रिस्पॉन्स की बॉडी कंप्रेस करता है और रिस्पॉन्स में `Content-Encoding: gzip` जोड़ता है |
| इवेंट का बैच कम बाइटों में संग्रह सर्वर को भेजना | `Content-Encoding: gzip` | क्लाइंट अनुरोध की बॉडी कंप्रेस करता है और प्राप्तकर्ता उसे डीकंप्रेस करता है |

दोनों हेडर एक ही अनुरोध में हो सकते हैं। क्लाइंट इवेंट gzip में भेज सकता है और साथ ही बता सकता है कि वह gzip रिस्पॉन्स भी स्वीकार करता है। `Content-Type: application/json` उस डेटा का फ़ॉर्मैट बताता है जिसे डीकंप्रेशन के बाद पढ़ा जाएगा। [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![रिस्पॉन्स के लिए क्लाइंट Accept-Encoding से gzip स्वीकार करता है और सर्वर कंप्रेस किया हुआ JSON लौटाता है। अनुरोध के लिए क्लाइंट पहले से कंप्रेस किया हुआ JSON भेजता है और प्राप्तकर्ता उसे डीकंप्रेस करता है।](/assets/img/architecture/spring-http-compression-hi.svg)

दोनों रास्तों पर `Content-Encoding: gzip` पहले से कंप्रेस की गई JSON बॉडी के साथ जाता है। ऊपर वाला रास्ता उस स्थिति को दिखाता है जिसमें सर्वर की कंप्रेशन की शर्तें पूरी होती हैं।

## Spring Boot में रिस्पॉन्स कंप्रेशन चालू करें

`application.yml` में ये सेटिंग जोड़ें। Spring Boot के दस्तावेज़ के अनुसार कंप्रेशन के लिए रिस्पॉन्स का डिफ़ॉल्ट न्यूनतम आकार 2 KB (2,048 बाइट) है। इस उदाहरण में केवल `application/json` चुना गया है। सेवा को HTML या CSS भी कंप्रेस करना हो तो उनके टाइप `mime-types` में जोड़ें। [Spring Boot में रिस्पॉन्स कंप्रेशन](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

मान लें कि स्थानीय सर्वर पर `/api/products` हर बार 2 KB से बड़ा वही JSON रिस्पॉन्स देता है। Bash में `curl`, `grep`, `wc`, `gzip` और `cmp` उपलब्ध हों तो एक ही URL पर `identity` और `gzip` के साथ अलग-अलग अनुरोध भेजें और रिस्पॉन्स के हेडर व बॉडी का आकार मिलाएँ।

```bash
url=http://localhost:8080/api/products

curl -fsS -D plain.headers -o response.json \
  -H 'Accept-Encoding: identity' "$url"

curl -fsS -D gzip.headers -o response.gz \
  -H 'Accept-Encoding: gzip' "$url"

grep -i '^content-encoding:' gzip.headers
wc -c response.json response.gz
gzip -dc response.gz | cmp response.json -
```

gzip लागू होने पर `gzip.headers` में `Content-Encoding: gzip` दिखता है। डीकंप्रेस की गई बॉडी मूल बॉडी से मेल खाए तो आखिरी `cmp` सफल होता है। आकार की तुलना के लिए ये कमांड बॉडी को कंप्रेस किए हुए रूप में सहेजती हैं। `curl --compressed` इस्तेमाल करने पर curl रिस्पॉन्स की बॉडी अपने आप डीकंप्रेस करता है। इसलिए सहेजी गई फ़ाइल का आकार HTTP पर भेजी गई कंप्रेस की हुई बॉडी के आकार से अलग होता है। सहेजे गए हेडर में `Content-Encoding: gzip` फिर भी दिख सकता है। [curl के `--compressed` का दस्तावेज़](https://curl.se/docs/manpage.html#--compressed)

## क्लाइंट से gzip अनुरोध भेजें

इवेंट संग्रह जैसे API में एक अनुरोध में बहुत सारा JSON हो सकता है। क्लाइंट ऐसी बॉडी को कंप्रेस कर सकता है। यह उदाहरण मानता है कि स्थानीय `/api/events` में gzip अनुरोध बॉडी का समर्थन तय है। `--data-binary` कंप्रेस की गई बाइटों को ज्यों का त्यों भेजता है। [curl के `--data-binary` का दस्तावेज़](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

प्राप्तकर्ता को JSON पार्स करने से पहले gzip खोलना होता है। अगर गेटवे यह काम करता है, तो वह बैकएंड को डीकंप्रेस की हुई बॉडी भेजता है और उसके मुताबिक `Content-Encoding` और `Content-Length` संभालता है। अगर ऐप यह काम करता है, तो तय करें कि किन एंडपॉइंट पर gzip स्वीकार होगा और कंप्रेस किए हुए व डीकंप्रेस किए हुए आकार के लिए अलग-अलग सीमा रखें। किसी असमर्थित कंटेंट कोडिंग के कारण अनुरोध अस्वीकार करते समय सर्वर `415 Unsupported Media Type` लौटा सकता है और रिस्पॉन्स के `Accept-Encoding` में स्वीकार की जाने वाली कोडिंग बता सकता है। [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## प्रोडक्शन में क्या जाँचें

- **रिस्पॉन्स कंप्रेशन।** ऐप के सीधे रिस्पॉन्स की तुलना उस रिस्पॉन्स से करें जो उपयोगकर्ता तक वास्तविक रास्ते से पहुँचता है। CDN या प्रॉक्सी कंप्रेशन कर सकती है। जहाँ कैश इस्तेमाल होता है, वहाँ `Vary: Accept-Encoding` और कैश की सेटिंग साथ जाँचें। [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **अनुरोध कंप्रेशन।** वही JSON बिना कंप्रेशन और gzip के साथ भेजें। जाँचें कि ऐप में दोनों का नतीजा एक जैसा है। यह भी जाँचें कि खराब gzip या डीकंप्रेस किए हुए आकार की सीमा पार करने वाले अनुरोध डेटा सहेजने से पहले अस्वीकार हों।
- **कंप्रेशन का असर।** प्रतिनिधि डेटा के साथ बॉडी का आकार, प्रोसेसिंग का समय और CPU का इस्तेमाल मापें। स्थानीय Python 3 परीक्षण में ऊपर का `page_view` इवेंट 100 बार दोहराया गया, `json.dumps(..., separators=(',', ':'))` से सीरियलाइज़ किया गया और `gzip.compress(..., mtime=0)` से कंप्रेस किया गया। बॉडी 4,012 से 97 बाइट की हो गई। डीकंप्रेस करने पर बाइटें मूल से मेल खाती थीं। नमूने में बहुत दोहराव था। Spring Boot और प्रॉक्सी से होकर जाने वाले HTTP रास्ते का परीक्षण नहीं किया गया।

Spring के HTTP क्लाइंट की तुलना एक अलग गाइड में है। [WebClient और RestClient की तुलना](/hi/posts/2026-10-31-webclient-restclient-comparison/)
