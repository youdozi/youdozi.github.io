---
{
  "title": "Spring Boot 3의 javax 오류 재현과 Jakarta 테스트 복구",
  "description": "Spring Boot 2.7에서 3.5로 바꿔 javax.servlet과 javax.validation 컴파일 오류를 재현하고, Jakarta 전환 뒤 MockMvc로 HTTP 200과 400을 검증합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-spring-boot-3-jakarta-migration-lab",
  "routeSlug": "2026-12-19-spring-boot-3-jakarta-migration-lab",
  "kind": "post",
  "publishedAt": "2026-12-19T19:38:00+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "springboot",
    "springboot3",
    "springboot3 migration",
    "jakarta",
    "testing"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Spring Boot 공식 이관 가이드와 BOM을 대조하고 Java 17.0.8.1 및 Maven 3.9.11에서 세 빌드 상태를 직접 재현했습니다.",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom",
    "https://github.com/spring-projects/spring-boot/releases/tag/v2.7.18",
    "https://github.com/spring-projects/spring-boot/releases/tag/v3.5.16"
  ]
}
---
Spring Boot 3로 올린 뒤 `package javax.servlet.http does not exist`나 `package javax.validation does not exist`가 나오면 의존성 트리와 소스의 import를 함께 확인하세요. 이 실습에서는 Boot 2.7에서 통과한 두 HTTP 테스트가 부모 버전 변경 직후 컴파일에서 멈춥니다. 세 import를 `jakarta`로 바꾼 뒤 같은 테스트로 정상 요청의 200과 빈 이름의 400을 확인합니다.

Java 17 준비부터 배포 점검까지 전체 순서는 [Spring Boot 3 마이그레이션 가이드](/ko/posts/2023-09-08-springboot3-migration/)에서 다룹니다. Spring Batch를 쓰는 앱이라면 메타데이터 스키마와 Job 재시작도 따로 확인해야 하며, 그 순서는 [Spring Batch 5 마이그레이션](/ko/posts/2023-10-27-springbatch5-migration/)에 있습니다. [Spring 공식 이관 가이드](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee)는 Boot 3.0이 Servlet 6.0을 포함한 Jakarta EE 10 API를 사용하며, 직접·전이 의존성에서 이전 Java EE API를 제거하고 관련 import를 바꾸도록 안내합니다. 재현에는 Boot 2.7.18과 3.5.16을 고정합니다.

![Boot 2.7에서 두 테스트 통과, Boot 3로 부모 버전만 바꾸면 컴파일 실패, Jakarta import 적용 뒤 정상 요청 200과 빈 이름 400 검증](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-ko.svg)

## Boot 2.7에서 정상 기준선 만들기

Java 17과 Maven을 준비하고 빈 디렉터리에 아래 세 파일을 만드세요. 직접 실행한 환경은 macOS arm64, Java 17.0.8.1, Maven 3.9.11입니다. Maven은 첫 실행에 의존성과 플러그인을 다운로드할 수 있습니다.

`pom.xml`

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>2.7.18</version>
    <relativePath/>
  </parent>
  <groupId>example</groupId>
  <artifactId>jakarta-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <java.version>17</java.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-validation</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`src/main/java/example/JakartaLab.java`

```java
package example;

import javax.servlet.http.HttpServletRequest;
import javax.validation.Valid;
import javax.validation.constraints.NotBlank;

import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class JakartaLab {
    @PostMapping("/greet")
    String greet(HttpServletRequest request, @Valid @RequestBody Greeting input) {
        return request.getMethod() + " " + input.name();
    }

    record Greeting(@NotBlank String name) {}
}
```

`src/test/java/example/JakartaLabTest.java`

