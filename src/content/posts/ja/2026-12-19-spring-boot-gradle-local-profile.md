---
{
  "title": "Spring BootのGradle bootRunでlocalプロファイルが有効にならないとき",
  "description": "Gradle bootRunでlocalプロファイルが有効にならない状況を再現し、--args、環境変数、JVMシステムプロパティの優先順位をHTTP応答で確認します。",
  "language": "ja",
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
  "reviewScope": "Spring Boot、Gradle、IntelliJの公式ドキュメントを参照し、macOS上でJDK 21.0.1、Spring Boot 4.2.1、Gradle Wrapper 9.9.4を使用して6回のループバックHTTP応答を確認しました。",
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
`./gradlew bootRun -Dspring.profiles.active=local` で `local` が有効にならない場合は、`./gradlew bootRun --args='--spring.profiles.active=local'` で実行してください。`-D` はGradleのJVMにシステムプロパティを設定します。`bootRun` は別のJVMでアプリを起動し、`--args` の内容はアプリの起動引数として渡されます。[Spring BootのbootRunドキュメント](https://docs.spring.io/spring-boot/gradle-plugin/running.html) · [Gradleのビルド環境ドキュメント](https://docs.gradle.org/9.9.4/userguide/build_environment.html)

## プロファイルと設定値を確認する準備

検証環境はmacOS（arm64）、JDK 21.0.1、Spring Boot 4.2.1、Gradle Wrapper 9.9.4です。`JAVA_HOME` でJDK 21を指定し、`curl` と `unzip` を用意します。ポート18080を空け、プロファイルやポートを上書きする環境変数やJVMオプションが設定されていないシェルで実行します。以下のコマンドでSpring Initializrから一時プロジェクトを取得し、Wrapperのバージョンを表示します。[Spring Boot 4.2.1のリリース](https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1) · [Initializrでプロジェクトを作る手順（英語）](/en/posts/2023-09-07-springboot-initializer/)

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

`src/main/java/com/example/profiles/ProfilesApplication.java` を以下のコードに置き換えます。診断用のリクエスト1回で、有効なプロファイルと設定値を確認できます。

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

`src/main/resources/application.properties` を以下の内容に置き換えます。サーバーはループバックにのみバインドします。

```properties
server.address=127.0.0.1
server.port=18080
demo.label=base
```

同じディレクトリに `application-local.properties` を作成します。`local` が有効になると、このファイルで `demo.label` の基本値を上書きします。`spring.profiles.active` をファイルで指定する場合は、共通の設定ファイルに記述してください。プロファイル専用ファイルでは、このプロパティでプロファイルを有効にできません。[Spring Bootのプロファイルドキュメント](https://docs.spring.io/spring-boot/reference/features/profiles.html)

```properties
demo.label=local
```

![GradleからSpringへ設定が渡る流れ。Wrapperに直接渡した-DはGradleのJVMに留まる。Springはアプリ引数、アプリJVMのシステムプロパティ、環境変数を読み、localが選ばれると専用ファイルの値を応答に使う。](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-ja.svg)

図は、この実習で使う3つの入力の優先順位と、`local` の選択によって応答が変わる流れを示しています。[Spring Bootの外部設定の優先順位](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

## Wrapperで4通りの起動方法を比較する

1つ目のターミナルで、以下のコマンドを1つずつ実行します。アプリが起動したら2つ目のターミナルから確認用のリクエストを送ります。1つ目のターミナルでCtrl+Cを押してアプリを停止してから、次のコマンドを実行します。

```bash
./gradlew bootRun
./gradlew bootRun -Dspring.profiles.active=local
./gradlew bootRun --args='--spring.profiles.active=local'
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun
```

```bash
curl -fsSi http://127.0.0.1:18080/profile-check
```

実測では4回ともHTTP 200でした。応答本文は次のとおりです。

| 起動方法 | 有効なプロファイル | 設定値 |
| --- | --- | --- |
| `bootRun` のみ | `active=(none)` | `label=base` |
| Gradleに `-Dspring.profiles.active=local` | `active=(none)` | `label=base` |
| `--args` 経由でアプリに `--spring.profiles.active=local` | `active=local` | `label=local` |
| `SPRING_PROFILES_ACTIVE=local` | `active=local` | `label=local` |

`getActiveProfiles()` が空の配列を返すと、このエンドポイントは `(none)` を表示します。この状態ではSpringがデフォルトプロファイルを使用します。`JavaExec` が起動するプロセスは、既定で環境変数を引き継ぎます。[Spring Bootのプロファイルドキュメント](https://docs.spring.io/spring-boot/reference/features/profiles.html) · [Gradle JavaExec API](https://docs.gradle.org/9.9.4/javadoc/org/gradle/api/tasks/JavaExec.html)

## アプリJVMにシステムプロパティを渡し、競合を再現する

アプリのJVMにシステムプロパティを渡すには、`build.gradle` の末尾に次のブロックを追加します。`-PlocalProfile=…` を読み取り、値がある場合に `bootRun` が起動するJVMの `spring.profiles.active` に設定します。[Spring Bootのシステムプロパティを渡す例](https://docs.spring.io/spring-boot/gradle-plugin/running.html#running-your-application.passing-system-properties)

```groovy
tasks.named('bootRun') {
    def localProfile = providers.gradleProperty('localProfile').orNull
    if (localProfile != null) {
        systemProperty 'spring.profiles.active', localProfile
    }
}
```

以下のコマンドを順に実行し、それぞれ同じHTTPリクエストを送ります。1回目はアプリJVMの `local` が環境変数の `qa` に優先します。2回目はアプリ引数の `local` がJVMの `staging` と環境変数の `qa` に優先します。この実習の入力は **アプリ引数 > アプリJVMのシステムプロパティ > 環境変数** の順に優先されます。[Spring Bootの外部設定の優先順位](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

```bash
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=local
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=staging \
  --args='--spring.profiles.active=local'
```

![実測したHTTP応答。Wrapperに直接-Dを渡した場合はactive=(none)とlabel=base。設定が競合した2つの実行ではどちらもactive=localとlabel=local。](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-terminal.png)

画像には実際の応答のステータス行と本文を載せています。手元で試すときは、**HTTP 200と次の2行**がそろえば、`local` の有効化と専用ファイルの適用を確認できます。HTTP 200でも `label=base` の場合は、設定を渡した先と、どの入力が優先されたかを確認してください。最後の確認が済んだらCtrl+Cでアプリを停止します。

```text
active=local
label=local
```

## IntelliJで実行したときだけ結果が異なる場合

最初に実行構成の種類を確認します。**Gradle** 構成では `bootRun` タスクに `--args='--spring.profiles.active=local'` を渡します。メインクラスを直接起動する **Application** 構成では、**Program arguments** の `--spring.profiles.active=local`、**VM options** の `-Dspring.profiles.active=local`、**Environment variables** の `SPRING_PROFILES_ACTIVE=local` のいずれかを設定します。同じHTTPリクエストで結果を比較してください。IntelliJの設定項目は公式ドキュメントで確認しました。[IntelliJのGradle実行構成](https://www.jetbrains.com/help/idea/run-debug-gradle.html) · [IntelliJの実行構成ドキュメント](https://www.jetbrains.com/help/idea/program-arguments-and-environment-variables.html) · [IntelliJでSpring Bootプロジェクトを開いて実行する手順（英語）](/en/posts/2023-09-10-springboot-intellij-import/)
