---
{
  "title": "JDK 21 から 25 へ移行する際の String Templates と STR のコンパイルエラー対策",
  "description": "同じ STR ソースを JDK 21 と 25 でコンパイルし、プレビューオプションの影響を確認します。文字列連結へ置き換えて出力を比較します。",
  "language": "ja",
  "translationKey": "2026-12-19-jdk21-jdk25-string-templates-migration",
  "routeSlug": "2026-12-19-jdk21-jdk25-string-templates-migration",
  "kind": "post",
  "publishedAt": "2026-12-19T23:57:32+09:00",
  "categories": [
    "jdk"
  ],
  "tags": [
    "jdk21",
    "jdk25",
    "string templates",
    "java migration"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS arm64 上の Azul Zulu 21.0.1 と Eclipse Temurin 25.0.1 で、同一ソースのコンパイル、実行オプション、置き換え前後の出力を検証しました。",
  "reviewSources": [
    "https://openjdk.org/jeps/430",
    "https://openjdk.org/jeps/459",
    "https://openjdk.org/jeps/465",
    "https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html",
    "https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html",
    "https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html",
    "https://openjdk.org/jeps/12",
    "https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html"
  ]
}
---
JDK 21 で動いた `STR."..."` が JDK 25 で `illegal escape character` になる場合、通常の文字列を組み立てる箇所は `+` による連結へ移行できます。JDK 25 の `--enable-preview` で JDK 21 の String Templates を復元することはできません。[JDK 21 の String Templates ガイド](/ja/posts/2023-09-23-jdk-21-string-templates/)では、機能の削除と書式化 API を扱っています。この実習では、同じソースと JDK 21 で生成したクラスが JDK 25 でそれぞれどう失敗するかを確認します。

## JDK 21 と 25 で何が変わったか

| JDK | String Templates |
| --- | --- |
| 21 | 第1プレビュー。[JEP 430](https://openjdk.org/jeps/430) |
| 22 | 第2プレビュー。[JEP 459](https://openjdk.org/jeps/459) |
| 23 | 第3プレビューの提案を撤回し、リリースには含めませんでした。[JEP 465](https://openjdk.org/jeps/465) · [Oracle JDK 23 の変更点](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html) |
| 24–25 | 利用できません。[Oracle のリリース別言語仕様変更](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html) |

![同じ STR ソースを JDK 21 と 25 でコンパイルします。JDK 21 ではプレビューを有効にして実行し、JDK 25 ではコンパイルエラーを確認してから文字列連結に置き換えます。両方の JDK で新しい出力を元の出力と比較します。](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-ja.svg)

JDK 21 のプレビュー実行結果を基準にし、置き換えたコードを両方の JDK で新たにビルドします。

## 同じソースをコンパイルして実行する

macOS arm64 上で Azul Zulu 21.0.1 と Eclipse Temurin 25.0.1 を使って実測しました。新しい POSIX シェルで、`JDK21` と `JDK25` にそれぞれ `bin/javac` と `bin/java` がある JDK ディレクトリの絶対パスを設定します。すべてのコマンドブロックを同じシェルで順に実行してください。途中で失敗するコマンドを実行するため、`set -e` は無効にします。最初のブロックではソースとクラスファイルを分け、JVM オプションを注入できる環境変数を解除します。

```sh
export LC_ALL=en_US.UTF-8
unset JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS JDK_JAVAC_OPTIONS _JAVA_OPTIONS CLASSPATH
lab=$(mktemp -d /tmp/string-templates.XXXXXX) || exit 1
cd "$lab" || exit 1
mkdir -p preview standard out/preview21 out/no-preview21 out/preview25 \
  out/no-preview25 out/old-release25 out/standard21 out/standard25
```

次のソースを `preview/Report.java` に保存します。プロジェクト名の既定値は `Atlas` で、式は完了した2件と保留中の3件を加算します。

```java
public class Report {
    public static void main(String[] args) {
        String project = args.length == 0 ? "Atlas" : args[0];
        int completed = 2;
        int pending = 3;
        System.out.println(STR."\{project}: \{completed + pending} tasks");
    }
}
```

JDK 21 ではオプションを付けずにコンパイルすると、プレビューが無効だというエラーになります。プレビューを有効にしてビルドしたクラスも、実行時にオプションを省くと `UnsupportedClassVersionError` が発生します。両方の段階でオプションを付けると、`Atlas: 5 tasks` が出力されました。[Oracle JDK 21 プレビュー機能ガイド](https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html)

```sh
"$JDK21/bin/javac" -version
"$JDK21/bin/javac" --release 21 -d out/no-preview21 preview/Report.java
"$JDK21/bin/javac" --enable-preview --release 21 -d out/preview21 preview/Report.java
"$JDK21/bin/java" -cp out/preview21 Report
"$JDK21/bin/java" --enable-preview -cp out/preview21 Report
```

JDK 25 では、同じソースをコンパイルすると `--enable-preview` の有無にかかわらず `illegal escape character` が出ました。`--enable-preview --release 21` は、ソースを読む前にオプションの組み合わせ自体が拒否されます。JDK 21 で生成したプレビュークラスも、JDK 25 で `--enable-preview` を付けて実行すると `UnsupportedClassVersionError` が出ました。プレビューのコンパイルとクラスの実行は、該当するリリースに結び付いています。[OpenJDK のプレビュー規則](https://openjdk.org/jeps/12) · [JDK 25 javac マニュアル](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)

```sh
"$JDK25/bin/javac" -version
"$JDK25/bin/javac" --release 25 -d out/no-preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 25 -d out/preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 21 -d out/old-release25 preview/Report.java
"$JDK25/bin/java" --enable-preview -cp out/preview21 Report
```

![実習のターミナル出力。JDK 21 はプレビュー有効時に Atlas: 5 tasks を出力し、JDK 25 は同じソースのコンパイルを拒否します。文字列連結に置き換えた結果は2つの入力で一致します。](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-terminal.png)

実際のターミナル出力の抜粋です。後述する置き換えコードの出力比較も含みます。

## `STR` を文字列連結に置き換えて出力を比較する

以下を `standard/Report.java` に保存します。`(completed + pending)` の括弧で、先に合計を求めます。括弧を外すと、先行する文字列に `2` と `3` が順に連結され、`23` になります。

```java
public class Report {
    public static void main(String[] args) {
        String project = args.length == 0 ? "Atlas" : args[0];
        int completed = 2;
        int pending = 3;
        System.out.println(project + ": " + (completed + pending) + " tasks");
    }
}
```

両方の JDK で新たにコンパイルして実行します。入力ごとに、JDK 21 のプレビュー実行の標準出力と、各置き換えコードの実行の標準出力を `diff` で比較します。差分がある場合はループを終了します。

```sh
"$JDK21/bin/javac" --release 21 -d out/standard21 standard/Report.java || exit 1
"$JDK25/bin/javac" --release 25 -d out/standard25 standard/Report.java || exit 1

for project in "Atlas" "QA 100%"; do
  "$JDK21/bin/java" --enable-preview -cp out/preview21 Report "$project" > preview21.txt || exit 1
  "$JDK21/bin/java" -cp out/standard21 Report "$project" > standard21.txt || exit 1
  "$JDK25/bin/java" -cp out/standard25 Report "$project" > standard25.txt || exit 1
  diff -u preview21.txt standard21.txt || exit 1
  diff -u preview21.txt standard25.txt || exit 1
  cat standard25.txt
done
```

2つの入力で、各 `diff` は出力なしで終了ステータス 0 を返しました。次の2行は、各入力に対して JDK 25 の置き換えコードが実際に出力した結果です。

```text
Atlas: 5 tasks
QA 100%: 5 tasks
```

この実習で出力が一致した範囲は、文字列と整数の合計を連結する2つの入力の標準出力です。`FMT` の数値書式や、カスタムプロセッサーによる検証・エスケープは、個々のルールに沿って移行し、テストしてください。SQL にはバインドパラメーターを、JSON にはシリアライザーを使います。[JEP 430 のプロセッサー例](https://openjdk.org/jeps/430#User-defined-template-processors)
