---
{
  "title": "Spring AI के चार उपयोग — ऑनलाइन स्टोर की ग्राहक सहायता में RAG, टूल कॉलिंग, सेशन और स्ट्रीमिंग",
  "description": "Spring AI से वापसी की नीतियाँ खोजें, ऑर्डर की स्थिति देखें, बातचीत का संदर्भ बनाए रखें और जवाब को स्ट्रीम करें।",
  "language": "hi",
  "translationKey": "2026-12-06-spring-ai-customer-support",
  "routeSlug": "2026-12-06-spring-ai-customer-support",
  "kind": "post",
  "publishedAt": "2026-12-06T21:02:45+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "rag"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "कोड अंशों को Spring AI 2.1 के आधिकारिक दस्तावेज़ों से मिलाया गया। इसमें वास्तविक मॉडल कॉल और PostgreSQL, ऑर्डर सिस्टम व ब्राउज़र को जोड़कर चलाने की जाँच शामिल नहीं थी।",
  "reviewSources": [
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html",
    "https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html",
    "https://docs.spring.io/spring-ai/reference/api/tools.html",
    "https://docs.spring.io/spring-ai/reference/api/session/chat-client.html",
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html"
  ]
}
---

एक ग्राहक पूछता है, “क्या मैं कल मिला सामान लौटा सकता हूँ? और शिपिंग का खर्च?” जवाब देने के लिए स्टोर की वापसी नीति देखनी होगी और ज़रूरत पड़ने पर असली ऑर्डर खोजना होगा। यह भी समझना होगा कि खर्च वाला अगला सवाल किस ऑर्डर के बारे में है। Spring AI से आप **RAG के ज़रिए नीति खोज सकते हैं, टूल कॉलिंग से ऑर्डर देख सकते हैं, सेशन से बातचीत आगे बढ़ा सकते हैं और स्ट्रीमिंग से बनता हुआ जवाब दिखा सकते हैं।**

इन उदाहरणों में **Java 21, Spring Boot 4.2 और Spring AI 2.1** का इस्तेमाल है। ये कोड अंश हर सुविधा को शुरुआती गाइड के `ChatClient` से जोड़ते हैं। इनमें माना गया है कि ऐप में वेक्टर स्टोर, ऑर्डर खोजने की सेवा, और सेशन सेवा व उसका स्टोरेज अलग से तैयार हैं। [Spring AI की शुरुआत — ChatClient से मॉडल का पहला जवाब पाएँ](/hi/posts/2026-12-06-spring-ai-chatclient/) · [Spring AI 2.1 की रिलीज़ घोषणा](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG मॉडल के जवाब से पहले नीति के दस्तावेज़ खोजता है। टूल कॉलिंग ऑर्डर खोजकर उसका नतीजा मॉडल को देती है। सेशन बातचीत का इतिहास पढ़ता है और नई बातचीत सहेजता है। स्ट्रीमिंग जवाब बनते समय उसके हिस्से भेजती है।](/assets/img/architecture/spring-ai-customer-support-hi.svg)

चित्र चार अलग-अलग उदाहरणों का क्रम दिखाता है। टूल कॉलिंग में मॉडल ऑर्डर खोजने को कहता है। स्ट्रीमिंग में जवाब के हिस्से SSE से ब्राउज़र तक पहुँचते हैं।

## 1. RAG से वापसी की नीति खोजकर जवाब दें

“अगर मैंने अपना मन बदल लिया है, तो सामान लौटाने की शिपिंग का खर्च कौन देगा?” का जवाब देने के लिए मौजूदा नीति चाहिए। वापसी की समय-सीमा, वापसी की शिपिंग का खर्च और सामान बदलने की शर्तें अलग-अलग दस्तावेज़ों में रखकर वेक्टर स्टोर में डालें। हर दस्तावेज़ के साथ उसका शीर्षक और मूल लिंक सहेजें, ताकि सहायता स्क्रीन पर जवाब का स्रोत दिख सके।

