---
{
  "language": "ko",
  "translationKey": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "routeSlug": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "title": "Spring Boot 4.2로 올렸더니 -DskipTests인데 통합 테스트가 돈다",
  "description": "Spring Boot 4.2의 Failsafe 3.6.1에서는 -DskipTests가 통합 테스트를 건너뛰지 않습니다. 4.1.4와 4.2.1을 옵션별로 비교하고, 이전 동작을 유지하는 POM 설정과 CI 점검 스크립트를 제공합니다.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "maven",
    "failsafe",
    "integration-test",
    "ci"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T08:21:31+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1, Java 21.0.1, Maven 3.10.0에서 Spring Boot 4.1.4와 4.2.1, Failsafe 3.5.6·3.6.0·3.6.1·3.7.0을 실행했습니다. 스크립트는 Maven 3.8.8과 3.9.5에서도 확인했습니다. deploy, Windows와 Linux, 보고서 경로를 바꾼 프로젝트, 병렬 빌드는 시험하지 않았습니다.",
  "reviewSources": [
    "https://github.com/apache/maven-surefire/pull/3371",
    "https://maven.apache.org/surefire/maven-surefire-plugin/whats-new-3-6-x.html",
    "https://maven.apache.org/surefire/maven-failsafe-plugin/examples/skipping-tests.html",
    "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes",
    "https://github.com/apache/maven-surefire/issues/3465",
    "https://github.com/apache/maven-surefire/pull/3466",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.1/spring-boot-dependencies-4.2.1.pom"
  ]
}
---

