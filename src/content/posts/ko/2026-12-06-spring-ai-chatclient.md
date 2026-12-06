---
{
  "title": "Spring AI 입문 — ChatClient로 첫 모델 응답 받아보기",
  "description": "Spring Boot 콘솔 앱에서 Spring AI ChatClient로 모델에 질문을 한 번 보내고 응답을 터미널에 출력한다.",
  "language": "ko",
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
  "reviewScope": "공식 문서를 대조하고 Java 21.0.1과 Maven 3.9.5에서 OpenAI 호환 로컬 모의 서버로 예제를 검증했다.",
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

Spring Boot 앱이 시작될 때 모델에 질문을 한 번 보내고, 답변을 터미널에 출력해 보자. Spring AI의 `ChatClient`를 사용하면 Java 코드에서 메시지를 구성하고, 응답에서 필요한 텍스트를 꺼낼 수 있다. 이 실습은 웹 서버나 데이터베이스 없이 실행되는 콘솔 앱으로 시작한다. [Spring AI ChatClient 문서](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Spring Boot와 Spring AI 버전 맞추기

이 예제는 **Java 21, Spring Boot 4.2.0, Spring AI 2.1.0, Maven**을 사용한다. Spring AI 2.1은 Spring Boot 4.2를 기반으로 한다. `spring-ai-bom`에서 Spring AI 라이브러리 버전을 관리하므로, OpenAI 스타터에는 별도 버전을 적을 필요가 없다. [Spring AI 2.1.0 출시 안내](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [OpenAI 스타터 문서](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

빈 디렉터리에 `pom.xml`을 만든다.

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

## 2. 모델과 API 키 설정하기

`src/main/resources/application.properties`를 만든다. 설정 파일에는 환경 변수 이름만 적고, 실제 키는 앱을 실행하는 터미널에서 전달한다. 이 예제는 Chat Completions를 지원하는 `gpt-5-mini`를 사용한다. [Spring AI OpenAI 설정](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [GPT-5 mini 모델 문서](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

실제 호출에는 OpenAI API 키와 해당 모델을 사용할 수 있는 API 프로젝트가 필요하다. 모델 호출에는 API 사용량에 따른 비용이 발생할 수 있다. [OpenAI API 시작 가이드](https://developers.openai.com/api/docs/quickstart)

## 3. `ChatClient`로 질문 보내기

`src/main/java/example/SpringAiHelloApplication.java`를 만든다. Spring Boot가 자동 구성한 `ChatClient.Builder`를 주입받고, `CommandLineRunner`에서 앱 시작 시 모델을 한 번 호출한다. [Spring AI ChatClient 문서](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![앱이 시작되면 system과 user 메시지를 담아 Chat Completions에 요청을 한 번 보내고, 성공하면 응답 텍스트를 터미널에 출력한다.](/assets/img/architecture/spring-ai-chatclient-ko.svg)

그림은 요청이 성공했을 때의 흐름이다. 시작 오류와 API 오류는 실습 마지막 표에서 확인할 수 있다.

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
                    .system("한국어로 한 문장만 답해 줘.")
                    .user("Spring Boot의 자동 설정이 무엇인지 설명해 줘.")
                    .call()
                    .content();

            System.out.println("모델 응답: " + answer);
        };
    }
}
```

`system()`에는 답변 형식 같은 지시를, `user()`에는 실제 질문을 넣는다. `call().content()`는 모델을 동기적으로 호출하고 응답 본문을 문자열로 돌려준다. 이 예제에서 사용하는 OpenAI 스타터가 메시지를 Chat Completions 요청으로 변환한다. [ChatClient 호출 방식](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [OpenAI Chat 설정](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. 실행하고 결과 확인하기

`pom.xml`이 있는 디렉터리에서 빌드한다. 아래 명령은 Bash 또는 Zsh 기준이다. `read -rs`로 키를 입력하면 화면에 표시되지 않는다.

```bash
mvn -B package

printf 'OpenAI API 키를 입력하세요: '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

호출에 성공하면 `모델 응답:` 뒤에 질문에 대한 답이 출력된다. 응답 문구는 실행마다 달라질 수 있다.

```text
모델 응답: Spring Boot의 자동 설정은 클래스패스의 라이브러리와 설정을 바탕으로 애플리케이션에 필요한 빈을 자동으로 구성하는 기능입니다.
```

| 증상 | 확인할 곳 |
| --- | --- |
| `OPENAI_API_KEY`를 찾을 수 없다는 시작 오류 | 키를 입력한 터미널에서 같은 실행 명령을 사용했는지 확인한다. |
| API가 `401`을 반환 | 프로젝트에서 발급한 유효한 API 키인지 확인한다. |
| API가 `429`를 반환 | 응답의 오류 메시지에서 요청 한도와 API 사용량 한도 중 어느 쪽에 걸렸는지 확인한다. |

[OpenAI API 오류 코드](https://developers.openai.com/api/docs/guides/error-codes)

**실습 검증 범위.** Java 21.0.1과 Maven 3.9.5에서 예제를 빌드하고, OpenAI 호환 로컬 모의 서버를 대상으로 실행했다. `/v1/chat/completions`에 모델명과 `system`·`user` 메시지가 전달됐고, 모의 응답이 터미널에 출력된 뒤 앱이 정상 종료됐다. 위 응답 문장은 출력 형식 예시이며, 실제 OpenAI API 호출은 수행하지 않았다.
