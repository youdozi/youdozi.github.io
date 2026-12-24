---
{
  "title": "Spring Boot 3 Jakarta migration lab: reproduce javax errors",
  "description": "Reproduce javax.servlet and javax.validation compile errors after a Spring Boot upgrade, then switch to Jakarta and recover the MockMvc tests for HTTP 200 and 400.",
  "language": "en",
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
  "reviewScope": "Checked the official Spring Boot migration guide and BOM and reproduced all three build states with Java 17.0.8.1 and Maven 3.9.11.",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom",
    "https://github.com/spring-projects/spring-boot/releases/tag/v2.7.18",
    "https://github.com/spring-projects/spring-boot/releases/tag/v3.5.16"
  ]
}
---
If a Spring Boot 3 upgrade reports `package javax.servlet.http does not exist` or `package javax.validation does not exist`, check the dependency tree alongside your imports. In this lab, two HTTP tests pass on Boot 2.7, then compilation fails after the parent upgrade. Switching three imports to `jakarta` lets the same tests verify HTTP 200 for a valid request and 400 for a blank name.

The [Spring Boot 3 migration overview](/en/posts/2023-09-08-springboot3-migration/) covers the wider upgrade from Java 17 preparation through deployment checks. If the application uses Spring Batch, its metadata schema and job restarts need their own checks, covered in the [Spring Batch 5 migration guide](/en/posts/2023-10-27-springbatch5-migration/). The [official Spring migration guide](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee) documents Boot 3.0’s move to Jakarta EE 10 APIs, including Servlet 6.0, and calls for replacing older Java EE dependencies, including transitive ones, and updating imports. The lab pins Boot 2.7.18 and 3.5.16.

![Both tests pass on Boot 2.7. Changing only the parent to Boot 3 stops compilation. Jakarta imports restore tests for HTTP 200 with a valid name and HTTP 400 with a blank name.](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-en.svg)

## Establish a passing baseline on Boot 2.7

With Java 17 and Maven available, create these three files in an empty directory. The lab ran on arm64 macOS with Java 17.0.8.1 and Maven 3.9.11. Maven may download dependencies and plugins on the first run.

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

Run this command from the project root. The first test asserts HTTP 200 and `POST Ada` for `{"name":"Ada"}`. The second asserts HTTP 400 for `{"name":""}`. Both passed on Boot 2.7.18.

```bash
mvn -B -Dstyle.color=never clean test
```

## Change only the parent version to reproduce the error

Change `2.7.18` to `3.5.16` inside `<parent>` in `pom.xml` and run the same command again. The run stopped in `compile`. Maven printed `package … does not exist` for `javax.servlet.http`, `javax.validation`, and `javax.validation.constraints`. No tests ran.

## Switch to Jakarta and verify the HTTP behavior

Replace the three `javax` imports in `JakartaLab.java` with these imports. Keep the web and validation starters in the POM.

```java
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
```

Run `mvn -B -Dstyle.color=never clean test`. The run reported `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0` and `BUILD SUCCESS`. The 400 assertion confirms that Spring MVC still rejects a blank name after compilation is restored. MockMvc exercises MVC request handling without opening a server socket or using a deployment environment.

![Maven output on Boot 3 showing three missing javax packages and a failed build before the fix, then two passing tests after it](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-maven-output.png)

The capture shows excerpts from the failing and passing Maven runs on Boot 3. Absolute paths in the errors are shortened to the filename.

## Check transitive dependencies in the dependency tree

Run this command from the project root to filter the tree to relevant artifacts.

```bash
mvn -B -Dstyle.color=never dependency:tree \
  '-Dincludes=org.apache.tomcat.embed:tomcat-embed-core,jakarta.validation:jakarta.validation-api,org.hibernate.validator:hibernate-validator,javax.servlet:javax.servlet-api,javax.validation:validation-api'
```

The resolved tree showed Tomcat 10.1.55 under the web starter and Hibernate Validator 8.0.3.Final with `jakarta.validation-api` 3.0.2 under the validation starter. Those versions match the [Spring Boot 3.5.16 BOM](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom). Neither of the two legacy API coordinates appeared in the filtered tree. If you find `javax.servlet:javax.servlet-api` or `javax.validation:validation-api` in your project, trace it to the library that brings it in, upgrade to a Jakarta-compatible release, and rerun your tests. Keep Java SE packages such as `javax.sql` as they are.

If you plan to continue to Boot 4.2, check two changes in how tests run: [integration tests that run despite `-DskipTests`](/en/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/) and [`@Nested` tests that start the application again](/en/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/).
