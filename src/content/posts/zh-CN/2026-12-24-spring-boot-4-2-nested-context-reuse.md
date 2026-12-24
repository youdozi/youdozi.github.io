---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "routeSlug": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "title": "升级到 Spring Boot 4.2 后，@Nested 测试会再启动一次应用",
  "description": "在 Spring Boot 4.2 中，@SpringBootTest(classes = ...) 内的 @Nested 测试无法复用上下文。本文对比 4.1.4 与 4.2.1，用一行注解解决问题，并提供检查上下文数量的测试。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "spring-framework",
    "junit",
    "testing",
    "maven"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T11:36:01+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1、Java 21.0.1、Maven 3.10.0 上运行了 Spring Boot 4.1.4、4.2.0、4.2.1 与 Spring Framework 7.0.12、7.1.0、7.1.1。未测试 Gradle、Windows、Linux 以及并行执行测试的情况。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/issues/52905",
    "https://github.com/spring-projects/spring-boot/issues/52919",
    "https://github.com/spring-projects/spring-framework/issues/31456",
    "https://github.com/spring-projects/spring-framework/issues/37189",
    "https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.1-Release-Notes",
    "https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.1/spring-boot-dependencies-4.2.1.pom"
  ]
}
---

在 Spring Boot 4.2 中，带有 `@SpringBootTest(classes = ...)` 的测试里，`@Nested` 类无法复用外层类的应用，会再启动一个。截至 2026 年 12 月 24 日，最新正式版 4.2.1 仍可复现。测试通常照样通过，所以不去数日志里的启动次数就很难发现。

**在外层类上加一行空的 `@ContextConfiguration`，就会恢复为只启动一次。** `classes` 可以保持不变；在我测试的配置中，加载的 bean 定义数量也没有变化。

```java
@SpringBootTest(classes = App.class)
@ContextConfiguration
class OrderTest {
```

只有同时满足以下条件才会受影响：

- 使用 Spring Framework 7.1，也就是 Boot 4.2 默认管理的版本。
- `@SpringBootTest` 指定了 `classes`。
- `@Nested` 类或子类继承了这份配置。
- 测试类及其外层类、父类上都没有 `@ContextConfiguration`。

如果只有子类，且继承深度都相同，键也相同，不会多启动。

