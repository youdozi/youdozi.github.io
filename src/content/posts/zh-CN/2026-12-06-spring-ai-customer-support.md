---
{
  "title": "Spring AI 的四种用法——为网店客服接入 RAG、工具调用、会话和流式输出",
  "description": "用 Spring AI 为网店客服检索退货政策、查询订单、延续对话上下文，并逐段显示回复。",
  "language": "zh-CN",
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
  "reviewScope": "已对照 Spring AI 2.1 的官方文档检查代码片段。验证范围未包含实际模型调用，也未包含连接 PostgreSQL、订单系统和浏览器的集成运行。",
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

顾客问：“昨天收到的商品可以退吗？运费怎么算？”要回答这个问题，需要查看网店的退货政策，必要时还要查询实际订单。还要弄清追问的运费对应哪笔订单。使用 Spring AI，可以**通过 RAG 查找政策，通过工具调用查询订单，用会话延续对话，再用流式输出边生成边显示回复。**

示例基于 **Java 21、Spring Boot 4.2 和 Spring AI 2.1**。下面的代码片段将各项功能接入入门篇创建的 `ChatClient`。这些片段假定应用已单独配置向量存储、订单查询服务、会话服务及其存储。[Spring AI 入门——用 ChatClient 获取第一条模型回复](/zh-CN/posts/2026-12-06-spring-ai-chatclient/) · [Spring AI 2.1 发布公告](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG 先检索相关政策文档，再让模型回答。工具调用查询订单并将结果交给模型。会话读取对话历史并保存新一轮对话。流式输出在生成回复时分段传送文本。](/assets/img/architecture/spring-ai-customer-support-zh-CN.svg)

图中概括了四个独立示例的流程。工具调用展示模型发起查询时的流程，流式输出展示通过 SSE 向浏览器发送文本的流程。

## 1. 用 RAG 查找退货政策并回答问题

要回答“如果我只是改变了主意，退货运费由谁承担？”，需要知道当前适用的政策。把退货期限、退货运费和换货条件分别整理成文档并存入向量存储。为每份文档保存标题和原文链接，客服界面就能显示回答的依据。

使用 PostgreSQL 时，可以通过 `spring-ai-starter-vector-store-pgvector` 连接向量存储。在 PostgreSQL 中配置 pgvector，并准备一个生成文档嵌入向量的 `EmbeddingModel`。添加 `spring-ai-vector-store-advisor`，将已加载文档的 `VectorStore` 传给 `QuestionAnswerAdvisor`。这个 Advisor 会检索与问题相关的文档，供模型回答时参考。[Spring AI RAG 文档](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [pgvector 配置](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("请根据检索到的政策回答。如果依据不足，请说明需要进一步核实。")
        .user("如果我只是改变了主意，退货运费由谁承担？")
        .advisors(policyAdvisor)
        .call()
        .content();
```

先提一个政策中有答案的问题，对照原文检查检索出的文档和模型回复。然后问一个文档没有涵盖的问题，例如“境外退货的运费是多少？”，看看模型会不会编造金额。界面展示来源时，使用搜索结果中的文档链接。如果搜索结果为空时必须返回指定提示，就由应用检查结果并处理这一情况。

## 2. 通过工具调用查询实际订单状态

“订单 `A-1234` 发货了吗？”的答案在订单系统里。用 Spring AI 的 `@Tool` 暴露订单查询方法后，支持工具调用的模型可以请求查询，`ChatClient` 可以把执行结果传回模型。[Spring AI 工具调用文档](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "根据当前顾客的订单号查询配送状态")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("没有可查询的订单。");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("请根据订单查询结果回答是否已发货。")
        .user("订单 A-1234 发货了吗？")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` 是应用的订单查询服务。服务器从认证信息中获取 `customerId`，服务同时以顾客 ID 和订单号作为查询条件。分别输入当前顾客自己的订单号和另一位顾客的订单号，确认只有前者会返回配送状态。

## 3. 用会话保留“运费怎么算？”的上下文

如果顾客先说“我改变主意了，想退货”，再问“运费怎么算？”，第二次请求也需要前一条消息的上下文。在 Spring AI 2.1 中，接入 `spring-ai-session-advisor` 的 `SessionAdvisors`，就能在同一个会话中继续对话。下面的 `sessionService` 由应用配置。[Spring AI 会话与 ChatClient 集成](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("运费怎么算？")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

先用同一个会话 ID 发送两条消息，再开启新会话，只问“运费怎么算？”，然后比较结果。新会话中不应混入上一会话的内容。在实际应用中，服务器要验证会话归属。如果重启后还需要继续对话，应使用持久化存储，并在重启应用后再验证一次。

## 4. 在回复生成时通过流式输出显示文本

对于较长的客服回复，可以逐段接收并显示模型生成的文本。`ChatClient` 的 `stream().content()` 返回 `Flux<String>`。例如，Spring WebFlux 的端点可以通过服务器发送事件（SSE）传送数据，浏览器每收到一段就追加到回复中。[ChatClient 流式输出文档](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("请用三个步骤说明如何退货。")
        .stream()
        .content();
```

检查浏览器是否在整条回复结束前显示第一段文本。如果中途断开连接，界面上还有部分文字，确认回复不会被标记为 **已完成**。分别记录第一段文本出现的时间和整条回复结束的时间，就能观察流式输出带来的效果。

*已对照 Spring AI 2.1 的官方文档检查代码片段。验证范围未包含实际模型调用，也未包含连接 PostgreSQL、订单系统和浏览器的集成运行。*
