---
title: "Spring WebClient Tests with MockWebServer and JUnit 5"
language: "en"
translationKey: "2023-09-19-springboot-test-webclient"
routeSlug: "2023-09-19-springboot-test-webclient"
kind: "post"
publishedAt: "2023-09-18T15:00:00.000Z"
categories:
  - "springboot"
tags:
  - "springboot"
  - "test"
  - "webclient"
updatedAt: "2026-12-15T02:52:00.000Z"
reviewedAt: "2026-12-13"
reviewStatus: "revised"
reviewScope: "Verified MockWebServer response contracts and standalone WebTestClient endpoint assertions."
reviewSources:
  - "https://docs.spring.io/spring-framework/reference/web/webflux-webclient/client-testing.html"
  - "https://docs.spring.io/spring-framework/reference/web/webflux-webclient/client-exchange.html"
  - "https://docs.spring.io/spring-framework/reference/testing/webtestclient.html"
description: "Test an outbound WebClient call with MockWebServer, then use WebTestClient to assert the status and response body of your own endpoint."
---
Use **WebClient with MockWebServer** to test code that calls an external API. Use **WebTestClient** to test an endpoint your server exposes. MockWebServer supplies the upstream response so you can check what your client sends and how it handles that response. WebTestClient sends a request to your server code and asserts the resulting status and body. You can run both examples in the same Gradle project. [Spring's WebClient testing guide](https://docs.spring.io/spring-framework/reference/web/webflux-webclient/client-testing.html) · [WebTestClient setup](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html) [Jump to the WebTestClient example](#webtestclient)

The MockWebServer example checks HTTP status, response Content-Type, body decoding, and completion or error. A `200 OK` response containing HTML can fail the client’s response contract. Sending `Accept: application/json` does not guarantee a JSON response.

The tests use a real WebClient over local HTTP rather than a mock of its fluent method chain. They cover the response contracts shown below; production timeout and retry policies require separate tests.

## Processing flow

![Validate the HTTP response workflow](/assets/diagrams/2023-09-19-springboot-test-webclient-en.svg)

The outbound client checks status before media type, releases rejected bodies and decodes supported JSON. StepVerifier checks completion or error as well as emitted values.

## Set up a standalone test project

The reproduction environment is JDK 17.0.8.1, Gradle 8.4, Spring Boot **3.5.7 BOM** and MockWebServer **4.12.0**. These pin the example's dependencies; they are not a recommendation of current production versions. This is a plain Java test project, so no running Spring Boot application is needed.

In a new directory, create `settings.gradle` containing `rootProject.name = 'webclient-example'`, and this complete `build.gradle`:

```groovy
plugins { id 'java' }
repositories { mavenCentral() }
dependencies {
    testImplementation platform('org.springframework.boot:spring-boot-dependencies:3.5.7')
    testImplementation 'org.springframework.boot:spring-boot-starter-webflux'
    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testImplementation 'io.projectreactor:reactor-test'
    testImplementation 'com.squareup.okhttp3:mockwebserver:4.12.0'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}
test { useJUnitPlatform() }
```

The BOM is explicit so that the Spring and Reactor dependencies have versions even without the Spring Boot Gradle plugin. For an application already managed by Boot, adapt the test dependencies to that application's selected BOM.

## Test eight response contracts

Save the class in the test source directory.

### `src/test/java/ExternalApiTest.java`

```java
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.TimeUnit;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;
import static org.junit.jupiter.api.Assertions.*;

class ExternalApiTest {
    private MockWebServer server;
    private WebClient client;
    record Payload(String message) {}

    @BeforeEach
    void start() throws IOException {
        server = new MockWebServer();
        server.start();
        client = WebClient.builder().baseUrl(server.url("/").toString()).build();
    }

    @AfterEach
    void stop() throws IOException {
        server.shutdown();
    }

    private Mono<Payload> fetch() {
        return client.get().uri("/employee/100")
            .accept(MediaType.APPLICATION_JSON)
            .exchangeToMono(response -> {
                if (response.statusCode().isError()) {
                    return response.createException().flatMap(Mono::error);
                }
                boolean json = response.headers().contentType()
                    .map(type -> "application".equals(type.getType())
                        && ("json".equals(type.getSubtype())
                            || type.getSubtype().endsWith("+json")))
                    .orElse(false);
                if (!json) {
                    return response.releaseBody().then(Mono.<Payload>error(
                        new IllegalStateException("Expected JSON response")));
                }
                return response.bodyToMono(Payload.class);
            });
    }

    @Test
    void rejectsHtmlEvenWhenStatusIs200() throws Exception {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setHeader("Content-Type", "text/html; charset=UTF-8")
            .setBody("<html><body>Unknown failure</body></html>"));
        StepVerifier.create(fetch())
            .expectErrorMatches(error -> error instanceof IllegalStateException
                && error.getMessage().equals("Expected JSON response"))
            .verify(Duration.ofSeconds(5));
        RecordedRequest request = server.takeRequest(1, TimeUnit.SECONDS);
        assertNotNull(request);
        assertEquals("GET", request.getMethod());
        assertEquals("/employee/100", request.getPath());
        assertEquals("application/json", request.getHeader("Accept"));
    }

    @Test
    void preservesHttp500Error() {
        server.enqueue(new MockResponse().setResponseCode(500)
            .setHeader("Content-Type", "text/html")
            .setBody("<html>Unknown failure</html>"));
        StepVerifier.create(fetch())
            .expectError(org.springframework.web.reactive.function.client.WebClientResponseException.InternalServerError.class)
            .verify(Duration.ofSeconds(5));
    }

    @Test
    void decodesJson() {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setHeader("Content-Type", "application/json")
            .setBody("{\"message\":\"ok\"}"));
        StepVerifier.create(fetch())
            .expectNextMatches(payload -> payload.message().equals("ok"))
            .expectComplete().verify(Duration.ofSeconds(5));
    }

    @Test
    void rejectsMissingContentType() {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setBody("{\"message\":\"ok\"}"));
        StepVerifier.create(fetch())
            .expectErrorMatches(error -> error instanceof IllegalStateException
                && error.getMessage().equals("Expected JSON response"))
            .verify(Duration.ofSeconds(5));
    }

    @Test
    void rejectsMalformedJson() {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setHeader("Content-Type", "application/json").setBody("{broken"));
        StepVerifier.create(fetch())
            .expectError(org.springframework.core.codec.DecodingException.class)
            .verify(Duration.ofSeconds(5));
    }

    @Test
    void decodesStructuredJsonSubtype() {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setHeader("Content-Type", "application/vnd.example+json")
            .setBody("{\"message\":\"ok\"}"));
        StepVerifier.create(fetch())
            .expectNextMatches(payload -> payload.message().equals("ok"))
            .expectComplete().verify(Duration.ofSeconds(5));
    }

    @Test
    void completesWithoutPayloadForEmptyJsonBody() {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setHeader("Content-Type", "application/json"));
        StepVerifier.create(fetch())
            .expectComplete().verify(Duration.ofSeconds(5));
    }

    @Test
    void rejectsNonApplicationJsonSubtype() {
        server.enqueue(new MockResponse().setResponseCode(200)
            .setHeader("Content-Type", "text/example+json")
            .setBody("{\"message\":\"ok\"}"));
        StepVerifier.create(fetch())
            .expectErrorMatches(error -> error instanceof IllegalStateException
                && error.getMessage().equals("Expected JSON response"))
            .verify(Duration.ofSeconds(5));
    }
}
```

Run with JDK 17 selected and Gradle 8.4 installed:

```sh
java -version
gradle --version
gradle --no-daemon test --tests ExternalApiTest
```

All eight tests should pass. Open `build/reports/tests/test/index.html` for the per-test result; the Gradle task output need not list each passing test.

| Response | Result required by this example |
| --- | --- |
| HTTP 200, JSON body | Decode the payload. |
| HTTP 200, HTML body | Reject the unexpected content type. |
| HTTP 500, HTML body | Preserve the HTTP error type. |
| HTTP 200, missing Content-Type | Reject the unspecified response format. |
| HTTP 200, malformed JSON | Report a decoding error. |
| HTTP 200, `application/vnd.example+json` | Decode the compatible JSON payload. |
| HTTP 200, empty JSON body | Complete without emitting a payload. |
| HTTP 200, `text/example+json` | Reject the non-application media type. |

The empty-body behavior is a deliberate contract in this sample. If your endpoint requires a payload, add `switchIfEmpty(Mono.error(...))` and change that test to expect the application error.

<span id="webtestclient"></span>

## Test your own endpoint with WebTestClient

Add this class to the same project. WebFlux's `bindToController` binds only the given controller, so the test needs no separate server process or listening port.

Both tests call `GET /greeting`. The controller declares `text/plain`. When the request accepts that type, Spring returns HTTP 200 and the test checks the response Content-Type and body. A request accepting only `application/json` gets HTTP 406 before the controller method runs. [Spring request mapping and producible media types](https://docs.spring.io/spring-framework/reference/web/webflux/controller/ann-requestmapping.html#webflux-ann-requestmapping-produces)

![GET /greeting returns 200 and hello when Accept allows text/plain, or 406 when Accept only allows JSON](/assets/img/springboot/webtestclient-accept-en.svg)

### `src/test/java/GreetingEndpointTest.java`

```java
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

class GreetingEndpointTest {
    @RestController
    static class GreetingController {
        @GetMapping(value = "/greeting", produces = MediaType.TEXT_PLAIN_VALUE)
        String greeting() {
            return "hello";
        }
    }

    private final WebTestClient client =
            WebTestClient.bindToController(new GreetingController()).build();

    @Test
    void servesPlainTextWhenAccepted() {
        client.get().uri("/greeting").accept(MediaType.TEXT_PLAIN)
            .exchange()
            .expectStatus().isOk()
            .expectHeader().contentTypeCompatibleWith(MediaType.TEXT_PLAIN)
            .expectBody(String.class).isEqualTo("hello");
    }

    @Test
    void rejectsUnsupportedResponseType() {
        client.get().uri("/greeting").accept(MediaType.APPLICATION_JSON)
            .exchange()
            .expectStatus().isEqualTo(406);
    }
}
```

Run either test class on its own.

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

The eight upstream response tests and both endpoint tests passed on JDK 17 and Gradle 8.4. If you see 406, compare the request’s `Accept` header with the mapping’s `produces` type. Changing the plain-text test's request path to `/missing` fails the status assertion with HTTP 404. For a 404, check the request method, path, and controller binding. If the status is 200 and only the body assertion fails, check the controller's return value and encoding. For a MockWebServer failure, start with the recorded method, path, and `Accept` header and the stubbed response's status and Content-Type.

To exercise the running application with its filters and security configuration, connect to it with `bindToServer()`. For a standalone Spring MVC controller, use `MockMvcWebTestClient.bindToController(...)`. [Spring's binding options](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)

<span id="why-status-and-decoding-are-checked-separately"></span>

## Why can HTTP 200 still fail response validation?

`fetch()` handles error statuses before inspecting the successful-response format. `createException()` preserves an HTTP 500 as `WebClientResponseException.InternalServerError`. A connection failure usually follows the `WebClientRequestException` path instead; it is not an HTTP response from the server.

For a non-error status, the code accepts `application/json` and `application/*+json` media types, then lets the decoder validate the body. An incorrect Content-Type and malformed JSON therefore produce different errors. This is a sample contract, not a complete policy for redirects or every successful status.

When rejecting a successful response, it releases the body before reporting the application error. With `exchangeToMono`, consume or handle the body within the callback; [Spring's exchange documentation](https://docs.spring.io/spring-framework/reference/web/webflux-webclient/client-exchange.html) explains that an unconsumed body is released after completion.

`setBody(html)` sends HTML directly. Serializing that string as JSON first would change the response being tested. The recorded-request assertions also check the method, path and `Accept` header actually sent.

`verify(Duration.ofSeconds(5))` bounds each test's wait. It does not configure the production client's connection or response timeouts. Add transport timeout and retry tests according to your API contract; they are not covered by these eight cases.

All eight tests passed in the reproduction environment above. In this repository, `python3 scripts/check_webclient_example.py` repeats that check. For a project crossing the Jakarta boundary, establish the [Spring Boot migration baseline](/en/posts/2023-09-08-springboot3-migration/) before changing client behavior.

These client tests use a local mock server; they do not check static files in a deployed application. If the application packages Vue apps, the [Gradle frontend packaging example](/en/posts/2021-07-23-multiple-gradle-build/) checks the executable JAR and its HTML/JavaScript responses. The two examples pin different environments and should not be combined without aligning their dependencies.

See the [MockWebServer 4.12.0 artifact on Maven Central](https://central.sonatype.com/artifact/com.squareup.okhttp3/mockwebserver/4.12.0) for the dependency coordinates.

For time limits and retry counts, continue with [WebClient timeout and bounded retry tests](/en/posts/2026-10-30-webclient-timeout-retry/). That example retries only GET responses with status 503 and separates per-attempt limits from the total retry budget.
