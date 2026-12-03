---
{
  "title": "GraphQL की शुरुआत — ऑर्डर स्क्रीन के लिए केवल ज़रूरी फ़ील्ड लें",
  "description": "ऑर्डर के उदाहरण से GraphQL में फ़ील्ड का चयन, null और आंशिक त्रुटियाँ समझें। साथ ही देखें कि Spring Boot में फ़ील्ड मैपिंग और बैच लुकअप कैसे काम करते हैं।",
  "language": "hi",
  "translationKey": "2026-12-03-graphql-order-detail",
  "routeSlug": "2026-12-03-graphql-order-detail",
  "kind": "post",
  "publishedAt": "2026-12-03T21:28:04+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "graphql",
    "spring-boot",
    "api"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "GraphQL विनिर्देश और GraphQL व Spring के आधिकारिक दस्तावेज़ देखे गए। स्कीमा, क्वेरी, वैरिएबल और रिस्पॉन्स का मिलान किया गया। उदाहरण को Spring Boot सर्वर या डेटाबेस पर नहीं चलाया गया।",
  "reviewSources": [
    "https://graphql.org/learn/schema/",
    "https://graphql.org/learn/queries/",
    "https://spec.graphql.org/September2025/#sec-Type-System",
    "https://graphql.org/learn/mutations/",
    "https://graphql.org/learn/subscriptions/",
    "https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors",
    "https://docs.spring.io/spring-boot/reference/web/spring-graphql.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping",
    "https://graphql.org/learn/performance/",
    "https://graphql.org/learn/authorization/",
    "https://graphql.org/learn/pagination/",
    "https://graphql.org/learn/security/"
  ]
}
---

