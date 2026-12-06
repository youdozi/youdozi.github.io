---
{
  "title": "Spring AI की शुरुआत — ChatClient से मॉडल का पहला जवाब पाएँ",
  "description": "Spring Boot के कंसोल ऐप से Spring AI ChatClient के ज़रिए मॉडल को एक सवाल भेजें और जवाब टर्मिनल में दिखाएँ।",
  "language": "hi",
  "translationKey": "2026-12-06-spring-ai-chatclient",
  "routeSlug": "2026-12-06-spring-ai-chatclient",
  "kind": "post",
  "publishedAt": "2026-12-06T09:22:17+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "openai"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "आधिकारिक दस्तावेज़ देखे गए और Java 21.0.1, Maven 3.9.5 और OpenAI के साथ संगत स्थानीय मॉक सर्वर से उदाहरण जाँचा गया।",
  "reviewSources": [
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html",
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html",
    "https://developers.openai.com/api/docs/models/gpt-5-mini",
    "https://developers.openai.com/api/docs/quickstart",
    "https://developers.openai.com/api/docs/guides/error-codes"
  ]
}
---

Spring Boot ऐप शुरू होते ही मॉडल को एक सवाल भेजें और उसका जवाब टर्मिनल में दिखाएँ। Spring AI के `ChatClient` से आप Java कोड में संदेश तैयार कर सकते हैं और जवाब से ज़रूरी टेक्स्ट निकाल सकते हैं। इस अभ्यास की शुरुआत ऐसे कंसोल ऐप से होती है जो वेब सर्वर या डेटाबेस के बिना चलता है। [Spring AI ChatClient का दस्तावेज़](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Spring Boot और Spring AI के संगत वर्शन चुनें

इस उदाहरण में **Java 21, Spring Boot 4.2.0, Spring AI 2.1.0 और Maven** इस्तेमाल किए गए हैं। Spring AI 2.1, Spring Boot 4.2 पर आधारित है। `spring-ai-bom` Spring AI लाइब्रेरी के वर्शन तय करता है, इसलिए OpenAI स्टार्टर का वर्शन अलग से लिखने की ज़रूरत नहीं है। [Spring AI 2.1.0 की रिलीज़ की घोषणा](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [OpenAI स्टार्टर का दस्तावेज़](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

किसी खाली डायरेक्टरी में `pom.xml` बनाएँ।

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
    </parent>
    <groupId>example</groupId>
    <artifactId>spring-ai-hello</artifactId>
    <version>0.0.1-SNAPSHOT</version>

    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>org.springframework.ai</groupId>
                <artifactId>spring-ai-bom</artifactId>
                <version>2.1.0</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-starter-model-openai</artifactId>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

## 2. मॉडल और API कुंजी सेट करें

`src/main/resources/application.properties` बनाएँ। कॉन्फ़िगरेशन फ़ाइल में सिर्फ़ एनवायरनमेंट वेरिएबल का नाम लिखें और असली कुंजी उसी टर्मिनल से दें जिसमें ऐप चलाएँगे। यह उदाहरण `gpt-5-mini` इस्तेमाल करता है, जो Chat Completions को सपोर्ट करता है। [Spring AI में OpenAI का कॉन्फ़िगरेशन](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [GPT-5 mini मॉडल का दस्तावेज़](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

असली कॉल के लिए OpenAI API कुंजी और ऐसा API प्रोजेक्ट चाहिए जिसे मॉडल इस्तेमाल करने की अनुमति हो। API के इस्तेमाल के हिसाब से शुल्क लग सकता है। [OpenAI API की शुरुआती गाइड](https://developers.openai.com/api/docs/quickstart)

## 3. `ChatClient` से सवाल भेजें

`src/main/java/example/SpringAiHelloApplication.java` बनाएँ। Spring Boot जिस `ChatClient.Builder` को अपने आप कॉन्फ़िगर करता है, उसे इंजेक्ट करें। फिर `CommandLineRunner` से ऐप शुरू होते ही मॉडल को एक बार कॉल करें। [Spring AI ChatClient का दस्तावेज़](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![ऐप शुरू होने पर system और user संदेशों के साथ Chat Completions को एक अनुरोध जाता है। अनुरोध सफल हो तो ऐप जवाब का टेक्स्ट टर्मिनल में दिखाता है।](/assets/img/architecture/spring-ai-chatclient-hi.svg)

चित्र में सफल अनुरोध का क्रम दिखाया गया है। ऐप शुरू करते समय और API से आने वाली गड़बड़ियों के लिए अभ्यास के अंत में दी गई तालिका देखें।

```java
package example;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class SpringAiHelloApplication {

    public static void main(String[] args) {
        SpringApplication.run(SpringAiHelloApplication.class, args);
    }

    @Bean
    CommandLineRunner ask(ChatClient.Builder builder) {
        ChatClient chat = builder.build();

        return args -> {
            String answer = chat.prompt()
                    .system("हिंदी में सिर्फ़ एक वाक्य में जवाब दें।")
                    .user("समझाएँ कि Spring Boot का ऑटो-कॉन्फ़िगरेशन क्या है।")
                    .call()
                    .content();

            System.out.println("मॉडल का जवाब: " + answer);
        };
    }
}
```

जवाब के फ़ॉर्मैट जैसे निर्देश `system()` में और असली सवाल `user()` में दें। `call().content()` मॉडल को सिंक्रोनस तरीके से कॉल करता है और जवाब का टेक्स्ट एक स्ट्रिंग के रूप में लौटाता है। इस उदाहरण का OpenAI स्टार्टर संदेशों को Chat Completions अनुरोध में बदलता है। [ChatClient से कॉल करने के तरीके](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [OpenAI Chat का कॉन्फ़िगरेशन](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. ऐप चलाएँ और नतीजा देखें

उस डायरेक्टरी से बिल्ड करें जिसमें `pom.xml` है। नीचे दिए गए कमांड Bash या Zsh के लिए हैं। `read -rs` से कुंजी डालने पर वह स्क्रीन पर नहीं दिखती।

```bash
mvn -B package

printf 'OpenAI API कुंजी डालें: '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

कॉल सफल होने पर सवाल का जवाब `मॉडल का जवाब:` के बाद दिखेगा। हर बार चलाने पर जवाब के शब्द बदल सकते हैं।

```text
मॉडल का जवाब: Spring Boot का ऑटो-कॉन्फ़िगरेशन क्लासपाथ में मौजूद लाइब्रेरी और सेटिंग के आधार पर ऐप के लिए ज़रूरी बीन अपने आप कॉन्फ़िगर करता है।
```

| लक्षण | क्या जाँचें |
| --- | --- |
| ऐप शुरू करते समय `OPENAI_API_KEY` न मिलने की गड़बड़ी | देखें कि आपने उसी टर्मिनल में वही रन कमांड चलाया है जिसमें कुंजी डाली थी। |
| API से `401` मिला | देखें कि API कुंजी मान्य है और आपके API प्रोजेक्ट के लिए जारी हुई है। |
| API से `429` मिला | जवाब में दिया गया गड़बड़ी का संदेश पढ़कर देखें कि अनुरोधों की दर की सीमा लगी है या API के इस्तेमाल का कोटा पूरा हुआ है। |

[OpenAI API के गड़बड़ी कोड](https://developers.openai.com/api/docs/guides/error-codes)

**अभ्यास में क्या जाँचा गया।** उदाहरण को Java 21.0.1 और Maven 3.9.5 से बिल्ड किया गया और OpenAI के साथ संगत एक स्थानीय मॉक सर्वर पर चलाकर देखा गया। ऐप ने `/v1/chat/completions` को मॉडल का नाम और `system` व `user` संदेश भेजे, मॉक सर्वर का जवाब टर्मिनल में दिखाया और सामान्य रूप से बंद हो गया। ऊपर दिया गया जवाब आउटपुट का फ़ॉर्मैट दिखाता है। OpenAI की असली API को कॉल नहीं किया गया।
