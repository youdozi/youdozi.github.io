---
{
  "language": "ja",
  "translationKey": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "routeSlug": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "title": "Spring Boot 4.2 に上げたら -DskipTests でも統合テストが動く",
  "description": "Spring Boot 4.2 の Failsafe 3.6.1 では、-DskipTests を付けても統合テストはスキップされません。4.1.4 と 4.2.1 をオプションごとに比較し、以前の動作を維持する POM の設定と CI 用の確認スクリプトを紹介します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "maven",
    "failsafe",
    "integration-test",
    "ci"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T08:21:31+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1、Java 21.0.1、Maven 3.10.0 で Spring Boot 4.1.4 と 4.2.1、Failsafe 3.5.6・3.6.0・3.6.1・3.7.0 を実行しました。スクリプトは Maven 3.8.8 と 3.9.5 でも確認しました。deploy、Windows と Linux、レポートのパスを変えたプロジェクト、並列ビルドは試していません。",
  "reviewSources": [
    "https://github.com/apache/maven-surefire/pull/3371",
    "https://maven.apache.org/surefire/maven-surefire-plugin/whats-new-3-6-x.html",
    "https://maven.apache.org/surefire/maven-failsafe-plugin/examples/skipping-tests.html",
    "https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes",
    "https://github.com/apache/maven-surefire/issues/3465",
    "https://github.com/apache/maven-surefire/pull/3466",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.1/spring-boot-dependencies-4.2.1.pom"
  ]
}
---

