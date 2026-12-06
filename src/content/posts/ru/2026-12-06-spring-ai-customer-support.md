---
{
  "title": "Четыре способа использовать Spring AI в поддержке интернет-магазина — RAG, вызов инструментов, сессии и потоковые ответы",
  "description": "Используйте Spring AI, чтобы находить условия возврата, проверять заказы, сохранять контекст диалога и показывать ответ по мере генерации.",
  "language": "ru",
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
  "reviewScope": "Фрагменты кода сверены с официальной документацией Spring AI 2.1. Проверка не включала реальные вызовы модели или интеграционный запуск с PostgreSQL, системой заказов и браузером.",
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

Покупатель спрашивает: «Могу я вернуть товар, который получил вчера? А что с доставкой?» Чтобы ответить, нужно свериться с условиями возврата магазина и при необходимости найти конкретный заказ. Важно также понять, к какому заказу относится вопрос о доставке. Spring AI позволяет **найти правила с помощью RAG, проверить заказ вызовом инструмента, продолжить диалог в рамках сессии и показывать ответ по мере генерации.**

Примеры рассчитаны на **Java 21, Spring Boot 4.2 и Spring AI 2.1**. Фрагменты кода подключают эти возможности к `ChatClient` из вводного руководства. Предполагается, что в приложении уже настроены векторное хранилище, сервис поиска заказов и сервис сессий со своим хранилищем. [Введение в Spring AI — первый ответ модели через ChatClient](/ru/posts/2026-12-06-spring-ai-chatclient/) · [Анонс Spring AI 2.1](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG находит документы с условиями возврата, прежде чем модель ответит. Вызов инструмента позволяет получить данные заказа и передать их модели. Сессия загружает историю и сохраняет новый обмен сообщениями. Потоковая передача доставляет ответ по частям во время генерации.](/assets/img/architecture/spring-ai-customer-support-ru.svg)

На схеме показаны четыре независимых примера. Для вызова инструмента показан случай, когда модель запрашивает поиск заказа. Для потоковой передачи показана доставка фрагментов в браузер по SSE.

## 1. Отвечать на вопросы о возврате с помощью RAG

Чтобы ответить на вопрос «Если я передумал, кто оплатит обратную доставку?», нужны действующие условия возврата. Сохраните срок возврата, стоимость обратной доставки и условия обмена отдельными документами в векторном хранилище. Добавьте к каждому документу заголовок и ссылку на оригинал, чтобы в интерфейсе поддержки можно было показать источник.

Если вы используете PostgreSQL, подключите векторное хранилище через `spring-ai-starter-vector-store-pgvector`. Настройте pgvector в PostgreSQL и подготовьте `EmbeddingModel` для создания векторных представлений документов. Добавьте `spring-ai-vector-store-advisor` и передайте `VectorStore` с загруженными документами в `QuestionAnswerAdvisor`. Этот советник найдёт документы по вопросу и предоставит их модели для ответа. [Документация Spring AI по RAG](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [Настройка pgvector](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("Ответь по найденным условиям возврата. Если сведений недостаточно, скажи, что условия нужно уточнить.")
        .user("Если я передумал, кто оплатит обратную доставку?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

Сначала задайте вопрос, на который есть ответ в условиях возврата, и сверьте найденные документы и ответ с оригиналом. Затем задайте вопрос, который в документах не рассмотрен, например «Сколько стоит обратная доставка из другой страны?», и проверьте, не выдумывает ли модель сумму. Для отображения источников берите ссылки на документы из результатов поиска. Если пустой поиск должен всегда возвращать заданное сообщение, проверяйте результаты и обрабатывайте этот случай в приложении.

## 2. Проверять фактический статус заказа вызовом инструмента

Ответ на вопрос «Заказ `A-1234` уже отправлен?» хранится в системе заказов. Сделайте метод поиска доступным через `@Tool` в Spring AI. Модель с поддержкой вызова инструментов сможет запросить поиск, а `ChatClient` передаст ей результат. [Документация Spring AI по вызову инструментов](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "Проверить статус отправки по номеру заказа текущего покупателя")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("Нет заказа, доступного для проверки.");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("Ответь, отправлен ли заказ, опираясь на результат поиска.")
        .user("Заказ A-1234 уже отправлен?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` — сервис поиска заказов приложения. Сервер получает `customerId` из данных аутентификации, а сервис ищет заказ по идентификатору покупателя и номеру заказа. Проверьте заказ самого покупателя и заказ другого покупателя. Статус отправки должен возвращаться только для первого.

## 3. Сохранять контекст вопроса «А что с доставкой?» в сессии

Если покупатель сначала говорит «Я передумал и хочу вернуть товар», а затем спрашивает «А что с доставкой?», второму запросу нужен контекст первого. В Spring AI 2.1 `SessionAdvisors` из `spring-ai-session-advisor` позволяет продолжить разговор в той же сессии. В примере предполагается, что приложение настроило `sessionService`. [Сессии Spring AI с ChatClient](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("А что с доставкой?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

Отправьте оба сообщения с одним идентификатором сессии, а затем в новой сессии задайте только вопрос «А что с доставкой?» и сравните ответы. В новую сессию не должна попасть история предыдущей. В рабочем приложении сервер проверяет владельца сессии. Если диалог должен сохраниться после перезапуска, используйте постоянное хранилище и повторите проверку после перезапуска приложения.

## 4. Показывать ответ во время генерации

Длинный ответ службы поддержки можно принимать и показывать по частям. Метод `stream().content()` в `ChatClient` возвращает `Flux<String>`. Например, эндпоинт Spring WebFlux может передавать фрагменты через серверные события (SSE), а браузер будет добавлять каждый фрагмент к ответу по мере поступления. [Документация ChatClient по потоковой передаче](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("Объясни в трёх шагах, как вернуть товар.")
        .stream()
        .content();
```

Проверьте в браузере, появляется ли первый фрагмент до завершения ответа. Если прервать соединение и часть текста останется видимой, убедитесь, что интерфейс не отмечает ответ как **завершённый**. Отдельно запишите время появления первого текста и время окончания ответа, чтобы увидеть эффект потоковой передачи.

*Фрагменты кода сверены с официальной документацией Spring AI 2.1. Проверка не включала реальные вызовы модели или интеграционный запуск с PostgreSQL, системой заказов и браузером.*
