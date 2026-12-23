---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-openapi-spring-page-index",
  "routeSlug": "2026-12-24-openapi-spring-page-index",
  "title": "没传 page 却返回第二页：规范从 1 开始，Spring 从 0 开始",
  "description": "OpenAPI Generator 把规范中 page 的默认值 1 写进 Spring 的 @PageableDefault 后，会返回第二页。本文对比 7.26.0 与 7.28.0 的生成代码和 HTTP 响应，并给出解决方法和回归测试。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Java 21.0.1、Gradle 8.14 上，用 Spring Boot 4.2.1 运行了 OpenAPI Generator 7.26.0 和 7.28.0 的 spring 生成器所生成的代码。部分组合也在 Spring Boot 3.5.16 上运行。7.22.0、7.24.0、7.25.0 和 7.27.0 只检查了生成结果。未测试 kotlin-spring、WebFlux 和 Feign。",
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

OpenAPI 规范里 `page` 的默认值明明是 1，不带 `page` 的请求却可能返回第二页。原因是 OpenAPI Generator 的 Spring 服务端生成器把这个 1 原样写进了 `@PageableDefault(page = 1)`。**这个注解的 `page` 始终从 0 开始计数，所以 1 表示第二页。**

如果你的 API 从 1 开始计数，建议同时做好以下三件事：

- 在规范中，除了 `default: 1`，再写上 **`minimum: 1`**。
- 把生成器升级到 **7.27.0 或更高版本**。
- 在 Spring 中开启 `spring.data.web.pageable.one-indexed-parameters=true`。

如果规范里没有 `minimum`，即使升级到 7.28.0，生成结果也不会变。反过来，如果只做前两件事，就会轮到 `?page=1` 返回第二页。

本文只适用于 `spring` 生成器把 `page` 和 `size` 替换成 `Pageable` 的情况，也就是规范中有 `x-spring-paginated: true`，或者 `autoXSpringPaginated` 选项自动识别了该操作。在 7.26.0 和 7.28.0 中，该选项设为 `page-size` 时，只要有 `page` 和 `size` 就能识别；设为 `true` 时，还必须有 `sort`。如果不属于这些情况，生成的仍是普通的 `Integer page` 参数，不会遇到这个问题。

除非另有说明，本文结果均为 2026 年 12 月 24 日在 macOS 27.2.1（Apple M2）、Java 21.0.1、Gradle 8.14、Spring Boot 4.2.1 上实际运行所得。

## 原因：页码由两个地方决定

第一页由哪里决定，取决于请求中是否带有 `page`。

![GET /items 请求中没有 page 时，生成的 @PageableDefault 的 page 直接作为索引：1 是第二页，0 是第一页。请求带有 ?page=1 时，由 one-indexed-parameters 设置解释：开启时减 1，返回第一页；关闭时索引为 1，返回第二页。](/assets/img/architecture/2026-12-24-openapi-spring-page-index-zh-CN.svg)

- **没有 `page` 时**，直接使用 `@PageableDefault` 的值。即使开启 `one-indexed-parameters`，也不会从这个值中减 1。
- **有 `page` 时**，由 Spring 解释请求中的值。默认从 0 开始计数，开启 `one-indexed-parameters` 后会减 1。

图中左侧由生成的代码决定，右侧由 Spring 设置决定。只修一边，另一边仍然会错位。

## 准备实验

需要 JDK 21 和 Gradle。在空文件夹中创建以下文件。数据共 7 条，每页 3 条，第一页一旦被跳过就能立刻看出来。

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

`generate.sh` 只修改这份规范的 `page` schema，另外生成三份规范，再用两个版本分别生成代码。

- `min-default`：`minimum: 1, default: 1`
- `default-only`：`default: 1`
- `zero-based`：`default: 0`（对照组）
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

从 Maven Central 下载生成器 JAR，与一同发布的 SHA-1 核对后再运行。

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

