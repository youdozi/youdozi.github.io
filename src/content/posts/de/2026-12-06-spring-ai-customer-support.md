---
{
  "title": "Vier Einsatzmöglichkeiten für Spring AI im Onlineshop-Support — RAG, Tool-Aufrufe, Sitzungen und Streaming",
  "description": "Mit Spring AI Rückgaberichtlinien abrufen, Bestellungen nachschlagen, Gesprächskontext behalten und Antworten im Support-Chat streamen.",
  "language": "de",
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
  "reviewScope": "Die Codeausschnitte wurden mit der offiziellen Dokumentation zu Spring AI 2.1 abgeglichen. Die Prüfung umfasste weder echte Modellaufrufe noch einen Integrationstest mit PostgreSQL, dem Bestellsystem und einem Browser.",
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

Ein Kunde fragt: „Kann ich den Artikel zurückgeben, den ich gestern erhalten habe? Was ist mit den Versandkosten?“ Für die Antwort braucht man die Rückgaberichtlinie des Shops und gegebenenfalls die Daten der konkreten Bestellung. Auch bei der Nachfrage nach den Versandkosten muss klar sein, welche Bestellung gemeint ist. Mit Spring AI lassen sich **Richtlinien per RAG finden, Bestellungen per Tool-Aufruf nachschlagen, Gespräche über Sitzungen fortsetzen und Antworten beim Generieren per Streaming anzeigen.**

Die Beispiele verwenden **Java 21, Spring Boot 4.2 und Spring AI 2.1**. Die Codeausschnitte binden die einzelnen Funktionen an den `ChatClient` aus der Einführung an. Sie setzen voraus, dass die Anwendung den Vektorspeicher, den Dienst für die Bestellabfrage und den Sitzungsdienst samt Speicher separat eingerichtet hat. [Einstieg in Spring AI — Die erste Modellantwort mit ChatClient abrufen](/de/posts/2026-12-06-spring-ai-chatclient/) · [Veröffentlichung von Spring AI 2.1](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAG ruft relevante Richtlinien ab, bevor das Modell antwortet. Tool-Aufrufe schlagen eine Bestellung nach und geben das Ergebnis an das Modell weiter. Sitzungen laden den Gesprächsverlauf und speichern den neuen Gesprächsschritt. Streaming liefert die Antwort während der Generierung in Teilstücken.](/assets/img/architecture/spring-ai-customer-support-de.svg)

Die Grafik fasst die vier unabhängigen Beispiele zusammen. Der Tool-Pfad zeigt den Fall, in dem das Modell eine Abfrage anfordert. Der Streaming-Pfad zeigt die Übertragung per SSE an den Browser.

## 1. Fragen zur Rückgabe mit RAG beantworten

Für die Frage „Wer trägt die Rücksendekosten, wenn ich es mir anders überlegt habe?“ braucht man die aktuell geltende Richtlinie. Lege Rückgabefrist, Rücksendekosten und Umtauschbedingungen als separate Dokumente im Vektorspeicher ab. Speichere jeweils den Titel und den Link zum Original, damit die Support-Oberfläche die Quelle anzeigen kann.

Für PostgreSQL lässt sich der Vektorspeicher über `spring-ai-starter-vector-store-pgvector` anbinden. Richte pgvector in PostgreSQL ein und stelle ein `EmbeddingModel` bereit, das die Dokument-Embeddings erzeugt. Füge `spring-ai-vector-store-advisor` hinzu und übergib den befüllten `VectorStore` an den `QuestionAnswerAdvisor`. Dieser Advisor sucht passende Dokumente zur Frage und stellt sie dem Modell als Kontext für die Antwort bereit. [Spring-AI-Dokumentation zu RAG](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [pgvector einrichten](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("Antworte anhand der gefundenen Richtlinien. Sage bei unzureichenden Belegen, dass die Richtlinie geprüft werden muss.")
        .user("Wer trägt die Rücksendekosten, wenn ich es mir anders überlegt habe?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

Beginne mit einer Frage, die die Richtlinie abdeckt, und gleiche die gefundenen Dokumente und die Antwort mit dem Original ab. Stelle dann eine Frage, die die Dokumente offenlassen, etwa „Was kostet eine Rücksendung aus dem Ausland?“, und prüfe, ob das Modell einen Betrag erfindet. Verwende für die Quellenanzeige die Dokumentlinks aus den Suchergebnissen. Wenn bei einer leeren Trefferliste immer ein fester Hinweis erscheinen soll, prüfe die Ergebnisse in der Anwendung und behandle diesen Fall dort.

## 2. Den tatsächlichen Bestellstatus per Tool-Aufruf abfragen

Die Antwort auf „Wurde die Bestellung `A-1234` schon verschickt?“ liegt im Bestellsystem. Gib die Abfragemethode über `@Tool` von Spring AI frei. So kann ein Modell, das Tool-Aufrufe unterstützt, die Abfrage anfordern und `ChatClient` kann das Ergebnis an das Modell weitergeben. [Spring-AI-Dokumentation zu Tool-Aufrufen](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "Versandstatus für die Bestellnummer des aktuellen Kunden abfragen")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("Keine abfragbare Bestellung gefunden.");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("Stütze deine Antwort zum Versand auf das Ergebnis der Bestellabfrage.")
        .user("Wurde die Bestellung A-1234 schon verschickt?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` ist der Dienst für die Bestellabfrage in der Anwendung. Der Server ermittelt die `customerId` aus der authentifizierten Identität. Der Dienst sucht anhand der Kunden-ID und der Bestellnummer. Probiere eine eigene Bestellung und eine Bestellung eines anderen Kunden aus. Nur die eigene Bestellung sollte einen Versandstatus liefern.

## 3. Mit Sitzungen den Kontext für „Was ist mit den Versandkosten?“ erhalten

Wenn ein Kunde erst sagt „Ich möchte den Artikel zurückgeben, weil ich es mir anders überlegt habe“ und danach „Was ist mit den Versandkosten?“ fragt, braucht die zweite Anfrage den Kontext der ersten Nachricht. In Spring AI 2.1 lässt sich der Dialog mit `SessionAdvisors` aus `spring-ai-session-advisor` in derselben Sitzung fortsetzen. Der Code setzt voraus, dass die Anwendung `sessionService` konfiguriert hat. [Spring-AI-Sitzungen mit ChatClient](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("Was ist mit den Versandkosten?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

Sende beide Nachrichten mit derselben Sitzungs-ID. Stelle dann in einer neuen Sitzung nur die Frage „Was ist mit den Versandkosten?“ und vergleiche die Ergebnisse. In der neuen Sitzung darf kein Verlauf aus der vorherigen auftauchen. Im laufenden Dienst prüft der Server, wem die Sitzung gehört. Soll das Gespräch einen Neustart überstehen, verwende einen persistenten Speicher und wiederhole die Prüfung nach einem Neustart der Anwendung.

## 4. Antworten schon beim Generieren anzeigen

Bei längeren Support-Antworten kannst du den generierten Text in Teilstücken empfangen und anzeigen. `stream().content()` auf `ChatClient` liefert ein `Flux<String>`. Ein Spring-WebFlux-Endpunkt kann die Teilstücke zum Beispiel als Server-Sent Events (SSE) senden. Der Browser hängt jedes Teilstück bei Ankunft an die Antwort an. [ChatClient-Dokumentation zu Streaming](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("Erkläre in drei Schritten, wie man einen Artikel zurückgibt.")
        .stream()
        .content();
```

Prüfe im Browser, ob das erste Teilstück erscheint, bevor die gesamte Antwort fertig ist. Unterbrich die Verbindung während der Übertragung. Wenn ein Teil des Textes sichtbar bleibt, darf die Oberfläche die Antwort nicht als **abgeschlossen** markieren. Erfasse den Zeitpunkt der ersten Anzeige und den Zeitpunkt der vollständigen Antwort getrennt, um den Effekt des Streamings zu sehen.

*Die Codeausschnitte wurden mit der offiziellen Dokumentation zu Spring AI 2.1 abgeglichen. Die Prüfung umfasste weder echte Modellaufrufe noch einen Integrationstest mit PostgreSQL, dem Bestellsystem und einem Browser.*
