---
{
  "title": "Spring Boot 3 Jakarta 迁移实战：复现 javax 编译错误并恢复测试",
  "description": "升级 Spring Boot 后复现 javax.servlet 和 javax.validation 编译错误，再切换到 Jakarta，用 MockMvc 验证 HTTP 200 和 400。",
  "language": "zh-CN",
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
  "reviewScope": "对照 Spring Boot 官方迁移指南和 BOM，在 Java 17.0.8.1 和 Maven 3.9.11 下复现了三个构建状态。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom",
    "https://github.com/spring-projects/spring-boot/releases/tag/v2.7.18",
    "https://github.com/spring-projects/spring-boot/releases/tag/v3.5.16"
  ]
}
---
升级到 Spring Boot 3 后，如果出现 `package javax.servlet.http does not exist` 或 `package javax.validation does not exist`，可以同时检查依赖树和源码中的 import。本实战先在 Boot 2.7 上跑通两个 HTTP 测试。只升级父 POM 后，构建在编译阶段失败。将三条 import 切换到 `jakarta` 后，用同一组测试验证正常请求返回 HTTP 200，空姓名返回 400。

从准备 Java 17 到验证部署的完整流程见 [Spring Boot 3 迁移概览](/zh-CN/posts/2023-09-08-springboot3-migration/)。如果应用使用 Spring Batch，还需要单独检查元数据表结构和作业重启，步骤见 [Spring Batch 5 迁移指南](/zh-CN/posts/2023-10-27-springbatch5-migration/)。[Spring 官方迁移指南](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee) 说明，Boot 3.0 改用 Jakarta EE 10 API，其中包括 Servlet 6.0。迁移时需要替换直接和传递引入的旧 Java EE API，并更新相关 import。本实战固定使用 Boot 2.7.18 和 3.5.16。

![Boot 2.7 上两个测试通过。仅将父 POM 升级到 Boot 3 会导致编译失败。切换到 Jakarta 后验证正常姓名返回 200，空姓名返回 400。](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-zh-CN.svg)

## 在 Boot 2.7 上建立测试基线

准备好 Java 17 和 Maven，在空目录中创建以下三个文件。实际运行环境是 arm64 macOS、Java 17.0.8.1 和 Maven 3.9.11。首次运行时，Maven 可能需要下载依赖和插件。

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

在项目根目录运行以下命令。第一个测试要求 `{"name":"Ada"}` 返回 HTTP 200 和 `POST Ada`，第二个测试要求 `{"name":""}` 返回 HTTP 400。两个测试在 Boot 2.7.18 上均已通过。

```bash
mvn -B -Dstyle.color=never clean test
```

## 只升级父 POM 复现错误

将 `pom.xml` 的 `<parent>` 中的 `2.7.18` 改成 `3.5.16`，然后重新运行同一命令。实际运行在 `compile` 阶段停止。Maven 针对 `javax.servlet.http`、`javax.validation` 和 `javax.validation.constraints` 输出了 `package … does not exist`，测试没有运行。

## 切换到 Jakarta 并验证 HTTP 行为

将 `JakartaLab.java` 中三条 `javax` import 替换为下面的代码。POM 中的 Web 和 Validation starter 继续使用。

```java
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
```

运行 `mvn -B -Dstyle.color=never clean test`。实际输出为 `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0` 和 `BUILD SUCCESS`。400 断言验证编译恢复后，Spring MVC 依然会拒绝空姓名。MockMvc 测试覆盖 MVC 请求处理，整个过程无需打开服务器套接字或使用部署环境。

![Boot 3 的 Maven 输出。修复前找不到三个 javax 包，构建失败，修复后两个测试通过。](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-maven-output.png)

截图截取了 Boot 3 下失败和成功两次运行的 Maven 输出。错误行中的绝对路径简化为文件名。

## 在依赖树中识别传递依赖

在项目根目录运行以下命令，将依赖树筛选到相关构件。

```bash
mvn -B -Dstyle.color=never dependency:tree \
  '-Dincludes=org.apache.tomcat.embed:tomcat-embed-core,jakarta.validation:jakarta.validation-api,org.hibernate.validator:hibernate-validator,javax.servlet:javax.servlet-api,javax.validation:validation-api'
```

实际解析结果中，Web starter 引入了 Tomcat 10.1.55，Validation starter 引入了 Hibernate Validator 8.0.3.Final 和 `jakarta.validation-api` 3.0.2。这些版本与 [Spring Boot 3.5.16 BOM](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom) 一致。筛选结果中没有出现指定的两个旧 API 坐标。如果实际项目中出现 `javax.servlet:javax.servlet-api` 或 `javax.validation:validation-api`，请沿着依赖树找到引入它的库，升级到兼容 Jakarta 的版本，再重新运行测试。保留 `javax.sql` 等 Java SE 包名。

如果之后还要升级到 Boot 4.2，请提前留意测试运行方式的两处变化：[加了 `-DskipTests` 仍会运行集成测试](/zh-CN/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)，以及 [`@Nested` 测试会再启动一次应用](/zh-CN/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)。
