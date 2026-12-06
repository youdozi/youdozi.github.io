---
{
  "title": "Einstieg in Spring AI — Die erste Modellantwort mit ChatClient abrufen",
  "description": "Mit Spring AI ChatClient aus einer Spring-Boot-Konsolenanwendung eine Frage an ein Modell senden und die Antwort im Terminal ausgeben.",
  "language": "de",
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
  "reviewScope": "Die offizielle Dokumentation wurde geprüft. Das Beispiel wurde mit Java 21.0.1, Maven 3.9.5 und einem lokalen OpenAI-kompatiblen Mock-Server verifiziert.",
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

Beim Start einer Spring-Boot-Anwendung senden wir einmal eine Frage an ein Modell und geben die Antwort im Terminal aus. Mit dem `ChatClient` von Spring AI kannst du Nachrichten in Java zusammenstellen und den gewünschten Text aus der Antwort lesen. Die Übung beginnt mit einer Konsolenanwendung, die ohne Webserver oder Datenbank läuft. [Spring-AI-Dokumentation zu ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Die Versionen von Spring Boot und Spring AI aufeinander abstimmen

Das Beispiel verwendet **Java 21, Spring Boot 4.2.0, Spring AI 2.1.0 und Maven**. Spring AI 2.1 basiert auf Spring Boot 4.2. Die `spring-ai-bom` verwaltet die Versionen der Spring-AI-Bibliotheken, sodass der OpenAI-Starter keine eigene Versionsangabe benötigt. [Veröffentlichung von Spring AI 2.1.0](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [Dokumentation zum OpenAI-Starter](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

Erstelle eine `pom.xml` in einem leeren Verzeichnis.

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

## 2. Modell und API-Schlüssel konfigurieren

Erstelle `src/main/resources/application.properties`. In der Konfigurationsdatei steht nur der Name der Umgebungsvariablen. Den eigentlichen Schlüssel übergibst du aus dem Terminal, in dem du die Anwendung startest. Das Beispiel verwendet `gpt-5-mini`, das Chat Completions unterstützt. [OpenAI-Konfiguration in Spring AI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [Dokumentation zu GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

Für einen echten Aufruf brauchst du einen OpenAI-API-Schlüssel und ein API-Projekt mit Zugriff auf das Modell. Je nach API-Nutzung können Kosten anfallen. [Schnelleinstieg in die OpenAI-API](https://developers.openai.com/api/docs/quickstart)

## 3. Mit `ChatClient` eine Frage senden

Erstelle `src/main/java/example/SpringAiHelloApplication.java`. Injiziere den von Spring Boot automatisch konfigurierten `ChatClient.Builder` und rufe das Modell beim Start einmal über einen `CommandLineRunner` auf. [Spring-AI-Dokumentation zu ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![Beim Start sendet die Anwendung eine Chat-Completions-Anfrage mit einer System- und einer Benutzernachricht. Bei Erfolg gibt sie den Antworttext im Terminal aus.](/assets/img/architecture/spring-ai-chatclient-de.svg)

Das Diagramm zeigt den Ablauf bei einer erfolgreichen Anfrage. Die Tabelle am Ende behandelt Start- und API-Fehler.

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
                    .system("Antworte auf Deutsch in genau einem Satz.")
                    .user("Erkläre, was die Autokonfiguration von Spring Boot ist.")
                    .call()
                    .content();

            System.out.println("Modellantwort: " + answer);
        };
    }
}
```

Mit `system()` gibst du Anweisungen wie das Antwortformat vor. In `user()` steht die eigentliche Frage. `call().content()` ruft das Modell synchron auf und gibt den Antworttext als Zeichenkette zurück. Der OpenAI-Starter in diesem Beispiel wandelt die Nachrichten in eine Chat-Completions-Anfrage um. [ChatClient-Aufrufmethoden](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [Konfiguration für OpenAI Chat](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. Die Anwendung starten und das Ergebnis prüfen

Baue die Anwendung im Verzeichnis mit der `pom.xml`. Die folgenden Befehle gelten für Bash oder Zsh. Bei der Eingabe mit `read -rs` bleibt der Schlüssel auf dem Bildschirm verborgen.

```bash
mvn -B package

printf 'OpenAI-API-Schlüssel eingeben: '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

Bei einem erfolgreichen Aufruf erscheint die Antwort nach `Modellantwort:`. Der Wortlaut kann sich von Aufruf zu Aufruf ändern.

```text
Modellantwort: Die Autokonfiguration von Spring Boot richtet die von der Anwendung benötigten Beans anhand der Bibliotheken im Klassenpfad und der Einstellungen automatisch ein.
```

| Symptom | Was prüfen? |
| --- | --- |
| Beim Start meldet die Anwendung, dass `OPENAI_API_KEY` fehlt | Prüfe, ob du denselben Startbefehl in dem Terminal ausgeführt hast, in dem du den Schlüssel eingegeben hast. |
| Die API gibt `401` zurück | Prüfe, ob der Schlüssel gültig ist und für dein API-Projekt ausgestellt wurde. |
| Die API gibt `429` zurück | Prüfe in der Fehlermeldung der Antwort, ob du ein Anfragelimit oder das API-Nutzungskontingent erreicht hast. |

[Fehlercodes der OpenAI-API](https://developers.openai.com/api/docs/guides/error-codes)

**Prüfumfang.** Das Beispiel wurde mit Java 21.0.1 und Maven 3.9.5 gebaut und gegen einen lokalen OpenAI-kompatiblen Mock-Server ausgeführt. Die Anwendung übermittelte den Modellnamen und die Nachrichten `system` und `user` an `/v1/chat/completions`, gab die simulierte Antwort im Terminal aus und beendete sich regulär. Der obige Satz veranschaulicht das Ausgabeformat. Die echte OpenAI-API wurde nicht aufgerufen.
