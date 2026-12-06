---
{
  "title": "Spring AI 入门——用 ChatClient 获取第一条模型回复",
  "description": "在 Spring Boot 控制台应用中通过 Spring AI ChatClient 向模型发送一次提问，并将回复打印到终端。",
  "language": "zh-CN",
  "translationKey": "2026-12-06-spring-ai-chatclient",
  "routeSlug": "2026-12-06-spring-ai-chatclient",
  "kind": "post",
  "publishedAt": "2026-12-06T09:22:17+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "openai"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "已对照官方文档，并使用 Java 21.0.1、Maven 3.9.5 和与 OpenAI 兼容的本地模拟服务器验证示例。",
  "reviewSources": [
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html",
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html",
    "https://developers.openai.com/api/docs/models/gpt-5-mini",
    "https://developers.openai.com/api/docs/quickstart",
    "https://developers.openai.com/api/docs/guides/error-codes"
  ]
}
---

让 Spring Boot 应用在启动时向模型提问一次，然后把回答打印到终端。借助 Spring AI 的 `ChatClient`，可以用 Java 代码组织消息，从响应中取出所需文本。本练习先从一个无需 Web 服务器或数据库的控制台应用开始。 [Spring AI ChatClient 文档](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. 匹配 Spring Boot 与 Spring AI 版本

本示例使用 **Java 21、Spring Boot 4.2.0、Spring AI 2.1.0 和 Maven**。Spring AI 2.1 基于 Spring Boot 4.2。`spring-ai-bom` 负责管理 Spring AI 库的版本，因此无需单独为 OpenAI starter 指定版本。 [Spring AI 2.1.0 发布公告](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [OpenAI starter 文档](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

在空目录中创建 `pom.xml`。

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
    </parent>
    <groupId>example</groupId>
    <artifactId>spring-ai-hello</artifactId>
    <version>0.0.1-SNAPSHOT</version>

    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>org.springframework.ai</groupId>
                <artifactId>spring-ai-bom</artifactId>
                <version>2.1.0</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-starter-model-openai</artifactId>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

## 2. 配置模型与 API 密钥

创建 `src/main/resources/application.properties`。配置文件中只写环境变量名，实际密钥由运行应用的终端传入。此示例使用支持 Chat Completions 的 `gpt-5-mini`。 [Spring AI 的 OpenAI 配置](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [GPT-5 mini 模型文档](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

实际调用需要 OpenAI API 密钥和有权使用该模型的 API 项目。调用模型可能会按 API 用量产生费用。 [OpenAI API 快速入门](https://developers.openai.com/api/docs/quickstart)

## 3. 用 `ChatClient` 发送问题

创建 `src/main/java/example/SpringAiHelloApplication.java`。注入由 Spring Boot 自动配置的 `ChatClient.Builder`，并在 `CommandLineRunner` 中于应用启动时调用模型一次。 [Spring AI ChatClient 文档](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![应用启动后，将 system 和 user 消息一起发送到 Chat Completions。请求只发送一次，成功后在终端打印响应文本。](/assets/img/architecture/spring-ai-chatclient-zh-CN.svg)

图中展示的是请求成功时的流程。启动错误与 API 错误见练习末尾的表格。

```java
package example;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class SpringAiHelloApplication {

    public static void main(String[] args) {
        SpringApplication.run(SpringAiHelloApplication.class, args);
    }

    @Bean
    CommandLineRunner ask(ChatClient.Builder builder) {
        ChatClient chat = builder.build();

        return args -> {
            String answer = chat.prompt()
                    .system("请只用一句中文回答。")
                    .user("请解释什么是 Spring Boot 自动配置。")
                    .call()
                    .content();

            System.out.println("模型回复： " + answer);
        };
    }
}
```

`system()` 用于指定回答格式等指令，`user()` 用于传入实际问题。`call().content()` 同步调用模型，并以字符串形式返回响应文本。示例中的 OpenAI starter 会将这些消息转换为 Chat Completions 请求。 [ChatClient 调用方式](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [OpenAI Chat 配置](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. 运行应用并检查结果

在包含 `pom.xml` 的目录中构建。以下命令适用于 Bash 或 Zsh。用 `read -rs` 输入密钥时，屏幕不会显示输入内容。

```bash
mvn -B package

printf '请输入 OpenAI API 密钥： '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

调用成功后，答案将显示在 `模型回复：` 之后。每次运行的回答措辞可能不同。

```text
模型回复： Spring Boot 自动配置会根据类路径中的库和配置，自动配置应用所需的 Bean。
```

| 现象 | 检查事项 |
| --- | --- |
| 启动时报错，提示找不到 `OPENAI_API_KEY` | 确认是否在输入密钥的同一个终端里执行了相同的运行命令。 |
| API 返回 `401` | 确认 API 密钥有效，且由你的 API 项目签发。 |
| API 返回 `429` | 查看响应中的错误消息，判断是触及请求速率限制还是 API 用量上限。 |

[OpenAI API 错误代码](https://developers.openai.com/api/docs/guides/error-codes)

**练习验证范围。** 示例使用 Java 21.0.1 和 Maven 3.9.5 构建，并针对与 OpenAI 兼容的本地模拟服务器运行。应用将模型名称和 `system`、`user` 消息发送到 `/v1/chat/completions`，在终端打印模拟响应后正常退出。上面的回答仅用于展示输出格式，验证时未调用真实的 OpenAI API。
