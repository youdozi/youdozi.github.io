---
{
  "title": "Gradle の dependencyInsight で Lombok のバージョンを調べる",
  "description": "Lombok の選択バージョンと runtimeClasspath に表示されない理由を確認し、annotationProcessor の削除と復元で getter のエラーを再現・修正します。",
  "language": "ja",
  "translationKey": "2026-12-19-gradle-lombok-dependency-insight",
  "routeSlug": "2026-12-19-gradle-lombok-dependency-insight",
  "kind": "post",
  "publishedAt": "2026-12-19T21:15:04+09:00",
  "categories": [
    "gradle"
  ],
  "tags": [
    "gradle",
    "lombok",
    "java"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Gradle、Lombok、IntelliJ の公式ドキュメントを照合し、Gradle 9.9.4 と JDK 21.0.1 で構成別の解決結果、コンパイル失敗、復旧を確認しました。",
  "reviewSources": [
    "https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection",
    "https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management",
    "https://projectlombok.org/setup/gradle",
    "https://projectlombok.org/features/GetterSetter",
    "https://www.jetbrains.com/help/idea/annotation-processors-support.html",
    "https://projectlombok.org/setup/intellij"
  ]
}
---
`runtimeClasspath` で Lombok が見つからない場合は、同じモジュールの `compileClasspath` と `annotationProcessor` を調べます。Gradle は指定した構成で選択したバージョンを表示します。この実習では Lombok を `compileOnly` と `annotationProcessor` にだけ宣言するため、実行時クラスパスに Lombok がなくても `getName()` が生成されます。[Gradle の dependencyInsight ドキュメント](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection) · [Lombok の Gradle 設定](https://projectlombok.org/setup/gradle)

[Spring Boot と IntelliJ で Lombok を設定する入門記事](/ja/posts/2023-09-15-springboot-intellij-lombok/)では、アプリケーションとテストの設定を扱います。ここでは Gradle の Java プロジェクトで選択されたバージョンを調べ、宣言を一行削除して getter が生成されなくなる条件を確かめます。

## 最小構成の Java プロジェクトを作る

実測環境は macOS（arm64）、JDK 21.0.1、Gradle Wrapper 9.9.4、Lombok 1.18.48 です。`JAVA_HOME` を JDK 21 に設定し、その `bin` ディレクトリを `PATH` に追加します。Wrapper の生成用に Gradle 9.9.4 を用意します。Maven Central と Gradle の配布サーバーに接続できるシェルで空のディレクトリを作り、以下の三つのファイルを追加します。

`settings.gradle`

```groovy
rootProject.name = 'lombok-insight-lab'
```

`build.gradle`

```groovy
plugins {
    id 'java'
}

repositories {
    mavenCentral()
}

dependencies {
    compileOnly 'org.projectlombok:lombok:1.18.48'
    annotationProcessor 'org.projectlombok:lombok:1.18.48'
}
```

`src/main/java/Item.java`

```java
import lombok.Getter;

public class Item {
    @Getter
    private final String name = "notebook";

    public static void main(String[] args) {
        System.out.println(new Item().getName());
    }
}
```

`compileOnly` によってソースから `@Getter` 型を参照できます。`annotationProcessor` はコンパイル時に Lombok のプロセッサーを読み込むために使われます。`@Getter` を付けた `name` フィールドのデフォルトの getter は `getName()` です。[Gradle Java プラグインの依存関係構成](https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management) · [Lombok @Getter ドキュメント](https://projectlombok.org/features/GetterSetter)

## 構成ごとに選択された Lombok バージョンを調べる

```bash
gradle wrapper --gradle-version 9.9.4
for cfg in runtimeClasspath compileClasspath annotationProcessor; do
  ./gradlew --console=plain dependencyInsight \
    --dependency org.projectlombok:lombok --configuration "$cfg"
done
```

| 調べた構成 | 実測結果 |
| --- | --- |
| `runtimeClasspath` | 一致する依存関係なし |
| `compileClasspath` | `org.projectlombok:lombok:1.18.48` |
| `annotationProcessor` | `org.projectlombok:lombok:1.18.48` |

Gradle は二つの構成それぞれでバージョンを解決しました。BOM や制約、プラグインでバージョンを管理しているプロジェクトでは、レポートの先頭行で選択されたバージョンを確認します。`要求バージョン -> 選択バージョン` と表示されたら、矢印の右側の値と、その下の選択理由を読みます。マルチモジュール構成では、`./gradlew :app:dependencyInsight --dependency org.projectlombok:lombok --configuration annotationProcessor` のように、失敗したモジュールにタスクを絞ります。[Gradle のバージョン選択理由](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:understanding_the_selection_reasons)

![runtimeClasspath には Lombok がなく、compileClasspath と annotationProcessor は 1.18.48 を選ぶ。プロセッサーを外すと getName() でコンパイルが失敗し、戻すと notebook が出力される。](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-ja.svg)

図は最初の三つの照会結果と、プロセッサーを削除した場合と元に戻した場合のコンパイル結果を示しています。

## プロセッサーを外して getter のエラーを再現する

まず二つの宣言を残した状態でコンパイルし、生成されたクラスだけで実行します。

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
```

実測ではコンパイルに成功し、`notebook` が出力されました。次に `build.gradle` から `annotationProcessor` の行だけを削除し、以下を実行します。`clean` で前回生成されたクラスファイルを削除します。

```bash
./gradlew --console=plain dependencyInsight \
  --dependency org.projectlombok:lombok --configuration annotationProcessor
./gradlew --console=plain clean compileJava
```

実測ではプロセッサーの構成に一致する依存関係がありませんでした。コンパイラーは `compileOnly` 経由で `@Getter` 型を引き続き参照できましたが、`getName()` の呼び出しで次のエラーを出しました。

```text
error: cannot find symbol
  symbol:   method getName()
  location: class Item
```

削除した `annotationProcessor` の行を戻し、再度確認します。

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
javap -classpath build/classes/java/main Item
```

実測ではコンパイルに成功し、`notebook` が出力されました。`javap` の出力には `public java.lang.String getName();` が含まれていました。実行時にコマンドへ渡したクラスパスは、コンパイル済みクラスのディレクトリだけです。

![実際の端末出力。runtimeClasspath には Lombok が見つからず、ほかの二つの構成は 1.18.48 を選んだ。getName() のコンパイルエラーを解消すると notebook が出力された。](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-terminal.png)

端末のキャプチャには、三つの依存関係の照会、プロセッサー削除後のコンパイル失敗、復旧後の実行結果から抜き出した行を順に表示しています。

## IntelliJ のエディターだけで getter が赤く表示される場合

同じモジュールと JDK で、まず Wrapper の `clean compileJava` を実行します。Wrapper のビルドも失敗する場合は、`annotationProcessor` が選んだバージョンとプロジェクトの JDK を確認します。テストソースだけが失敗する場合は、`testCompileOnly`、`testAnnotationProcessor`、`compileTestJava` を確認します。[Lombok のソースセット別設定](https://projectlombok.org/setup/gradle)

Wrapper では成功し、エディターにだけエラーが残る場合は、Gradle プロジェクトを再読み込みし、IntelliJ の Gradle JVM と Lombok サポートを確認します。IntelliJ 自体のビルドも失敗する場合は、そのモジュールのアノテーション処理プロファイルを確認します。IDE の確認手順は公式ドキュメントに基づき、上記の実測には Wrapper と JDK のコマンドを使いました。[IntelliJ のアノテーション処理設定](https://www.jetbrains.com/help/idea/annotation-processors-support.html) · [Lombok の IntelliJ 対応](https://projectlombok.org/setup/intellij)
