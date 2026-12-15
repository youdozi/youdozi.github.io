---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## अपने एंडपॉइंट को WebTestClient से जाँचें

ऊपर के आठ टेस्ट MockWebServer से जाँचते हैं कि WebClient किसी बाहरी सेवा के उत्तर को कैसे संभालता है। अपने WebFlux एंडपॉइंट की जाँच के लिए नीचे की क्लास उसी Gradle प्रोजेक्ट में जोड़ें। `bindToController` सिर्फ़ दिए गए कंट्रोलर को जोड़ता है, इसलिए अलग सर्वर प्रक्रिया या खुले पोर्ट की ज़रूरत नहीं है। `GET /greeting` का अपेक्षित उत्तर HTTP 200 है और उसकी बॉडी `hello` है।

### `src/test/java/GreetingEndpointTest.java`

```java
import org.junit.jupiter.api.Test;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

class GreetingEndpointTest {
    @RestController
    static class GreetingController {
        @GetMapping("/greeting")
        String greeting() {
            return "hello";
        }
    }

    @Test
    void servesGreeting() {
        WebTestClient.bindToController(new GreetingController()).build()
            .get().uri("/greeting")
            .exchange()
            .expectStatus().isOk()
            .expectBody(String.class).isEqualTo("hello");
    }
}
```

दोनों टेस्ट क्लास अलग-अलग चला सकते हैं।

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

ऊपर बताए गए JDK 17 और Gradle 8.4 पर क्लाइंट के आठ टेस्ट और एंडपॉइंट का टेस्ट पास हुए। एंडपॉइंट टेस्ट में पथ `/missing` करने पर HTTP 404 मिलता है और स्टेटस की जाँच विफल होती है। 404 मिलने पर HTTP मेथड, पथ और कंट्रोलर की बाइंडिंग देखें। अगर स्टेटस 200 है और सिर्फ़ बॉडी की जाँच विफल होती है, तो कंट्रोलर के लौटाए गए मान और उसकी एन्कोडिंग देखें। क्लाइंट टेस्ट विफल हो, तो पहले दर्ज किए गए मेथड, पथ और `Accept` हेडर को देखें, फिर मॉक उत्तर का स्टेटस और Content-Type जाँचें।

यह उदाहरण ऊपर बताए गए वर्शन इस्तेमाल करता है, जिनमें Spring Boot 3.5.7 BOM शामिल है। किसी Spring MVC कंट्रोलर को अलग से जाँचने के लिए `MockMvcWebTestClient.bindToController(...)` इस्तेमाल करें। चल रहे ऐप को उसके फ़िल्टर और सुरक्षा सेटिंग के साथ जाँचने के लिए `bindToServer()` से उससे जुड़ें। [Spring दस्तावेज़ में बाइंडिंग के विकल्प](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