[Spring Boot issue #52905](https://github.com/spring-projects/spring-boot/issues/52905) 目前仍未关闭。修复版本发布后，可以用下文检查上下文数量的测试确认能否删掉这一行。

## 缓存键为什么会变

Spring 测试会把启动过的 `ApplicationContext` 放进 [JVM 内的缓存](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html)，供配置相同的测试共用。缓存键由配置类列表、属性、profile 等组合而成，只要有一项不同，就会启动新的上下文。

![@Nested 类 Paid 的缓存键的确定过程。外层类上有 @ContextConfiguration 时，配置项为 1 个。没有时，由 Spring Framework 版本决定：7.0 创建 1 个配置项，7.1 为 Paid 和 OrderTest 各创建一个，共 2 个。Boot 向每个配置项加入 App，因此键分别是 [App] 和 [App, App]。[App] 与 OrderTest 的键相同，复用上下文；[App, App] 不同，启动新的上下文。](/assets/img/architecture/2026-12-24-spring-boot-4-2-nested-context-reuse-zh-CN.svg)

Framework 7.1 不仅为测试类创建配置项，还会为每个父类和外层类各创建一个。这是修复[默认配置未被检测到的 bug](https://github.com/spring-projects/spring-framework/issues/31456) 带来的变化。而 Boot 会把 `classes` 中的类加入每一个配置项。于是外层类的列表是 `[App]`，往里一层就成了 `[App, App]`。

`SpringApplication` 会忽略重复的类，所以应用内容相同，只有键不同。以上解释依据 [Spring 团队的分析](https://github.com/spring-projects/spring-boot/issues/52905#issuecomment-7459926339)，与下面的运行结果一致。

## 准备实验

需要 Java 17 或更高版本、Maven、Bash 和 Perl。以下结果在 macOS 27.2.1、Java 21.0.1、Maven 3.10.0 上得到。

```sh
mkdir nested-lab && cd nested-lab
mkdir -p src/main/java/com/example src/test/java/com/example src/test/resources/META-INF
```

`pom.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.2.1</version>
    <relativePath/>
  </parent>
  <groupId>com.example</groupId>
  <artifactId>nested-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <java.version>17</java.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>org.junit.platform</groupId>
      <artifactId>junit-platform-launcher</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`src/main/java/com/example/App.java` 每次启动完成时输出 `APP-START`。

```java
package com.example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication.run(App.class, args);
    }

    @EventListener(ApplicationReadyEvent.class)
    void started() {
        System.out.println("APP-START");
    }
}
```

`src/test/java/com/example/OrderTest.java` 中有两个并列的 `@Nested` 类，以及一个嵌套两层的类。

```java
package com.example;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(classes = App.class)
class OrderTest {
    @Test
    void creates() {}

    @Nested
    class Paid {
        @Test
        void ships() {}

        @Nested
        class Refunded {
            @Test
            void restocks() {}
        }
    }

    @Nested
    class Cancelled {
        @Test
        void releasesStock() {}
    }
}
```

`src/test/java/com/example/ContextRecorder.java` 按对象是否为同一个来区分上下文并编号，输出每个测试使用了哪一个。

```java
package com.example;

import java.util.ArrayList;
import java.util.List;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.TestExecutionListener;

public class ContextRecorder implements TestExecutionListener {
    static final List<ApplicationContext> USED = new ArrayList<>();

    @Override
    public void beforeTestMethod(TestContext testContext) {
        ApplicationContext context = testContext.getApplicationContext();
        // Compare by identity: a second context is a different object.
        if (USED.stream().noneMatch(used -> used == context)) {
            USED.add(context);
        }
        int number = 1;
        while (USED.get(number - 1) != context) {
            number++;
        }
        System.out.println("USES " + testContext.getTestClass().getSimpleName() + " -> context #" + number);
    }
}
```

为所有 Spring 测试注册这个监听器。

`src/test/resources/META-INF/spring.factories`

```properties
org.springframework.test.context.TestExecutionListener=com.example.ContextRecorder
```

`run.sh` 切换 Boot 版本并运行测试，然后输出应用启动次数和缓存统计中的 `missCount`。

```bash
#!/usr/bin/env bash
# Usage: ./run.sh <Spring Boot version> <Maven arguments...>
set -euo pipefail
boot=$1
shift
perl -0pi -e "s|(spring-boot-starter-parent</artifactId>\s*<version>)[^<]+|\${1}$boot|" pom.xml

status=0
mvn -B clean test -Dlogging.level.org.springframework.test.context.cache=debug "$@" >build.log 2>&1 || status=$?

starts=$(grep -c '^APP-START' build.log || true)
misses=$(sed -nE 's/.*missCount = ([0-9]+).*/\1/p' build.log | tail -n 1)
echo "boot=$boot exit=$status starts=$starts misses=${misses:-none} : $*"
grep '^USES' build.log || true
```

## 对比 4.1.4 和 4.2.1

```sh
chmod +x run.sh
./run.sh 4.1.4 -Dtest=OrderTest
./run.sh 4.2.1 -Dtest=OrderTest
```

```text
boot=4.1.4 exit=0 starts=1 misses=1 : -Dtest=OrderTest
USES OrderTest -> context #1
USES Paid -> context #1
USES Refunded -> context #1
USES Cancelled -> context #1
boot=4.2.1 exit=0 starts=3 misses=3 : -Dtest=OrderTest
USES OrderTest -> context #1
USES Paid -> context #2
USES Refunded -> context #3
USES Cancelled -> context #2
```

4.1.4 启动了一次，4.2.1 启动了三次。并列的 `Paid` 和 `Cancelled` 共用 2 号上下文，只有更深一层的 `Refunded` 新启动了 3 号。

接下来固定 Boot，只改变 Framework 版本。

```sh
./run.sh 4.2.1 -Dtest=OrderTest -Dspring-framework.version=7.0.12
./run.sh 4.1.4 -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

以下是每次运行的第一行：

```text
boot=4.2.1 exit=0 starts=1 misses=1 : -Dtest=OrderTest -Dspring-framework.version=7.0.12
boot=4.1.4 exit=0 starts=3 misses=3 : -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

Boot 4.2.1 搭配 Framework 7.0.12 时只启动一次，Boot 4.1.4 搭配 Framework 7.1.1 时启动三次。可见触发因素是 Framework 7.1。这样混搭只是为了定位原因，请不要当作解决办法。

## 并不是每个 `@Nested` 都多启动一次

多启动几次，取决于**有多少个不同的键**，而不是 `@Nested` 类的数量。我用同样的方式编写了更多测试，每种配置都在一个 JVM 中运行。4.2.0 的结果与 4.2.1 相同。

| 配置（均为 `classes = App.class`） | 4.1.4 | 4.2.1 |
| --- | --- | --- |
| 1 个 `@Nested` | 1 | 2 |
| 3 个并列的 `@Nested` | 1 | 2 |
| 嵌套两层的 `@Nested` | 1 | 3 |
| 4 个外层类，其中 2 个共含 4 个 `@Nested` | 1 | 2 |
| 同一父类的 2 个子类，加 1 个直接声明的类 | 1 | 2 |
| 3 个 `properties` 各不相同的类，各含 2 个 `@Nested` | 3 | 6 |

即使测试类不同，只要深度和其余配置相同，就会共用上下文。反过来，如果 `properties` 这类会拆分键的设置很多，那么每一种设置都会按嵌套深度各启动一个上下文。子类也受影响：在 4.2.1 上，从父类继承 `@SpringBootTest(classes = ...)` 的测试，与直接标注的测试没有共用上下文。

时间上的差别取决于应用启动有多重。我在 4.2.1 上用只有 1 个 `@Nested` 的测试，将修复前后的版本交替运行，各 6 次。空应用的中位数分别为 2.6 秒和 2.5 秒，差距淹没在测量波动中，无法区分。启动时故意等待 2 秒的应用则为 6.7 秒和 4.3 秒。这些只是在一台同时忙于其他任务的电脑上测得的参考值，并不代表一般的性能下降幅度。因此本文以启动次数为准。

## 测试会失败的情况

第一个上下文会留在缓存中。因此，如果两个上下文使用同一个外部资源，就可能冲突。这里用名称固定的 H2 内存数据库来验证。在 `pom.xml` 的 `<dependencies>` 中加入：

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-jdbc</artifactId>
</dependency>
<dependency>
  <groupId>com.h2database</groupId>
  <artifactId>h2</artifactId>
  <scope>runtime</scope>
</dependency>
```

`src/test/resources/schema.sql`

```sql
CREATE TABLE orders (id INT PRIMARY KEY);
```

`src/test/java/com/example/SharedDbTest.java`

```java
package com.example;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(classes = App.class, properties = "spring.datasource.url=jdbc:h2:mem:orders")
class SharedDbTest {
    @Test
    void outer() {}

    @Nested
    class Inner {
        @Test
        void inner() {}
    }
}
```

```sh
./run.sh 4.1.4 -Dtest=SharedDbTest
./run.sh 4.2.1 -Dtest=SharedDbTest
grep -m 1 -o 'Table "ORDERS" already exists' build.log
grep -m 1 -o 'classes = \[[^]]*\]' build.log
```

```text
boot=4.1.4 exit=0 starts=1 misses=1 : -Dtest=SharedDbTest
USES SharedDbTest -> context #1
USES Inner -> context #1
boot=4.2.1 exit=1 starts=1 misses=3 : -Dtest=SharedDbTest
USES SharedDbTest -> context #1
Table "ORDERS" already exists
classes = [com.example.App, com.example.App]
```

在 4.2.1 上，第二个上下文试图在同一个数据库中再次建表，因此失败。错误信息里也能直接看到同一个类出现两次的列表。`misses` 为 3，是因为启动失败后又查找了一次同一个上下文。这次查找也计为未命中，但 Spring 没有再次尝试启动，而是直接报错。

用 `webEnvironment = DEFINED_PORT` 固定端口的测试同样在 4.1.4 上通过，在 4.2.1 上因 `Address already in use` 失败。应用下面的方法后，两个测试都能通过。

## 解决办法：在外层类上加 `@ContextConfiguration`

在 `OrderTest` 中各加一行 import 和注解。

```java
import org.springframework.test.context.ContextConfiguration;

@SpringBootTest(classes = App.class)
@ContextConfiguration
class OrderTest {
    // The rest of the class is unchanged.
```

```sh
./run.sh 4.2.1 -Dtest=OrderTest
```

```text
boot=4.2.1 exit=0 starts=1 misses=1 : -Dtest=OrderTest
USES OrderTest -> context #1
USES Paid -> context #1
USES Refunded -> context #1
USES Cancelled -> context #1
```

有了这个注解，Framework 只为声明了它的类创建配置项，所以 `App` 也只加入一次。Spring 团队也提到这是一种[临时规避办法](https://github.com/spring-projects/spring-framework/issues/37189)。如果测试继承自共同的父类，就加在父类上。

与其他方法的对比结果如下。

| 方法 | 4.2.1 启动次数 | 加载的配置 |
| --- | --- | --- |
| 在外层类上加空的 `@ContextConfiguration` | 1 | 不变 |
| `@SpringBootTest` 加 `@ContextConfiguration(classes = App.class)` | 1 | 不变 |
| 去掉 `classes`，改为自动查找 | 1 | **可能改变** |
| 在 `@Nested` 类上重新声明 `@SpringBootTest(classes = App.class)` | 2 | 不变 |
| 外层类和 `@Nested` 类都声明 `@ContextConfiguration` | 2 | 不变 |

最后两种方法无效。在多个层级声明 `@ContextConfiguration` 时，每一层都会再次加入 `App`，[这种重复](https://github.com/spring-projects/spring-boot/issues/52919)在 4.1.4 上也会发生。

如果测试原本只指定了唯一的 `@SpringBootApplication` 类，去掉 `classes` 很简单。其他情况请留意以下差异，均已实际运行确认：

- 如果原来是 `classes = {App.class, Extra.class}`，位于组件扫描范围之外的 `Extra` 将不再加载。加上 `@Import(Extra.class)` 即可恢复。
- 原来只指定部分配置类的测试，会启动整个应用。
- 指定了 `classes` 时，测试内部的 `static` `@Configuration` 类会被忽略；去掉 `classes` 后，则只加载它，不再加载 `App`。`static` `@TestConfiguration` 类会在 `App` 之外追加加载。
- 如果测试所在的包不是 `App` 的包或其子包，会报 `Unable to find a @SpringBootConfiguration`。

## 在自己的项目中检查

先打开缓存日志。使用环境变量，无需修改代码。

```sh
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_TEST_CONTEXT_CACHE=debug mvn test -Dtest=OrderTest | grep -o 'missCount = [0-9]*' | tail -n 1
```

`missCount` 是在缓存中没有找到上下文的次数，每个 JVM 单独计数。如果没有上下文启动失败，它就等于新启动的次数。请比较升级前后的值。如果没有任何输出，说明日志没有打开，或者没有运行 Spring 测试，不能当作正常。

对需要持续关注的测试，可以加一个检查上下文数量的测试。它会用到前面的 `ContextRecorder`。移到自己的项目时，还要加上 `spring.factories` 中的注册和 `junit-platform-launcher` 测试依赖，并把两个类放在同一个包中。

`src/test/java/com/example/ContextCountTest.java`

```java
package com.example;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.platform.engine.discovery.DiscoverySelectors.selectClass;

import org.junit.jupiter.api.Test;
import org.junit.platform.launcher.core.LauncherDiscoveryRequestBuilder;
import org.junit.platform.launcher.core.LauncherFactory;
import org.junit.platform.launcher.listeners.SummaryGeneratingListener;

class ContextCountTest {
    @Test
    void orderTestUsesOneContext() {
        assertThat(countContexts(OrderTest.class)).isEqualTo(1);
    }

    static int countContexts(Class<?> testClass) {
        ContextRecorder.USED.clear();
        var result = new SummaryGeneratingListener();
        var request = LauncherDiscoveryRequestBuilder.request().selectors(selectClass(testClass)).build();
        LauncherFactory.create().execute(request, result);

        // A run that measured nothing must not pass.
        assertThat(result.getSummary().getTotalFailureCount()).as("failures").isZero();
        assertThat(result.getSummary().getTestsSucceededCount()).as("tests that passed").isPositive();
        assertThat(ContextRecorder.USED).as("recorded contexts").isNotEmpty();
        return ContextRecorder.USED.size();
    }
}
```

它会实际运行指定的测试（包括 `@Nested`），并检查是否只使用了一个上下文。只要有测试失败、没有任何测试通过，或没有记录到上下文，它就会失败。但如果只有 `@Nested` 类被禁用，仅凭外层测试就会得到 1 并通过，这种情况检查不出来。

```sh
./run.sh 4.2.1 -Dtest=ContextCountTest
```

| 情况（Boot 4.2.1） | 结果 |
| --- | --- |
| 有 `@ContextConfiguration` | 通过 |
| 没有 `@ContextConfiguration` | 失败：`expected: 1` / `but was: 3` |
| 没有 `spring.factories` | 失败：`[recorded contexts]` |
| `OrderTest` 带有 `@Disabled` | 失败：`[tests that passed]` |

`ContextRecorder` 使用静态列表，因此不适合在同一个 JVM 中并行运行测试的项目。我没有在 Gradle 上运行过。

如果自己编写比较代码，不要在 `@Nested` 类中读取外层类的 `@Autowired` 字段。在 4.2.1 上，明明启动了两个上下文，用 `==` 比较两个字段的结果却是 `true`。这是因为运行 `@Nested` 测试时，外层实例也会被注入内层上下文的 bean。

## 小结

- 升级到 4.2 之前，找出使用 `@SpringBootTest(classes = ...)`，并且带有 `@Nested` 或继承关系的测试。
- 只在一处加 `@ContextConfiguration`：最外层类或共同的父类。
- 比较升级前后的 `missCount`。

如果使用 Maven Failsafe，也请一并检查同一次升级中 [`-DskipTests` 行为的变化](/zh-CN/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)。

实验结束后删除文件夹。

```sh
cd .. && rm -rf nested-lab
```
