---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## Den eigenen Endpunkt mit WebTestClient testen

Die acht Fälle oben prüfen mit MockWebServer, wie WebClient auf Antworten eines vorgelagerten Dienstes reagiert. Ergänzen Sie im selben Gradle-Projekt die folgende Klasse, um einen eigenen WebFlux-Endpunkt zu prüfen. `bindToController` bindet nur den angegebenen Controller und benötigt weder einen separaten Serverprozess noch einen offenen Port. Erwartet wird für `GET /greeting` der Status HTTP 200 mit dem Body `hello`.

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

Die beiden Testklassen lassen sich einzeln ausführen.

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

Mit dem oben angegebenen JDK 17 und Gradle 8.4 liefen alle acht Client-Tests und der Endpunkttest erfolgreich. Wird der Pfad im Endpunkttest auf `/missing` geändert, scheitert die Statusprüfung mit HTTP 404. Prüfen Sie bei 404 die HTTP-Methode, den Pfad und die Controller-Bindung. Kommt HTTP 200 zurück und scheitert nur die Prüfung des Bodys, prüfen Sie den Rückgabewert und die Kodierung. Beginnen Sie bei einem Fehler im Client-Test mit der aufgezeichneten Methode, dem Pfad und dem Header `Accept` sowie mit Status und Content-Type der hinterlegten Antwort.

Das Beispiel verwendet die oben genannten Versionen mit dem Spring-Boot-3.5.7-BOM. Für einen eigenständigen Spring-MVC-Controller verwenden Sie `MockMvcWebTestClient.bindToController(...)`. Um die laufende Anwendung einschließlich ihrer Filter und Sicherheitskonfiguration zu testen, verbinden Sie sich per `bindToServer()` mit ihr. [Bindungsoptionen in der Spring-Dokumentation](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
