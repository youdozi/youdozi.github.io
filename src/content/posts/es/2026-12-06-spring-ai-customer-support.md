---
{
  "title": "Cuatro formas de usar Spring AI en la atención al cliente de una tienda en línea — RAG, llamadas a herramientas, sesiones y streaming",
  "description": "Usa Spring AI para consultar políticas de devolución, buscar pedidos, mantener el contexto de la conversación y mostrar respuestas en streaming.",
  "language": "es",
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
  "reviewScope": "Se cotejaron los fragmentos con la documentación oficial de Spring AI 2.1. La verificación no incluyó llamadas reales al modelo ni una ejecución integrada con PostgreSQL, el sistema de pedidos y un navegador.",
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

Un cliente pregunta «¿Puedo devolver el producto que recibí ayer? ¿Y los gastos de envío?». Para responder, hay que consultar la política de devoluciones de la tienda y, cuando haga falta, buscar el pedido en el sistema. También hay que saber a qué pedido se refiere la pregunta sobre los gastos de envío. Con Spring AI puedes **encontrar la política mediante RAG, consultar pedidos con llamadas a herramientas, retomar la conversación con sesiones y mostrar la respuesta a medida que se genera mediante streaming.**

Los ejemplos usan **Java 21, Spring Boot 4.2 y Spring AI 2.1**. Estos fragmentos conectan cada función al `ChatClient` de la guía introductoria. Suponen que la aplicación ya tiene configurados por separado el almacén vectorial, el servicio de consulta de pedidos y el servicio de sesiones con su almacén. [Primeros pasos con Spring AI — Obtén tu primera respuesta de un modelo con ChatClient](/es/posts/2026-12-06-spring-ai-chatclient/) · [Anuncio de Spring AI 2.1](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG recupera documentos de la política antes de que responda el modelo. Las llamadas a herramientas consultan el pedido y devuelven el resultado al modelo. Las sesiones cargan el historial y guardan el nuevo turno. El streaming entrega la respuesta por fragmentos a medida que se genera.](/assets/img/architecture/spring-ai-customer-support-es.svg)

El diagrama resume cuatro ejemplos independientes. La llamada a la herramienta parte de una solicitud de consulta del modelo. El ejemplo de streaming muestra el envío de fragmentos al navegador mediante SSE.

## 1. Responder sobre la política de devoluciones con RAG

Para contestar «Si he cambiado de opinión, ¿quién paga el envío de la devolución?», necesitas la política vigente. Guarda el plazo de devolución, los gastos de envío de la devolución y las condiciones de cambio como documentos separados en un almacén vectorial. Guarda el título y el enlace al original con cada documento para que la interfaz de asistencia pueda mostrar la fuente.

Con PostgreSQL, puedes conectar el almacén vectorial mediante `spring-ai-starter-vector-store-pgvector`. Configura pgvector en PostgreSQL y prepara un `EmbeddingModel` que genere los vectores de los documentos. Añade `spring-ai-vector-store-advisor` y pasa el `VectorStore` con los documentos cargados a `QuestionAnswerAdvisor`. Este asesor recupera los documentos pertinentes para que el modelo los use al responder. [Documentación de RAG en Spring AI](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [Configuración de pgvector](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("Responde con base en las políticas recuperadas. Si faltan datos, indica que es necesario verificar la política.")
        .user("Si he cambiado de opinión, ¿quién paga el envío de la devolución?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

Empieza con una pregunta cuya respuesta figure en la política y coteja los documentos recuperados y la respuesta con el original. Haz después una pregunta que los documentos no cubran, como «¿Cuánto cuesta el envío de una devolución internacional?», y comprueba si el modelo inventa un importe. Para mostrar las fuentes en pantalla, usa los enlaces de los documentos recuperados. Si una búsqueda sin resultados debe devolver siempre un aviso fijo, comprueba el resultado en la aplicación y gestiona allí ese caso.

## 2. Consultar el estado real de un pedido mediante una llamada a una herramienta

La respuesta a «¿Ya se ha enviado el pedido `A-1234`?» está en el sistema de pedidos. Expón el método de consulta con `@Tool` de Spring AI. Un modelo compatible con llamadas a herramientas podrá solicitar la consulta y `ChatClient` podrá enviarle el resultado. [Documentación de llamadas a herramientas en Spring AI](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "Consulta el estado de envío por número de pedido del cliente actual")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("No hay ningún pedido disponible para consultar.");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("Basa tu respuesta sobre el envío en el resultado de la consulta del pedido.")
        .user("¿Ya se ha enviado el pedido A-1234?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` es el servicio de consulta de pedidos de la aplicación. El servidor obtiene `customerId` de la identidad autenticada y el servicio busca el pedido por el ID del cliente y el número de pedido. Prueba con un pedido del cliente autenticado y con uno de otro cliente. Solo el primero debe devolver un estado de envío.

## 3. Conservar el contexto de «¿Y los gastos de envío?» con sesiones

Si el cliente empieza diciendo «He cambiado de opinión y quiero devolver el producto» y luego pregunta «¿Y los gastos de envío?», la segunda solicitud necesita el contexto de la primera. En Spring AI 2.1 puedes continuar la conversación en la misma sesión con `SessionAdvisors` de `spring-ai-session-advisor`. El fragmento presupone que la aplicación ha configurado `sessionService`. [Sesiones de Spring AI con ChatClient](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("¿Y los gastos de envío?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

Envía los dos mensajes con el mismo ID de sesión. Después, en una sesión nueva, envía solo «¿Y los gastos de envío?» y compara los resultados. La sesión nueva no debe incorporar el historial de la anterior. En un servicio real, el servidor comprueba a quién pertenece la sesión. Si la conversación debe sobrevivir a un reinicio, usa almacenamiento persistente y repite la comprobación después de reiniciar la aplicación.

## 4. Mostrar la respuesta mientras se genera

Cuando la respuesta de asistencia es larga, puedes mostrar el texto del modelo conforme llegan los fragmentos. `stream().content()` de `ChatClient` devuelve un `Flux<String>`. Por ejemplo, un endpoint de Spring WebFlux puede enviar los fragmentos como eventos enviados por el servidor (SSE) y el navegador puede añadirlos a la respuesta conforme llegan. [Documentación de streaming de ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("Explica en tres pasos cómo devolver un producto.")
        .stream()
        .content();
```

Comprueba en el navegador que el primer fragmento aparece antes de que termine la respuesta. Si cortas la conexión a mitad y queda parte del texto visible, comprueba que la interfaz no marca la respuesta como **completa**. Registra por separado cuándo aparece el primer texto y cuándo finaliza la respuesta para observar el efecto del streaming.

*Se cotejaron los fragmentos con la documentación oficial de Spring AI 2.1. La verificación no incluyó llamadas reales al modelo ni una ejecución integrada con PostgreSQL, el sistema de pedidos y un navegador.*