PostgreSQL में वेक्टर स्टोर जोड़ने के लिए `spring-ai-starter-vector-store-pgvector` इस्तेमाल कर सकते हैं। PostgreSQL में pgvector सेट करें और दस्तावेज़ों की एम्बेडिंग बनाने के लिए `EmbeddingModel` तैयार रखें। `spring-ai-vector-store-advisor` जोड़ें और दस्तावेज़ों से भरा `VectorStore`, `QuestionAnswerAdvisor` को दें। यह एडवाइज़र सवाल से जुड़े दस्तावेज़ खोजता है, ताकि मॉडल जवाब देते समय उन्हें देख सके। [Spring AI RAG के दस्तावेज़](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [pgvector सेटअप](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("मिली हुई नीतियों के आधार पर जवाब दो। अगर जानकारी कम है, तो बताओ कि नीति की पुष्टि करनी होगी।")
        .user("अगर मैंने अपना मन बदल लिया है, तो सामान लौटाने की शिपिंग का खर्च कौन देगा?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

पहले ऐसा सवाल पूछें जिसका जवाब नीति में है। मिले दस्तावेज़ों और जवाब को मूल नीति से मिलाएँ। फिर ऐसा सवाल पूछें जिसका जवाब दस्तावेज़ों में नहीं है, जैसे “विदेश से सामान लौटाने की शिपिंग का खर्च कितना है?”, और देखें कि मॉडल कोई रकम गढ़ता है या नहीं। स्क्रीन पर स्रोत दिखाने के लिए खोज नतीजों में मिले दस्तावेज़ों के लिंक इस्तेमाल करें। अगर खाली खोज पर हर बार तय संदेश देना ज़रूरी है, तो ऐप में खोज का नतीजा जाँचें और वहीं उस स्थिति को संभालें।

## 2. टूल कॉलिंग से ऑर्डर की असली स्थिति देखें

“क्या ऑर्डर `A-1234` भेज दिया गया है?” का जवाब ऑर्डर सिस्टम में है। Spring AI के `@Tool` से खोजने वाली मेथड उपलब्ध कराएँ। टूल कॉलिंग समर्थित मॉडल खोज का अनुरोध कर सकता है और `ChatClient` उसका नतीजा मॉडल तक पहुँचा सकता है। [Spring AI टूल कॉलिंग के दस्तावेज़](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "मौजूदा ग्राहक के ऑर्डर नंबर से शिपिंग की स्थिति खोजें")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("खोजने के लिए कोई ऑर्डर उपलब्ध नहीं है।");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("ऑर्डर खोज के नतीजे के आधार पर बताओ कि ऑर्डर भेज दिया गया है या नहीं।")
        .user("क्या ऑर्डर A-1234 भेज दिया गया है?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` ऐप की ऑर्डर खोज सेवा है। सर्वर प्रमाणित उपयोगकर्ता की पहचान से `customerId` लेता है और सेवा ग्राहक ID और ऑर्डर नंबर दोनों से खोजती है। साइन इन किए हुए ग्राहक का ऑर्डर और किसी दूसरे ग्राहक का ऑर्डर आज़माएँ। शिपिंग की स्थिति केवल पहले ऑर्डर के लिए मिलनी चाहिए।

## 3. सेशन से “और शिपिंग का खर्च?” का संदर्भ बनाए रखें

अगर ग्राहक पहले कहता है, “मैंने अपना मन बदल लिया है और सामान लौटाना चाहता हूँ”, फिर पूछता है, “और शिपिंग का खर्च?”, तो दूसरे अनुरोध में पहले संदेश का संदर्भ चाहिए। Spring AI 2.1 में `spring-ai-session-advisor` के `SessionAdvisors` से उसी सेशन में बातचीत आगे बढ़ सकती है। नीचे के कोड में `sessionService` ऐप में कॉन्फ़िगर की गई सेशन सेवा है। [ChatClient के साथ Spring AI सेशन](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("और शिपिंग का खर्च?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

दोनों संदेश एक ही सेशन ID के साथ भेजें। फिर नए सेशन में सिर्फ़ “और शिपिंग का खर्च?” भेजकर नतीजों की तुलना करें। नए सेशन में पिछली बातचीत का इतिहास नहीं आना चाहिए। वास्तविक सेवा में सर्वर सेशन के मालिक की पहचान जाँचता है। अगर ऐप दोबारा शुरू होने के बाद भी बातचीत जारी रखनी है, तो स्थायी स्टोरेज इस्तेमाल करें और ऐप को रीस्टार्ट करने के बाद फिर जाँचें।

## 4. स्ट्रीमिंग से जवाब बनते समय दिखाएँ

ग्राहक सहायता का जवाब लंबा हो, तो मॉडल का टेक्स्ट हिस्सों में लेकर दिखा सकते हैं। `ChatClient` का `stream().content()`, `Flux<String>` लौटाता है। उदाहरण के लिए, Spring WebFlux का एंडपॉइंट सर्वर से भेजे गए इवेंट (SSE) के रूप में हिस्से भेज सकता है। ब्राउज़र हर हिस्सा आते ही उसे जवाब में जोड़ सकता है। [ChatClient स्ट्रीमिंग के दस्तावेज़](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("तीन चरणों में बताओ कि सामान कैसे लौटाएँ।")
        .stream()
        .content();
```

ब्राउज़र में जाँचें कि पहला हिस्सा पूरा जवाब खत्म होने से पहले दिखता है। बीच में कनेक्शन तोड़ें। अगर कुछ टेक्स्ट दिखता रहे, तो देखें कि स्क्रीन जवाब को **पूरा** न बताए। स्ट्रीमिंग का असर देखने के लिए पहला टेक्स्ट दिखने का समय और पूरा जवाब खत्म होने का समय अलग-अलग दर्ज करें।

*कोड अंशों को Spring AI 2.1 के आधिकारिक दस्तावेज़ों से मिलाया गया। इसमें वास्तविक मॉडल कॉल और PostgreSQL, ऑर्डर सिस्टम व ब्राउज़र को जोड़कर चलाने की जाँच शामिल नहीं थी।*
