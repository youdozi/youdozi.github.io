---
{
  "language": "ko",
  "translationKey": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "routeSlug": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "title": "Spring Boot 4.2로 올렸더니 @Nested 테스트에서 앱이 한 번 더 뜬다",
  "description": "Spring Boot 4.2에서는 @SpringBootTest(classes = ...) 안의 @Nested 테스트가 컨텍스트를 재사용하지 못합니다. 4.1.4와 4.2.1을 비교하고, 애너테이션 한 줄로 고치는 방법과 컨텍스트 수를 검사하는 테스트를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1, Java 21.0.1, Maven 3.10.0에서 Spring Boot 4.1.4, 4.2.0, 4.2.1과 Spring Framework 7.0.12, 7.1.0, 7.1.1을 실행했습니다. Gradle, Windows와 Linux, 병렬 테스트 실행은 시험하지 않았습니다.",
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

Spring Boot 4.2에서는 `@SpringBootTest(classes = ...)`를 붙인 테스트 안의 `@Nested` 클래스가 바깥 클래스의 애플리케이션을 재사용하지 못하고 하나 더 띄웁니다. 2026년 12월 24일 기준 최신 정식판인 4.2.1에서도 재현됩니다. 테스트는 대체로 통과하므로 시작 로그를 세어 보기 전에는 알아채기 어렵습니다.

**바깥 클래스에 빈 `@ContextConfiguration`을 한 줄 추가하면 다시 한 번만 뜹니다.** `classes`는 그대로 두면 되고, 시험한 구성에서는 불러오는 빈 정의 수도 같았습니다.

```java
@SpringBootTest(classes = App.class)
@ContextConfiguration
class OrderTest {
```

다음 조건을 모두 만족할 때만 해당합니다.

- Spring Framework 7.1을 쓴다. Boot 4.2가 기본으로 관리하는 버전입니다.
- `@SpringBootTest`에 `classes`를 지정했다.
- 그 설정을 `@Nested` 클래스나 하위 클래스가 물려받는다.
- 테스트 클래스와 그 바깥·상위 클래스 어디에도 `@ContextConfiguration`이 없다.

하위 클래스만 있고 상속 깊이가 모두 같다면 키도 같아서 추가로 뜨지 않습니다.

[Spring Boot 이슈 #52905](https://github.com/spring-projects/spring-boot/issues/52905)는 아직 열려 있습니다. 수정된 버전이 나오면 추가한 줄을 지워도 되는지 아래 테스트로 확인할 수 있습니다.

## 캐시 키가 달라지는 이유

Spring 테스트는 한 번 띄운 `ApplicationContext`를 [JVM 안의 캐시](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html)에 넣고, 설정이 같은 테스트끼리 함께 씁니다. 설정 클래스 목록, 프로퍼티, 프로파일 등을 묶은 값이 캐시 키입니다. 하나라도 다르면 새로 띄웁니다.

![@Nested 클래스 Paid의 캐시 키가 정해지는 흐름. 바깥 클래스에 @ContextConfiguration이 있으면 설정 항목은 1개다. 없으면 Spring Framework 버전에 따라 갈린다. 7.0은 항목 1개, 7.1은 Paid와 OrderTest 몫으로 2개를 만든다. Boot가 항목마다 App을 넣으므로 키는 각각 [App]과 [App, App]이 된다. [App]은 OrderTest의 키와 같아 컨텍스트를 재사용하고, [App, App]은 달라서 새로 시작한다.](/assets/img/architecture/2026-12-24-spring-boot-4-2-nested-context-reuse-ko.svg)

Framework 7.1은 테스트 클래스뿐 아니라 상위 클래스와 바깥 클래스마다 설정 항목을 만듭니다. [기본 설정을 빠뜨리던 버그](https://github.com/spring-projects/spring-framework/issues/31456)를 고친 결과입니다. 그런데 Boot는 `classes`에 적힌 클래스를 모든 항목에 넣습니다. 그래서 바깥 클래스의 목록은 `[App]`, 한 단계 안쪽은 `[App, App]`이 됩니다.

`SpringApplication`은 중복된 클래스를 무시하므로 앱의 내용은 같고 키만 다릅니다. 이 설명은 [Spring 팀의 분석](https://github.com/spring-projects/spring-boot/issues/52905#issuecomment-7459926339)을 따른 것이고, 아래 실행 결과와도 맞습니다.

## 실습 준비

Java 17 이상, Maven, Bash, Perl이 필요합니다. 결과는 macOS 27.2.1, Java 21.0.1, Maven 3.10.0에서 얻었습니다.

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

`src/main/java/com/example/App.java`는 시작이 끝날 때마다 `APP-START`를 출력합니다.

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

`src/test/java/com/example/OrderTest.java`에는 나란한 `@Nested` 두 개와 두 단계로 중첩한 클래스 하나가 있습니다.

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

`src/test/java/com/example/ContextRecorder.java`는 테스트마다 어떤 컨텍스트를 썼는지 객체 동일성으로 구분해 번호를 붙입니다.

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

이 리스너를 모든 Spring 테스트에 등록합니다.

`src/test/resources/META-INF/spring.factories`

```properties
org.springframework.test.context.TestExecutionListener=com.example.ContextRecorder
```

`run.sh`는 Boot 버전을 바꿔 테스트하고, 앱 시작 횟수와 캐시 통계의 `missCount`를 출력합니다.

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

## 4.1.4와 4.2.1 비교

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

4.1.4에서는 한 번, 4.2.1에서는 세 번 시작했습니다. 나란히 있는 `Paid`와 `Cancelled`는 2번 컨텍스트를 함께 썼고, 한 단계 더 안쪽인 `Refunded`만 3번을 새로 띄웠습니다.

이제 Boot는 그대로 두고 Framework 버전만 바꿉니다.

```sh
./run.sh 4.2.1 -Dtest=OrderTest -Dspring-framework.version=7.0.12
./run.sh 4.1.4 -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

다음은 각 실행의 첫 줄입니다.

```text
boot=4.2.1 exit=0 starts=1 misses=1 : -Dtest=OrderTest -Dspring-framework.version=7.0.12
boot=4.1.4 exit=0 starts=3 misses=3 : -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

Boot 4.2.1도 Framework 7.0.12에서는 한 번, Boot 4.1.4도 Framework 7.1.1에서는 세 번 시작했습니다. Framework 7.1이 계기라는 뜻입니다. 원인을 가르려고 바꿔 본 조합이니 해결책으로 쓰지는 마세요.

## `@Nested`마다 하나씩 늘지는 않는다

추가로 뜨는 수는 `@Nested` 클래스 수가 아니라 **서로 다른 키의 수**로 정해집니다. 같은 방식으로 테스트를 더 만들어 구성마다 JVM 하나에서 실행했습니다. 4.2.0의 결과는 4.2.1과 같았습니다.

| 구성 (모두 `classes = App.class`) | 4.1.4 | 4.2.1 |
| --- | --- | --- |
| `@Nested` 1개 | 1 | 2 |
| 나란한 `@Nested` 3개 | 1 | 2 |
| 두 단계로 중첩한 `@Nested` | 1 | 3 |
| 바깥 클래스 4개, 그중 2개에 `@Nested` 총 4개 | 1 | 2 |
| 공통 부모의 하위 클래스 2개와 직접 선언한 클래스 1개 | 1 | 2 |
| `properties`가 서로 다른 클래스 3개, 각각 `@Nested` 2개 | 3 | 6 |

테스트 클래스가 달라도 깊이와 나머지 설정이 같으면 컨텍스트를 공유합니다. 반대로 `properties`처럼 키를 나누는 설정이 많으면, 그 키마다 깊이별로 늘어납니다. 하위 클래스도 영향을 받습니다. `@SpringBootTest(classes = ...)`를 부모에 둔 테스트와 직접 붙인 테스트는 4.2.1에서 컨텍스트를 공유하지 못했습니다.

시간 차이는 앱 시작이 얼마나 무거운지에 달려 있습니다. 4.2.1에서 `@Nested`가 1개인 테스트를 수정 전후로 번갈아 6번씩 실행했습니다. 빈 앱의 중앙값은 2.6초와 2.5초로, 측정값의 흔들림에 묻혀 구분되지 않았습니다. 시작할 때 일부러 2초를 기다리게 한 앱은 6.7초와 4.3초였습니다. 다른 작업으로 바쁜 컴퓨터에서 잰 참고값이며, 일반적인 성능 저하율이 아닙니다. 그래서 이 글은 시작 횟수를 기준으로 삼습니다.

## 테스트가 깨지는 경우

첫 번째 컨텍스트는 캐시에 남아 있습니다. 그래서 두 컨텍스트가 같은 외부 자원을 쓰면 충돌할 수 있습니다. 이름을 고정한 H2 메모리 DB로 확인합니다. `pom.xml`의 `<dependencies>`에 추가합니다.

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

4.2.1에서는 두 번째 컨텍스트가 같은 DB에 테이블을 다시 만들려다 실패했습니다. 오류 메시지에 클래스가 두 번 적힌 목록도 그대로 보입니다. `misses`가 3인 것은 실패한 뒤 같은 컨텍스트를 다시 찾은 조회까지 세기 때문입니다. 이때 Spring은 다시 띄우지 않고 바로 오류를 냅니다.

`webEnvironment = DEFINED_PORT`로 포트를 고정한 테스트도 4.1.4에서는 통과하고 4.2.1에서는 `Address already in use`로 실패했습니다. 두 테스트 모두 아래 방법을 적용하면 통과합니다.

## 해결: 바깥 클래스에 `@ContextConfiguration` 추가

`OrderTest`에 import와 애너테이션을 한 줄씩 추가합니다.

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

이 애너테이션이 있으면 Framework는 선언한 클래스 몫의 설정 항목만 만듭니다. 그래서 `App`도 한 번만 들어갑니다. Spring 팀도 [임시 우회책](https://github.com/spring-projects/spring-framework/issues/37189)으로 언급한 방법입니다. 공통 부모를 상속하는 구조라면 부모에 붙입니다.

다른 방법과 비교한 결과입니다.

| 방법 | 4.2.1 시작 횟수 | 불러오는 설정 |
| --- | --- | --- |
| 바깥 클래스에 빈 `@ContextConfiguration` 추가 | 1 | 그대로 |
| `@SpringBootTest`와 `@ContextConfiguration(classes = App.class)` | 1 | 그대로 |
| `classes`를 빼고 자동으로 찾기 | 1 | **달라질 수 있음** |
| `@Nested` 클래스에 `@SpringBootTest(classes = App.class)` 다시 선언 | 2 | 그대로 |
| 바깥과 `@Nested` 양쪽에 `@ContextConfiguration` 선언 | 2 | 그대로 |

마지막 두 방법은 효과가 없습니다. `@ContextConfiguration`을 여러 단계에 선언하면 단계마다 `App`이 다시 들어가며, [이 중복](https://github.com/spring-projects/spring-boot/issues/52919)은 4.1.4에서도 발생했습니다.

`classes`를 빼는 방법은 `@SpringBootApplication` 하나만 지정했던 테스트라면 간단합니다. 그 밖에는 다음 차이를 확인하세요. 모두 실행해 본 결과입니다.

- `classes = {App.class, Extra.class}`였다면 컴포넌트 스캔 범위 밖의 `Extra`가 빠집니다. `@Import(Extra.class)`를 붙이면 다시 들어옵니다.
- 일부 설정 클래스만 지정했던 테스트는 앱 전체를 띄웁니다.
- 테스트 안의 `static` `@Configuration` 클래스는 `classes`가 있으면 무시되지만, `classes`를 빼면 그것만 불러오고 `App`은 빠집니다. `static` `@TestConfiguration`은 `App`에 더해집니다.
- 테스트 패키지가 `App`의 패키지나 그 아래가 아니면 `Unable to find a @SpringBootConfiguration` 오류가 납니다.

## 내 프로젝트에서 확인하기

먼저 캐시 로그를 켭니다. 환경 변수라 코드를 고치지 않아도 됩니다.

```sh
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_TEST_CONTEXT_CACHE=debug mvn test -Dtest=OrderTest | grep -o 'missCount = [0-9]*' | tail -n 1
```

`missCount`는 캐시에서 컨텍스트를 찾지 못한 횟수이며 JVM마다 따로 셉니다. 시작에 실패한 컨텍스트가 없다면 새로 띄운 횟수와 같습니다. 업그레이드 전후의 값을 비교하세요. 아무것도 출력되지 않으면 로그가 켜지지 않았거나 Spring 테스트가 실행되지 않은 것이므로 정상으로 보면 안 됩니다.

계속 지켜볼 테스트에는 컨텍스트 수를 검사하는 테스트를 둡니다. 앞에서 만든 `ContextRecorder`를 사용합니다. 자기 프로젝트로 옮길 때는 `spring.factories` 등록과 `junit-platform-launcher` 테스트 의존성도 함께 추가하고, 두 클래스를 같은 패키지에 두세요.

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

지정한 테스트를 `@Nested`까지 실제로 실행하고, 사용한 컨텍스트가 하나인지 봅니다. 실패한 테스트가 있거나, 통과한 테스트가 없거나, 기록된 컨텍스트가 없으면 실패합니다. 다만 `@Nested` 클래스만 비활성화되면 바깥 테스트만으로 통과하므로 이 경우는 잡지 못합니다.

```sh
./run.sh 4.2.1 -Dtest=ContextCountTest
```

| 상황 (Boot 4.2.1) | 결과 |
| --- | --- |
| `@ContextConfiguration` 있음 | 통과 |
| `@ContextConfiguration` 없음 | 실패: `expected: 1` / `but was: 3` |
| `spring.factories` 없음 | 실패: `[recorded contexts]` |
| `OrderTest`가 `@Disabled` | 실패: `[tests that passed]` |

`ContextRecorder`는 정적 목록을 쓰므로 테스트를 한 JVM에서 병렬로 실행하는 프로젝트에는 맞지 않습니다. Gradle에서는 실행해 보지 않았습니다.

직접 비교하는 코드를 쓸 때는 바깥 클래스의 `@Autowired` 필드를 `@Nested` 안에서 읽지 마세요. 4.2.1에서 컨텍스트가 두 개 떴는데도 두 필드의 `==` 비교는 `true`였습니다. `@Nested` 테스트를 실행할 때 바깥 인스턴스에도 안쪽 컨텍스트의 빈이 주입되기 때문입니다.

## 정리

- 4.2로 올리기 전에 `@SpringBootTest(classes = ...)`를 쓰면서 `@Nested`나 상속이 있는 테스트를 찾습니다.
- 가장 바깥 클래스나 공통 부모 한 곳에만 `@ContextConfiguration`을 추가합니다.
- 업그레이드 전후의 `missCount`를 비교합니다.

Maven Failsafe를 쓴다면 같은 업그레이드에서 [`-DskipTests`의 동작이 바뀌는 문제](/ko/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)도 함께 확인하세요.

실습이 끝나면 폴더를 지웁니다.

```sh
cd .. && rm -rf nested-lab
```