मोबाइल ऐप के ऑर्डर कार्ड को सिर्फ़ ऑर्डर नंबर और स्थिति चाहिए। ऑर्डर की डिटेल स्क्रीन को उत्पाद, उनकी मात्रा और शिपमेंट की स्थिति भी चाहिए। GraphQL में दोनों स्क्रीन एक ही `order` फ़ील्ड इस्तेमाल कर सकती हैं और रिस्पॉन्स के लिए अपने ज़रूरी फ़ील्ड चुन सकती हैं। सर्वर स्कीमा में उपलब्ध फ़ील्ड और उनके प्रकार तय करता है और रिज़ॉल्वर से उन फ़ील्ड के मान प्राप्त करता है। [GraphQL स्कीमा](https://graphql.org/learn/schema/) · [GraphQL क्वेरी](https://graphql.org/learn/queries/)

## स्कीमा में API अनुबंध तय करें

इस स्कीमा में ऑर्डर ID देना ज़रूरी है और `order` का मान `null` हो सकता है। ऑर्डर मिल जाने पर भी, अगर उसे अभी भेजा नहीं गया है, तो `shipment` का मान `null` हो सकता है। `items: [OrderItem!]!` में न तो सूची और न ही उसका कोई आइटम `null` हो सकता है। खाली सूची लौटाई जा सकती है। [GraphQL विनिर्देश में टाइप सिस्टम](https://spec.graphql.org/September2025/#sec-Type-System)

```graphql
type Query {
  order(id: ID!): Order
}

type Order {
  id: ID!
  status: OrderStatus!
  items: [OrderItem!]!
  shipment: Shipment
}

enum OrderStatus {
  PAID
  SHIPPED
  CANCELLED
}

type OrderItem {
  sku: String!
  quantity: Int!
}

type Shipment {
  status: String!
}
```

इस उदाहरण में सिर्फ़ डेटा पढ़ने के लिए `Query` परिभाषित है। ऑर्डर रद्द करने जैसे बदलाव को `Mutation` में परिभाषित किया जा सकता है। शिपमेंट की स्थिति में बदलाव को इवेंट के रूप में पाने के लिए `Subscription` इस्तेमाल कर सकते हैं। [GraphQL म्यूटेशन](https://graphql.org/learn/mutations/) · [GraphQL सब्सक्रिप्शन](https://graphql.org/learn/subscriptions/)

## स्क्रीन के लिए ज़रूरी फ़ील्ड चुनें

डिटेल स्क्रीन नीचे की क्वेरी भेजती है और वैरिएबल के रूप में `{"id":"9001"}` देती है। सूची में छोटे ऑर्डर कार्ड के लिए उसी `order(id: $id)` में केवल `id` और `status` चुनना काफ़ी है। [GraphQL क्वेरी और वैरिएबल](https://graphql.org/learn/queries/)

```graphql
query OrderDetail($id: ID!) {
  order(id: $id) {
    id
    status
    items {
      sku
      quantity
    }
    shipment {
      status
    }
  }
}
```

![डिटेल स्क्रीन ऑर्डर ID 9001 के साथ OrderDetail भेजती है। सर्वर स्कीमा के अनुसार Query.order को रिज़ॉल्व करता है और चुने गए फ़ील्ड लौटाता है। इनमें PAID स्थिति और null वाला shipment शामिल हैं।](/assets/img/architecture/graphql-order-detail-hi.svg)

चित्र में डिटेल स्क्रीन के अनुरोध से लेकर ऐसे ऑर्डर के रिस्पॉन्स तक का क्रम दिखाया गया है जिसे अभी भेजा नहीं गया है।

यह उस ऑर्डर के रिस्पॉन्स का उदाहरण है जिसका भुगतान हो चुका है और जिसे अभी भेजा नहीं गया है। `shipment` को क्वेरी में चुना गया है, इसलिए उसका मान उपलब्ध न होने पर वह `null` के रूप में शामिल है। अनुरोध से `shipment` हटाने पर वह रिस्पॉन्स से भी हट जाता है।

```json
{
  "data": {
    "order": {
      "id": "9001",
      "status": "PAID",
      "items": [
        {"sku": "TOTE-NVY", "quantity": 1}
      ],
      "shipment": null
    }
  }
}
```

क्लाइंट को `data` और `errors` दोनों जाँचने चाहिए। उदाहरण के लिए, शिपिंग सेवा की कॉल विफल होने पर सर्वर ऑर्डर की जानकारी लौटा सकता है, `shipment` को `null` रख सकता है और विफलता का विवरण `errors` में दे सकता है। इससे स्क्रीन बता सकती है कि ऑर्डर अभी भेजा नहीं गया है या शिपमेंट की जानकारी प्राप्त करने में त्रुटि हुई है। `!` वाले फ़ील्ड में त्रुटि का असर ऊपर उस फ़ील्ड तक पहुँच सकता है जो `null` स्वीकार करता है। [GraphQL में क्वेरी चलाते समय आई त्रुटियों का प्रबंधन](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Spring Boot में फ़ील्ड कैसे मैप करें

Spring Boot में स्कीमा फ़ाइल को `src/main/resources/graphql/` में रख सकते हैं। फिर Spring for GraphQL के ऐनोटेशन से Java मेथड को फ़ील्ड से जोड़ सकते हैं। [Spring Boot में GraphQL कॉन्फ़िगरेशन](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Spring for GraphQL कंट्रोलर](https://docs.spring.io/spring-graphql/reference/controllers.html)

| स्कीमा फ़ील्ड | Spring में मैपिंग |
| --- | --- |
| `Query.order` | `@QueryMapping` वाला मेथड ऑर्डर ID लेता है और ऐसा ऑर्डर लौटाता है जिसे देखने की अनुमति मौजूदा उपयोगकर्ता के पास है। |
| `Order.id`, `Order.status` | लौटाए गए ऑर्डर ऑब्जेक्ट की संबंधित प्रॉपर्टी पढ़ी जाती हैं। |
| `Order.shipment` | शिपमेंट की जानकारी किसी दूसरी सेवा में हो, तो `@SchemaMapping` से उसे तभी मँगाएँ जब इस फ़ील्ड का अनुरोध हो। |
| ऑर्डर सूची में `Order.shipment` | कई ऑर्डर की शिपमेंट स्थिति एक साथ मिल सकती हो, तो `@BatchMapping` से उनके लुकअप एक साथ करें। |

रिस्पॉन्स के फ़ील्ड और डेटाबेस क्वेरी की संख्या अलग-अलग जाँचें। अगर ऑर्डर प्राप्त करने वाला कोड पहले से उसके आइटम पढ़ता है, तो रिस्पॉन्स से `items` हटाने पर डेटाबेस का काम कम नहीं होगा। अगर सूची में शिपमेंट की स्थिति माँगने पर हर ऑर्डर के लिए अलग लुकअप होता है, तो N+1 समस्या हो सकती है। सूची की शुरुआती क्वेरी के बाद हर ऑर्डर के लिए एक और लुकअप जुड़ता है। बैच लुकअप लगाने के बाद जाँचें कि SQL निर्देशों के निष्पादन और बाहरी कॉल की संख्या वाकई कम हुई या नहीं। [Spring में बैच मैपिंग](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [GraphQL का प्रदर्शन](https://graphql.org/learn/performance/)

## GraphQL पर कब विचार करें

अगर मोबाइल ऐप, वेबसाइट और एडमिन स्क्रीन को अक्सर उसी ऑर्डर डेटा के अलग-अलग संयोजन चाहिए, तो GraphQL पर विचार किया जा सकता है। अगर स्क्रीन कम हैं और रिस्पॉन्स का स्वरूप स्थिर है, तो `GET /orders/{id}` जैसा REST API भी अनुबंध को सरल रख सकता है।

पहले ऑर्डर की डिटेल और सूची के अनुरोधों की तुलना करें। जाँचें कि उपयोगकर्ता दूसरे ग्राहक के ऑर्डर नहीं देख सकते। मापें कि कोई फ़ील्ड जोड़ने पर डेटाबेस और बाहरी API की कितनी कॉल बढ़ती हैं। यह भी देखें कि केवल शिपमेंट लुकअप विफल होने पर स्क्रीन ऑर्डर की जानकारी दिखाती रहे। सूची के पेज का अधिकतम आकार तय करें। गहराई में नेस्ट की गई क्वेरी वाले API के लिए क्वेरी की गहराई या लागत पर सीमा लगाने पर भी विचार करें। [GraphQL में अनुमति की जाँच](https://graphql.org/learn/authorization/) · [GraphQL पेजिनेशन](https://graphql.org/learn/pagination/) · [GraphQL सुरक्षा](https://graphql.org/learn/security/)

ऑर्डर का स्कीमा और रिस्पॉन्स व्यवहार समझाने के उदाहरण हैं। इन्हें Spring Boot सर्वर या डेटाबेस पर चलाकर नहीं देखा गया है।
