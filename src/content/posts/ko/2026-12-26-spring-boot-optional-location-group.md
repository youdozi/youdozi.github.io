---
{
  "language": "ko",
  "translationKey": "2026-12-26-spring-boot-optional-location-group",
  "routeSlug": "2026-12-26-spring-boot-optional-location-group",
  "title": "필수 설정 파일이 없는데 앱이 떴다: Spring Boot optional:과 세미콜론의 함정",
  "description": "세미콜론으로 묶은 설정 위치의 맨 앞에 optional:이 있으면 뒤의 필수 파일이 없어도 Spring Boot가 시작됩니다. 네 버전에서 재현하고, 쉼표·순서 변경·검증이 우선순위에 주는 영향까지 비교합니다.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "springboot",
    "configuration",
    "spring.config.location",
    "deployment"
  ],
  "kind": "post",
  "publishedAt": "2026-12-26T17:20:31+09:00",
  "reviewedAt": "2026-12-26",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(Apple M2)과 JDK 21.0.1에서 Spring Boot 3.5.16, 4.0.11, 4.1.4, 4.2.1로 만든 웹 서버 없는 앱을 실행했습니다. 로그 수준과 셸 따옴표는 4.2.1에서만 확인했습니다. Linux, Windows, Docker, Kubernetes, configtree, Spring Cloud Config는 시험하지 않았습니다.",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/issues/53249",
    "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.optional-prefix",
    "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.location-groups",
    "https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java",
    "https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataImporter.java",
    "https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataEnvironment.java"
  ]
}
---

`optional:`을 붙이지 않은 설정 파일이 없으면 Spring Boot는 시작에 실패해야 합니다. 그런데 `optional:file:./local.properties;file:./payment.properties`처럼 세미콜론으로 묶으면 `payment.properties`가 없어도 앱이 시작됩니다. **맨 앞의 `optional:`이 묶음 전체에 적용되기 때문**입니다.

`local.properties`는 있고 `payment.properties`는 없을 때의 결과입니다. 줄여서 `local`, `payment`로 적었습니다.

| `spring.config.location` | 결과 |
| --- | --- |
| `optional:local;payment` | **시작됨** |
| `payment;optional:local` | 실패 |
| `optional:local,payment` | 실패 |

**가장 간단한 대책은 세미콜론을 쉼표로 바꾸는 것입니다.** 다만 프로필별 파일을 함께 쓰면 우선순위가 달라질 수 있습니다. 파일이 아니라 폴더를 묶었다면 `optional:`이 전혀 없어도 빠진 폴더를 놓칩니다. 두 경우 모두 아래에서 확인합니다.

