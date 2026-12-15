---
title: Spring Initializr로 Gradle 프로젝트 만들고 테스트하기
language: ko
translationKey: 2023-09-07-springboot-initializer
routeSlug: 2023-09-07-springboot-initializer
kind: post
publishedAt: 2023-09-06T15:00:00.000Z
categories:
  - springboot
tags:
  - springboot
  - springboot initializer
legacyUrl: /springboot/springboot-initializer/
legacySource: _posts/spring/initializer/2023-09-07-springboot-initializer.markdown
updatedAt: 2026-12-15T02:53:00.000Z
reviewedAt: "2026-12-13"
reviewStatus: revised
reviewScope: Initializr CLI, Wrapper and HTTP startup checked on macOS.
archiveBodySha256: 0993c35936346a8878deb7cd9af793ce441c78a471c1561b0d5afbd196424f79
reviewSources:
  - https://start.spring.io/
  - https://start.spring.io/metadata/client
  - https://docs.spring.io/initializr/docs/current/reference/html/
  - https://docs.spring.io/spring-boot/4.1/system-requirements.html
  - https://docs.gradle.org/current/userguide/gradle_wrapper.html
  - https://docs.spring.io/spring-boot/4.2/system-requirements.html
  - https://docs.gradle.org/current/userguide/compatibility.html
  - https://docs.gradle.org/current/userguide/toolchains.html
description: Spring Initializr에서 Boot·Java·Gradle 설정을 확인하고, 생성한 프로젝트를 Wrapper로
  테스트합니다. Boot 4.1.2의 실행 가능한 파일 구성도 제공합니다.
