---
{
  "title": "Введение в Spring AI — первый ответ модели через ChatClient",
  "description": "Отправьте один вопрос модели из консольного приложения Spring Boot с помощью Spring AI ChatClient и выведите ответ в терминал.",
  "language": "ru",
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
  "reviewScope": "Проверена официальная документация. Пример проверен с Java 21.0.1, Maven 3.9.5 и локальным имитационным сервером, совместимым с OpenAI.",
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

При запуске приложения Spring Boot отправим модели один вопрос и выведем ответ в терминал. С помощью `ChatClient` из Spring AI можно составить сообщения в Java и извлечь нужный текст из ответа. Для упражнения достаточно консольного приложения, которое работает без веб-сервера и базы данных. [Документация Spring AI по ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Подберите совместимые версии Spring Boot и Spring AI

В примере используются **Java 21, Spring Boot 4.2.0, Spring AI 2.1.0 и Maven**. Spring AI 2.1 основан на Spring Boot 4.2. Версиями библиотек Spring AI управляет `spring-ai-bom`, поэтому отдельно указывать версию стартера OpenAI не нужно. [Анонс Spring AI 2.1.0](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [Документация стартера OpenAI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

Создайте файл `pom.xml` в пустом каталоге.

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

## 2. Настройте модель и ключ API

Создайте `src/main/resources/application.properties`. В файле конфигурации укажите только имя переменной окружения, а сам ключ передайте из терминала, где запускаете приложение. В примере используется `gpt-5-mini`, которая поддерживает Chat Completions. [Настройки OpenAI в Spring AI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [Документация модели GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

Для реального вызова нужен ключ OpenAI API и API-проект с доступом к модели. За использование API может взиматься плата. [Быстрый старт с OpenAI API](https://developers.openai.com/api/docs/quickstart)

## 3. Отправьте вопрос через `ChatClient`

Создайте `src/main/java/example/SpringAiHelloApplication.java`. Внедрите `ChatClient.Builder`, который Spring Boot настраивает автоматически, и вызовите модель один раз при запуске приложения из `CommandLineRunner`. [Документация Spring AI по ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![При запуске приложение отправляет один запрос к Chat Completions с системным и пользовательским сообщениями. Если запрос выполнен успешно, приложение выводит текст ответа в терминал.](/assets/img/architecture/spring-ai-chatclient-ru.svg)

На схеме показан успешный запрос. Ошибки запуска и ошибки API разобраны в таблице в конце упражнения.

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
                    .system("Ответь по-русски одним предложением.")
                    .user("Объясни, что такое автоконфигурация в Spring Boot.")
                    .call()
                    .content();

            System.out.println("Ответ модели: " + answer);
        };
    }
}
```

В `system()` передайте инструкции, например формат ответа, а в `user()` — сам вопрос. `call().content()` синхронно вызывает модель и возвращает текст ответа в виде строки. Стартер OpenAI в этом примере преобразует сообщения в запрос Chat Completions. [Способы вызова ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [Настройки OpenAI Chat](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. Запустите приложение и проверьте результат

Соберите приложение из каталога с `pom.xml`. Команды ниже рассчитаны на Bash или Zsh. При вводе через `read -rs` ключ не отображается на экране.

```bash
mvn -B package

printf 'Введите ключ OpenAI API: '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

При успешном вызове после `Ответ модели:` появится ответ на вопрос. Формулировка может меняться от запуска к запуску.

```text
Ответ модели: Автоконфигурация Spring Boot автоматически настраивает необходимые приложению бины с учётом библиотек в classpath и заданных настроек.
```

| Симптом | Что проверить |
| --- | --- |
| При запуске появляется ошибка, что `OPENAI_API_KEY` не найден | Убедитесь, что выполнили ту же команду запуска в терминале, где ввели ключ. |
| API возвращает `401` | Убедитесь, что ключ действителен и выпущен для вашего API-проекта. |
| API возвращает `429` | Прочитайте сообщение об ошибке в ответе, чтобы выяснить, достигли ли вы ограничения на частоту запросов или квоты использования API. |

[Коды ошибок OpenAI API](https://developers.openai.com/api/docs/guides/error-codes)

**Что проверено.** Пример собран с Java 21.0.1 и Maven 3.9.5 и запущен с локальным имитационным сервером, совместимым с OpenAI. Приложение передало имя модели и сообщения `system` и `user` на `/v1/chat/completions`, вывело имитационный ответ в терминал и завершилось штатно. Предложение выше показывает формат вывода. Реальных вызовов OpenAI API не было.
