---
{
  "language": "ko",
  "translationKey": "2026-12-24-openapi-spring-page-index",
  "routeSlug": "2026-12-24-openapi-spring-page-index",
  "title": "page를 안 보냈는데 2페이지가 나온다: 명세는 1부터, Spring은 0부터",
  "description": "OpenAPI Generator가 명세의 page 기본값 1을 Spring의 @PageableDefault로 옮기면 둘째 페이지가 나옵니다. 7.26.0과 7.28.0의 생성 코드와 HTTP 응답을 비교하고, 해결 방법과 회귀 테스트를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2), Java 21.0.1, Gradle 8.14에서 OpenAPI Generator 7.26.0과 7.28.0의 spring 생성기로 만든 코드를 Spring Boot 4.2.1에서 실행했습니다. 일부 조합은 Spring Boot 3.5.16에서도 실행했습니다. 7.22.0, 7.24.0, 7.25.0, 7.27.0은 생성 결과만 확인했습니다. kotlin-spring, WebFlux, Feign은 시험하지 않았습니다.",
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

OpenAPI 명세에 `page`의 기본값을 1로 적었는데, `page` 없이 요청하면 둘째 페이지가 나올 수 있습니다. OpenAPI Generator의 Spring 서버 생성기가 이 1을 `@PageableDefault(page = 1)`로 옮기기 때문입니다. **이 애너테이션의 `page`는 항상 0부터 세므로 1은 둘째 페이지입니다.**

API가 1부터 센다면 권하는 해결책은 다음 세 가지를 함께 적용하는 것입니다.

- 명세에 `default: 1`과 함께 **`minimum: 1`**을 적습니다.
- 생성기를 **7.27.0 이상**으로 올립니다.
- Spring에서 `spring.data.web.pageable.one-indexed-parameters=true`를 켭니다.

7.28.0으로 올려도 명세에 `minimum`이 없으면 생성 결과는 그대로였습니다. 반대로 앞의 두 가지만 하면 이번에는 `?page=1`이 둘째 페이지를 돌려줍니다.

이 글은 `spring` 생성기가 `page`와 `size`를 `Pageable`로 바꿔 줄 때만 해당합니다. 명세에 `x-spring-paginated: true`가 있거나, `autoXSpringPaginated` 옵션이 요청을 자동으로 감지한 경우입니다. 7.26.0과 7.28.0에서 이 옵션의 `page-size`는 `page`와 `size`만 있어도 감지했지만, `true`는 `sort`까지 있어야 했습니다. 해당하지 않으면 `Integer page` 파라미터가 그대로 생성되어 이 문제와 무관합니다.

따로 밝히지 않은 결과는 2026년 12월 24일 macOS 27.2.1(Apple M2), Java 21.0.1, Gradle 8.14, Spring Boot 4.2.1에서 직접 실행한 것입니다.

## 원인: 페이지 번호를 정하는 곳이 둘이다

`page`가 요청에 있을 때와 없을 때, 첫 페이지를 정하는 곳이 다릅니다.

![GET /items 요청에 page가 없으면 생성된 @PageableDefault의 page를 그대로 인덱스로 쓴다. 1이면 둘째 페이지, 0이면 첫 페이지다. 요청에 ?page=1이 있으면 one-indexed-parameters 설정이 해석한다. 켜져 있으면 1을 빼서 첫 페이지, 꺼져 있으면 인덱스 1인 둘째 페이지다.](/assets/img/architecture/2026-12-24-openapi-spring-page-index-ko.svg)

- **`page`가 없으면** `@PageableDefault`의 값을 그대로 씁니다. `one-indexed-parameters`를 켜도 이 값에서는 1을 빼지 않습니다.
- **`page`가 있으면** Spring이 요청 값을 해석합니다. 기본은 0부터이고, `one-indexed-parameters`를 켜면 1을 뺍니다.

왼쪽은 생성된 코드가, 오른쪽은 Spring 설정이 정합니다. 그래서 한쪽만 고치면 다른 쪽이 어긋납니다.

## 실습 준비

JDK 21과 Gradle이 필요합니다. 빈 폴더에 아래 파일을 만듭니다. 항목은 7개, 한 페이지는 3개라서 첫 페이지가 빠지면 바로 보입니다.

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

`generate.sh`는 이 명세의 `page` 스키마만 바꿔 세 가지를 더 만들고, 두 버전으로 생성합니다.

- `min-default`: `minimum: 1, default: 1`
- `default-only`: `default: 1`
- `zero-based`: `default: 0`(대조군)
- `no-default`: `minimum: 1`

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

생성기 JAR을 Maven Central에서 받아 함께 공개된 SHA-1과 대조한 뒤 실행합니다.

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

## 생성 결과: `minimum: 1`이 있어야 바뀐다

실제 출력입니다.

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

| `page` 스키마 | 7.26.0 | 7.28.0 |
| --- | --- | --- |
| `minimum: 1, default: 1` | `page = 1` | **`page = 0`** |
| `default: 1` | `page = 1` | `page = 1` |
| `default: 0` | `page = 0` | `page = 0` |
| `minimum: 1` | 생략 | 생략 |

7.27.0에 들어간 [PR #25171](https://github.com/OpenAPITools/openapi-generator/pull/25171)의 [소스](https://github.com/OpenAPITools/openapi-generator/blob/v7.28.0/modules/openapi-generator/src/main/java/org/openapitools/codegen/languages/SpringPageableScanUtils.java#L875-L888)를 보면, `minimum`이 정확히 1일 때 1부터 세는 API로 보고 기본값에서 1을 뺍니다. 0부터 센다면 `minimum: 1`은 첫 페이지를 금지하는 뜻이 되기 때문입니다.

**`default: 1`만 있는 명세의 결과는 버그라고 단정할 수 없습니다.** 0부터 세는 API가 둘째 페이지를 기본값으로 정했을 수도 있고, 명세만으로는 구분되지 않습니다. 1부터 센다는 뜻이라면 그 사실을 명세에 적어야 합니다.

`min-default`와 `default-only`는 7.22.0, 7.24.0, 7.25.0, 7.27.0으로도 생성해 봤습니다. 7.25.0까지는 둘 다 `page = 1`이었고, 7.27.0은 7.28.0과 같았습니다. [원래 이슈](https://github.com/OpenAPITools/openapi-generator/issues/25160)에는 7.24.0에서 이 애너테이션이 없었다고 적혀 있지만, 이 실습의 명세와 옵션에서는 생성됐습니다. 7.22.0보다 이전 버전은 시험하지 않았습니다.

## HTTP 응답으로 확인하기

생성된 인터페이스를 구현한 작은 앱을 띄워 요청을 보냅니다.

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

`src/main/java/demo/Matrix.java`는 설정을 끈 앱과 켠 앱을 차례로 띄워 같은 요청 네 개를 보냅니다. 서버는 127.0.0.1의 빈 포트를 쓰고, 끝나면 스스로 종료합니다.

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

7.26.0이 `minimum: 1, default: 1`로 생성한 코드의 실제 출력입니다.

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

설정을 켠 쪽을 보면 `?page=1`은 첫 페이지인데, `page`를 생략하면 `item-4`부터 나옵니다. 명세의 기본값이 1이므로 두 요청은 같아야 합니다.

`-Pgen` 값을 바꿔 여덟 가지 생성 결과를 모두 실행했습니다. 응답은 생성된 `page` 값과 Spring 설정에 따라서만 달라졌습니다. 표의 숫자는 항목 번호입니다.

| 생성된 `page` | `one-indexed-parameters` | 생략 | `page=0` | `page=1` | `page=2` |
| --- | --- | --- | --- | --- | --- |
| 1 | 끔 | 4–6 | 1–3 | 4–6 | 7 |
| 1 | 켬 | **4–6** | 1–3 | 1–3 | 4–6 |
| 0 또는 생략 | 끔 | 1–3 | 1–3 | **4–6** | 7 |
| 0 또는 생략 | 켬 | 1–3 | 1–3 | 1–3 | 4–6 |

- **`page`를 생략한 열은 생성 코드가 정합니다.** Spring 설정을 켜고 꺼도 바뀌지 않습니다.
- **`page=1` 열은 Spring 설정이 정합니다.** 어느 버전으로 생성했는지와 무관합니다.
- 1부터 세는 API라면 `page`를 생략해도, `page=1`을 보내도 첫 페이지가 나와야 합니다. 그런 경우는 마지막 줄뿐입니다.

첫 줄도 눈여겨볼 만합니다. 생략과 `page=1`이 똑같이 둘째 페이지라서 서로 비교하면 정상처럼 보입니다. 첫 항목이 `item-1`인지까지 봐야 합니다.

Spring Boot 3.5.16에서도 7.26.0의 `min-default`, 7.28.0의 `default-only`와 `min-default`를 실행했고 같은 결과가 나왔습니다. 이때는 `useSpringBoot4` 옵션을 빼고 생성하고, 의존성을 `spring-boot-starter-web`과 `org.springframework.data:spring-data-commons`로 바꿨습니다.

## 고치는 방법

**1. 명세에 `minimum: 1`을 적고 7.27.0 이상으로 다시 생성합니다.** 1부터 세는 API라면 이 방법을 먼저 권합니다.

```yaml
schema: {type: integer, minimum: 1, default: 1}
```

Spring 설정도 함께 켭니다. 이 설정은 앱의 모든 `Pageable` 요청에 적용되므로, 0부터 세는 API가 섞여 있다면 먼저 확인하세요.

```properties
spring.data.web.pageable.one-indexed-parameters=true
```

이 조합에서 생략과 `?page=1`은 모두 `item-1`부터, `?page=2`는 `item-4`부터 나왔습니다.

다만 `minimum: 1`을 적어도 서버가 `?page=0`을 거부하지는 않았습니다. 위 구성에서는 200과 첫 페이지가 돌아왔습니다. 그래도 명세의 계약은 좁아지므로, `page=0`을 보내는 클라이언트가 있는지 확인하세요.

**2. 명세나 생성기를 바꿀 수 없다면 컨트롤러에서 기본값을 다시 정합니다.** 구현 메서드에 붙인 애너테이션이 생성된 인터페이스의 것보다 우선합니다. `App.java`에 `org.springframework.data.web.PageableDefault`를 import하고 메서드 선언을 이렇게 바꿉니다.

```java
@Override
public ResponseEntity<List<String>> listItems(@PageableDefault(size = 3) Pageable pageable) {
```

7.26.0의 `min-default`와 7.28.0의 `default-only`에서 모두 아래 테스트를 통과했습니다. 대신 `size`도 직접 적어야 하고, 이후 명세의 기본값이 바뀌어도 따라가지 않습니다.

이 방법은 실습처럼 컨트롤러가 생성된 인터페이스를 직접 구현할 때만 통합니다. `delegatePattern=true`로 생성한 코드에서 delegate 메서드에 같은 애너테이션을 붙여 보니 효과가 없었고, `page`를 생략하면 여전히 둘째 페이지가 나왔습니다.

**3. 명세에서 `default`를 뺍니다.** 7.26.0에서도 `page`가 생성되지 않아 첫 페이지가 나왔습니다. 대신 명세를 읽는 사람은 기본값을 알 수 없게 됩니다.

2번과 3번에서도 `one-indexed-parameters`는 켜야 합니다.

생성기 옵션을 추가하자는 제안도 있습니다. [PR #25197](https://github.com/OpenAPITools/openapi-generator/pull/25197)은 `oneIndexedPageParameters`를 추가하는 초안이지만, 12월 24일 현재 병합되지 않았고 7.28.0에도 없습니다.

<a id="test"></a>

## 회귀 테스트

생성기를 올리거나 명세를 바꾼 뒤 돌릴 테스트입니다. 첫째는 실제 HTTP 응답을, 둘째는 앱의 모든 `Pageable` 파라미터에서 `@PageableDefault`의 `page`가 0인지 확인합니다. 둘째는 데이터가 필요 없어 다른 프로젝트로 옮기기 쉽습니다.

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

| 생성 결과 | `one-indexed-parameters` | HTTP 테스트 | 애너테이션 테스트 |
| --- | --- | --- | --- |
| 7.26.0 `min-default` | 켬 | 실패 | 실패 |
| 7.28.0 `default-only` | 켬 | 실패 | 실패 |
| 7.28.0 `min-default` | 켬 | 통과 | 통과 |
| 7.28.0 `min-default` | 끔 | **실패** | 통과 |

첫 명령의 실제 출력에서 실패 부분만 옮겼습니다.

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

마지막 줄이 테스트를 둘로 나눈 이유입니다. 생성 코드는 맞지만 Spring 설정이 빠져 `?page=1`이 둘째 페이지를 돌려주는 상태로, HTTP 테스트만 잡아냅니다.

내 프로젝트로 옮길 때는 두 가지를 확인하세요.

- `build.gradle`은 테스트에 `one-indexed-parameters=true`를 넣어 줍니다. 실제 프로젝트에서는 이 줄을 빼고 운영과 같은 설정 파일을 읽게 해야 설정 누락도 잡힙니다.
- 일부러 첫 페이지가 아닌 기본값을 쓰는 API가 있다면 둘째 테스트에서 제외해야 합니다.

테스트 코드는 JDK의 `HttpClient`를 쓰므로 Boot 3.5.16에서도 고치지 않고 실행했습니다. 의존성만 앞에서 설명한 대로 바꿨고, `min-default`는 똑같이 7.26.0에서 실패하고 7.28.0에서 통과했습니다. Boot 4.2의 테스트용 클라이언트로 옮기려면 [RestTemplate과 TestRestTemplate 옮기기](/ko/posts/2026-11-22-spring-boot-4-2-restclient-migration/)를 참고하세요.

Kotlin용 `kotlin-spring` 생성기, WebFlux, Feign 클라이언트, `generatePageableConstraintValidation`으로 만드는 검증 코드의 실행 동작은 시험하지 않았습니다.