Spring Boot를 4.1에서 4.2로 올리면 `mvn verify -DskipTests`가 통합 테스트를 실행할 수 있습니다. Boot가 관리하는 Maven Failsafe 플러그인이 3.5.6에서 3.6.1로 바뀌고, **Failsafe 3.6.0부터는 `-DskipTests`가 단위 테스트만 건너뛰기 때문입니다.** 버그가 아니라 [의도된 변경](https://github.com/apache/maven-surefire/pull/3371)입니다.

- 둘 다 건너뛰려면 **`-DskipTests -DskipITs`**를 함께 줍니다. 4.1.4와 4.2.1에서 결과가 같았으므로 업그레이드 전에 미리 바꿔도 됩니다.
- 명령을 바꾸기 어렵다면 POM의 `<properties>`에 두 줄을 넣어 이전 동작을 유지할 수 있습니다.

다음 조건을 모두 만족하는 Maven 프로젝트에만 해당합니다. Gradle 프로젝트와는 관계없습니다.

- POM에 `maven-failsafe-plugin`을 선언했다.
- 버전을 직접 적지 않고 `spring-boot-starter-parent`가 정한 버전을 쓴다. 직접 3.6.0 이상으로 올린 경우도 같습니다.
- `verify`, `install`, `deploy`처럼 통합 테스트 단계를 지나는 명령을 쓴다. `mvn package`는 그 전에 끝납니다.

실행 결과는 2026년 12월 24일 macOS 27.2.1, Java 21.0.1, Maven 3.10.0에서 얻었습니다. 두 스크립트는 Maven 3.8.8과 3.9.5에서도 확인했습니다.

## 어디서 갈리나

Surefire와 Failsafe는 같은 저장소에서 개발되는 두 플러그인입니다. Surefire는 `test` 단계에서 `*Test` 같은 단위 테스트를, Failsafe는 패키징이 끝난 뒤 `integration-test` 단계에서 `*IT` 같은 통합 테스트를 실행합니다.

![mvn verify -DskipTests의 실행 흐름. test 단계에서 Surefire가 단위 테스트를 건너뛰고, package 단계에서 jar를 만든다. mvn package는 여기서 끝난다. integration-test 단계에서는 Failsafe 버전에 따라 갈린다. 3.6.0 미만이면 통합 테스트를 건너뛴다. 3.6.0 이상이면 skipITs가 true인지 보고, 예이면 건너뛰고 아니요이면 통합 테스트를 실행한다.](/assets/img/architecture/2026-12-24-spring-boot-4-2-failsafe-skiptests-ko.svg)

[3.6 변경 안내](https://maven.apache.org/surefire/maven-surefire-plugin/whats-new-3-6-x.html)와 [Failsafe 문서](https://maven.apache.org/surefire/maven-failsafe-plugin/examples/skipping-tests.html)에는 이 변경이 적혀 있습니다. 반면 [Spring Boot 4.2 릴리스 노트](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes)에서는 Failsafe 3.6.1로 올렸다는 항목만 있고 `-DskipTests` 이야기는 찾지 못했습니다(12월 24일 확인).

## 실습 준비

Java 17 이상, Maven, Bash, Perl이 필요합니다.

```sh
mkdir failsafe-lab && cd failsafe-lab
mkdir -p src/main/java/com/example src/test/java/com/example/it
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
  <artifactId>failsafe-lab</artifactId>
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
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-failsafe-plugin</artifactId>
        <executions>
          <execution>
            <goals>
              <goal>integration-test</goal>
              <goal>verify</goal>
            </goals>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/com/example/App.java`

```java
package com.example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication.run(App.class, args);
    }
}
```

두 테스트는 실행되면 `target`에 흔적 파일을 남깁니다.

`src/test/java/com/example/AppTest.java`

```java
package com.example;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class AppTest {
    @Test
    void leavesATrace() throws Exception {
        Files.writeString(Path.of("target", "unit-ran.txt"), "yes");
    }
}
```

`src/test/java/com/example/it/AppIT.java`

```java
package com.example.it;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class AppIT {
    @Test
    void leavesATrace() throws Exception {
        Files.writeString(Path.of("target", "it-ran.txt"), "yes");
    }
}
```

`run.sh`는 부모 버전을 바꾸고 `clean`부터 빌드한 뒤, 흔적 파일과 XML 보고서 수로 실행 여부를 판정합니다.

```bash
#!/usr/bin/env bash
# Usage: ./run.sh <Spring Boot version> <Maven arguments...>
set -euo pipefail
boot=$1
shift
perl -0pi -e "s|(spring-boot-starter-parent</artifactId>\s*<version>)[^<]+|\${1}$boot|" pom.xml

status=0
mvn -B clean "$@" >build.log 2>&1 || status=$?

ran() { if [ -f "target/$1" ]; then echo yes; else echo no; fi; }
reports() { find "target/$1" -name 'TEST-*.xml' 2>/dev/null | wc -l | tr -d ' '; }
failsafe=$(sed -nE 's/.*--- (maven-failsafe-plugin|failsafe):([^:]+):integration-test.*/\2/p' build.log)
echo "boot=$boot failsafe=${failsafe:-none} exit=$status unit=$(ran unit-ran.txt)/$(reports surefire-reports) it=$(ran it-ran.txt)/$(reports failsafe-reports) : $*"
```

## 4.1.4와 4.2.1 비교

```sh
chmod +x run.sh
for boot in 4.1.4 4.2.1; do
  ./run.sh $boot verify
  ./run.sh $boot verify -DskipTests
  ./run.sh $boot verify -DskipITs
  ./run.sh $boot verify -DskipTests -DskipITs
  ./run.sh $boot verify -Dmaven.test.skip=true
done
```

```text
boot=4.1.4 failsafe=3.5.6 exit=0 unit=yes/1 it=yes/1 : verify
boot=4.1.4 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -DskipTests
boot=4.1.4 failsafe=3.5.6 exit=0 unit=yes/1 it=no/0 : verify -DskipITs
boot=4.1.4 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -DskipTests -DskipITs
boot=4.1.4 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -Dmaven.test.skip=true
boot=4.2.1 failsafe=3.6.1 exit=0 unit=yes/1 it=yes/1 : verify
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=yes/1 : verify -DskipTests
boot=4.2.1 failsafe=3.6.1 exit=0 unit=yes/1 it=no/0 : verify -DskipITs
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=no/0 : verify -DskipTests -DskipITs
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=no/0 : verify -Dmaven.test.skip=true
```

`yes/1`은 흔적 파일이 있고 보고서가 1개, `no/0`은 둘 다 없다는 뜻입니다. `failsafe`는 로그에서 읽은 실제 플러그인 버전입니다.

| 옵션 | 4.1.4 단위 | 4.1.4 통합 | 4.2.1 단위 | 4.2.1 통합 |
| --- | --- | --- | --- | --- |
| 없음 | 실행 | 실행 | 실행 | 실행 |
| `-DskipTests` | 건너뜀 | 건너뜀 | 건너뜀 | **실행** |
| `-DskipITs` | 실행 | 건너뜀 | 실행 | 건너뜀 |
| `-DskipTests -DskipITs` | 건너뜀 | 건너뜀 | 건너뜀 | 건너뜀 |
| `-Dmaven.test.skip=true` | 건너뜀 | 건너뜀 | 건너뜀 | 건너뜀 |

달라진 것은 `-DskipTests` 한 줄뿐입니다. 종료 코드는 모두 0이라, 통합 테스트가 통과하는 환경에서는 빌드가 길어진 것 말고는 눈치채기 어렵습니다. 배포 작업에 테스트용 DB나 외부 서비스가 없다면 이 단계에서 실패할 수 있습니다.

## 원인은 Failsafe 버전

Boot는 4.2.1로 두고 Failsafe 버전만 바꿉니다. `mvn package`도 함께 확인합니다.

```sh
for v in 3.5.6 3.6.0 3.6.1 3.7.0; do
  ./run.sh 4.2.1 verify -DskipTests -Dmaven-failsafe-plugin.version=$v
done
./run.sh 4.2.1 package
```

```text
boot=4.2.1 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.5.6
boot=4.2.1 failsafe=3.6.0 exit=0 unit=no/0 it=yes/1 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.6.0
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=yes/1 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.6.1
boot=4.2.1 failsafe=3.7.0 exit=0 unit=no/0 it=yes/1 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.7.0
boot=4.2.1 failsafe=none exit=0 unit=yes/1 it=no/0 : package
```

같은 Boot 4.2.1에서도 3.5.6이면 건너뛰고, 3.6.0부터 3.7.0까지는 실행했습니다. `package`에서는 Failsafe가 아예 호출되지 않았습니다. `install -DskipTests`는 `verify`처럼 통합 테스트를 실행했습니다.

Failsafe를 3.5.6으로 고정해도 증상은 사라지지만, Boot가 관리하는 버전에서 벗어나므로 아래 방법을 권합니다.

## 해결 1: 옵션을 둘 다 주기

```sh
mvn verify -DskipTests -DskipITs
```

빌드 명령이 몇 군데뿐이라면 이 방법이 가장 분명합니다. 옵션은 따로 전달해야 합니다. 셸에서 `"-DskipTests -DskipITs"`처럼 한 인자로 묶어 넘겼더니 두 버전 모두 단위 테스트와 통합 테스트를 전부 실행했습니다.

`-Dmaven.test.skip=true`는 같은 효과를 내는 대안이 아닙니다. 테스트 컴파일까지 건너뜁니다. 통합 테스트에 컴파일 오류를 넣어 보니 `-DskipTests -DskipITs`는 빌드가 실패했고, `-Dmaven.test.skip=true`는 성공했습니다.

## 해결 2: POM에서 이전 동작 유지하기

여러 저장소나 스크립트가 `-DskipTests`에 의존한다면 각 POM이나 공통 부모 POM에서 두 속성을 연결합니다. `pom.xml`의 `<properties>`를 다음처럼 바꿉니다.

```xml
<properties>
  <java.version>17</java.version>
  <skipTests>false</skipTests>
  <skipITs>${skipTests}</skipITs>
</properties>
```

Failsafe 문서의 예시는 조금 다릅니다. `skipTests` 기본값은 `<properties>`에 두고, `skipITs`는 플러그인 설정에 넣습니다.

```xml
<configuration>
  <skipITs>${skipTests}</skipITs>
</configuration>
```

각 방식을 적용하고 네 명령을 실행했습니다.

```sh
./run.sh 4.2.1 verify
./run.sh 4.2.1 verify -DskipTests
./run.sh 4.2.1 verify -DskipITs
./run.sh 4.2.1 verify -DskipTests -DskipITs=false
```

| 옵션 | 속성으로 연결: 단위 / 통합 | 플러그인 설정(문서 예시): 단위 / 통합 |
| --- | --- | --- |
| 없음 | 실행 / 실행 | 실행 / 실행 |
| `-DskipTests` | 건너뜀 / 건너뜀 | 건너뜀 / 건너뜀 |
| `-DskipITs` | 실행 / 건너뜀 | 실행 / **실행** |
| `-DskipTests -DskipITs=false` | 건너뜀 / 실행 | 건너뜀 / **건너뜀** |

플러그인 설정에 값을 직접 넣으면 명령줄의 `-DskipITs`가 무시됩니다. POM에 명시한 설정이 사용자 속성보다 우선하기 때문입니다. **그래서 속성으로 연결하는 쪽을 권합니다.** 평소에는 이전처럼 동작하고, 필요하면 통합 테스트만 끄거나 켤 수 있습니다.

## CI에서 의도와 결과 비교하기

옵션이 맞는지 눈으로 보는 대신, 빌드가 의도대로 끝났는지 확인합니다. `check-its.sh`는 빌드를 감싸 실행하고 다음 경우에 실패합니다.

- `run`: 실제로 실행된 통합 테스트가 0개다. 보고서가 없어도 실패합니다.
- `skip`: 통합 테스트 보고서가 생겼거나, Failsafe의 모든 실행이 건너뛰었다고 로그에서 확인되지 않는다. Failsafe가 실행되지 않은 경우도 포함합니다.

```bash
#!/usr/bin/env bash
# Usage: ./check-its.sh run|skip <Maven command...>
# Exit codes: 0 = as expected, 1 = not as expected, 2 = wrong usage.
# If the build itself fails, its exit code is returned.
set -euo pipefail
expect=${1:-}
if [[ $# -lt 2 || ! $expect =~ ^(run|skip)$ ]]; then
  echo "Usage: $0 run|skip <Maven command...>" >&2
  exit 2
fi
shift

# 1. Reports from an earlier build must not count as evidence.
find . -type d -path '*/target/failsafe-reports' -prune -exec rm -rf {} +
log=$(mktemp)
trap 'rm -f "$log"' EXIT

# 2. Run the build. pipefail keeps Maven's exit code.
"$@" 2>&1 | tee "$log"

# 3. Count the tests that really ran, and the Failsafe goals that said they skipped.
executed=0 summaries=0
while IFS= read -r file; do
  completed=$(sed -nE 's|.*<completed>([0-9]+)</completed>.*|\1|p' "$file")
  skipped=$(sed -nE 's|.*<skipped>([0-9]+)</skipped>.*|\1|p' "$file")
  executed=$((executed + completed - skipped))
  summaries=$((summaries + 1))
done < <(find . -path '*/target/failsafe-reports/failsafe-summary.xml')
read -r goals skips < <(awk '
  / --- / { failsafe = / (maven-failsafe-plugin|failsafe):[^ ]+:integration-test /; goals += failsafe }
  failsafe && /Tests are skipped\.$/ { skips++ }
  END { print goals + 0, skips + 0 }' "$log")
echo "expect=$expect executed=$executed summaries=$summaries failsafe-goals=$goals skipped-goals=$skips"

# 4. A missing report is never enough to pass.
if [[ $expect == run ]]; then
  if ((executed > 0)); then echo "OK: integration tests ran"; exit 0; fi
  echo "FAIL: expected integration tests, but none ran" >&2
  exit 1
fi
if ((executed > 0 || summaries > 0)); then echo "FAIL: expected a skip, but Failsafe wrote a report" >&2; exit 1; fi
if ((goals == 0 || goals != skips)); then echo "FAIL: no proof that Failsafe skipped its tests" >&2; exit 1; fi
echo "OK: integration tests were skipped"
```

`pom.xml`을 처음 상태로 되돌리고 정상 두 가지와 실패 세 가지를 실행합니다.

```sh
chmod +x check-its.sh
check() { ./check-its.sh "$@" 2>&1 | tail -n 2; }
check run  mvn -B clean verify
check skip mvn -B clean verify -DskipTests -DskipITs
check skip mvn -B clean verify -DskipTests
check run  mvn -B clean verify -DskipITs
check skip mvn -B clean package -DskipTests
```

```text
expect=run executed=1 summaries=1 failsafe-goals=1 skipped-goals=0
OK: integration tests ran
expect=skip executed=0 summaries=0 failsafe-goals=1 skipped-goals=1
OK: integration tests were skipped
expect=skip executed=1 summaries=1 failsafe-goals=1 skipped-goals=0
FAIL: expected a skip, but Failsafe wrote a report
expect=run executed=0 summaries=0 failsafe-goals=1 skipped-goals=1
FAIL: expected integration tests, but none ran
expect=skip executed=0 summaries=0 failsafe-goals=0 skipped-goals=0
FAIL: no proof that Failsafe skipped its tests
```

세 번째가 이 글의 상황입니다. 다섯 번째처럼 Failsafe까지 가지 않은 빌드도 통과시키지 않습니다. 이 밖에 `run`에서는 통합 테스트가 모두 `@Disabled`인 경우와 이전 빌드의 보고서만 남은 경우, `skip`에서는 두 모듈 중 하나만 건너뛴 경우에도 실패했습니다.

배포 작업에서는 빌드 명령 앞에 붙입니다. 예: `./check-its.sh skip ./mvnw -B clean verify -DskipTests -DskipITs`

한계도 있습니다.

- 빌드가 끝난 뒤 판정하므로 통합 테스트의 실행 자체를 막지는 못합니다. `deploy`가 아니라 `verify`에 붙여야 배포 전에 멈춥니다. `mvn deploy`는 통합 테스트 단계를 다시 지나므로, 이어서 실행할 때도 같은 건너뛰기 옵션을 줘야 합니다.
- `run`은 전체 합계만 봅니다. 한 모듈만 0개인 경우는 잡지 못합니다.
- 로그 문구를 읽으므로 `skip`에서 `-q`나 색상 강제 출력을 쓰면 정상 빌드도 실패합니다.
- 보고서 경로를 바꾼 프로젝트와 `-T` 병렬 빌드는 시험하지 않았습니다.

### 반대로 0개만 실행되는 경우

Failsafe 3.6.0에는 특정 include 패턴에서 테스트를 하나도 실행하지 않고 성공하는 [버그](https://github.com/apache/maven-surefire/issues/3465)가 있었습니다. Failsafe에 다음 설정을 넣고 3.6.0으로 실행하면 재현됩니다.

```xml
<configuration>
  <includes>
    <include>com/example/it/**/*IT.java</include>
  </includes>
</configuration>
```

```sh
./run.sh 4.2.1 verify -Dmaven-failsafe-plugin.version=3.6.0
```

3.5.6과 3.6.1에서는 1개가 실행됐지만, 3.6.0에서는 0개로 빌드가 성공했습니다. `check-its.sh run`은 이 빌드를 실패로 처리했습니다. Boot 4.2.0과 4.2.1은 수정된 3.6.1을 쓰므로, 3.6.0을 직접 지정했을 때만 확인하면 됩니다.

Maven의 `-DfailIfNoTests=true`도 이 빌드를 실패시켰습니다. 다만 `-DskipITs`가 실수로 남은 빌드는 그대로 통과했습니다.

## 정리

- 4.2로 올리기 전에 CI와 배포 스크립트에서 `skipTests`를 찾습니다.
- 통합 테스트도 건너뛰려던 곳에는 `-DskipITs`를 추가합니다.
- 고칠 곳이 많으면 `<properties>`에서 `skipITs`를 `${skipTests}`로 연결합니다.

`@SpringBootTest(classes = ...)`와 `@Nested`를 함께 쓴다면 같은 업그레이드에서 [앱이 한 번 더 뜨는 문제](/ko/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)도 확인하세요.

실습이 끝나면 폴더를 지웁니다.

```sh
cd .. && rm -rf failsafe-lab
```