```java
package example;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class JakartaLabTest {
    @Autowired
    MockMvc mvc;

    @Test
    void acceptsNonBlankName() throws Exception {
        mvc.perform(post("/greet").contentType(APPLICATION_JSON)
                .content("{\"name\":\"Ada\"}"))
            .andExpect(status().isOk())
            .andExpect(content().string("POST Ada"));
    }

    @Test
    void rejectsBlankName() throws Exception {
        mvc.perform(post("/greet").contentType(APPLICATION_JSON)
                .content("{\"name\":\"\"}"))
            .andExpect(status().isBadRequest());
    }
}
```

프로젝트 루트에서 다음 명령을 실행하세요. 앞의 테스트는 `{"name":"Ada"}`에 HTTP 200과 `POST Ada`를, 뒤의 테스트는 `{"name":""}`에 HTTP 400을 요구합니다. Boot 2.7.18에서 두 테스트가 통과했습니다.

```bash
mvn -B -Dstyle.color=never clean test
```

## 부모 버전만 바꿔 오류 재현하기

`pom.xml`의 `<parent>` 안에서 `2.7.18`을 `3.5.16`으로 바꾸고 같은 명령을 실행하세요. 실제 실행은 `compile`에서 멈췄습니다. Maven은 `javax.servlet.http`, `javax.validation`, `javax.validation.constraints`에 대해 `package … does not exist`를 출력했고, 테스트는 실행되지 않았습니다.

## Jakarta로 바꾸고 HTTP 동작 확인하기

`JakartaLab.java`의 `javax` import 세 줄을 아래로 바꾸세요. POM의 웹·검증 starter는 그대로 사용합니다.

```java
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
```

`mvn -B -Dstyle.color=never clean test`를 실행하세요. 직접 실행한 결과는 `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0`과 `BUILD SUCCESS`였습니다. 400 검사는 컴파일 복구에 더해 Spring MVC가 빈 이름을 실제로 거부하는지도 확인합니다. MockMvc로 MVC 요청 처리를 검사했으며 실제 서버 소켓이나 배포 환경은 사용하지 않았습니다.

![Boot 3 Maven 실행 화면 발췌. 전환 전 javax 패키지 세 개를 찾지 못해 빌드 실패, 전환 후 테스트 두 개 통과](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-maven-output.png)

Boot 3에서 실패한 실행과 성공한 실행의 Maven 출력을 발췌해 캡처했습니다. 오류 줄의 절대 경로는 파일명으로 줄였습니다.

## 의존성 트리로 전이 의존성 확인하기

프로젝트 루트에서 아래 명령을 실행하면 관련 아티팩트로 좁힌 트리를 볼 수 있습니다.

```bash
mvn -B -Dstyle.color=never dependency:tree \
  '-Dincludes=org.apache.tomcat.embed:tomcat-embed-core,jakarta.validation:jakarta.validation-api,org.hibernate.validator:hibernate-validator,javax.servlet:javax.servlet-api,javax.validation:validation-api'
```

직접 실행한 트리에서 웹 starter는 Tomcat 10.1.55를, 검증 starter는 Hibernate Validator 8.0.3.Final과 `jakarta.validation-api` 3.0.2를 가져왔습니다. 이 버전은 [Spring Boot 3.5.16 BOM](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom)의 관리값과 일치합니다. 지정한 두 레거시 API 좌표는 트리에 없었습니다. 실제 프로젝트에서 `javax.servlet:javax.servlet-api`나 `javax.validation:validation-api`가 보이면 트리의 상위 라이브러리부터 찾아 Jakarta 호환 버전으로 올리고, 기존 테스트로 동작을 확인하세요. `javax.sql`처럼 Java SE에 남아 있는 패키지까지 일괄 치환하면 안 됩니다.

이후 Boot 4.2까지 올릴 계획이라면 테스트 실행 방식이 달라지는 두 가지도 미리 확인하세요. [`-DskipTests`를 줘도 통합 테스트가 실행되는 문제](/ko/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)와 [`@Nested` 테스트에서 앱이 한 번 더 뜨는 문제](/ko/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)입니다.
