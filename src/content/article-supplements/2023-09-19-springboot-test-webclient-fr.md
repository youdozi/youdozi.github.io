---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## Tester son propre point d’accès avec WebTestClient

Les huit cas précédents utilisent MockWebServer pour vérifier comment WebClient traite les réponses du service amont. Ajoutez cette classe au même projet Gradle pour tester un point d’accès WebFlux que vous exposez. `bindToController` configure uniquement le contrôleur indiqué, sans serveur distinct ni port d’écoute. La réponse attendue pour `GET /greeting` est un HTTP 200 dont le corps vaut `hello`.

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

Vous pouvez exécuter chaque classe de test séparément.

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

Les huit tests du client et le test du point d’accès ont réussi avec le JDK 17 et Gradle 8.4 indiqués plus haut. En remplaçant le chemin du test du point d’accès par `/missing`, la vérification du statut échoue avec HTTP 404. En cas de 404, vérifiez la méthode HTTP, le chemin et le contrôleur associé. Si le statut vaut 200 et que seule la vérification du corps échoue, vérifiez la valeur renvoyée par le contrôleur et son encodage. Si un test du client échoue, commencez par lire la méthode, le chemin et l’en-tête `Accept` enregistrés, ainsi que le statut et le Content-Type de la réponse simulée.

L’exemple utilise les versions indiquées plus haut, dont le BOM Spring Boot 3.5.7. Pour un contrôleur Spring MVC isolé, utilisez `MockMvcWebTestClient.bindToController(...)`. Pour tester l’application en cours d’exécution avec ses filtres et sa configuration de sécurité, connectez-vous à celle-ci avec `bindToServer()`. [Modes de configuration dans la documentation Spring](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
