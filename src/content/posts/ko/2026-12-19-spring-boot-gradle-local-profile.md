---
{
  "title": "Spring Boot Gradle bootRun에서 local 프로필이 적용되지 않을 때",
  "description": "Gradle bootRun에서 local 프로필이 빠지는 이유를 재현하고, --args·환경변수·JVM 시스템 속성의 우선순위를 HTTP 응답으로 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-spring-boot-gradle-local-profile",
  "routeSlug": "2026-12-19-spring-boot-gradle-local-profile",
  "kind": "post",
  "publishedAt": "2026-12-19T20:41:49+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "springboot",
    "gradle",
    "bootrun",
    "spring profiles"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Spring Boot·Gradle·IntelliJ 공식 문서를 대조하고 macOS와 JDK 21.0.1에서 Spring Boot 4.2.1, Gradle Wrapper 9.9.4로 여섯 실행의 루프백 HTTP 응답을 확인했습니다.",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/gradle-plugin/running.html",
    "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order",
    "https://docs.spring.io/spring-boot/reference/features/profiles.html",
    "https://docs.gradle.org/9.9.4/userguide/build_environment.html",
    "https://docs.gradle.org/9.9.4/javadoc/org/gradle/api/tasks/JavaExec.html",
    "https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1",
    "https://www.jetbrains.com/help/idea/program-arguments-and-environment-variables.html",
    "https://www.jetbrains.com/help/idea/run-debug-gradle.html"
  ]
}
---
`./gradlew bootRun -Dspring.profiles.active=local`로 실행해도 `local`이 빠진다면 `./gradlew bootRun --args='--spring.profiles.active=local'`로 실행해 보세요. `-D`는 Gradle JVM의 시스템 속성을 설정합니다. `bootRun`은 애플리케이션을 별도 JVM으로 실행하고, `--args`는 그 애플리케이션의 시작 인수로 전달됩니다. [Spring Boot의 bootRun 문서](https://docs.spring.io/spring-boot/gradle-plugin/running.html) · [Gradle 빌드 환경 문서](https://docs.gradle.org/9.9.4/userguide/build_environment.html)

## 프로필과 설정 파일을 확인할 실습 준비

실측 환경은 macOS(arm64), JDK 21.0.1, Spring Boot 4.2.1, Gradle Wrapper 9.9.4입니다. JDK 21을 가리키는 `JAVA_HOME`과 `curl`, `unzip`이 필요합니다. 프로필이나 포트를 바꾸는 환경변수와 JVM 옵션이 없는 셸에서, 18080 포트를 비우고 실행합니다. 이 명령은 Spring Initializr에서 임시 프로젝트를 내려받고 Wrapper 버전을 확인합니다. [Spring Boot 4.2.1 릴리스](https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1) · [Initializr 프로젝트 생성 가이드](/ko/posts/2023-09-07-springboot-initializer/)

```bash
lab_dir=$(mktemp -d)
cd "$lab_dir"
curl -fsSG https://start.spring.io/starter.zip \
  --data-urlencode type=gradle-project \
  --data-urlencode language=java \
  --data-urlencode bootVersion=4.2.1 \
  --data-urlencode javaVersion=21 \
  --data-urlencode dependencies=web \
  --data-urlencode groupId=com.example \
  --data-urlencode artifactId=profiles \
  --data-urlencode packageName=com.example.profiles \
  -o project.zip
unzip -q project.zip
./gradlew --version
```

`src/main/java/com/example/profiles/ProfilesApplication.java`를 아래 코드로 바꿉니다. 진단 요청 하나로 활성 프로필과 설정값을 함께 확인합니다.

```java
package com.example.profiles;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class ProfilesApplication {
    private final Environment environment;

    public ProfilesApplication(Environment environment) {
        this.environment = environment;
    }

    public static void main(String[] args) {
        SpringApplication.run(ProfilesApplication.class, args);
    }

    @GetMapping(value = "/profile-check", produces = "text/plain")
    public String profileCheck() {
        String active = String.join(",", environment.getActiveProfiles());
        return "active=" + (active.isEmpty() ? "(none)" : active) + "\n"
                + "label=" + environment.getRequiredProperty("demo.label") + "\n";
    }
}
```

`src/main/resources/application.properties`를 다음 내용으로 바꿉니다. 서버는 루프백에만 바인딩합니다.

```properties
server.address=127.0.0.1
server.port=18080
demo.label=base
```

같은 디렉터리에 `application-local.properties`를 만듭니다. `local`이 활성화되면 이 파일의 `demo.label`이 기본값을 덮어씁니다. `spring.profiles.active`를 파일에 둘 경우 기본 설정 파일에 넣으세요. 이 속성은 프로필과 무관한 설정 문서에서만 지정할 수 있습니다. [Spring Boot 프로필 문서](https://docs.spring.io/spring-boot/reference/features/profiles.html)

```properties
demo.label=local
```

![Gradle JVM에 남는 -D와 앱에 전달되는 --args, JVM 속성, 환경변수의 흐름. Spring이 local을 선택하면 전용 설정이 로드되어 HTTP 응답에 local이 표시된다.](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-ko.svg)

그림은 아래 실습에 쓰는 세 입력의 우선순위와, `local` 선택 여부에 따라 응답이 달라지는 경로를 보여줍니다. [Spring Boot 외부 설정의 우선순위](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

## Wrapper에서 네 가지 입력 비교

첫 번째 터미널에서 아래 명령을 하나씩 실행합니다. 앱이 시작하면 두 번째 터미널에서 확인 요청을 보내고, 첫 터미널에서 Ctrl+C로 종료한 다음 다음 명령을 실행합니다.

```bash
./gradlew bootRun
./gradlew bootRun -Dspring.profiles.active=local
./gradlew bootRun --args='--spring.profiles.active=local'
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun
```

```bash
curl -fsSi http://127.0.0.1:18080/profile-check
```

실측에서 네 요청이 모두 HTTP 200을 반환했습니다. 각 실행의 응답 본문은 다음과 같았습니다.

| 실행 방법 | 활성 프로필 | 설정값 |
| --- | --- | --- |
| 기본 `bootRun` | `active=(none)` | `label=base` |
| Gradle에 `-Dspring.profiles.active=local` | `active=(none)` | `label=base` |
| `--args`로 앱에 `--spring.profiles.active=local` | `active=local` | `label=local` |
| `SPRING_PROFILES_ACTIVE=local` | `active=local` | `label=local` |

`(none)`은 `getActiveProfiles()`가 빈 배열을 반환했을 때 이 엔드포인트가 표시하는 값입니다. 이 상태에서 Spring은 기본 프로필을 사용합니다. 환경변수는 `JavaExec`이 시작하는 앱 프로세스에 기본으로 상속됩니다. [Spring Boot 프로필 문서](https://docs.spring.io/spring-boot/reference/features/profiles.html) · [Gradle JavaExec API](https://docs.gradle.org/9.9.4/javadoc/org/gradle/api/tasks/JavaExec.html)

## 앱 JVM에 속성을 전달하고 우선순위 재현

애플리케이션 JVM의 시스템 속성으로 전달하려면 `build.gradle` 끝에 이 블록을 추가합니다. `-PlocalProfile=…`을 읽어 값이 있을 때에만 `bootRun`의 앱 JVM에 `spring.profiles.active`를 설정합니다. [Spring Boot의 시스템 속성 전달 예제](https://docs.spring.io/spring-boot/gradle-plugin/running.html#running-your-application.passing-system-properties)

```groovy
tasks.named('bootRun') {
    def localProfile = providers.gradleProperty('localProfile').orNull
    if (localProfile != null) {
        systemProperty 'spring.profiles.active', localProfile
    }
}
```

아래 두 명령도 하나씩 실행하고 같은 HTTP 요청으로 확인합니다. 첫 실행은 앱 JVM의 `local`이 환경변수의 `qa`를 덮어씁니다. 두 번째는 앱 인수의 `local`이 JVM의 `staging`과 환경변수의 `qa`보다 우선합니다. 이 실습에 사용한 입력은 **앱 인수 > 앱 JVM 시스템 속성 > 환경변수** 순입니다. [Spring Boot 외부 설정의 우선순위](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

```bash
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=local
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=staging \
  --args='--spring.profiles.active=local'
```

![실제 HTTP 응답 캡처. Wrapper의 -D 실행에서는 active=(none), label=base였고, 두 설정 충돌 실행에서는 모두 active=local, label=local이었다.](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-terminal.png)

위 캡처는 직접 받은 상태 줄과 본문입니다. 재현할 때 **HTTP 200과 아래 두 줄을 모두** 확인하면 `local` 활성화와 전용 파일 적용을 함께 판정할 수 있습니다. HTTP 200과 `label=base`만 보이면 프로필 전달 경로와 우선순위를 다시 확인하세요. 마지막 확인 뒤 Ctrl+C로 앱을 종료합니다.

```text
active=local
label=local
```

## IntelliJ에서만 결과가 다르면

먼저 실행 구성 유형을 확인합니다. **Gradle** 구성은 `bootRun` 작업에 `--args='--spring.profiles.active=local'`를 전달합니다. 메인 클래스를 직접 여는 **Application** 구성은 **Program arguments**에 `--spring.profiles.active=local`, **VM options**에 `-Dspring.profiles.active=local`, 또는 **Environment variables**에 `SPRING_PROFILES_ACTIVE=local` 중 하나를 설정합니다. 동일한 HTTP 요청으로 결과를 비교하세요. IntelliJ 필드 위치는 공식 문서를 대조했습니다. [IntelliJ Gradle 실행 구성](https://www.jetbrains.com/help/idea/run-debug-gradle.html) · [IntelliJ 실행 구성 문서](https://www.jetbrains.com/help/idea/program-arguments-and-environment-variables.html) · [IntelliJ 프로젝트 열기와 HTTP 실행 가이드](/ko/posts/2023-09-10-springboot-intellij-import/)
