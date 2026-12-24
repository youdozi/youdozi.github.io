---
{
  "language": "en",
  "translationKey": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "routeSlug": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "title": "Spring Boot 4.2: @Nested Tests Start Your Application Again",
  "description": "On Spring Boot 4.2, @Nested tests inside @SpringBootTest(classes = ...) miss the context cache. Compare 4.1.4 with 4.2.1, fix it with one annotation, and add a test that checks the number of contexts.",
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
  "reviewScope": "Ran Spring Boot 4.1.4, 4.2.0 and 4.2.1 with Spring Framework 7.0.12, 7.1.0 and 7.1.1 on macOS 27.2.1, Java 21.0.1 and Maven 3.10.0. Gradle, Windows, Linux and parallel test execution were not tested.",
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

In Spring Boot 4.2, a `@Nested` class inside a test annotated with `@SpringBootTest(classes = ...)` no longer reuses the outer class's application and starts another one. I reproduced this on 4.2.1, the latest stable release as of December 24, 2026. The tests usually still pass, so it is easy to miss until you count the startups in the log.

**Adding an empty `@ContextConfiguration` to the outer class brings it back to a single start.** You can leave `classes` as it is. In the setups I tested, the number of loaded bean definitions stayed the same too.

```java
@SpringBootTest(classes = App.class)
@ContextConfiguration
class OrderTest {
```

You are affected only if all of these are true:

- You use Spring Framework 7.1, the version line that Boot 4.2 manages by default.
- `@SpringBootTest` specifies `classes`.
- A `@Nested` class or a subclass inherits that configuration.
- `@ContextConfiguration` does not appear on the test class or on any of its outer classes or superclasses.

If you only have subclasses and they are all at the same inheritance depth, they share a key and nothing extra starts.

[Spring Boot issue #52905](https://github.com/spring-projects/spring-boot/issues/52905) is still open. Once a fixed version is out, the context-count test below can tell you whether the extra line is safe to remove.

## Why the cache key changes

Spring's test support puts each `ApplicationContext` it starts into a [cache inside the JVM](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html) and shares it among tests with the same configuration. The cache key combines the list of configuration classes, properties, profiles and more. If any part differs, a new context starts.

![How the cache key of the @Nested class Paid is built. If the outer class has @ContextConfiguration, there is 1 configuration entry. If not, the Spring Framework version decides: 7.0 creates 1 entry, and 7.1 creates 2, one for Paid and one for OrderTest. Boot adds App to each entry, so the keys become [App] and [App, App]. [App] equals the key of OrderTest, so the context is reused. [App, App] differs, so a new context starts.](/assets/img/architecture/2026-12-24-spring-boot-4-2-nested-context-reuse-en.svg)

Framework 7.1 creates a configuration entry not only for the test class but also for each superclass and outer class. This came with the fix for [a bug that left default configuration undetected](https://github.com/spring-projects/spring-framework/issues/31456). Boot, however, adds the classes listed in `classes` to every entry. The list is therefore `[App]` for the outer class and `[App, App]` one level down.

`SpringApplication` ignores duplicate classes, so the application is the same and only the key differs. This explanation follows [the Spring team's analysis](https://github.com/spring-projects/spring-boot/issues/52905#issuecomment-7459926339), and the results below agree with it.

## Set up the lab

You need Java 17 or later, Maven, Bash and Perl. I ran everything on macOS 27.2.1 with Java 21.0.1 and Maven 3.10.0.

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

`src/main/java/com/example/App.java` prints `APP-START` every time it finishes starting.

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

`src/test/java/com/example/OrderTest.java` has two sibling `@Nested` classes and one class nested two levels deep.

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

`src/test/java/com/example/ContextRecorder.java` numbers the contexts by object identity and prints which one each test used.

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

Register the listener for all Spring tests.

`src/test/resources/META-INF/spring.factories`

```properties
org.springframework.test.context.TestExecutionListener=com.example.ContextRecorder
```

`run.sh` switches the Boot version, runs the tests, and prints the number of application starts and the `missCount` from the cache statistics.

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

## Compare 4.1.4 and 4.2.1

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

The application started once on 4.1.4 and three times on 4.2.1. The siblings `Paid` and `Cancelled` shared context #2. Only `Refunded`, one level deeper, started context #3.

Now keep Boot fixed and change only the Framework version.

```sh
./run.sh 4.2.1 -Dtest=OrderTest -Dspring-framework.version=7.0.12
./run.sh 4.1.4 -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

These are the first lines of each run:

```text
boot=4.2.1 exit=0 starts=1 misses=1 : -Dtest=OrderTest -Dspring-framework.version=7.0.12
boot=4.1.4 exit=0 starts=3 misses=3 : -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

Boot 4.2.1 started once with Framework 7.0.12, and Boot 4.1.4 started three times with Framework 7.1.1. So Framework 7.1 is the trigger. I mixed these versions only to isolate the cause. Do not use the combinations as a fix.

## It is not one extra start per `@Nested` class

The number of extra starts depends on **how many distinct keys there are**, not on how many `@Nested` classes you have. I wrote more tests in the same style and ran each setup in a single JVM. The results on 4.2.0 matched those on 4.2.1.

| Setup (all with `classes = App.class`) | 4.1.4 | 4.2.1 |
| --- | --- | --- |
| 1 `@Nested` class | 1 | 2 |
| 3 sibling `@Nested` classes | 1 | 2 |
| `@Nested` classes two levels deep | 1 | 3 |
| 4 outer classes, 2 of which have 4 `@Nested` classes in total | 1 | 2 |
| 2 subclasses of a common base and 1 directly annotated class | 1 | 2 |
| 3 classes with different `properties`, each with 2 `@Nested` classes | 3 | 6 |

Different test classes still share a context when their depth and the rest of their configuration match. Settings such as `properties` split the key, and each distinct value then starts one context per nesting depth. Subclasses are affected as well. On 4.2.1, tests that inherit `@SpringBootTest(classes = ...)` from a base class did not share a context with a test that declares it directly.

The time cost depends on how heavy your application's startup is. On 4.2.1, I ran a test with one `@Nested` class six times each without and with the fix, alternating between them. For an empty application the medians were 2.6 and 2.5 seconds, a gap too small to tell apart from the variation between runs. For an application that deliberately waits 2 seconds at startup, they were 6.7 and 4.3 seconds. These are rough figures from a computer that was busy with other work, not a general slowdown rate. That is why this article goes by the number of starts.

## When tests break

The first context stays in the cache. If both contexts use the same external resource, they can collide. An in-memory H2 database with a fixed name shows this. Add these to `<dependencies>` in `pom.xml`.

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

On 4.2.1, the second context failed when it tried to create the table again in the same database. The error message also shows the list with the class in it twice. `misses` is 3 because Spring looked up the failed context once more. It counted that lookup as a miss but did not try to start the context again.

A test with a fixed port through `webEnvironment = DEFINED_PORT` also passed on 4.1.4 and failed on 4.2.1 with `Address already in use`. Both tests pass with the fix below.

## Fix: add `@ContextConfiguration` to the outer class

Add one import and one annotation to `OrderTest`.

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

With this annotation present, Framework creates entries only for the classes that declare it, so `App` is added once. The Spring team also mentions this as an [interim workaround](https://github.com/spring-projects/spring-framework/issues/37189). If your tests inherit from a common base class, put it on the base class.

Here is how the alternatives compare.

| Approach | Starts on 4.2.1 | Loaded configuration |
| --- | --- | --- |
| Add an empty `@ContextConfiguration` to the outer class | 1 | Unchanged |
| `@SpringBootTest` with `@ContextConfiguration(classes = App.class)` | 1 | Unchanged |
| Remove `classes` and rely on auto-detection | 1 | **May change** |
| Repeat `@SpringBootTest(classes = App.class)` on the `@Nested` class | 2 | Unchanged |
| Declare `@ContextConfiguration` on both the outer and `@Nested` classes | 2 | Unchanged |

The last two do not help. Declaring `@ContextConfiguration` at several levels adds `App` again at each level, and [that duplication](https://github.com/spring-projects/spring-boot/issues/52919) happened on 4.1.4 too.

Removing `classes` is simple if the test only pointed to your single `@SpringBootApplication` class. Otherwise, check for these differences, all of which I confirmed by running them:

- With `classes = {App.class, Extra.class}`, an `Extra` outside the component scan is no longer loaded. Adding `@Import(Extra.class)` brings it back.
- A test that listed only a few configuration classes now starts the whole application.
- A `static` `@Configuration` class inside the test is ignored while `classes` is set. Without `classes`, it is the only one loaded, and `App` is left out. A `static` `@TestConfiguration` class is added on top of `App`.
- If the test's package is not the package of `App` or below it, you get `Unable to find a @SpringBootConfiguration`.

## Check your own project

First turn on the cache log. An environment variable does it without any code change.

```sh
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_TEST_CONTEXT_CACHE=debug mvn test -Dtest=OrderTest | grep -o 'missCount = [0-9]*' | tail -n 1
```

`missCount` is the number of cache lookups that found no context, counted separately in each JVM. If no context fails to start, it equals the number of contexts started. Compare the value before and after the upgrade. If nothing is printed, either the log is off or no Spring test ran, so do not read that as a good result.

For tests you want to keep an eye on, add a test that checks the number of contexts. It uses the `ContextRecorder` from above. In your own project, also add the `spring.factories` entry and the `junit-platform-launcher` test dependency, and keep both classes in the same package.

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

It really runs the given test, including its `@Nested` classes, and checks that only one context was used. It fails if any test fails, if no test passes, or if no context was recorded. It does not catch the case where only the `@Nested` classes are disabled, because the outer test alone still gives a count of 1.

```sh
./run.sh 4.2.1 -Dtest=ContextCountTest
```

| Situation (Boot 4.2.1) | Result |
| --- | --- |
| With `@ContextConfiguration` | Passes |
| Without `@ContextConfiguration` | Fails: `expected: 1` / `but was: 3` |
| Without `spring.factories` | Fails: `[recorded contexts]` |
| `OrderTest` is `@Disabled` | Fails: `[tests that passed]` |

`ContextRecorder` uses a static list, so it does not suit projects that run tests in parallel within one JVM. I did not try this with Gradle.

If you write your own comparison, do not read the outer class's `@Autowired` field from inside a `@Nested` class. On 4.2.1, comparing the two fields with `==` gave `true` even though two contexts had started. When a `@Nested` test runs, the outer instance is also injected with beans from the inner context.

## Summary

- Before moving to 4.2, look for tests that use `@SpringBootTest(classes = ...)` together with `@Nested` or inheritance.
- Add `@ContextConfiguration` in one place only: the outermost class or the common base class.
- Compare `missCount` before and after the upgrade.

If you use Maven Failsafe, also check [how `-DskipTests` changes](/en/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/) in the same upgrade.

Delete the folder when you are done.

```sh
cd .. && rm -rf nested-lab
```
