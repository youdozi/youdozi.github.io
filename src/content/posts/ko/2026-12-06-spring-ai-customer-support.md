---
{
  "title": "Spring AI 활용법 4가지 — 쇼핑몰 고객센터에 RAG, 도구 호출, 세션, 스트리밍 붙이기",
  "description": "쇼핑몰 고객센터에서 Spring AI로 반품 정책을 검색하고, 주문을 조회하고, 대화 맥락을 이어가고, 답변을 스트리밍한다.",
  "language": "ko",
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
  "reviewScope": "Spring AI 2.1 공식 문서와 코드 조각을 대조했다. 실제 모델 호출과 PostgreSQL·주문 시스템·브라우저를 연결한 통합 실행은 이번 원고의 검증 범위에 포함하지 않았다.",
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

고객이 “어제 받은 상품을 반품할 수 있나요? 배송비는요?”라고 물었다. 답하려면 쇼핑몰의 반품 정책을 읽고, 필요한 경우 실제 주문을 조회해야 한다. 이어지는 “배송비는요?”가 어느 주문에 대한 질문인지도 알아야 한다. Spring AI에서는 **RAG로 정책을 찾고, 도구 호출로 주문을 조회하고, 세션으로 이전 대화를 이어가고, 스트리밍으로 답변을 먼저 보여줄 수 있다.**

실습 기준은 **Java 21, Spring Boot 4.2, Spring AI 2.1**이다. 아래 예제는 입문편에서 만든 `ChatClient`에 각 기능을 연결하는 코드 조각이다. 벡터 저장소, 주문 조회 서비스, 세션 서비스와 저장소는 애플리케이션에서 별도로 구성했다고 가정한다. [Spring AI 입문 — ChatClient로 첫 모델 응답 받아보기](/ko/posts/2026-12-06-spring-ai-chatclient/) · [Spring AI 2.1 릴리스 안내](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG는 정책 질문으로 관련 문서를 검색해 답변을 만든다. 도구 호출은 주문을 조회해 결과를 모델에 전달한다. 세션은 대화 이력을 읽어 새 대화 내용을 저장한다. 스트리밍은 생성 중인 답변을 조각으로 전달한다.](/assets/img/architecture/spring-ai-customer-support-ko.svg)

그림은 네 예제의 독립적인 흐름을 요약한다. 도구 호출은 모델이 조회를 요청하는 경우를, 스트리밍은 SSE로 브라우저에 전달하는 경우를 보여준다.

## 1. RAG로 반품 정책을 찾아 답하기

“단순 변심으로 반품하면 배송비는 누가 내나요?”에 답하려면 현재 적용되는 정책이 필요하다. 반품 기간, 반품 배송비, 교환 조건을 각각 문서로 만들어 벡터 저장소에 넣는다. 문서에는 제목과 원문 링크를 함께 저장해 두면 상담 화면에서 근거를 보여줄 수 있다.

PostgreSQL을 쓴다면 `spring-ai-starter-vector-store-pgvector`로 벡터 저장소를 연결할 수 있다. PostgreSQL에 pgvector를 설정하고 문서 임베딩을 만들 `EmbeddingModel`을 준비한다. `spring-ai-vector-store-advisor`를 추가하고, 문서를 적재한 `VectorStore`를 `QuestionAnswerAdvisor`에 전달한다. 이 Advisor는 질문과 관련된 문서를 검색해 모델이 답변할 때 참고하도록 한다. [Spring AI RAG 문서](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [pgvector 연동](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("검색된 정책을 근거로 답해. 근거가 부족하면 확인이 필요하다고 알려 줘.")
        .user("단순 변심으로 반품하면 배송비는 누가 내나요?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

먼저 답이 있는 질문으로 검색된 문서와 답변을 원문에 대조한다. 다음에는 문서에 없는 “해외 반품 배송비는 얼마인가요?”를 넣어 금액을 지어내는지 확인한다. 화면에서 출처를 보여줄 때는 검색 결과에 저장된 문서 링크를 사용한다. 검색 결과가 비었을 때 확실히 안내 문구를 반환해야 한다면, 애플리케이션에서 검색 결과를 확인해 분기한다.

## 2. 도구 호출로 실제 주문 상태 조회하기

“주문 `A-1234`는 출고됐나요?”의 답은 주문 시스템에 있다. Spring AI의 `@Tool`로 주문 조회 메서드를 노출하면, 도구 호출을 지원하는 모델이 조회를 요청하고 `ChatClient`가 실행 결과를 모델에 전달할 수 있다. [Spring AI 도구 호출 문서](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "현재 고객의 주문 번호로 배송 상태를 조회한다")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("조회 가능한 주문이 없습니다.");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("출고 여부는 주문 조회 결과를 근거로 답해.")
        .user("주문 A-1234는 출고됐나요?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService`는 애플리케이션의 주문 조회 서비스다. 서버는 인증 정보에서 `customerId`를 얻고, 서비스는 고객 ID와 주문 번호를 함께 조건으로 조회한다. 자기 주문과 다른 고객의 주문 번호를 각각 넣었을 때, 전자에서만 배송 상태가 반환되는지 확인한다.

## 3. 세션으로 “배송비는요?”의 맥락 이어가기

고객이 첫 메시지에서 “단순 변심으로 반품하려고 해요”라고 말하고 다음 메시지에서 “배송비는요?”라고 물으면, 두 번째 요청에도 앞선 맥락이 필요하다. Spring AI 2.1에서는 `spring-ai-session-advisor`의 `SessionAdvisors`를 연결해 같은 세션의 대화를 이어갈 수 있다. 아래 코드의 `sessionService`는 애플리케이션에서 구성한 세션 서비스다. [Spring AI 세션과 ChatClient 연동](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("배송비는요?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

두 메시지를 같은 세션 ID로 보낸 뒤, 새 세션에서 “배송비는요?”만 보내 결과를 비교한다. 새 세션에 앞선 대화가 섞이지 않아야 한다. 실제 서비스에서는 서버가 세션의 소유자를 확인한다. 재시작 후에도 대화를 이어가야 한다면 영속 저장소를 사용하고, 앱을 재시작하는 경우까지 검증한다.

## 4. 스트리밍으로 답변이 생성되는 중에 보여주기

길게 답하는 상담 화면에서는 모델이 생성한 텍스트를 조각 단위로 받아 표시할 수 있다. `ChatClient`의 `stream().content()`는 `Flux<String>`을 반환한다. 예를 들어 Spring WebFlux 엔드포인트에서 이 데이터를 SSE로 전달하면 웹 화면이 조각을 받을 때마다 답변을 이어 붙일 수 있다. [ChatClient 스트리밍 문서](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("상품 반품 절차를 세 단계로 설명해 줘.")
        .stream()
        .content();
```

브라우저에서 첫 조각이 전체 응답 완료 전에 표시되는지 확인한다. 중간에 연결을 끊어 일부 텍스트가 남았을 때는 화면이 답변을 **완료**로 표시하지 않는지도 본다. 스트리밍의 효과는 첫 텍스트가 화면에 나타난 시점과 전체 답변이 끝난 시점을 따로 기록하면 확인할 수 있다.

*Spring AI 2.1 공식 문서와 코드 조각을 대조했다. 실제 모델 호출과 PostgreSQL·주문 시스템·브라우저를 연결한 통합 실행은 이번 원고의 검증 범위에 포함하지 않았다.*
