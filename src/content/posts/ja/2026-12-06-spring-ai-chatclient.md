---
{
  "title": "Spring AI 入門 — ChatClient でモデルから最初の応答を受け取る",
  "description": "Spring Boot のコンソールアプリから Spring AI ChatClient でモデルに質問を一度送り、応答をターミナルに表示します。",
  "language": "ja",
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
  "reviewScope": "公式ドキュメントを確認し、Java 21.0.1、Maven 3.9.5、OpenAI 互換のローカルモックサーバーでサンプルを検証しました。",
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

Spring Boot アプリの起動時にモデルに質問を一度送り、回答をターミナルに表示してみましょう。Spring AI の `ChatClient` を使うと、Java コードでメッセージを組み立て、応答から必要なテキストを取り出せます。この演習では、Web サーバーやデータベースを使わずに動くコンソールアプリを作ります。 [Spring AI ChatClient ドキュメント](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Spring Boot と Spring AI のバージョンをそろえる

この例では **Java 21、Spring Boot 4.2.0、Spring AI 2.1.0、Maven** を使います。Spring AI 2.1 は Spring Boot 4.2 をベースとしています。`spring-ai-bom` が Spring AI ライブラリのバージョンを管理するため、OpenAI スターターに個別のバージョンを指定する必要はありません。 [Spring AI 2.1.0 リリース告知](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [OpenAI スターターのドキュメント](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

空のディレクトリに `pom.xml` を作成します。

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

## 2. モデルと API キーを設定する

`src/main/resources/application.properties` を作成します。設定ファイルには環境変数名だけを記述し、実際のキーはアプリを実行するターミナルから渡します。この例では Chat Completions に対応する `gpt-5-mini` を使います。 [Spring AI の OpenAI 設定](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [GPT-5 mini モデルのドキュメント](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

実際に呼び出すには、OpenAI API キーと、対象モデルを利用できる API プロジェクトが必要です。API の利用量に応じて料金が発生する場合があります。 [OpenAI API クイックスタート](https://developers.openai.com/api/docs/quickstart)

## 3. `ChatClient` で質問を送る

`src/main/java/example/SpringAiHelloApplication.java` を作成します。Spring Boot が自動構成した `ChatClient.Builder` を注入し、`CommandLineRunner` からアプリの起動時にモデルを一度呼び出します。 [Spring AI ChatClient ドキュメント](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![アプリの起動時に system と user のメッセージを含むリクエストを Chat Completions に一度送信し、成功すると応答テキストをターミナルに表示します。](/assets/img/architecture/spring-ai-chatclient-ja.svg)

図はリクエストが成功した場合の流れです。起動エラーと API エラーについては、演習の最後にある表を参照してください。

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
                    .system("日本語で一文だけで答えてください。")
                    .user("Spring Boot の自動構成とは何か説明してください。")
                    .call()
                    .content();

            System.out.println("モデルの応答: " + answer);
        };
    }
}
```

`system()` には回答形式などの指示を、`user()` には質問そのものを指定します。`call().content()` はモデルを同期的に呼び出し、応答テキストを文字列で返します。この例で使う OpenAI スターターが、メッセージを Chat Completions リクエストに変換します。 [ChatClient の呼び出し方法](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [OpenAI Chat の設定](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. 実行して結果を確認する

`pom.xml` があるディレクトリでビルドします。以下のコマンドは Bash または Zsh 用です。`read -rs` で入力したキーは画面に表示されません。

```bash
mvn -B package

printf 'OpenAI API キーを入力してください: '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

呼び出しに成功すると、`モデルの応答:` に続けて回答が表示されます。回答の文面は実行するたびに変わることがあります。

```text
モデルの応答: Spring Boot の自動構成は、クラスパス上のライブラリと設定を基に、アプリケーションに必要な Bean を自動的に構成する機能です。
```

| 症状 | 確認すること |
| --- | --- |
| 起動時に `OPENAI_API_KEY` が見つからないというエラーが出る | キーを入力したターミナルで同じ実行コマンドを使ったか確認します。 |
| API が `401` を返す | API プロジェクトで発行した有効な API キーか確認します。 |
| API が `429` を返す | レスポンスのエラーメッセージで、リクエストのレート制限と API の利用上限のどちらに達したか確認します。 |

[OpenAI API エラーコード](https://developers.openai.com/api/docs/guides/error-codes)

**演習の検証範囲。** Java 21.0.1 と Maven 3.9.5 でサンプルをビルドし、OpenAI 互換のローカルモックサーバーに対して実行しました。`/v1/chat/completions` にモデル名と `system`・`user` メッセージが送られ、モックの応答がターミナルに表示された後、アプリが正常に終了しました。上の回答文は出力形式の例です。実際の OpenAI API は呼び出していません。
