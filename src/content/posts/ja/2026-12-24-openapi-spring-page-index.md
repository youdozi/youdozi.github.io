---
{
  "language": "ja",
  "translationKey": "2026-12-24-openapi-spring-page-index",
  "routeSlug": "2026-12-24-openapi-spring-page-index",
  "title": "page を送っていないのに 2 ページ目が返る：仕様は 1 から、Spring は 0 から",
  "description": "OpenAPI Generator が仕様の page の既定値 1 を Spring の @PageableDefault に写すと、2 ページ目が返ります。7.26.0 と 7.28.0 の生成コードと HTTP レスポンスを比較し、直し方と回帰テストを紹介します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "openapi",
    "openapi-generator",
    "spring-boot",
    "spring-data",
    "java"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T07:03:19+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）、Java 21.0.1、Gradle 8.14 で、OpenAPI Generator 7.26.0 と 7.28.0 の spring ジェネレーターが生成したコードを Spring Boot 4.2.1 で実行しました。一部の組み合わせは Spring Boot 3.5.16 でも実行しました。7.22.0、7.24.0、7.25.0、7.27.0 は生成結果だけを確認しました。kotlin-spring、WebFlux、Feign は試していません。",
  "reviewSources": [
    "https://github.com/OpenAPITools/openapi-generator/issues/25160",
    "https://github.com/OpenAPITools/openapi-generator/pull/25171",
    "https://github.com/OpenAPITools/openapi-generator/pull/25197",
    "https://github.com/OpenAPITools/openapi-generator/releases/tag/v7.28.0",
    "https://github.com/OpenAPITools/openapi-generator/blob/v7.28.0/modules/openapi-generator/src/main/java/org/openapitools/codegen/languages/SpringPageableScanUtils.java#L875-L888",
    "https://github.com/OpenAPITools/openapi-generator/blob/v7.28.0/docs/generators/spring.md",
    "https://github.com/spring-projects/spring-data-commons/blob/4.2.1/src/main/java/org/springframework/data/web/PageableHandlerMethodArgumentResolverSupport.java"
  ]
}
---

OpenAPI の仕様で `page` の既定値を 1 にしているのに、`page` なしのリクエストで 2 ページ目が返ることがあります。OpenAPI Generator の Spring サーバー用ジェネレーターが、この 1 をそのまま `@PageableDefault(page = 1)` に写すためです。**このアノテーションの `page` は常に 0 から数えるので、1 は 2 ページ目を指します。**

API が 1 から数えるなら、次の 3 つをすべて行うことを勧めます。

- 仕様に `default: 1` と合わせて **`minimum: 1`** を書く。
- ジェネレーターを **7.27.0 以降**に上げる。
- Spring で `spring.data.web.pageable.one-indexed-parameters=true` を有効にする。

仕様に `minimum` がなければ、7.28.0 に上げても生成結果は変わりませんでした。逆に最初の 2 つだけだと、今度は `?page=1` で 2 ページ目が返ります。

この記事の対象は、`spring` ジェネレーターが `page` と `size` を `Pageable` に置き換える場合だけです。仕様に `x-spring-paginated: true` があるか、`autoXSpringPaginated` オプションがそのオペレーションを自動検出したときが該当します。7.26.0 と 7.28.0 では、このオプションが `page-size` なら `page` と `size` だけで検出されましたが、`true` では `sort` も必要でした。該当しなければ `Integer page` パラメーターがそのまま生成され、この問題は起きません。

特に断りのない結果は、2026 年 12 月 24 日に macOS 27.2.1（Apple M2）、Java 21.0.1、Gradle 8.14、Spring Boot 4.2.1 で実際に実行して得たものです。

## 原因：ページ番号を決める場所が 2 つある

リクエストに `page` があるかどうかで、最初のページを決める場所が変わります。

![GET /items のリクエストに page がなければ、生成された @PageableDefault の page がそのままインデックスになる。1 なら 2 ページ目、0 なら 1 ページ目。?page=1 があれば one-indexed-parameters の設定に従って解釈される。オンなら 1 を引いて 1 ページ目、オフならインデックス 1 の 2 ページ目になる。](/assets/img/architecture/2026-12-24-openapi-spring-page-index-ja.svg)

- **`page` がない場合**は、`@PageableDefault` の値をそのまま使います。`one-indexed-parameters` を有効にしても、この値から 1 は引かれません。
- **`page` がある場合**は、Spring がリクエストの値を解釈します。既定では 0 から数え、`one-indexed-parameters` を有効にすると 1 を引きます。