이 동작은 2026년 12월 19일 [Spring Boot 이슈 #53249](https://github.com/spring-projects/spring-boot/issues/53249)로 제보됐습니다. 12월 26일에 확인했을 때 이슈는 분류 대기 상태였고, 연결된 수정 PR이나 Spring 팀의 답변은 없었습니다. 버그인지 의도한 동작인지는 아직 정해지지 않았습니다. 아래 결과는 같은 날 macOS 27.2.1(Apple M2), JDK 21.0.1에서 Spring Boot 4.0.11, 4.1.4, 4.2.1과 [오픈 소스 지원](https://spring.io/projects/spring-boot#support)이 끝난 3.5.16을 직접 실행한 것입니다. 4.0 계열의 지원도 2026년 12월 31일에 끝납니다. 네 버전의 결과는 모두 같았습니다.

## 원인: 묶음의 optional 여부는 맨 앞에서 정해진다

![세미콜론으로 묶은 파일의 처리 순서. 묶음을 세미콜론으로 나눠 파일마다 확인한다. 파일이 있으면 값을 읽고, 없으면 그 파일에 optional:이 있는지 본다. 있으면 건너뛴다. 없으면 묶음 맨 앞이 optional:인지 보고, 그렇다면 필수 파일이라도 무시한 채 TRACE 로그만 남기고 앱을 시작한다. 그렇지 않으면 on-not-found가 ignore일 때만 무시하고 시작하며, 아니면 ConfigDataResourceNotFoundException으로 시작에 실패한다.](/assets/img/architecture/2026-12-26-spring-boot-optional-location-group-ko.svg)

그림은 파일을 묶었을 때의 흐름입니다. 빨간 칸이 이 글에서 다루는 문제입니다.

- [`ConfigDataLocation.of()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L156)는 `optional:`로 시작하는지만 봅니다. 세미콜론으로 나누기 전의 문자열 전체를 받으므로, 첫 파일의 접두사가 묶음 전체의 표시가 됩니다.
- [`split()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L108)으로 나눈 뒤에는 파일마다 자기 표시를 갖습니다. 여기서 `optional:` 파일은 없으면 건너뜁니다.
- 필수 파일이 없으면 [`getNotFoundAction()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataImporter.java#L146)이 실패할지 정합니다. 이때 보는 값은 그 파일이 아니라 **묶음 전체의 표시**입니다.

`ConfigDataLocation`과 `ConfigDataImporter`의 소스는 4.0.11, 4.1.4, 4.2.1과 12월 26일의 `main` 브랜치에서 서로 같았습니다.

공식 문서의 설명은 이렇습니다.

- [선택적 위치](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.optional-prefix): 지정한 위치가 없으면 앱이 시작되지 않는다. 없어도 되는 위치에는 `optional:`을 붙인다.
- [위치 묶음](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.location-groups): 세미콜론으로 나눈 위치는 모두 같은 수준으로 다룬다.

묶음 맨 앞의 `optional:`이 나머지에도 적용된다는 설명은 찾지 못했습니다. 문서에 나온 기본 위치도 `optional:classpath:/;optional:classpath:/config/`처럼 항목마다 `optional:`을 붙입니다. 문서만 읽으면 항목별로 적용된다고 이해하기 쉽습니다.

## 재현하기

JDK 17 이상과 Maven이 필요합니다. 웹 서버가 없는 앱이라 포트를 열지 않습니다. 아래 파일을 빈 폴더에 모으세요.

`pom.xml`

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>demo</groupId>
  <artifactId>app</artifactId>
  <version>1</version>
  <properties>
    <boot.version>4.2.1</boot.version>
    <maven.compiler.release>17</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-dependencies</artifactId>
        <version>${boot.version}</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-validation</artifactId>
    </dependency>
  </dependencies>
  <build>
    <!-- one output folder per Spring Boot version -->
    <directory>target/${boot.version}</directory>
    <finalName>app</finalName>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
        <version>${boot.version}</version>
        <executions>
          <execution>
            <goals><goal>repackage</goal></goals>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/demo/App.java`

```java
package demo;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.Banner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootVersion;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.validation.annotation.Validated;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(App.class);
        app.setBannerMode(Banner.Mode.OFF);
        app.setLogStartupInfo(false);
        try {
            app.run(args).close();
        } catch (RuntimeException ex) {
            System.out.println("exception=" + ex.getClass().getSimpleName());
            throw ex; // Spring Boot has already reported it; the JVM exits with 1
        }
    }

    @Bean
    ApplicationRunner show(Environment env) {
        return args -> System.out.printf("started boot=%s label=%s endpoint=%s api-key=%s%n",
                SpringBootVersion.getVersion(), env.getProperty("demo.label"),
                env.getProperty("payment.endpoint"), env.getProperty("payment.api-key"));
    }

    // Only active with --demo.validate=true, so the other cases run without it.
    @Configuration
    @ConditionalOnProperty("demo.validate")
    @EnableConfigurationProperties(Payment.class)
    static class Validation {
    }

    @Validated
    @ConfigurationProperties("payment")
    record Payment(@NotBlank String endpoint, @NotBlank String apiKey) {
    }
}
```

`src/main/resources/application.properties`에는 jar에 들어갈 기본값을 넣습니다.

```properties
payment.endpoint=sandbox.example.com
```

`src/main/resources/group-start.properties`는 값이 없는 파일입니다. 대책을 비교할 때 씁니다.

```properties
# Intentionally has no values. Listed first, it makes a location group required.
```

버전마다 `target/<버전>/app.jar`를 만듭니다.

```sh
for v in 3.5.16 4.0.11 4.1.4 4.2.1; do mvn -q -Dboot.version="$v" package; done
```

`cases.sh`는 표기마다 앱을 새로 시작해 종료 코드와 읽힌 값을 적습니다. `present`는 있는 파일, `absent`와 `missing`은 없는 파일입니다.

```bash
#!/bin/bash
# Usage: bash cases.sh [version ...]   Runs every location case on each app.jar.
cd "$(dirname "$0")" && HERE="$PWD"
[ $# -gt 0 ] || set -- 4.0.11 4.1.4 4.2.1

files() { # present, second and the two folders exist; absent and missing do not
  mkdir -p present-dir second-dir empty-dir
  echo 'demo.label=present' > present.properties
  echo 'demo.label=second' > second.properties
  echo 'demo.label=present-dir' > present-dir/application.properties
  echo 'demo.label=second-dir' > second-dir/application.properties
  echo 'spring.config.import=optional:present.properties;missing.properties' > import-bad.properties
  echo 'spring.config.import=missing.properties;optional:present.properties' > import-good.properties
}
run() { # name, then app arguments
  local name="$1" out code=0; shift
  out="$(java -XX:TieredStopAtLevel=1 -jar "$JAR" "$@" 2>&1)" || code=$?
  printf '%-42s exit %s  %s\n' "$name" "$code" \
    "$(grep -oE 'exception=.*|label=[^ ]*' <<< "$out" | head -1)"
}
P=file:./present.properties S=file:./second.properties
A=file:./absent.properties M=file:./missing.properties

all_cases() {
  echo "Spring Boot $V"
  for key in location additional-location import; do
    echo "[spring.config.$key]"
    run 'optional:present ; missing' "--spring.config.$key=optional:$P;$M"
    run 'missing ; optional:present' "--spring.config.$key=$M;optional:$P"
    run 'optional:present , missing' "--spring.config.$key=optional:$P,$M"
    run 'optional:absent ; present ; missing' "--spring.config.$key=optional:$A;$P;$M"
    run 'present ; optional:absent ; missing' "--spring.config.$key=$P;optional:$A;$M"
    run 'present ; missing ; optional:absent' "--spring.config.$key=$P;$M;optional:$A"
    run 'present ; missing' "--spring.config.$key=$P;$M"
    run 'optional:absent ; optional:missing' "--spring.config.$key=optional:$A;optional:$M"
    run 'optional:present ; second' "--spring.config.$key=optional:$P;$S"
  done
  echo '[spring.config.import inside a file]'
  run 'optional:present ; missing' --spring.config.location=file:./import-bad.properties
  run 'missing ; optional:present' --spring.config.location=file:./import-good.properties
  echo '[spring.config.on-not-found]'
  for value in fail ignore; do
    run "$value: optional:present ; missing" --spring.config.on-not-found=$value "--spring.config.location=optional:$P;$M"
    run "$value: missing ; optional:present" --spring.config.on-not-found=$value "--spring.config.location=$M;optional:$P"
  done
  echo '[folders]'
  local d=file:./present-dir/ s=file:./second-dir/ m=file:./missing-dir/ e=file:./empty-dir/
  run 'missing-dir/' "--spring.config.location=$m"
  run 'empty-dir/' "--spring.config.location=$e"
  run 'optional:present-dir/ ; missing-dir/' "--spring.config.location=optional:$d;$m"
  run 'missing-dir/ ; optional:present-dir/' "--spring.config.location=$m;optional:$d"
  run 'missing-dir/ ; optional:absent-dir/' "--spring.config.location=$m;optional:file:./absent-dir/"
  run 'present-dir/ ; missing-dir/' "--spring.config.location=$d;$m"
  run 'present ; missing-dir/' "--spring.config.location=$P;$m"
  run 'empty-dir/ ; missing-dir/' "--spring.config.location=$e;$m"
  run 'optional:present-dir/ , missing-dir/' "--spring.config.location=optional:$d,$m"
  run 'present-dir/ , missing-dir/' "--spring.config.location=$d,$m"
  echo '[profile prod]'
  run 'present (no present-prod)' --spring.profiles.active=prod "--spring.config.location=$P"
  run 'optional:present ; application-prod' --spring.profiles.active=prod "--spring.config.location=optional:$P;file:./application-prod.properties"
  run 'application-prod ; optional:present' --spring.profiles.active=prod "--spring.config.location=file:./application-prod.properties;optional:$P"
}

pids=(); failed=0
for V in "$@"; do
  JAR="$HERE/target/$V/app.jar"; mkdir -p "work/$V"
  (cd "work/$V" && files && all_cases > cases.txt 2>&1) & pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
for V in "$@"; do cat "work/$V/cases.txt"; done
exit "$failed"
```

```sh
bash cases.sh 3.5.16 4.0.11 4.1.4 4.2.1
```

앱을 버전마다 46번 시작합니다. 제 환경에서는 네 버전에 약 2분이 걸렸습니다. 4.2.1의 출력 중 `spring.config.location` 부분입니다.

```text
[spring.config.location]
optional:present ; missing                 exit 0  label=present
missing ; optional:present                 exit 1  exception=ConfigDataResourceNotFoundException
optional:present , missing                 exit 1  exception=ConfigDataResourceNotFoundException
optional:absent ; present ; missing        exit 0  label=present
present ; optional:absent ; missing        exit 1  exception=ConfigDataResourceNotFoundException
present ; missing ; optional:absent        exit 1  exception=ConfigDataResourceNotFoundException
present ; missing                          exit 1  exception=ConfigDataResourceNotFoundException
optional:absent ; optional:missing         exit 0  label=null
optional:present ; second                  exit 0  label=second
```

- **맨 앞이 `optional:`이면** 필수 파일이 두 번째든 세 번째든 놓쳤습니다.
- **가운데나 맨 뒤의 `optional:`은** 자기 파일에만 적용됐습니다. 필수 파일이 없으면 실패합니다.
- `label=null`은 읽은 파일이 없어 값이 비어 있다는 뜻입니다.

`spring.config.additional-location`과 `spring.config.import`의 아홉 결과도 똑같았습니다. 문서는 세미콜론 묶음을 `spring.config.location` 쪽에서만 설명하지만, `import`에서도 같은 방식으로 나뉘었습니다. 설정 파일 안에 적은 `spring.config.import=optional:present.properties;missing.properties`도 마찬가지로 시작됐습니다.

`spring.config.on-not-found`를 바꾼 결과입니다.

```text
[spring.config.on-not-found]
fail: optional:present ; missing           exit 0  label=present
fail: missing ; optional:present           exit 1  exception=ConfigDataResourceNotFoundException
ignore: optional:present ; missing         exit 0  label=present
ignore: missing ; optional:present         exit 0  label=present
```

지정하지 않으면 기본값이 `fail`입니다. 그래서 **`fail`을 직접 적어도 달라지지 않습니다.** `ignore`는 모든 누락을 무시합니다.

<a id="folders"></a>

## 폴더는 optional:이 없어도 놓친다

이슈에는 파일만 나오지만, 폴더(`/`로 끝나는 위치)는 검사가 더 느슨했습니다.

```text
[folders]
missing-dir/                               exit 1  exception=ConfigDataLocationNotFoundException
empty-dir/                                 exit 0  label=null
optional:present-dir/ ; missing-dir/       exit 0  label=present-dir
missing-dir/ ; optional:present-dir/       exit 0  label=present-dir
missing-dir/ ; optional:absent-dir/        exit 1  exception=ConfigDataLocationNotFoundException
present-dir/ ; missing-dir/                exit 0  label=present-dir
present ; missing-dir/                     exit 0  label=present
empty-dir/ ; missing-dir/                  exit 0  label=null
optional:present-dir/ , missing-dir/       exit 1  exception=ConfigDataLocationNotFoundException
present-dir/ , missing-dir/                exit 1  exception=ConfigDataLocationNotFoundException
```

`present-dir/ ; missing-dir/`에는 `optional:`이 없습니다. 그래도 앱이 시작됐고, 필수 폴더를 앞에 둬도 마찬가지였습니다. 필수 폴더는 마지막에 [`checkMandatoryLocations()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataEnvironment.java#L371)가 따로 확인하는데, 묶음에서 파일을 하나라도 읽었으면 묶음 전체를 찾은 것으로 칩니다. `empty-dir/ ; missing-dir/`처럼 비어 있는 폴더가 하나 있기만 해도 마찬가지입니다.

쉼표로 나누면 빠진 폴더에서 실패합니다. 하지만 **폴더가 있기만 하면 비어 있어도 통과**합니다. 폴더만 만들어지고 파일은 들어오지 않은 상황은 쉼표로도 막지 못합니다.

프로필별 파일도 확인했습니다.

```text
[profile prod]
present (no present-prod)                  exit 0  label=present
optional:present ; application-prod        exit 0  label=present
application-prod ; optional:present        exit 1  exception=ConfigDataResourceNotFoundException
```

- `prod` 프로필을 켰는데 `present-prod.properties`가 없는 것은 오류가 아닙니다. 프로필별 파일은 원래 있을 때만 읽습니다.
- `application-prod.properties`를 위치에 직접 적으면 일반 파일과 같습니다. 앞에 `optional:` 파일을 두고 묶으면 역시 놓칩니다.

## 무엇이 위험한가

필수 파일이 빠져도 jar 안에 기본값이 있으면 앱은 그 값으로 동작합니다. 다음 절의 스크립트에서 `[4]`가 이 상황입니다. `payment.properties`가 있으면 `live.example.com`을 쓰던 앱이, 파일이 없자 **오류 없이 `sandbox.example.com`으로 시작**했습니다. 값은 모두 가짜입니다.

로그로 알아차리기도 어렵습니다. 4.2.1에서 로그 수준을 바꿔 보니 INFO와 DEBUG에는 빠진 파일이 나오지 않았고, `--debug`도 같았습니다. `--trace`를 붙이거나 아래처럼 TRACE로 낮춰야 보입니다.

```sh
(cd work/4.2.1 && java -jar ../../target/4.2.1/app.jar \
  --spring.config.location='optional:file:./present.properties;file:./missing.properties' \
  --logging.level.org.springframework.boot.context.config=trace)
```

```text
TRACE ... ConfigDataImporter  : Ignoring missing config data resource 'file [missing.properties]' via location 'optional:file:./present.properties;file:./missing.properties'
```

반대로 제대로 실패했을 때의 안내도 조심해야 합니다. 다음은 `missing ; optional:present`가 실패하며 출력한 내용입니다.

```text
Description:

Config data resource 'file [missing.properties]' via location 'file:./missing.properties;optional:file:./present.properties' does not exist

Action:

Check that the value 'file:./missing.properties;optional:file:./present.properties' is correct, or prefix it with 'optional:'
```

값 앞에 `optional:`을 붙이라는 제안을 그대로 따르면 **묶음 전체가 선택 사항이 됩니다.** 이 문제가 바로 그 상태입니다.

<a id="fixes"></a>

## 대책 비교

`fixes.sh`는 네 가지 표기에서 빠진 파일을 잡는지, 두 파일이 같은 속성을 정할 때 어느 값이 이기는지 확인합니다. 시작 전에 파일을 확인하는 `check-files.sh`도 씁니다.

`check-files.sh`

```sh
#!/bin/sh
# Usage: sh check-files.sh <file ...> && java -jar app.jar ...
for f in "$@"; do
  [ -f "$f" ] && [ -r "$f" ] || { echo "required config file is missing or unreadable: $f" >&2; exit 1; }
done
```

`fixes.sh`

```bash
#!/bin/bash
# Usage: bash fixes.sh [version]   What each workaround changes. All values are fake.
cd "$(dirname "$0")" && HERE="$PWD"
V="${1:-4.2.1}" JAR="$HERE/target/${1:-4.2.1}/app.jar"
rm -rf "work/$V/fixes" && mkdir -p "work/$V/fixes" && cd "work/$V/fixes"
L=file:./local.properties Q=file:./payment.properties
START=classpath:/group-start.properties # always in the jar, sets nothing

run() { # name, then app arguments
  local name="$1" out code=0; shift
  out="$(java -XX:TieredStopAtLevel=1 -jar "$JAR" "$@" 2>&1)" || code=$?
  printf '%-46s exit %s  %s\n' "$name" "$code" \
    "$(grep -oE 'exception=.*|label=.*' <<< "$out" | head -1)"
}
four() { # the same four notations, with extra arguments
  run 'optional:local ; payment' "--spring.config.location=optional:$L;$Q" "$@"
  run 'payment ; optional:local' "--spring.config.location=$Q;optional:$L" "$@"
  run 'optional:local , payment' "--spring.config.location=optional:$L,$Q" "$@"
  run 'group-start ; optional:local ; payment' "--spring.config.location=$START;optional:$L;$Q" "$@"
}
payment() { printf 'demo.label=payment\npayment.endpoint=live.example.com\npayment.api-key=fake-live-key\n' > payment.properties; }

echo "Spring Boot $V"
echo 'demo.label=local' > local.properties
payment
echo '[1] both files set demo.label'; four
echo 'demo.label=local-prod' > local-prod.properties
echo '[2] local-prod.properties exists, profile prod'; four --spring.profiles.active=prod
rm local-prod.properties payment.properties
echo '[3] payment.properties is missing'; four

BAD="--spring.config.additional-location=optional:$L;$Q"
echo '[4] additional-location=optional:local ; payment, defaults come from the jar'
payment; run 'payment.properties present' "$BAD"
rm payment.properties; run 'payment.properties missing' "$BAD"
run '  + validation' "$BAD" --demo.validate=true
PAYMENT_API_KEY=fake-env-key run '  + validation, key from env' "$BAD" --demo.validate=true
echo '[5] check the file before starting'
code=0; sh "$HERE/check-files.sh" ./payment.properties && run 'started anyway' "$BAD" || code=$?
echo "check-files.sh exit $code"

echo '[6] ./application.properties sets payment.endpoint=from-cwd'
echo 'payment.endpoint=from-cwd' > application.properties
printf 'demo.label=payment\n' > payment.properties
run 'optional:local ; payment' "$BAD"
run 'jar application ; optional:local ; payment' "--spring.config.additional-location=classpath:/application.properties;optional:$L;$Q"
run 'group-start ; optional:local ; payment' "--spring.config.additional-location=$START;optional:$L;$Q"
rm payment.properties

echo '[7] SPRING_CONFIG_LOCATION instead of an argument'
SPRING_CONFIG_LOCATION="optional:$L;$Q" run 'optional:local ; payment'
SPRING_CONFIG_LOCATION="optional:$L,$Q" run 'optional:local , payment'
```

```sh
bash fixes.sh 4.2.1
```

```text
Spring Boot 4.2.1
[1] both files set demo.label
optional:local ; payment                       exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
payment ; optional:local                       exit 0  label=local endpoint=live.example.com api-key=fake-live-key
optional:local , payment                       exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
group-start ; optional:local ; payment         exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
[2] local-prod.properties exists, profile prod
optional:local ; payment                       exit 0  label=local-prod endpoint=live.example.com api-key=fake-live-key
payment ; optional:local                       exit 0  label=local-prod endpoint=live.example.com api-key=fake-live-key
optional:local , payment                       exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
group-start ; optional:local ; payment         exit 0  label=local-prod endpoint=live.example.com api-key=fake-live-key
[3] payment.properties is missing
optional:local ; payment                       exit 0  label=local endpoint=null api-key=null
payment ; optional:local                       exit 1  exception=ConfigDataResourceNotFoundException
optional:local , payment                       exit 1  exception=ConfigDataResourceNotFoundException
group-start ; optional:local ; payment         exit 1  exception=ConfigDataResourceNotFoundException
[4] additional-location=optional:local ; payment, defaults come from the jar
payment.properties present                     exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
payment.properties missing                     exit 0  label=local endpoint=sandbox.example.com api-key=null
  + validation                                 exit 1  exception=ConfigurationPropertiesBindException
  + validation, key from env                   exit 0  label=local endpoint=sandbox.example.com api-key=fake-env-key
[5] check the file before starting
required config file is missing or unreadable: ./payment.properties
check-files.sh exit 1
[6] ./application.properties sets payment.endpoint=from-cwd
optional:local ; payment                       exit 0  label=payment endpoint=from-cwd api-key=null
jar application ; optional:local ; payment     exit 0  label=payment endpoint=sandbox.example.com api-key=null
group-start ; optional:local ; payment         exit 0  label=payment endpoint=from-cwd api-key=null
[7] SPRING_CONFIG_LOCATION instead of an argument
optional:local ; payment                       exit 0  label=local endpoint=null api-key=null
optional:local , payment                       exit 1  exception=ConfigDataResourceNotFoundException
```

`[1]`~`[3]`을 정리하면 다음과 같습니다.

| 표기 | `payment`가 없으면 | 둘 다 같은 속성을 정하면 | `local-prod`까지 있으면 |
| --- | --- | --- | --- |
| `optional:local;payment` (원래) | **시작됨** | `payment` | `local-prod` |
| `payment;optional:local` | 실패 | **`local`** | `local-prod` |
| `optional:local,payment` | 실패 | `payment` | **`payment`** |
| `group-start;optional:local;payment` | 실패 | `payment` | `local-prod` |

- **쉼표로 나누기**: 이슈에서 제안한 방법 중 하나입니다. 프로필별 파일이 없으면 우선순위가 그대로이고 폴더에도 통합니다. 프로필별 파일이 있으면 달라집니다. 묶음은 일반 파일을 모두 읽은 뒤 프로필별 파일을 읽지만, 쉼표는 위치마다 따로 읽어 뒤에 적은 `payment`가 `local-prod`를 이깁니다.
- **필수 파일을 앞에 두기**: 이슈에서 제안한 다른 방법입니다. 뒤에 적은 파일이 이기므로 **두 파일에 겹치는 속성이 있으면 값이 바뀝니다.** 폴더에는 통하지 않습니다.
- **값이 없는 필수 파일을 맨 앞에 두기**: jar에 넣은 `group-start.properties`는 항상 있으므로 묶음이 필수로 바뀝니다. 값이 없어 나머지 파일의 우선순위는 그대로이고, 빠진 파일은 잡습니다. 역시 폴더에는 통하지 않습니다.

이 자리에 jar의 `application.properties`를 쓰면 안 됩니다. `[6]`에서 `additional-location` 묶음에 넣자, 현재 폴더의 `application.properties`가 정한 `from-cwd`를 **jar의 기본값이 덮어썼습니다.** 추가 위치가 기본 위치보다 우선하기 때문입니다. `spring.config.location`에서도 프로필별 파일이 문제입니다. 4.2.1에서 jar에 `application-prod.properties`를 넣고 `prod`로 실행하자, 그 값이 `payment.properties`의 값을 이겼습니다. 두 경우 모두 `group-start.properties`를 쓰면 원래 값이 유지됐습니다.

### 시작할 때 필수 값 검증하기

`App.java`의 `Payment`는 `@Validated`와 `@NotBlank`로 두 값을 검사합니다. `[4]`를 보면 효과와 한계가 모두 나타납니다.

- `payment.api-key`에는 기본값이 없어서, 파일이 빠지면 `ConfigurationPropertiesBindException`으로 실패했습니다.
- API 키를 환경 변수로 넣자 **다시 통과했고 주소는 `sandbox.example.com`이었습니다.** `payment.endpoint`는 jar의 기본값으로 채워져 비어 있지 않기 때문입니다.

검증에 기대려면 운영에서 반드시 바꿔야 하는 속성에 기본값을 두지 않아야 합니다.

### 배포 스크립트에서 파일 확인하기

`check-files.sh`는 파일이 없으면 앱을 시작하기 전에 종료 코드 1로 멈춥니다. Spring Boot의 해석과 무관하고, 폴더 안에 있어야 할 파일도 직접 지정할 수 있습니다. 대신 파일 목록을 설정과 따로 관리해야 합니다.

## 내 설정에서 찾기

`find-groups.sh`는 폴더를 뒤져 누락을 숨길 수 있는 묶음을 찾습니다. 맨 앞이 `optional:`인 묶음의 필수 파일과, 묶음에 든 필수 폴더를 출력하고 종료 코드 1로 끝납니다. 경로가 잘못되면 2입니다.

```bash
#!/bin/bash
# Usage: bash find-groups.sh <file or folder ...>   Lists location groups that can hide a missing item.
# Exit code: 0 nothing found, 1 found, 2 wrong path.
[ $# -gt 0 ] || { echo 'usage: find-groups.sh <file or folder ...>' >&2; exit 2; }
for path in "$@"; do [ -e "$path" ] || { echo "no such path: $path" >&2; exit 2; }; done
grep -HrnoIE "[^,=\"'<>[:space:]]+;[^,\"'<>[:space:]]+" "$@" |
awk '{
  split($0, at, ":"); prefix = at[1] ":" at[2] ":"
  group = substr($0, length(prefix) + 1); sub(/^spring\.config\.[a-z-]+:/, "", group)
  if (group !~ /(^|;)(optional:|file:|classpath:)/ && group !~ /\/;.*\/$/) next
  n = split(group, item, ";"); why = ""
  for (i = 1; i <= n; i++) {
    if (item[i] == "" || item[i] ~ /^optional:/) continue
    if (item[i] ~ /\/$/) why = why "\n    required folder: " item[i]
    else if (item[1] ~ /^optional:/) why = why "\n    required file: " item[i]
  }
  if (why != "") { print prefix " " group why; found = 1 }
} END { exit found }'
```

예제 파일 네 개로 시험합니다.

```bash
mkdir -p samples
cat > samples/app.env <<'EOF'
SPRING_CONFIG_LOCATION='optional:file:./local.properties;file:./payment.properties'
EOF
cat > samples/application.properties <<'EOF'
spring.config.import=optional:local.properties;payment.properties
EOF
cat > samples/deploy.yaml <<'EOF'
value: "file:/etc/app/common/;file:/etc/app/payment/"
EOF
cat > samples/start.sh <<'EOF'
java -jar app.jar --spring.config.location='file:./payment.properties;optional:file:./local.properties'
EOF
bash find-groups.sh samples; echo "exit $?"
```

```text
samples/deploy.yaml:1: file:/etc/app/common/;file:/etc/app/payment/
    required folder: file:/etc/app/common/
    required folder: file:/etc/app/payment/
samples/app.env:1: optional:file:./local.properties;file:./payment.properties
    required file: file:./payment.properties
samples/application.properties:1: optional:local.properties;payment.properties
    required file: payment.properties
exit 1
```

필수 파일을 앞에 둔 `start.sh`는 나오지 않았습니다. **종료 코드 0이 위험한 묶음이 없다는 증명은 아닙니다.** 변수로 조립한 값, 여러 줄로 나눈 값, 경로에 공백이 있는 값, 배포 도구가 넣는 값은 놓칩니다. `[optional:a.properties;b.properties]`처럼 대괄호로 쓴 YAML 목록과, `file:` 같은 접두사 없이 파일과 폴더를 섞은 묶음도 놓칩니다. 이런 값은 실제로 실행되는 환경에서 확인해야 합니다.

**환경 변수도 같습니다.** `[7]`처럼 `SPRING_CONFIG_LOCATION`에 묶음을 넣어도 시작됐고, 쉼표로 바꾸면 실패했습니다. 컨테이너에서도 이 변수로 위치를 지정할 수 있지만 Docker와 Kubernetes에서는 실행해 보지 않았습니다.

**셸에서는 따옴표가 필요합니다.** 따옴표가 없으면 셸이 세미콜론에서 명령을 끊습니다.

```sh
# wrong: no quotes around the value
java -jar app.jar --spring.config.location=file:./present.properties;file:./missing.properties
```

bash와 zsh 모두 첫 번째 파일만 받은 앱이 정상으로 시작됐습니다. 그다음 셸이 나머지를 명령으로 실행하려다 `file:./missing.properties`를 찾을 수 없다는 오류를 내고 종료 코드 127을 돌려줬습니다. 앱이 계속 떠 있는 서버라면 앱이 끝날 때까지 이 오류가 나오지 않습니다.

## 정리

1. `find-groups.sh`나 검색으로 세미콜론이 든 위치 설정을 찾습니다.
2. 프로필별 파일을 함께 쓰지 않는다면 쉼표로 바꿉니다. 쓴다면 `[2]`처럼 값을 비교해 보고, 파일만 묶었다면 `group-start.properties`처럼 값이 없는 필수 파일을 맨 앞에 두는 방법도 있습니다.
3. 운영에서 꼭 바꿔야 하는 값에는 기본값을 두지 않고 시작할 때 검증합니다. 폴더를 쓴다면 배포 스크립트에서 파일까지 확인합니다.

명령줄 인수, 환경 변수, 시스템 속성 중 무엇이 이기는지는 [bootRun에서 local 프로필이 빠지는 이유](/ko/posts/2026-12-19-spring-boot-gradle-local-profile/)에서 다뤘습니다.

시험은 macOS와 JDK 21.0.1에서만 했습니다. Linux, Windows, `configtree:` 위치, Spring Cloud Config 같은 다른 설정 소스는 확인하지 않았습니다. 이슈가 처리되면 동작이 바뀔 수 있으니 버전을 올릴 때 `cases.sh`를 다시 실행해 보세요.
