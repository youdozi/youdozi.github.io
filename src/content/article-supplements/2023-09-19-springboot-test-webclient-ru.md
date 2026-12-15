---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## Проверьте собственный эндпоинт с помощью WebTestClient

В предыдущих восьми тестах MockWebServer подставляет ответы внешнего сервиса, чтобы проверить поведение WebClient. Добавьте следующий класс в тот же проект Gradle, чтобы проверить эндпоинт своего приложения WebFlux. `bindToController` подключает только указанный контроллер. Отдельный процесс сервера и открытый порт не нужны. Ожидаемый ответ на `GET /greeting` — HTTP 200 с телом `hello`.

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

Каждый класс тестов можно запустить отдельно.

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

На указанных выше JDK 17 и Gradle 8.4 прошли все восемь клиентских тестов и тест эндпоинта. Если в тесте эндпоинта заменить путь на `/missing`, проверка статуса завершится ошибкой с HTTP 404. При 404 проверьте HTTP-метод, путь и привязку контроллера. Если пришёл статус 200 и не прошла только проверка тела, проверьте возвращаемое значение и его кодировку. Если не прошёл клиентский тест, сначала проверьте записанные метод, путь и заголовок `Accept`, а также статус и Content-Type подставленного ответа.

В примере используются указанные выше версии, включая BOM Spring Boot 3.5.7. Для отдельного контроллера Spring MVC используйте `MockMvcWebTestClient.bindToController(...)`. К запущенному приложению с его фильтрами и настройками безопасности подключайтесь через `bindToServer()`. [Варианты подключения в документации Spring](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
