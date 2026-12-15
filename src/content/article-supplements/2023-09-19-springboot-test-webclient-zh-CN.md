---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## 用 WebTestClient 测试自己的端点

前面的八项测试通过 MockWebServer 提供上游响应，检查 WebClient 如何处理这些响应。在同一个 Gradle 项目中添加下面的类，就可以测试自己提供的 WebFlux 端点。`bindToController` 只绑定指定的控制器，无需单独启动服务器进程或监听端口。`GET /greeting` 的预期响应是 HTTP 200，正文为 `hello`。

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

两个测试类可以分别运行。

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

上面指定的 JDK 17 和 Gradle 8.4 环境通过了八项客户端测试和一项端点测试。把端点测试中的请求路径改为 `/missing`，响应会变成 HTTP 404，状态断言随之失败。遇到 404 时，检查 HTTP 方法、路径和控制器绑定。如果状态为 200、只有正文断言失败，则检查控制器的返回值和编码。如果客户端测试失败，先查看记录的请求方法、路径和 `Accept` 请求头，再查看模拟响应的状态和 Content-Type。

示例使用上文固定的依赖版本，包括 Spring Boot 3.5.7 BOM。单独测试 Spring MVC 控制器时，使用 `MockMvcWebTestClient.bindToController(...)`。如果要连同过滤器和安全配置一起验证正在运行的应用，用 `bindToServer()` 连接该应用。 [Spring 文档中的绑定方式](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