---
Spring Initializr에서 **Gradle - Groovy, Java 17, Spring Web**을 선택해 프로젝트를 받으세요. 압축을 푼 뒤 `gradlew`가 있는 폴더에서 `./gradlew test`를 실행하고, `./gradlew bootRun`으로 서버를 띄웁니다. 기본 프로젝트에는 컨트롤러가 없으므로 서버가 시작된 뒤 `/`에서 HTTP 404가 오면 정상입니다. Gradle이 Java 버전 오류를 내면 [Wrapper가 실제로 쓰는 JDK](#jdk-gradle)를 먼저 확인하세요.

아래 다운로드 명령은 [start.spring.io](https://start.spring.io/)의 기본 Boot 버전을 사용합니다. 이어지는 네 파일은 2026년 10월 27일에 생성한 **Boot 4.1.2·Java 17·Gradle 9.8.2** 예제입니다. 새로 받는 프로젝트에서는 생성된 `build.gradle`과 Wrapper를 그대로 사용하세요.

## 처리 흐름

![생성·설정 확인·테스트 흐름도](/assets/diagrams/2023-09-07-springboot-initializer-ko.svg)

전체 프로젝트를 생성한 뒤 포함된 Wrapper를 실행합니다. 컨텍스트 테스트 통과와 HTTP 애플리케이션 실행은 별도로 확인합니다.

<span id="springboot-initalizr"></span>
<span id="project-setting"></span>
<span id="dependency"></span>

## 생성할 항목 정하기

| 항목 | 예제 값 | 의미 |
| --- | --- | --- |
| Project / Language | Gradle - Groovy / Java | 빌드 도구와 소스 언어 |
| Spring Boot | 서비스가 제시하는 정식 버전 | 아래 네 파일의 고정 버전은 4.1.2 |
| Java / Packaging | 17 / Jar | 소스 toolchain과 패키징 |
| Group / Artifact | example / demo | 프로젝트 식별자 |
| Package name | example.demo | 애플리케이션 패키지 |
| Dependencies | Spring Web | HTTP 엔드포인트를 만들기 위한 의존성 |

<span id="download"></span>

화면에서 Generate를 누르거나 아래 명령으로 압축 파일을 받을 수 있습니다. **각 명령의 성공을 확인한 뒤 다음 명령을 실행하세요.** 같은 이름의 기존 폴더를 덮어쓰지 않도록 빈 작업 디렉터리를 사용합니다.

```sh
curl --fail --show-error --location --get https://start.spring.io/starter.zip \
  --data-urlencode 'type=gradle-project' --data-urlencode 'language=java' \
  --data-urlencode 'baseDir=demo' --data-urlencode 'groupId=example' \
  --data-urlencode 'artifactId=demo' --data-urlencode 'name=Demo' \
  --data-urlencode 'packageName=example.demo' --data-urlencode 'packaging=jar' \
  --data-urlencode 'javaVersion=17' --data-urlencode 'dependencies=web' \
  --output demo.zip
unzip demo.zip
cd demo
java -version
./gradlew --version
./gradlew test
```

생성이 HTTP 400으로 끝나면 ZIP을 풀기 전에 요청의 Boot 버전과 의존성 ID를 확인하세요. Boot 4.1.2를 요청하려면 위 `curl`에 `--data-urlencode 'bootVersion=4.1.2'`를 추가합니다. Boot 버전이 같아도 서비스가 생성하는 Wrapper 버전은 바뀔 수 있습니다. 서버가 4.1.2를 거절하면 기본 버전으로 다시 생성하고, 실습에는 새로 받은 파일을 사용하세요. [현재 서비스 메타데이터](https://start.spring.io/metadata/client) · [Initializr 문서](https://docs.spring.io/initializr/docs/current/reference/html/)

## 생성 결과에서 확인할 네 파일

아래는 생성 결과의 핵심 네 파일을 공백·구성만 정리한 것입니다. 전체 생성물에는 Wrapper 스크립트, Wrapper JAR·설정, 리소스 파일도 포함됩니다. 아래 네 파일만 새 폴더에 복사해서는 `./gradlew`가 생기지 않습니다.

### `settings.gradle`

```groovy
rootProject.name = 'demo'
```

### `build.gradle`

```groovy
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.1.2'
    id 'io.spring.dependency-management' version '1.1.7'
}
group = 'example'
version = '0.0.1-SNAPSHOT'
java {
    toolchain { languageVersion = JavaLanguageVersion.of(17) }
}
repositories { mavenCentral() }
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}
tasks.named('test') { useJUnitPlatform() }
```

### `src/main/java/example/demo/DemoApplication.java`

```java
package example.demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DemoApplication.class, args);
    }
}
```

### `src/test/java/example/demo/DemoApplicationTests.java`

```java
package example.demo;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class DemoApplicationTests {
    @Test
    void contextLoads() {}
}
```

Boot 4.1.2의 웹 의존성은 생성된 `spring-boot-starter-webmvc`와 `spring-boot-starter-webmvc-test`를 사용합니다. 다른 Boot 세대의 파일 일부와 섞기보다 선택한 버전에서 생성된 구성을 기준으로 하세요. [Boot 4.1 계열 요구 사항](https://docs.spring.io/spring-boot/4.1/system-requirements.html)은 Java 17 이상, Gradle 8.14 이상인 8.x 또는 9.x를 명시합니다.

<span id="jdk-gradle"></span>

## JDK와 Gradle 오류 해결하기

`java -version`은 터미널의 Java를, `./gradlew --version`은 Wrapper 버전과 Gradle의 JVM을 보여줍니다. `./gradlew -q javaToolchains`로 감지된 JDK를 확인하고 `build.gradle`의 `JavaLanguageVersion.of(17)`과 대조하세요. Gradle 자체를 실행하는 JVM과 프로젝트를 컴파일·테스트하는 JDK는 서로 다를 수 있습니다. [Gradle Java 호환성 표](https://docs.gradle.org/current/userguide/compatibility.html) · [Gradle Toolchains](https://docs.gradle.org/current/userguide/toolchains.html)

- **Gradle 실행에 JVM 17 이상이 필요하다는 오류**가 나면 `JAVA_HOME`을 JDK 17 설치 경로로 바꾼 뒤 Wrapper를 다시 실행하세요.
- **`Cannot find a Java installation`**과 함께 Java 17을 찾지 못했다면 해당 JDK를 설치하고 `javaToolchains`에 표시되는지 확인하세요. Gradle이 JDK 21로 시작되더라도 프로젝트가 요구하는 17이 필요합니다.
- **`./gradlew: No such file or directory`**라면 압축을 푼 `demo` 폴더에 있는지 확인하세요. **`Permission denied`**라면 Unix 계열에서 `chmod +x gradlew`로 실행 권한을 복원하세요. Windows 명령 프롬프트에서는 `gradlew.bat`를 사용합니다.

다음은 JDK 17을 설치한 macOS에서 현재 셸을 고치는 명령입니다. Linux에서는 `JAVA_HOME`에 설치된 JDK 17의 경로를 지정하세요.

```sh
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
export PATH="$JAVA_HOME/bin:$PATH"
java -version
./gradlew --version
./gradlew -q javaToolchains
./gradlew test
```

Gradle 9.x에서 이전 JDK 때문에 시작에 실패했다면 수정 후 `--version`에 Java 17이 표시되고 테스트가 `BUILD SUCCESSFUL`로 끝나는지 확인하세요. IDE에서만 문제가 남으면 Gradle JVM 설정도 같은 JDK로 맞춘 뒤 프로젝트를 다시 불러오세요.

Initializr에서 **Java 21**을 선택할 때는 `JAVA_HOME`을 바꾸기 전에 생성된 Wrapper 버전을 확인하세요. Gradle 8.4는 자체 실행을 Java 17에서 하면서, 감지된 Java 21 툴체인으로 컴파일하고 테스트할 수 있습니다. Gradle 자체도 Java 21에서 실행하려면 8.5 이상이 필요합니다. 선택한 Spring Boot 버전은 이보다 더 높은 Gradle 버전을 요구할 수 있습니다. [Gradle Java 호환성 표](https://docs.gradle.org/current/userguide/compatibility.html#java) · [JDK 21 컴파일 확인](/ko/posts/2023-09-20-jdk-21-release/)

## 테스트와 실행 구분하기

기본 `contextLoads()`가 통과하면 테스트 컨텍스트가 시작됐다는 의미입니다. 아직 컨트롤러가 없으므로 `/`의 응답이 404여도 서버 시작 실패라고 판단하지 않습니다. 다음 명령은 별도로 실행하고, 종료하려면 해당 터미널에서 Ctrl+C를 누릅니다.

```sh
./gradlew bootRun
```

서버 로그에 시작 메시지가 나오면 두 번째 터미널에서 요청하세요.

```sh
curl -i http://localhost:8080/
```

기본 프로젝트에서는 HTTP 404가 돌아옵니다. 연결이 거부되면 `bootRun` 로그에서 서버가 시작됐는지와 포트를 확인하세요. 8080이 이미 사용 중이라면 `./gradlew bootRun --args='--server.port=8081'`로 다시 시작하고 8081에 요청하세요.

2026년 12월 13일 macOS에서 기본값으로 생성한 Boot 4.2.0 프로젝트의 Gradle 9.9.4 Wrapper를 실행했습니다. Wrapper는 JDK 8에서 실행을 거절했습니다. JDK 17로 바꾸니 테스트가 통과했고 `bootRun` 후 `/`에서 HTTP 404를 확인했습니다. 8080이 사용 중일 때는 8081로 바꿔 같은 응답을 확인했습니다. 기본 버전은 바뀔 수 있으므로 다시 생성할 때는 [Spring Boot 4.2의 요구 사항](https://docs.spring.io/spring-boot/4.2/system-requirements.html)과 생성된 Wrapper를 확인하세요.

프로젝트를 보관할 때는 생성한 `build.gradle`과 [Gradle Wrapper 파일](https://docs.gradle.org/current/userguide/gradle_wrapper.html)을 함께 커밋하세요.

다음 단계인 [IntelliJ에서 프로젝트 열기와 HTTP 실행](/ko/posts/2023-09-10-springboot-intellij-import/)에서는 이 프로젝트에 엔드포인트를 추가합니다. Boot와 Framework 버전 번호가 다른 이유는 [Spring Boot 릴리스와 버전 관계](/ko/posts/2023-09-13-springboot-history/)에서 확인할 수 있습니다.

`contextLoads()`는 애플리케이션 컨텍스트가 시작되는지 확인합니다. 엔드포인트나 외부 API 호출을 추가한 뒤에는 [WebTestClient와 MockWebServer 예제](/ko/posts/2023-09-19-springboot-test-webclient/)에서 해당 HTTP 계약을 검증하는 방법을 확인하세요. 의존성은 프로젝트가 사용하는 Spring Boot 버전에 맞추세요.
