---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## Probar un endpoint propio con WebTestClient

Los ocho casos de arriba usan MockWebServer para comprobar cómo responde WebClient ante el servicio del que consume datos. Añade esta clase al mismo proyecto de Gradle para probar un endpoint propio de WebFlux. `bindToController` vincula únicamente el controlador indicado, sin un proceso de servidor aparte ni un puerto de escucha. El resultado esperado de `GET /greeting` es HTTP 200 con el cuerpo `hello`.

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

Puedes ejecutar cada clase de prueba por separado.

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

Las ocho pruebas del cliente y la prueba del endpoint pasaron con el JDK 17 y Gradle 8.4 indicados arriba. Si cambias la ruta del endpoint en la prueba a `/missing`, falla la comprobación del estado con HTTP 404. Ante un 404, revisa el método HTTP, la ruta y la vinculación del controlador. Si llega un 200 y solo falla la comprobación del cuerpo, revisa el valor que devuelve el controlador y su codificación. Si falla una prueba del cliente, empieza por el método, la ruta y la cabecera `Accept` registrados, además del estado y el Content-Type de la respuesta simulada.

El ejemplo usa las versiones indicadas arriba, incluido el BOM de Spring Boot 3.5.7. Para probar un controlador Spring MVC de forma aislada, usa `MockMvcWebTestClient.bindToController(...)`. Para probar la aplicación en ejecución con sus filtros y su configuración de seguridad, conéctate con `bindToServer()`. [Opciones de vinculación en la documentación de Spring](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
