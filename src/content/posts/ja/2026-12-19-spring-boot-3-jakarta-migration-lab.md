---
{
  "title": "Spring Boot 3移行の実習：javaxのエラーを再現してJakartaに切り替える",
  "description": "Spring Bootの更新でjavax.servletとjavax.validationのコンパイルエラーを再現し、Jakartaへの切り替え後にMockMvcでHTTP 200と400を確認します。",
  "language": "ja",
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
  "reviewScope": "Spring Bootの公式移行ガイドとBOMを確認し、Java 17.0.8.1とMaven 3.9.11で3つのビルド状態を再現しました。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom",
    "https://github.com/spring-projects/spring-boot/releases/tag/v2.7.18",
    "https://github.com/spring-projects/spring-boot/releases/tag/v3.5.16"
  ]
}
---
Spring Boot 3への更新後に `package javax.servlet.http does not exist` や `package javax.validation does not exist` が出たら、依存関係ツリーとソースのimportを確認します。この実習ではBoot 2.7で2件のHTTPテストが通り、親POMのバージョンを変更するとコンパイルで止まります。3件のimportを `jakarta` に切り替えた後、同じテストで正常なリクエストのHTTP 200と空の名前に対する400を確認します。

Java 17の準備からデプロイの確認までの全体像は [Spring Boot 3の移行手順](/ja/posts/2023-09-08-springboot3-migration/) にまとめています。Spring Batchを使うアプリでは、メタデータのスキーマとジョブの再実行も別に確認が必要です。手順は [Spring Batch 5の移行ガイド](/ja/posts/2023-10-27-springbatch5-migration/) で説明しています。[Spring公式の移行ガイド](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-3.0-Migration-Guide#jakarta-ee) では、Boot 3.0がServlet 6.0を含むJakarta EE 10 APIに移行し、推移的依存関係も含めて旧Java EE APIを置き換え、importを更新するよう案内しています。実習ではBoot 2.7.18と3.5.16を使います。

![Boot 2.7ではテスト2件が成功。親POMをBoot 3に変えるとコンパイルで停止。Jakartaへの切り替え後に正常な名前で200、空の名前で400を確認。](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-ja.svg)

## Boot 2.7でテストが通る状態を作る

Java 17とMavenを用意し、空のディレクトリに以下の3ファイルを作成します。実習の環境はarm64 macOS、Java 17.0.8.1、Maven 3.9.11です。初回はMavenが依存ライブラリとプラグインをダウンロードする場合があります。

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

プロジェクトのルートで次のコマンドを実行します。最初のテストは `{"name":"Ada"}` に対してHTTP 200と `POST Ada` を、次のテストは `{"name":""}` に対してHTTP 400を確認します。Boot 2.7.18では2件とも通りました。

```bash
mvn -B -Dstyle.color=never clean test
```

## 親POMのバージョンだけ変えてエラーを再現する

`pom.xml` の `<parent>` にある `2.7.18` を `3.5.16` に変更し、同じコマンドを実行します。実行は `compile` で止まりました。Mavenは `javax.servlet.http`、`javax.validation`、`javax.validation.constraints` に対して `package … does not exist` を出力しました。テストは実行されませんでした。

## Jakartaに切り替えてHTTPの動作を確認する

`JakartaLab.java` の `javax` を使う3件のimportを以下に置き換えます。POMのWebとValidationのstarterはそのまま使います。

```java
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
```

`mvn -B -Dstyle.color=never clean test` を実行します。実際の出力は `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0` と `BUILD SUCCESS` でした。400のアサーションで、コンパイル復旧後もSpring MVCが空の名前を拒否することを確かめられます。MockMvcでMVCのリクエスト処理を検証するため、サーバーソケットを開いたりデプロイ環境を使ったりする必要はありません。

![Boot 3でのMaven出力。修正前はjavaxの3パッケージが見つからずビルド失敗、修正後はテスト2件が成功。](/assets/img/architecture/2026-12-19-spring-boot-3-jakarta-migration-lab-maven-output.png)

Boot 3で失敗した実行と成功した実行から、Mavenの出力を抜粋してキャプチャしました。エラーの絶対パスはファイル名に短縮しています。

## 依存関係ツリーで推移的依存関係を確認する

プロジェクトのルートで次のコマンドを実行すると、関係するアーティファクトに絞ったツリーを確認できます。

```bash
mvn -B -Dstyle.color=never dependency:tree \
  '-Dincludes=org.apache.tomcat.embed:tomcat-embed-core,jakarta.validation:jakarta.validation-api,org.hibernate.validator:hibernate-validator,javax.servlet:javax.servlet-api,javax.validation:validation-api'
```

実際のツリーでは、Web starterがTomcat 10.1.55を、Validation starterがHibernate Validator 8.0.3.Finalと `jakarta.validation-api` 3.0.2を引き込みました。これらのバージョンは [Spring Boot 3.5.16のBOM](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/3.5.16/spring-boot-dependencies-3.5.16.pom) と一致します。指定した旧APIの2座標は表示されませんでした。実際のプロジェクトで `javax.servlet:javax.servlet-api` や `javax.validation:validation-api` が出たら、依存元のライブラリを特定し、Jakarta対応版に更新してテストを実行します。`javax.sql` などJava SEに残る名前はそのまま使います。

続けてBoot 4.2まで上げる予定なら、テストの動きが変わる2点も先に確認してください。[`-DskipTests` を付けても統合テストが動く問題](/ja/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)と、[`@Nested` テストでアプリがもう一度起動する問題](/ja/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)です。