図の左側を決めるのは生成コード、右側を決めるのは Spring の設定です。片方だけ直しても、もう片方がずれたまま残ります。

## 検証の準備

JDK 21 と Gradle が必要です。空のフォルダーに次のファイルを作ります。データは 7 件で 1 ページ 3 件なので、1 ページ目が抜ければすぐに分かります。

`specs/min-default.yaml`

```yaml
openapi: 3.0.3
info: {title: items, version: 1.0.0}
paths:
  /items:
    get:
      operationId: listItems
      tags: [items]
      x-spring-paginated: true
      parameters:
        - name: page
          in: query
          schema: {type: integer, minimum: 1, default: 1}
        - name: size
          in: query
          schema: {type: integer, default: 3}
      responses:
        "200":
          description: One page of items
          content:
            application/json:
              schema:
                type: array
                items: {type: string}
```

`generate.sh` は、この仕様の `page` スキーマだけを変えたものを 3 つ作り、2 つのバージョンで生成します。

- `min-default`：`minimum: 1, default: 1`
- `default-only`：`default: 1`
- `zero-based`：`default: 0`（対照群）
- `no-default`：`minimum: 1`

```bash
#!/usr/bin/env bash
set -euo pipefail
sed 's/minimum: 1, default: 1/default: 1/' specs/min-default.yaml > specs/default-only.yaml
sed 's/minimum: 1, default: 1/default: 0/' specs/min-default.yaml > specs/zero-based.yaml
sed 's/minimum: 1, default: 1/minimum: 1/' specs/min-default.yaml > specs/no-default.yaml
options=useSpringBoot4=true,interfaceOnly=true,skipDefaultInterface=true
options+=,annotationLibrary=none,documentationProvider=none,openApiNullable=false
options+=,apiPackage=demo.api,modelPackage=demo.model
for version in 7.26.0 7.28.0; do
  for spec in min-default default-only zero-based no-default; do
    java -Xmx512m -jar "openapi-generator-cli-$version.jar" generate -g spring \
      -i "specs/$spec.yaml" -o "gen/$version/$spec" \
      --additional-properties="$options" > /dev/null
    printf '%-7s %-13s ' "$version" "$spec"
    grep -ho '@PageableDefault([^)]*)' "gen/$version/$spec/src/main/java/demo/api/ItemsApi.java" \
      || echo '(none)'
  done
done
```

ジェネレーターの JAR を Maven Central からダウンロードし、一緒に公開されている SHA-1 と照合してから実行します。

```sh
base=https://repo1.maven.org/maven2/org/openapitools/openapi-generator-cli
for v in 7.26.0 7.28.0; do
  jar="openapi-generator-cli-$v.jar"
  curl -fsSO "$base/$v/$jar"
  echo "$(curl -fsS "$base/$v/$jar.sha1")  $jar" | shasum -a 1 -c
done
```

```sh
bash generate.sh
```

## 生成結果：変わるのは `minimum: 1` があるときだけ

実際の出力です。

```text
7.26.0  min-default   @PageableDefault(page = 1, size = 3)
7.26.0  default-only  @PageableDefault(page = 1, size = 3)
7.26.0  zero-based    @PageableDefault(page = 0, size = 3)
7.26.0  no-default    @PageableDefault(size = 3)
7.28.0  min-default   @PageableDefault(page = 0, size = 3)
7.28.0  default-only  @PageableDefault(page = 1, size = 3)
7.28.0  zero-based    @PageableDefault(page = 0, size = 3)
7.28.0  no-default    @PageableDefault(size = 3)
```

| `page` スキーマ | 7.26.0 | 7.28.0 |
| --- | --- | --- |
| `minimum: 1, default: 1` | `page = 1` | **`page = 0`** |
| `default: 1` | `page = 1` | `page = 1` |
| `default: 0` | `page = 0` | `page = 0` |
| `minimum: 1` | 省略 | 省略 |

