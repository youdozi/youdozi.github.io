---
{
  "title": "Four ways to use Spring AI in online store support — RAG, tool calling, sessions, and streaming",
  "description": "Use Spring AI to retrieve return policies, look up orders, keep conversation context, and stream replies in an online store’s support chat.",
  "language": "en",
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
  "reviewScope": "The snippets were checked against the official Spring AI 2.1 documentation. Verification did not include live model calls or an integration run connecting PostgreSQL, the order system, and a browser.",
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

A customer asks, “Can I return the item I received yesterday? What about shipping?” To answer, you need the store’s return policy and may need to look up the actual order. You also need to know which order the follow-up about shipping refers to. With Spring AI, you can **use RAG to find the policy, tool calling to look up the order, sessions to carry the conversation forward, and streaming to show the reply as it arrives.**

The examples use **Java 21, Spring Boot 4.2, and Spring AI 2.1**. These snippets connect each feature to the `ChatClient` from the introduction. They assume your application has configured the vector store, order lookup service, and session service with its own storage. [Getting started with Spring AI — Get your first model response with ChatClient](/en/posts/2026-12-06-spring-ai-chatclient/) · [Spring AI 2.1 release announcement](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG finds policy documents before the model answers. Tool calling looks up the order and passes the result to the model. Sessions load conversation history and save the new turn. Streaming delivers the reply in chunks as the model generates it.](/assets/img/architecture/spring-ai-customer-support-en.svg)

The diagram summarizes the four independent examples. The tool path assumes the model requests a lookup, and the streaming path shows delivery to the browser over SSE.

## 1. Answer questions about returns with RAG

To answer “Who pays for return shipping if I changed my mind?”, you need the current policy. Put the return window, return shipping fees, and exchange conditions into separate documents in a vector store. Save each title and original URL with the document so the support interface can show where its answer came from.

For PostgreSQL, connect the vector store with `spring-ai-starter-vector-store-pgvector`. Set up pgvector in PostgreSQL and provide an `EmbeddingModel` to create the document embeddings. Add `spring-ai-vector-store-advisor` and pass the populated `VectorStore` to `QuestionAnswerAdvisor`. The advisor retrieves documents relevant to the question and gives the model that context for its answer. [Spring AI RAG documentation](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [pgvector setup](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("Base your answer on the retrieved policies. Say that the policy needs to be checked if there is insufficient evidence.")
        .user("Who pays for return shipping if I changed my mind?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

Start with a question the policy covers and check the retrieved documents and the answer against the original policy. Then ask something the documents do not cover, such as “How much does international return shipping cost?”, and check whether the model invents a price. Use the document URLs from the search results to show sources. If you must always return a fixed message when the search is empty, check for empty results and handle that case in the application.

## 2. Look up the actual order status with tool calling

The answer to “Has order `A-1234` shipped?” is in the order system. Expose the lookup method with Spring AI’s `@Tool` so a model that supports tool calling can request a lookup and `ChatClient` can pass the result back to the model. [Spring AI tool calling documentation](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "Look up shipping status by order number for the current customer")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("No order is available for lookup.");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("Base your answer on the order lookup result.")
        .user("Has order A-1234 shipped?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` is the application’s order lookup service. The server gets `customerId` from the authenticated identity, and the service looks up the order by both customer ID and order number. Try one order belonging to the signed-in customer and one belonging to another customer. Only the first should return a shipping status.

## 3. Use sessions to keep the context for “What about shipping?”

If the customer first says “I want to return this because I changed my mind” and then asks “What about shipping?”, the second request needs the context from the first. Spring AI 2.1 can carry the conversation forward within the same session using `SessionAdvisors` from `spring-ai-session-advisor`. The snippet assumes that the application has configured `sessionService`. [Spring AI sessions with ChatClient](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("What about shipping?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

Send both messages with the same session ID, then ask only “What about shipping?” in a new session and compare the results. The new session should have no history from the previous one. In a real application, the server checks who owns the session. If the conversation must survive a restart, use persistent storage and repeat the check after restarting the app.

## 4. Show the reply while it is being generated

For longer support replies, you can display the model’s text as chunks arrive. `stream().content()` on `ChatClient` returns a `Flux<String>`. For example, a Spring WebFlux endpoint can send the chunks as server-sent events (SSE), and the browser can append each chunk to the reply as it arrives. [ChatClient streaming documentation](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("Explain how to return an item in three steps.")
        .stream()
        .content();
```

In the browser, check that the first chunk appears before the entire response finishes. If the connection drops partway through and some text remains visible, confirm that the interface does not mark it **complete**. Measure when the first text appears and when the whole reply finishes to see the effect of streaming.

*The snippets were checked against the official Spring AI 2.1 documentation. Verification did not include live model calls or an integration run connecting PostgreSQL, the order system, and a browser.*
