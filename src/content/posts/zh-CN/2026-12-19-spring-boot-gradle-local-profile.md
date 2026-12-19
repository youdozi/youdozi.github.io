---
{
  "title": "Spring Boot 用 Gradle bootRun 启动时 local 配置为什么不生效",
  "description": "复现 Gradle bootRun 未激活 local 配置的情况，并用 HTTP 响应验证 --args、环境变量和 JVM 系统属性的优先级。",
  "language": "zh-CN",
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
  "reviewScope": "对照 Spring Boot、Gradle 和 IntelliJ 官方文档，在 macOS 上使用 JDK 21.0.1、Spring Boot 4.2.1 和 Gradle Wrapper 9.9.4，验证六次回环 HTTP 响应。",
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
如果运行 `./gradlew bootRun -Dspring.profiles.active=local` 后仍未激活 `local`，试试 `./gradlew bootRun --args='--spring.profiles.active=local'`。`-D` 设置的是 Gradle JVM 的系统属性。`bootRun` 会在另一个 JVM 中启动应用，`--args` 则设置应用的启动参数。[Spring Boot bootRun 文档](https://docs.spring.io/spring-boot/gradle-plugin/running.html) · [Gradle 构建环境文档](https://docs.gradle.org/9.9.4/userguide/build_environment.html)

## 准备用来验证的 Profile 和配置值

实验环境为 macOS（arm64）、JDK 21.0.1、Spring Boot 4.2.1 和 Gradle Wrapper 9.9.4。将 `JAVA_HOME` 指向 JDK 21，并准备 `curl` 和 `unzip`。确保 18080 端口空闲，并在没有覆盖 Profile 或端口的环境变量和 JVM 选项的终端中运行。以下命令从 Spring Initializr 下载临时项目并显示 Wrapper 版本。[Spring Boot 4.2.1 发布说明](https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1) · [Initializr 项目创建指南（英文）](/en/posts/2023-09-07-springboot-initializer/)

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

将 `src/main/java/com/example/profiles/ProfilesApplication.java` 替换为以下代码。一条诊断请求即可查看当前激活的 Profile 和配置值。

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

将 `src/main/resources/application.properties` 替换为以下内容。服务只监听回环地址。

```properties
server.address=127.0.0.1
server.port=18080
demo.label=base
```

在同一个目录创建 `application-local.properties`。激活 `local` 后，该文件会覆盖 `demo.label` 的基础值。如果通过文件设置 `spring.profiles.active`，应将它放入基础配置文件。Profile 专用文件不能用该属性激活 Profile。[Spring Boot Profile 文档](https://docs.spring.io/spring-boot/reference/features/profiles.html)

```properties
demo.label=local
```

![从 Gradle 到 Spring 的配置传递流程。直接给 Wrapper 的 -D 留在 Gradle JVM 内。Spring 读取应用参数、应用 JVM 属性和环境变量。选中 local 时，响应会使用专用配置文件中的值。](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-zh-CN.svg)

图中展示了本实验三种输入的优先级，以及选择 `local` 后响应如何变化。[Spring Boot 外部配置优先级](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

## 比较四种 Wrapper 启动方式

在第一个终端逐条执行以下命令。每次应用启动后，在第二个终端发送检查请求，再回到第一个终端按 Ctrl+C 停止应用，然后运行下一条。

```bash
./gradlew bootRun
./gradlew bootRun -Dspring.profiles.active=local
./gradlew bootRun --args='--spring.profiles.active=local'
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun
```

```bash
curl -fsSi http://127.0.0.1:18080/profile-check
```

实测中四次请求均返回 HTTP 200，响应正文如下。

| 启动方式 | 激活的 Profile | 配置值 |
| --- | --- | --- |
| 直接执行 `bootRun` | `active=(none)` | `label=base` |
| 给 Gradle 设置 `-Dspring.profiles.active=local` | `active=(none)` | `label=base` |
| 通过 `--args` 传入应用参数 `--spring.profiles.active=local` | `active=local` | `label=local` |
| `SPRING_PROFILES_ACTIVE=local` | `active=local` | `label=local` |

当 `getActiveProfiles()` 返回空数组时，诊断接口输出 `(none)`。此时 Spring 使用默认 Profile。`JavaExec` 启动的进程默认会继承环境变量。[Spring Boot Profile 文档](https://docs.spring.io/spring-boot/reference/features/profiles.html) · [Gradle JavaExec API](https://docs.gradle.org/9.9.4/javadoc/org/gradle/api/tasks/JavaExec.html)

## 向应用 JVM 转发系统属性并复现冲突

要为应用 JVM 设置系统属性，在 `build.gradle` 末尾添加以下代码。它会读取 `-PlocalProfile=…`，有值时才在 `bootRun` 启动的应用 JVM 中设置 `spring.profiles.active`。[Spring Boot 转发系统属性的示例](https://docs.spring.io/spring-boot/gradle-plugin/running.html#running-your-application.passing-system-properties)

```groovy
tasks.named('bootRun') {
    def localProfile = providers.gradleProperty('localProfile').orNull
    if (localProfile != null) {
        systemProperty 'spring.profiles.active', localProfile
    }
}
```

逐条运行以下命令，每次发送同一个 HTTP 请求。第一次，应用 JVM 的 `local` 覆盖环境变量中的 `qa`。第二次，应用参数中的 `local` 优先于 JVM 的 `staging` 和环境变量的 `qa`。本实验输入的优先级为**应用参数 > 应用 JVM 系统属性 > 环境变量**。[Spring Boot 外部配置优先级](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

```bash
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=local
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=staging \
  --args='--spring.profiles.active=local'
```

![实际 HTTP 响应记录。直接给 Wrapper 传 -D 时返回 active=(none) 和 label=base。两个配置冲突实验均返回 active=local 和 label=local。](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-terminal.png)

截图保留了实测的状态行和响应正文。自己复现时，看到 **HTTP 200 及以下两行**，即可确认 `local` 已激活且专用配置文件已生效。如果返回 HTTP 200，但配置值仍为 `label=base`，检查 Profile 设置传到了哪里，以及哪项输入优先。最后一次检查结束后按 Ctrl+C 停止应用。

```text
active=local
label=local
```

## 如果只在 IntelliJ 中出现差异

先检查运行配置类型。对于 **Gradle** 配置，向 `bootRun` 任务传入 `--args='--spring.profiles.active=local'`。对于直接运行主类的 **Application** 配置，可以任选其中一种方式，在 **Program arguments** 中填入 `--spring.profiles.active=local`，在 **VM options** 中填入 `-Dspring.profiles.active=local`，或在 **Environment variables** 中填入 `SPRING_PROFILES_ACTIVE=local`。用同一个 HTTP 请求比较结果。IntelliJ 的字段位置已对照官方文档。[IntelliJ Gradle 运行配置](https://www.jetbrains.com/help/idea/run-debug-gradle.html) · [IntelliJ 运行配置文档](https://www.jetbrains.com/help/idea/program-arguments-and-environment-variables.html) · [在 IntelliJ 中打开并运行 Spring Boot 项目（英文）](/en/posts/2023-09-10-springboot-intellij-import/)
