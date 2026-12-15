---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

<span id="webtestclient"></span>

## WebTestClient で自分のエンドポイントをテストする

ここまでの 8 件は、MockWebServer を使って外部サービスの応答に対する WebClient の動作を確認するテストです。自分で公開する WebFlux エンドポイントをテストするには、同じ Gradle プロジェクトに次のクラスを追加します。`bindToController` が設定するのは指定したコントローラーだけなので、別のサーバープロセスや待ち受けポートは不要です。`GET /greeting` に対する期待結果は、HTTP 200 と本文の `hello` です。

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

各テストクラスは個別に実行できます。

```sh
gradle --no-daemon test --tests ExternalApiTest
gradle --no-daemon test --tests GreetingEndpointTest
```

上記の JDK 17 と Gradle 8.4 で、クライアント側の 8 件とエンドポイント側の 1 件が成功しました。エンドポイントのテストでリクエスト先を `/missing` に変えると HTTP 404 が返り、ステータスの検証が失敗します。404 なら HTTP メソッド、パス、コントローラーのバインドを確認します。200 で本文の検証だけが失敗する場合は、コントローラーの戻り値とエンコーディングを確認してください。クライアント側のテストが失敗した場合は、記録されたメソッド、パス、`Accept` ヘッダーと、模擬応答のステータスおよび Content-Type から確認します。

この例では、前述の Spring Boot 3.5.7 BOM などでバージョンを固定しています。Spring MVC のコントローラーを単体で試すには `MockMvcWebTestClient.bindToController(...)` を使います。フィルターやセキュリティ設定も含めて動作中のアプリを確認する場合は、`bindToServer()` で接続します。 [Spring 公式文書のバインド方法](https://docs.spring.io/spring-framework/reference/testing/webtestclient.html)