7.27.0 に入った [PR #25171](https://github.com/OpenAPITools/openapi-generator/pull/25171) の[ソース](https://github.com/OpenAPITools/openapi-generator/blob/v7.28.0/modules/openapi-generator/src/main/java/org/openapitools/codegen/languages/SpringPageableScanUtils.java#L875-L888)を見ると、`minimum` がちょうど 1 なら 1 から数える API とみなし、既定値から 1 を引いています。0 から数える API なら、`minimum: 1` は 1 ページ目を禁止することになるからです。

**`default: 1` しかない仕様の結果は、バグとは言い切れません。** 0 から数える API が 2 ページ目を既定にしている可能性もあり、仕様だけでは区別できません。1 から数えるつもりなら、それを仕様に書く必要があります。

`min-default` と `default-only` は、7.22.0、7.24.0、7.25.0、7.27.0 でも生成しました。7.25.0 まではどちらも `page = 1` で、7.27.0 は 7.28.0 と同じでした。[元の issue](https://github.com/OpenAPITools/openapi-generator/issues/25160) には 7.24.0 ではこのアノテーションが生成されなかったとありますが、この記事の仕様とオプションでは生成されました。7.22.0 より前のバージョンは試していません。

## HTTP レスポンスで確認する

生成されたインターフェースを実装した小さなアプリを起動し、リクエストを送ります。

`settings.gradle`

```groovy
rootProject.name = 'page-lab'
```

`build.gradle`

```groovy
plugins {
    id 'application'
}

def boot = '4.2.1'
def gen = providers.gradleProperty('gen').getOrElse('7.28.0/min-default')

java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }
repositories { mavenCentral() }

// The generated interface is compiled together with the application.
sourceSets.main.java.srcDir "gen/$gen/src/main/java"

dependencies {
    implementation platform("org.springframework.boot:spring-boot-dependencies:$boot")
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    implementation 'org.springframework.boot:spring-boot-starter-validation'
    implementation 'org.springframework.boot:spring-boot-data-commons'
    testImplementation 'org.springframework.boot:spring-boot-starter-test'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}

application {
    mainClass = 'demo.Matrix'
    applicationDefaultJvmArgs = ['-Xmx512m']
}

tasks.named('run') { args gen }

tasks.named('test') {
    useJUnitPlatform()
    maxHeapSize = '512m'
    systemProperty 'spring.data.web.pageable.one-indexed-parameters',
            providers.gradleProperty('oneIndexed').getOrElse('true')
    outputs.upToDateWhen { false }
    testLogging { events 'passed', 'failed'; exceptionFormat = 'full'; showStackTraces = false }
}
```

`src/main/java/demo/App.java`

```java
package demo;

import java.util.List;
import java.util.stream.IntStream;

import demo.api.ItemsApi;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
public class App {
    static final List<String> ITEMS =
            IntStream.rangeClosed(1, 7).mapToObj(i -> "item-" + i).toList();

    @RestController
    static class ItemsController implements ItemsApi {
        @Override
        public ResponseEntity<List<String>> listItems(Pageable pageable) {
            return ResponseEntity.ok(ITEMS.stream()
                    .skip(pageable.getOffset()).limit(pageable.getPageSize()).toList());
        }
    }
}
```

`src/main/java/demo/Matrix.java` は、設定をオフにしたアプリとオンにしたアプリを順に起動し、同じ 4 つのリクエストを送ります。サーバーは 127.0.0.1 の空きポートを使い、終わると自動で停止します。

```java
package demo;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.List;

import org.springframework.boot.builder.SpringApplicationBuilder;

public class Matrix {
    public static void main(String[] args) throws Exception {
        System.out.println(args[0]);
        try (var client = HttpClient.newHttpClient()) {
            for (String oneIndexed : List.of("false", "true")) {
                try (var context = new SpringApplicationBuilder(App.class).run(
                        "--server.address=127.0.0.1", "--server.port=0",
                        "--spring.main.banner-mode=off", "--logging.level.root=error",
                        "--spring.data.web.pageable.one-indexed-parameters=" + oneIndexed)) {
                    String port = context.getEnvironment().getProperty("local.server.port");
                    System.out.println("  one-indexed-parameters=" + oneIndexed);
                    for (String query : List.of("", "?page=0", "?page=1", "?page=2")) {
                        var uri = URI.create("http://127.0.0.1:" + port + "/items" + query);
                        var response = client.send(
                                HttpRequest.newBuilder(uri).build(), BodyHandlers.ofString());
                        System.out.printf("    GET /items%-7s %d %s%n",
                                query, response.statusCode(), response.body());
                    }
                }
            }
        }
    }
}
```

```sh
gradle -q run -Pgen=7.26.0/min-default
```

7.26.0 が `minimum: 1, default: 1` から生成したコードの、実際の出力です。

```text
7.26.0/min-default
  one-indexed-parameters=false
    GET /items        200 ["item-4","item-5","item-6"]
    GET /items?page=0 200 ["item-1","item-2","item-3"]
    GET /items?page=1 200 ["item-4","item-5","item-6"]
    GET /items?page=2 200 ["item-7"]
  one-indexed-parameters=true
    GET /items        200 ["item-4","item-5","item-6"]
    GET /items?page=0 200 ["item-1","item-2","item-3"]
    GET /items?page=1 200 ["item-1","item-2","item-3"]
    GET /items?page=2 200 ["item-4","item-5","item-6"]
```

設定をオンにした側では、`?page=1` は 1 ページ目なのに、`page` を省略すると `item-4` から始まります。仕様の既定値は 1 なので、この 2 つは同じ結果になるはずです。

`-Pgen` の値を変えて、8 通りの生成結果をすべて実行しました。レスポンスを左右したのは、生成された `page` の値と Spring の設定だけでした。表の数字は項目の番号です。

| 生成された `page` | `one-indexed-parameters` | 省略 | `page=0` | `page=1` | `page=2` |
| --- | --- | --- | --- | --- | --- |
| 1 | オフ | 4–6 | 1–3 | 4–6 | 7 |
| 1 | オン | **4–6** | 1–3 | 1–3 | 4–6 |
| 0 または省略 | オフ | 1–3 | 1–3 | **4–6** | 7 |
| 0 または省略 | オン | 1–3 | 1–3 | 1–3 | 4–6 |

- **`page` を省略した列は生成コードで決まります。** Spring の設定を切り替えても変わりません。
- **`page=1` の列は Spring の設定で決まります。** どのバージョンで生成したかは関係ありません。
- 1 から数える API では、省略時も `page=1` も 1 ページ目になるべきです。そうなるのは最後の行だけです。

最初の行にも注意が必要です。省略時も `page=1` も同じ 2 ページ目なので、互いに比べるだけでは正常に見えます。先頭が `item-1` かどうかまで確認しなければなりません。

Spring Boot 3.5.16 でも、7.26.0 の `min-default` と、7.28.0 の `default-only`、`min-default` を実行し、同じ結果になりました。このときは `useSpringBoot4` オプションを外して生成し、依存関係を `spring-boot-starter-web` と `org.springframework.data:spring-data-commons` に変えています。

## 直し方

**1. 仕様に `minimum: 1` を書き、7.27.0 以降で生成し直します。** 1 から数える API なら、まずこの方法を勧めます。

```yaml
schema: {type: integer, minimum: 1, default: 1}
```

Spring の設定も有効にします。この設定はアプリ内のすべての `Pageable` リクエストに効くため、0 から数える API が混ざっていないか先に確認してください。

```properties
spring.data.web.pageable.one-indexed-parameters=true
```

この組み合わせでは、省略時も `?page=1` も `item-1` から、`?page=2` は `item-4` から始まりました。

ただし、`minimum: 1` を書いてもサーバーは `?page=0` を拒否しませんでした。上の構成では 200 と 1 ページ目が返ります。それでも仕様上の契約は厳しくなるので、`page=0` を送るクライアントがないか確認してください。

**2. 仕様かジェネレーターのどちらかを変えられないなら、コントローラーで既定値を指定し直します。** 実装メソッドに付けたアノテーションは、生成されたインターフェースのものより優先されます。`App.java` で `org.springframework.data.web.PageableDefault` を import し、メソッド宣言を次のように変えます。

```java
@Override
public ResponseEntity<List<String>> listItems(@PageableDefault(size = 3) Pageable pageable) {
```

7.26.0 の `min-default` でも 7.28.0 の `default-only` でも、後述のテストに通りました。ただし `size` も自分で書く必要があり、あとで仕様の既定値が変わっても反映されません。

この方法が効くのは、この記事のようにコントローラーが生成されたインターフェースを直接実装している場合だけです。`delegatePattern=true` で生成したコードの delegate メソッドに同じアノテーションを付けても効果はなく、`page` を省略すると 2 ページ目が返るままでした。

**3. 仕様から `default` を外します。** 7.26.0 でも `page` が生成されなくなり、1 ページ目が返りました。その代わり、仕様を読む人には既定値が分からなくなります。

2 と 3 の場合も、`one-indexed-parameters` は有効にする必要があります。

ジェネレーターにオプションを追加する提案もあります。[PR #25197](https://github.com/OpenAPITools/openapi-generator/pull/25197) は `oneIndexedPageParameters` を追加するドラフトですが、12 月 24 日時点でマージされておらず、7.28.0 にも入っていません。

<a id="test"></a>

## 回帰テスト

ジェネレーターを上げたり仕様を変えたりした後に実行するテストです。1 つ目は実際の HTTP レスポンスを、2 つ目はアプリ内のすべての `Pageable` パラメーターで `@PageableDefault` の `page` が 0 かどうかを確認します。2 つ目はデータが要らないため、ほかのプロジェクトにも移しやすいはずです。

`src/test/java/demo/FirstPageTest.java`

```java
package demo;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"server.address=127.0.0.1", "logging.level.root=error"})
class FirstPageTest {
    @LocalServerPort
    int port;

    @Autowired
    List<RequestMappingHandlerMapping> mappings;

    @Test
    void omittedPageAndPageOneReturnTheFirstPage() throws Exception {
        String first = "[\"item-1\",\"item-2\",\"item-3\"]";
        assertThat(get("/items")).as("page omitted").isEqualTo(first);
        assertThat(get("/items?page=1")).as("page=1").isEqualTo(first);
    }

    @Test
    void everyPageableDefaultStartsAtZero() {
        int checked = 0;
        List<String> shifted = new ArrayList<>();
        for (var mapping : mappings) {
            for (var handler : mapping.getHandlerMethods().values()) {
                for (var parameter : handler.getMethodParameters()) {
                    if (!Pageable.class.isAssignableFrom(parameter.getParameterType())) {
                        continue;
                    }
                    checked++;
                    var defaults = parameter.getParameterAnnotation(PageableDefault.class);
                    if (defaults != null && defaults.page() != 0) {
                        shifted.add(handler.getShortLogMessage() + " page=" + defaults.page());
                    }
                }
            }
        }
        assertThat(checked).as("Pageable parameters found").isPositive();
        assertThat(shifted).as("@PageableDefault.page is 0-based").isEmpty();
    }

    private String get(String path) throws Exception {
        try (var client = HttpClient.newHttpClient()) {
            var request = HttpRequest.newBuilder(
                    URI.create("http://127.0.0.1:" + port + path)).build();
            return client.send(request, BodyHandlers.ofString()).body();
        }
    }
}
```

```sh
gradle test -Pgen=7.26.0/min-default
gradle test -Pgen=7.28.0/default-only
gradle test -Pgen=7.28.0/min-default
gradle test -Pgen=7.28.0/min-default -PoneIndexed=false
```

| 生成結果 | `one-indexed-parameters` | HTTP テスト | アノテーションのテスト |
| --- | --- | --- | --- |
| 7.26.0 `min-default` | オン | 失敗 | 失敗 |
| 7.28.0 `default-only` | オン | 失敗 | 失敗 |
| 7.28.0 `min-default` | オン | 成功 | 成功 |
| 7.28.0 `min-default` | オフ | **失敗** | 成功 |

最初のコマンドの実際の出力から、失敗部分だけを抜き出しました。

```text
FirstPageTest > omittedPageAndPageOneReturnTheFirstPage() FAILED
    org.opentest4j.AssertionFailedError: [page omitted]
    expected: "["item-1","item-2","item-3"]"
     but was: "["item-4","item-5","item-6"]"

FirstPageTest > everyPageableDefaultStartsAtZero() FAILED
    java.lang.AssertionError: [@PageableDefault.page is 0-based]
    Expecting empty but was: ["demo.App$ItemsController#listItems[1 args] page=1"]

2 tests completed, 2 failed
```

テストを 2 つに分けた理由は最後の行にあります。生成コードは正しいのに Spring の設定が抜けていて、`?page=1` で 2 ページ目が返る状態です。これは HTTP テストでしか見つかりません。

自分のプロジェクトに移すときは、次の 2 点を確認してください。

- `build.gradle` はテストに `one-indexed-parameters=true` を渡しています。実際のプロジェクトではこの指定を外し、本番と同じ設定ファイルを読み込ませれば、設定漏れも検出できます。
- 意図して 1 ページ目以外を既定にしている API があれば、2 つ目のテストから除外してください。

テストコードは JDK の `HttpClient` を使うので、Boot 3.5.16 でも変更せずに実行できました。変えたのは前述の依存関係だけで、`min-default` は同じく 7.26.0 で失敗し、7.28.0 で成功しました。Boot 4.2 のテスト用クライアントに移すなら、[RestTemplate と TestRestTemplate の移行](/ja/posts/2026-11-22-spring-boot-4-2-restclient-migration/)を参照してください。

Kotlin 用の `kotlin-spring` ジェネレーター、WebFlux、Feign クライアント、および `generatePageableConstraintValidation` が生成する検証コードの実行時の動作は試していません。