Spring Boot を 4.1 から 4.2 に上げると、`mvn verify -DskipTests` で統合テストが実行されるようになることがあります。Boot が管理する Maven Failsafe プラグインが 3.5.6 から 3.6.1 に変わり、**Failsafe 3.6.0 以降の `-DskipTests` は単体テストしかスキップしないためです。** バグではなく、[意図された変更](https://github.com/apache/maven-surefire/pull/3371)です。

- 両方をスキップするには **`-DskipTests -DskipITs`** を一緒に指定します。4.1.4 と 4.2.1 で結果が同じだったので、アップグレード前に変えておけます。
- コマンドを変えにくい場合は、POM の `<properties>` に 2 行を加えれば以前の動作を維持できます。

影響を受けるのは、次の条件をすべて満たす Maven プロジェクトだけです。Gradle プロジェクトには関係ありません。

- POM で `maven-failsafe-plugin` を宣言している。
- バージョンを自分で指定せず、`spring-boot-starter-parent` が決めたものを使っている。自分で 3.6.0 以降に上げた場合も同じです。
- `verify`、`install`、`deploy` のように、統合テストのフェーズを通るコマンドを使っている。`mvn package` はその手前で終わります。

実行結果は、2026 年 12 月 24 日に macOS 27.2.1、Java 21.0.1、Maven 3.10.0 で得たものです。2 つのスクリプトは Maven 3.8.8 と 3.9.5 でも確認しました。

## どこで動作が分かれるのか

Surefire と Failsafe は、同じリポジトリで開発されている 2 つのプラグインです。Surefire は `test` フェーズで `*Test` などの単体テストを、Failsafe はパッケージング後の `integration-test` フェーズで `*IT` などの統合テストを実行します。

![mvn verify -DskipTests の実行の流れ。test フェーズでは Surefire が単体テストをスキップし、package フェーズで jar を作る。mvn package はここで終わる。integration-test フェーズでは Failsafe のバージョンで分かれる。3.6.0 未満なら統合テストをスキップする。3.6.0 以降なら skipITs が true かを調べ、はいならスキップし、いいえなら統合テストを実行する。](/assets/img/architecture/2026-12-24-spring-boot-4-2-failsafe-skiptests-ja.svg)

[3.6 の変更点](https://maven.apache.org/surefire/maven-surefire-plugin/whats-new-3-6-x.html)と [Failsafe のドキュメント](https://maven.apache.org/surefire/maven-failsafe-plugin/examples/skipping-tests.html)には、この変更が書かれています。一方、[Spring Boot 4.2 のリリースノート](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes)にあるのは Failsafe 3.6.1 に上げたという項目だけで、`-DskipTests` に関する記述は見つかりませんでした（12 月 24 日に確認）。

## 検証の準備

Java 17 以降、Maven、Bash、Perl が必要です。

```sh
mkdir failsafe-lab && cd failsafe-lab
mkdir -p src/main/java/com/example src/test/java/com/example/it
```

`pom.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.2.1</version>
    <relativePath/>
  </parent>
  <groupId>com.example</groupId>
  <artifactId>failsafe-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <java.version>17</java.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
      </plugin>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-failsafe-plugin</artifactId>
        <executions>
          <execution>
            <goals>
              <goal>integration-test</goal>
              <goal>verify</goal>
            </goals>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/com/example/App.java`

```java
package com.example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication.run(App.class, args);
    }
}
```

どちらのテストも、実行されると `target` に痕跡ファイルを残します。

`src/test/java/com/example/AppTest.java`

```java
package com.example;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class AppTest {
    @Test
    void leavesATrace() throws Exception {
        Files.writeString(Path.of("target", "unit-ran.txt"), "yes");
    }
}
```

`src/test/java/com/example/it/AppIT.java`

```java
package com.example.it;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class AppIT {
    @Test
    void leavesATrace() throws Exception {
        Files.writeString(Path.of("target", "it-ran.txt"), "yes");
    }
}
```

`run.sh` は親 POM のバージョンを切り替えて `clean` からビルドし、痕跡ファイルと XML レポートの数で、テストが実行されたかどうかを判定します。

```bash
#!/usr/bin/env bash
# Usage: ./run.sh <Spring Boot version> <Maven arguments...>
set -euo pipefail
boot=$1
shift
perl -0pi -e "s|(spring-boot-starter-parent</artifactId>\s*<version>)[^<]+|\${1}$boot|" pom.xml

status=0
mvn -B clean "$@" >build.log 2>&1 || status=$?

ran() { if [ -f "target/$1" ]; then echo yes; else echo no; fi; }
reports() { find "target/$1" -name 'TEST-*.xml' 2>/dev/null | wc -l | tr -d ' '; }
failsafe=$(sed -nE 's/.*--- (maven-failsafe-plugin|failsafe):([^:]+):integration-test.*/\2/p' build.log)
echo "boot=$boot failsafe=${failsafe:-none} exit=$status unit=$(ran unit-ran.txt)/$(reports surefire-reports) it=$(ran it-ran.txt)/$(reports failsafe-reports) : $*"
```

## 4.1.4 と 4.2.1 の比較

```sh
chmod +x run.sh
for boot in 4.1.4 4.2.1; do
  ./run.sh $boot verify
  ./run.sh $boot verify -DskipTests
  ./run.sh $boot verify -DskipITs
  ./run.sh $boot verify -DskipTests -DskipITs
  ./run.sh $boot verify -Dmaven.test.skip=true
done
```

```text
boot=4.1.4 failsafe=3.5.6 exit=0 unit=yes/1 it=yes/1 : verify
boot=4.1.4 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -DskipTests
boot=4.1.4 failsafe=3.5.6 exit=0 unit=yes/1 it=no/0 : verify -DskipITs
boot=4.1.4 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -DskipTests -DskipITs
boot=4.1.4 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -Dmaven.test.skip=true
boot=4.2.1 failsafe=3.6.1 exit=0 unit=yes/1 it=yes/1 : verify
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=yes/1 : verify -DskipTests
boot=4.2.1 failsafe=3.6.1 exit=0 unit=yes/1 it=no/0 : verify -DskipITs
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=no/0 : verify -DskipTests -DskipITs
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=no/0 : verify -Dmaven.test.skip=true
```

`yes/1` は痕跡ファイルがありレポートが 1 件、`no/0` はどちらもないという意味です。`failsafe` は、ログから読み取った実際のプラグインのバージョンです。

| オプション | 4.1.4 単体 | 4.1.4 統合 | 4.2.1 単体 | 4.2.1 統合 |
| --- | --- | --- | --- | --- |
| なし | 実行 | 実行 | 実行 | 実行 |
| `-DskipTests` | スキップ | スキップ | スキップ | **実行** |
| `-DskipITs` | 実行 | スキップ | 実行 | スキップ |
| `-DskipTests -DskipITs` | スキップ | スキップ | スキップ | スキップ |
| `-Dmaven.test.skip=true` | スキップ | スキップ | スキップ | スキップ |

変わったのは `-DskipTests` の行だけです。終了コードはすべて 0 だったので、統合テストが通る環境では、ビルドが長くなったこと以外に気づく手がかりがほとんどありません。デプロイのジョブにテスト用の DB や外部サービスがなければ、この段階で失敗する可能性があります。

## 原因は Failsafe のバージョン

Boot は 4.2.1 のまま、Failsafe のバージョンだけを変えます。`mvn package` も合わせて確認します。

```sh
for v in 3.5.6 3.6.0 3.6.1 3.7.0; do
  ./run.sh 4.2.1 verify -DskipTests -Dmaven-failsafe-plugin.version=$v
done
./run.sh 4.2.1 package
```

```text
boot=4.2.1 failsafe=3.5.6 exit=0 unit=no/0 it=no/0 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.5.6
boot=4.2.1 failsafe=3.6.0 exit=0 unit=no/0 it=yes/1 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.6.0
boot=4.2.1 failsafe=3.6.1 exit=0 unit=no/0 it=yes/1 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.6.1
boot=4.2.1 failsafe=3.7.0 exit=0 unit=no/0 it=yes/1 : verify -DskipTests -Dmaven-failsafe-plugin.version=3.7.0
boot=4.2.1 failsafe=none exit=0 unit=yes/1 it=no/0 : package
```

同じ Boot 4.2.1 でも、3.5.6 ではスキップされ、3.6.0 から 3.7.0 では実行されました。`package` では Failsafe 自体が呼び出されていません。`install -DskipTests` では、`verify` と同じく統合テストが実行されました。

Failsafe を 3.5.6 に固定しても症状は消えますが、Boot が管理するバージョンから外れるため、次の方法を勧めます。

## 解決策 1：オプションを両方指定する

```sh
mvn verify -DskipTests -DskipITs
```

ビルドコマンドが数か所だけなら、この方法が最も明確です。オプションは別々の引数として渡してください。シェルで `"-DskipTests -DskipITs"` のように 1 つの引数にまとめて渡すと、どちらの Boot でも単体テストと統合テストがすべて実行されました。

`-Dmaven.test.skip=true` は同等の代替手段ではありません。テストのコンパイルまでスキップするからです。統合テストにコンパイルエラーを入れてみると、`-DskipTests -DskipITs` ではビルドが失敗し、`-Dmaven.test.skip=true` では成功しました。

## 解決策 2：POM で以前の動作を維持する

多くのリポジトリやスクリプトが `-DskipTests` に依存しているなら、それぞれの POM か共通の親 POM で 2 つのプロパティを結び付けます。`pom.xml` の `<properties>` を次のように変えます。

```xml
<properties>
  <java.version>17</java.version>
  <skipTests>false</skipTests>
  <skipITs>${skipTests}</skipITs>
</properties>
```

Failsafe のドキュメントの例は少し異なります。`skipTests` の既定値は `<properties>` に置き、`skipITs` はプラグインの設定に書きます。

```xml
<configuration>
  <skipITs>${skipTests}</skipITs>
</configuration>
```

それぞれの方法を適用して、4 つのコマンドを実行しました。

```sh
./run.sh 4.2.1 verify
./run.sh 4.2.1 verify -DskipTests
./run.sh 4.2.1 verify -DskipITs
./run.sh 4.2.1 verify -DskipTests -DskipITs=false
```

| オプション | プロパティで結び付け：単体 / 統合 | プラグインの設定（ドキュメントの例）：単体 / 統合 |
| --- | --- | --- |
| なし | 実行 / 実行 | 実行 / 実行 |
| `-DskipTests` | スキップ / スキップ | スキップ / スキップ |
| `-DskipITs` | 実行 / スキップ | 実行 / **実行** |
| `-DskipTests -DskipITs=false` | スキップ / 実行 | スキップ / **スキップ** |

プラグインの設定に値を直接書くと、コマンドラインの `-DskipITs` は無視されます。POM に明示した設定がユーザープロパティより優先されるためです。**そのため、プロパティで結び付ける方法を勧めます。** 普段は以前と同じように動き、必要なときは統合テストだけを無効にも有効にもできます。

## CI で意図と結果を照合する

オプションを目で確認する代わりに、ビルドが意図どおりに終わったかを調べます。`check-its.sh` はビルドコマンドをラップして実行し、次の場合に失敗します。

- `run`：実際に実行された統合テストが 0 件。レポートがない場合も失敗します。
- `skip`：統合テストのレポートが作られた、または Failsafe のすべての実行がスキップされたことをログで確認できない。Failsafe が実行されなかった場合も含みます。

```bash
#!/usr/bin/env bash
# Usage: ./check-its.sh run|skip <Maven command...>
# Exit codes: 0 = as expected, 1 = not as expected, 2 = wrong usage.
# If the build itself fails, its exit code is returned.
set -euo pipefail
expect=${1:-}
if [[ $# -lt 2 || ! $expect =~ ^(run|skip)$ ]]; then
  echo "Usage: $0 run|skip <Maven command...>" >&2
  exit 2
fi
shift

# 1. Reports from an earlier build must not count as evidence.
find . -type d -path '*/target/failsafe-reports' -prune -exec rm -rf {} +
log=$(mktemp)
trap 'rm -f "$log"' EXIT

# 2. Run the build. pipefail keeps Maven's exit code.
"$@" 2>&1 | tee "$log"

# 3. Count the tests that really ran, and the Failsafe goals that said they skipped.
executed=0 summaries=0
while IFS= read -r file; do
  completed=$(sed -nE 's|.*<completed>([0-9]+)</completed>.*|\1|p' "$file")
  skipped=$(sed -nE 's|.*<skipped>([0-9]+)</skipped>.*|\1|p' "$file")
  executed=$((executed + completed - skipped))
  summaries=$((summaries + 1))
done < <(find . -path '*/target/failsafe-reports/failsafe-summary.xml')
read -r goals skips < <(awk '
  / --- / { failsafe = / (maven-failsafe-plugin|failsafe):[^ ]+:integration-test /; goals += failsafe }
  failsafe && /Tests are skipped\.$/ { skips++ }
  END { print goals + 0, skips + 0 }' "$log")
echo "expect=$expect executed=$executed summaries=$summaries failsafe-goals=$goals skipped-goals=$skips"

# 4. A missing report is never enough to pass.
if [[ $expect == run ]]; then
  if ((executed > 0)); then echo "OK: integration tests ran"; exit 0; fi
  echo "FAIL: expected integration tests, but none ran" >&2
  exit 1
fi
if ((executed > 0 || summaries > 0)); then echo "FAIL: expected a skip, but Failsafe wrote a report" >&2; exit 1; fi
if ((goals == 0 || goals != skips)); then echo "FAIL: no proof that Failsafe skipped its tests" >&2; exit 1; fi
echo "OK: integration tests were skipped"
```

`pom.xml` を最初の状態に戻し、正常な 2 通りと失敗する 3 通りを実行します。

```sh
chmod +x check-its.sh
check() { ./check-its.sh "$@" 2>&1 | tail -n 2; }
check run  mvn -B clean verify
check skip mvn -B clean verify -DskipTests -DskipITs
check skip mvn -B clean verify -DskipTests
check run  mvn -B clean verify -DskipITs
check skip mvn -B clean package -DskipTests
```

```text
expect=run executed=1 summaries=1 failsafe-goals=1 skipped-goals=0
OK: integration tests ran
expect=skip executed=0 summaries=0 failsafe-goals=1 skipped-goals=1
OK: integration tests were skipped
expect=skip executed=1 summaries=1 failsafe-goals=1 skipped-goals=0
FAIL: expected a skip, but Failsafe wrote a report
expect=run executed=0 summaries=0 failsafe-goals=1 skipped-goals=1
FAIL: expected integration tests, but none ran
expect=skip executed=0 summaries=0 failsafe-goals=0 skipped-goals=0
FAIL: no proof that Failsafe skipped its tests
```

3 番目がこの記事で扱っている状況です。5 番目のように Failsafe まで進まなかったビルドも通しません。このほか、`run` では統合テストがすべて `@Disabled` の場合と以前のビルドのレポートだけが残っている場合、`skip` では 2 つのモジュールの片方だけがスキップした場合にも失敗しました。

デプロイのジョブでは、ビルドコマンドの前に付けます。例：`./check-its.sh skip ./mvnw -B clean verify -DskipTests -DskipITs`

限界もあります。

- 判定はビルドが終わった後なので、統合テストの実行そのものは止められません。`deploy` ではなく `verify` に付ければ、デプロイの前に止まります。`mvn deploy` は統合テストのフェーズをもう一度通るので、続けて実行するときも同じスキップ用オプションを指定してください。
- `run` は全体の合計しか見ません。1 つのモジュールだけが 0 件でも検出できません。
- ログの文言を読むため、`skip` で `-q` を付けたり色付き出力を強制したりすると、正常なビルドも失敗します。
- レポートのパスを変えたプロジェクトと、`-T` による並列ビルドは試していません。

### 逆に 0 件しか実行されない場合

Failsafe 3.6.0 には、特定の include パターンでテストを 1 件も実行せずに成功する[バグ](https://github.com/apache/maven-surefire/issues/3465)がありました。Failsafe に次の設定を加え、3.6.0 で実行すると再現します。

```xml
<configuration>
  <includes>
    <include>com/example/it/**/*IT.java</include>
  </includes>
</configuration>
```

```sh
./run.sh 4.2.1 verify -Dmaven-failsafe-plugin.version=3.6.0
```

3.5.6 と 3.6.1 では 1 件が実行されましたが、3.6.0 では 0 件のままビルドが成功しました。`check-its.sh run` は、このビルドを失敗と判定しました。Boot 4.2.0 と 4.2.1 は修正済みの 3.6.1 を使うので、確認が必要なのは 3.6.0 を自分で指定した場合だけです。

Maven の `-DfailIfNoTests=true` でも、このビルドは失敗しました。ただし、`-DskipITs` が誤って残っているビルドはそのまま通りました。

## まとめ

- 4.2 に上げる前に、CI とデプロイのスクリプトから `skipTests` を探します。
- 統合テストもスキップするつもりだった箇所には `-DskipITs` を追加します。
- 直す箇所が多ければ、`<properties>` で `skipITs` を `${skipTests}` に結び付けます。

`@SpringBootTest(classes = ...)` と `@Nested` を併用している場合は、同じアップグレードで[アプリがもう一度起動する問題](/ja/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)も確認してください。

検証が終わったらフォルダーを削除します。

```sh
cd .. && rm -rf failsafe-lab
```