## 生成结果：有 `minimum: 1` 才会改变

实际输出如下。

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

| `page` schema | 7.26.0 | 7.28.0 |
| --- | --- | --- |
| `minimum: 1, default: 1` | `page = 1` | **`page = 0`** |
| `default: 1` | `page = 1` | `page = 1` |
| `default: 0` | `page = 0` | `page = 0` |
| `minimum: 1` | 省略 | 省略 |

7.27.0 中加入的 [PR #25171](https://github.com/OpenAPITools/openapi-generator/pull/25171) 带来了这一变化。从[源码](https://github.com/OpenAPITools/openapi-generator/blob/v7.28.0/modules/openapi-generator/src/main/java/org/openapitools/codegen/languages/SpringPageableScanUtils.java#L875-L888)来看，如果 `minimum` 恰好是 1，生成器就视为从 1 开始计数的 API，并把默认值减 1。因为对从 0 开始计数的 API 来说，`minimum: 1` 等于禁止访问第一页。

**只有 `default: 1` 的规范得到这样的结果，不能断定是 bug。** 从 0 开始计数的 API 也可能确实把第二页设为默认值，仅凭规范无法区分。如果本意是从 1 开始计数，就要在规范中写明。

我还用 7.22.0、7.24.0、7.25.0 和 7.27.0 生成了 `min-default` 和 `default-only`。到 7.25.0 为止，两者都是 `page = 1`；7.27.0 与 7.28.0 相同。[最初的 issue](https://github.com/OpenAPITools/openapi-generator/issues/25160) 提到 7.24.0 没有生成这个注解，但使用本文的规范和选项时生成了。7.22.0 之前的版本未测试。

## 用 HTTP 响应确认

接下来启动一个实现了生成接口的小应用，并向它发送请求。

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

`src/main/java/demo/Matrix.java` 先后以关闭和开启该设置的方式启动应用，每次发送同样的四个请求。服务器使用 127.0.0.1 上的空闲端口，结束后自动停止。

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

以下是 7.26.0 根据 `minimum: 1, default: 1` 生成的代码的实际输出。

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

看开启设置的部分：`?page=1` 返回第一页，省略 `page` 时却从 `item-4` 开始。规范的默认值是 1，这两个请求本应得到相同的结果。

我更改 `-Pgen` 的值，运行了全部八种生成结果。响应只取决于生成的 `page` 值和 Spring 设置。表中数字是条目编号。

| 生成的 `page` | `one-indexed-parameters` | 省略 | `page=0` | `page=1` | `page=2` |
| --- | --- | --- | --- | --- | --- |
| 1 | 关闭 | 4–6 | 1–3 | 4–6 | 7 |
| 1 | 开启 | **4–6** | 1–3 | 1–3 | 4–6 |
| 0 或省略 | 关闭 | 1–3 | 1–3 | **4–6** | 7 |
| 0 或省略 | 开启 | 1–3 | 1–3 | 1–3 | 4–6 |

- **省略 `page` 的那一列由生成的代码决定。** 切换 Spring 设置不会改变它。
- **`page=1` 那一列由 Spring 设置决定。** 与使用哪个版本生成无关。
- 对从 1 开始计数的 API 来说，省略和 `page=1` 都应返回第一页，只有最后一行做到了。

第一行也值得注意。省略和 `page=1` 都返回第二页，只比较这两个请求会以为一切正常。还必须确认第一条是不是 `item-1`。

在 Spring Boot 3.5.16 上，我也运行了 7.26.0 的 `min-default`，以及 7.28.0 的 `default-only` 和 `min-default`，结果相同。此时生成代码时去掉了 `useSpringBoot4` 选项，并把依赖换成 `spring-boot-starter-web` 和 `org.springframework.data:spring-data-commons`。

## 解决方法

**1. 在规范中写上 `minimum: 1`，并用 7.27.0 或更高版本重新生成。** 对从 1 开始计数的 API，建议优先采用这种方法。

```yaml
schema: {type: integer, minimum: 1, default: 1}
```

同时开启 Spring 设置。它会作用于应用中的所有 `Pageable` 请求，如果其中还有从 0 开始计数的 API，请先确认影响。

```properties
spring.data.web.pageable.one-indexed-parameters=true
```

采用这个组合后，省略 `page` 和 `?page=1` 都从 `item-1` 开始，`?page=2` 从 `item-4` 开始。

不过，写上 `minimum: 1` 并没有让服务器拒绝 `?page=0`。在上述配置下，它仍返回 200 和第一页。但规范中的契约确实变严格了，请确认是否有客户端会发送 `page=0`。

**2. 如果无法修改规范或升级生成器，就在控制器中重新指定默认值。** 实现方法上的注解优先于生成接口上的注解。在 `App.java` 中导入 `org.springframework.data.web.PageableDefault`，并把方法声明改成这样：

```java
@Override
public ResponseEntity<List<String>> listItems(@PageableDefault(size = 3) Pageable pageable) {
```

无论是 7.26.0 的 `min-default` 还是 7.28.0 的 `default-only`，都通过了后文的测试。代价是 `size` 也要自己写，而且以后规范的默认值变了也不会同步过来。

只有像本文这样由控制器直接实现生成的接口时，这种方法才有效。对于用 `delegatePattern=true` 生成的代码，在 delegate 方法上加同样的注解没有效果，省略 `page` 时仍然返回第二页。

**3. 从规范中去掉 `default`。** 这样即使是 7.26.0 也不会生成 `page`，返回的是第一页。缺点是阅读规范的人看不到默认值了。

采用方法 2 和 3 时，仍然需要开启 `one-indexed-parameters`。

也有人提议增加生成器选项。[PR #25197](https://github.com/OpenAPITools/openapi-generator/pull/25197) 是一个增加 `oneIndexedPageParameters` 的草案，但截至 12 月 24 日尚未合并，7.28.0 中也没有。

<a id="test"></a>

## 回归测试

升级生成器或修改规范后，可以运行下面的测试。第一个检查真实的 HTTP 响应，第二个检查应用中所有 `Pageable` 参数的 `@PageableDefault` 的 `page` 是否为 0。第二个不需要数据，便于移植到其他项目。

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

| 生成结果 | `one-indexed-parameters` | HTTP 测试 | 注解测试 |
| --- | --- | --- | --- |
| 7.26.0 `min-default` | 开启 | 失败 | 失败 |
| 7.28.0 `default-only` | 开启 | 失败 | 失败 |
| 7.28.0 `min-default` | 开启 | 通过 | 通过 |
| 7.28.0 `min-default` | 关闭 | **失败** | 通过 |

以下是第一条命令实际输出中的失败部分。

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

最后一行说明了为什么要写两个测试：生成的代码是正确的，但缺少 Spring 设置，导致 `?page=1` 返回第二页。只有 HTTP 测试能发现这种情况。

移植到自己的项目时，请确认两点：

- `build.gradle` 会向测试传入 `one-indexed-parameters=true`。在实际项目中应去掉这一项，让测试读取与生产环境相同的配置文件，这样才能发现遗漏的设置。
- 如果有 API 特意把第一页以外的页设为默认值，请把它从第二个测试中排除。

测试代码使用 JDK 的 `HttpClient`，因此在 Boot 3.5.16 上也无需修改即可运行。只按前文更换依赖后，`min-default` 同样在 7.26.0 上失败，在 7.28.0 上通过。如果想改用 Boot 4.2 的测试客户端，请参阅[迁移 RestTemplate 和 TestRestTemplate](/zh-CN/posts/2026-11-22-spring-boot-4-2-restclient-migration/)。

以下内容未测试：Kotlin 的 `kotlin-spring` 生成器、WebFlux、Feign 客户端，以及 `generatePageableConstraintValidation` 所生成校验代码的运行时行为。
