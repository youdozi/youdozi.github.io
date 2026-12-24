---
{
  "language": "ja",
  "translationKey": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "routeSlug": "2026-12-24-spring-boot-4-2-nested-context-reuse",
  "title": "Spring Boot 4.2 に上げたら @Nested テストでアプリがもう一度起動する",
  "description": "Spring Boot 4.2 では、@SpringBootTest(classes = ...) 内の @Nested テストがコンテキストを再利用できません。4.1.4 と 4.2.1 を比較し、アノテーション 1 行での直し方と、コンテキスト数を検査するテストを紹介します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "spring-framework",
    "junit",
    "testing",
    "maven"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T11:36:01+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1、Java 21.0.1、Maven 3.10.0 で Spring Boot 4.1.4、4.2.0、4.2.1 と Spring Framework 7.0.12、7.1.0、7.1.1 を実行しました。Gradle、Windows と Linux、テストの並列実行は試していません。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/issues/52905",
    "https://github.com/spring-projects/spring-boot/issues/52919",
    "https://github.com/spring-projects/spring-framework/issues/31456",
    "https://github.com/spring-projects/spring-framework/issues/37189",
    "https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.1-Release-Notes",
    "https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.1/spring-boot-dependencies-4.2.1.pom"
  ]
}
---

Spring Boot 4.2 では、`@SpringBootTest(classes = ...)` を付けたテスト内の `@Nested` クラスが、外側のクラスのアプリケーションを再利用できず、もう 1 つ起動します。2026 年 12 月 24 日時点の最新正式版である 4.2.1 でも再現します。テストはたいてい成功するため、起動ログを数えるまで気づきにくい問題です。

**外側のクラスに空の `@ContextConfiguration` を 1 行追加すると、起動は 1 回に戻ります。** `classes` はそのままで構いません。試した構成では、読み込まれる Bean 定義の数も変わりませんでした。

```java
@SpringBootTest(classes = App.class)
@ContextConfiguration
class OrderTest {
```

次の条件をすべて満たす場合にだけ該当します。

- Spring Framework 7.1 を使っている。Boot 4.2 が標準で管理するバージョンです。
- `@SpringBootTest` に `classes` を指定している。
- その設定を `@Nested` クラスまたはサブクラスが引き継いでいる。
- テストクラスにも、その外側のクラスやスーパークラスにも `@ContextConfiguration` がない。

サブクラスだけで、継承の深さがすべて同じなら、キーも同じになり、余分な起動は起きません。

[Spring Boot の issue #52905](https://github.com/spring-projects/spring-boot/issues/52905) はまだオープンです。修正版が出たら、追加した行を消してよいかを、後述のコンテキスト数を検査するテストで確認できます。

## キャッシュキーが変わる理由

Spring のテストは、一度起動した `ApplicationContext` を [JVM 内のキャッシュ](https://docs.spring.io/spring-framework/reference/testing/testcontext-framework/ctx-management/caching.html)に入れ、設定が同じテストで共有します。設定クラスの一覧、プロパティ、プロファイルなどをまとめたものがキャッシュキーです。1 つでも違えば、新しく起動します。

![@Nested クラス Paid のキャッシュキーが決まる流れ。外側のクラスに @ContextConfiguration があれば、設定項目は 1 個になる。なければ Spring Framework のバージョンで分かれ、7.0 は 1 個、7.1 は Paid と OrderTest の分で 2 個を作る。Boot が項目ごとに App を追加するため、キーはそれぞれ [App] と [App, App] になる。[App] は OrderTest のキーと同じなのでコンテキストを再利用し、[App, App] は異なるので新しく起動する。](/assets/img/architecture/2026-12-24-spring-boot-4-2-nested-context-reuse-ja.svg)

Framework 7.1 は、テストクラスだけでなく、スーパークラスと外側のクラスごとに設定項目を作ります。[デフォルト設定が検出されないバグ](https://github.com/spring-projects/spring-framework/issues/31456)を修正した結果です。一方、Boot は `classes` に書かれたクラスをすべての項目に追加します。そのため、外側のクラスの一覧は `[App]`、1 段内側は `[App, App]` になります。

`SpringApplication` は重複したクラスを無視するので、アプリケーションの内容は同じで、キーだけが異なります。この説明は [Spring チームの分析](https://github.com/spring-projects/spring-boot/issues/52905#issuecomment-7459926339)に基づくもので、以下の実行結果とも一致します。

## 実験の準備

Java 17 以降、Maven、Bash、Perl が必要です。結果は macOS 27.2.1、Java 21.0.1、Maven 3.10.0 で得たものです。

```sh
mkdir nested-lab && cd nested-lab
mkdir -p src/main/java/com/example src/test/java/com/example src/test/resources/META-INF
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
  <artifactId>nested-lab</artifactId>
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
    <dependency>
      <groupId>org.junit.platform</groupId>
      <artifactId>junit-platform-launcher</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`src/main/java/com/example/App.java` は、起動が終わるたびに `APP-START` を出力します。

```java
package com.example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication.run(App.class, args);
    }

    @EventListener(ApplicationReadyEvent.class)
    void started() {
        System.out.println("APP-START");
    }
}
```

`src/test/java/com/example/OrderTest.java` には、並列に置いた `@Nested` クラスが 2 つと、2 段にネストしたクラスが 1 つあります。

```java
package com.example;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(classes = App.class)
class OrderTest {
    @Test
    void creates() {}

    @Nested
    class Paid {
        @Test
        void ships() {}

        @Nested
        class Refunded {
            @Test
            void restocks() {}
        }
    }

    @Nested
    class Cancelled {
        @Test
        void releasesStock() {}
    }
}
```

`src/test/java/com/example/ContextRecorder.java` は、コンテキストをオブジェクトの同一性で区別して番号を付け、各テストがどれを使ったかを出力します。

```java
package com.example;

import java.util.ArrayList;
import java.util.List;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.TestExecutionListener;

public class ContextRecorder implements TestExecutionListener {
    static final List<ApplicationContext> USED = new ArrayList<>();

    @Override
    public void beforeTestMethod(TestContext testContext) {
        ApplicationContext context = testContext.getApplicationContext();
        // Compare by identity: a second context is a different object.
        if (USED.stream().noneMatch(used -> used == context)) {
            USED.add(context);
        }
        int number = 1;
        while (USED.get(number - 1) != context) {
            number++;
        }
        System.out.println("USES " + testContext.getTestClass().getSimpleName() + " -> context #" + number);
    }
}
```

このリスナーをすべての Spring テストに登録します。

`src/test/resources/META-INF/spring.factories`

```properties
org.springframework.test.context.TestExecutionListener=com.example.ContextRecorder
```

`run.sh` は Boot のバージョンを切り替えてテストを実行し、アプリケーションの起動回数と、キャッシュ統計の `missCount` を出力します。

```bash
#!/usr/bin/env bash
# Usage: ./run.sh <Spring Boot version> <Maven arguments...>
set -euo pipefail
boot=$1
shift
perl -0pi -e "s|(spring-boot-starter-parent</artifactId>\s*<version>)[^<]+|\${1}$boot|" pom.xml

status=0
mvn -B clean test -Dlogging.level.org.springframework.test.context.cache=debug "$@" >build.log 2>&1 || status=$?

starts=$(grep -c '^APP-START' build.log || true)
misses=$(sed -nE 's/.*missCount = ([0-9]+).*/\1/p' build.log | tail -n 1)
echo "boot=$boot exit=$status starts=$starts misses=${misses:-none} : $*"
grep '^USES' build.log || true
```

## 4.1.4 と 4.2.1 の比較

```sh
chmod +x run.sh
./run.sh 4.1.4 -Dtest=OrderTest
./run.sh 4.2.1 -Dtest=OrderTest
```

```text
boot=4.1.4 exit=0 starts=1 misses=1 : -Dtest=OrderTest
USES OrderTest -> context #1
USES Paid -> context #1
USES Refunded -> context #1
USES Cancelled -> context #1
boot=4.2.1 exit=0 starts=3 misses=3 : -Dtest=OrderTest
USES OrderTest -> context #1
USES Paid -> context #2
USES Refunded -> context #3
USES Cancelled -> context #2
```

4.1.4 では 1 回、4.2.1 では 3 回起動しました。並列の `Paid` と `Cancelled` は 2 番のコンテキストを共有し、もう 1 段内側の `Refunded` だけが 3 番を新しく起動しました。

次に、Boot は固定したまま Framework のバージョンだけを変えます。

```sh
./run.sh 4.2.1 -Dtest=OrderTest -Dspring-framework.version=7.0.12
./run.sh 4.1.4 -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

各実行の最初の行は次のとおりです。

```text
boot=4.2.1 exit=0 starts=1 misses=1 : -Dtest=OrderTest -Dspring-framework.version=7.0.12
boot=4.1.4 exit=0 starts=3 misses=3 : -Dtest=OrderTest -Dspring-framework.version=7.1.1
```

Boot 4.2.1 でも Framework 7.0.12 なら 1 回、Boot 4.1.4 でも Framework 7.1.1 なら 3 回起動しました。きっかけは Framework 7.1 だということです。原因を切り分けるための組み合わせなので、解決策としては使わないでください。

## `@Nested` ごとに 1 つずつ増えるわけではない

追加で起動する数は、`@Nested` クラスの数ではなく、**異なるキーの数**で決まります。同じ方法でテストを増やし、構成ごとに 1 つの JVM で実行しました。4.2.0 の結果は 4.2.1 と同じでした。

| 構成（すべて `classes = App.class`） | 4.1.4 | 4.2.1 |
| --- | --- | --- |
| `@Nested` 1 個 | 1 | 2 |
| 並列の `@Nested` 3 個 | 1 | 2 |
| 2 段にネストした `@Nested` | 1 | 3 |
| 外側のクラス 4 個、うち 2 個に `@Nested` が計 4 個 | 1 | 2 |
| 共通の親を持つサブクラス 2 個と、直接宣言したクラス 1 個 | 1 | 2 |
| `properties` が異なるクラス 3 個、それぞれに `@Nested` 2 個 | 3 | 6 |

テストクラスが違っても、深さと残りの設定が同じならコンテキストを共有します。逆に、`properties` のようにキーを分ける設定が多いと、そのキーごとに深さの分だけ増えます。サブクラスも影響を受けます。4.2.1 では、`@SpringBootTest(classes = ...)` を親クラスから継承したテストと、直接付けたテストはコンテキストを共有しませんでした。

時間の差は、アプリケーションの起動がどれだけ重いかによります。4.2.1 で `@Nested` が 1 個のテストを、修正前と修正後で交互に 6 回ずつ実行しました。空のアプリケーションの中央値は 2.6 秒と 2.5 秒で、測定のばらつきに埋もれて区別できませんでした。起動時にわざと 2 秒待たせたアプリケーションでは、6.7 秒と 4.3 秒でした。ほかの処理で忙しいコンピューターで測った参考値であり、一般的な性能低下の割合ではありません。そのため、この記事では起動回数を基準にしています。

## テストが失敗する場合

最初のコンテキストはキャッシュに残ります。そのため、2 つのコンテキストが同じ外部リソースを使うと、衝突することがあります。名前を固定した H2 のインメモリ DB で確認します。`pom.xml` の `<dependencies>` に追加します。

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-jdbc</artifactId>
</dependency>
<dependency>
  <groupId>com.h2database</groupId>
  <artifactId>h2</artifactId>
  <scope>runtime</scope>
</dependency>
```

`src/test/resources/schema.sql`

```sql
CREATE TABLE orders (id INT PRIMARY KEY);
```

`src/test/java/com/example/SharedDbTest.java`

```java
package com.example;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(classes = App.class, properties = "spring.datasource.url=jdbc:h2:mem:orders")
class SharedDbTest {
    @Test
    void outer() {}

    @Nested
    class Inner {
        @Test
        void inner() {}
    }
}
```

```sh
./run.sh 4.1.4 -Dtest=SharedDbTest
./run.sh 4.2.1 -Dtest=SharedDbTest
grep -m 1 -o 'Table "ORDERS" already exists' build.log
grep -m 1 -o 'classes = \[[^]]*\]' build.log
```

```text
boot=4.1.4 exit=0 starts=1 misses=1 : -Dtest=SharedDbTest
USES SharedDbTest -> context #1
USES Inner -> context #1
boot=4.2.1 exit=1 starts=1 misses=3 : -Dtest=SharedDbTest
USES SharedDbTest -> context #1
Table "ORDERS" already exists
classes = [com.example.App, com.example.App]
```

4.2.1 では、2 つ目のコンテキストが同じ DB にテーブルを再び作ろうとして失敗しました。エラーメッセージには、クラスが 2 回並んだ一覧もそのまま出ています。`misses` が 3 なのは、起動に失敗したコンテキストをもう一度探したときもミスとして数えるためです。このとき Spring は再び起動を試みず、すぐにエラーにします。

`webEnvironment = DEFINED_PORT` でポートを固定したテストも、4.1.4 では成功し、4.2.1 では `Address already in use` で失敗しました。どちらのテストも、次の方法を適用すると成功します。

## 解決策: 外側のクラスに `@ContextConfiguration` を追加する

`OrderTest` に import とアノテーションを 1 行ずつ追加します。

```java
import org.springframework.test.context.ContextConfiguration;

@SpringBootTest(classes = App.class)
@ContextConfiguration
class OrderTest {
    // The rest of the class is unchanged.
```

```sh
./run.sh 4.2.1 -Dtest=OrderTest
```

```text
boot=4.2.1 exit=0 starts=1 misses=1 : -Dtest=OrderTest
USES OrderTest -> context #1
USES Paid -> context #1
USES Refunded -> context #1
USES Cancelled -> context #1
```

このアノテーションがあると、Framework は宣言したクラスの分だけ設定項目を作ります。そのため `App` も 1 回しか追加されません。Spring チームも[暫定的な回避策](https://github.com/spring-projects/spring-framework/issues/37189)として挙げている方法です。共通の親クラスを継承する構成なら、親クラスに付けます。

ほかの方法と比較した結果です。

| 方法 | 4.2.1 の起動回数 | 読み込まれる設定 |
| --- | --- | --- |
| 外側のクラスに空の `@ContextConfiguration` を追加 | 1 | 変わらない |
| `@SpringBootTest` と `@ContextConfiguration(classes = App.class)` | 1 | 変わらない |
| `classes` を外して自動検出に任せる | 1 | **変わることがある** |
| `@Nested` クラスに `@SpringBootTest(classes = App.class)` を再宣言 | 2 | 変わらない |
| 外側と `@Nested` の両方に `@ContextConfiguration` を宣言 | 2 | 変わらない |

最後の 2 つは効果がありません。`@ContextConfiguration` を複数の段に宣言すると、段ごとに `App` が再び追加されます。[この重複](https://github.com/spring-projects/spring-boot/issues/52919)は 4.1.4 でも起きました。

`classes` を外す方法は、唯一の `@SpringBootApplication` クラスだけを指定していたテストなら簡単です。それ以外では、次の違いを確認してください。いずれも実際に実行して確かめました。

- `classes = {App.class, Extra.class}` だった場合、コンポーネントスキャンの範囲外にある `Extra` は読み込まれなくなります。`@Import(Extra.class)` を付けると元に戻ります。
- 一部の設定クラスだけを指定していたテストは、アプリケーション全体を起動します。
- テスト内の `static` な `@Configuration` クラスは、`classes` があれば無視されますが、`classes` を外すとそれだけが読み込まれ、`App` は外れます。`static` な `@TestConfiguration` は `App` に加えて読み込まれます。
- テストのパッケージが `App` のパッケージまたはその配下でなければ、`Unable to find a @SpringBootConfiguration` エラーになります。

## 自分のプロジェクトで確認する

まずキャッシュのログを有効にします。環境変数なので、コードを変更する必要はありません。

```sh
LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_TEST_CONTEXT_CACHE=debug mvn test -Dtest=OrderTest | grep -o 'missCount = [0-9]*' | tail -n 1
```

`missCount` は、キャッシュにコンテキストが見つからなかった回数で、JVM ごとに数えます。起動に失敗したコンテキストがなければ、新しく起動した回数と同じです。アップグレード前後の値を比べてください。何も出力されない場合は、ログが有効になっていないか、Spring のテストが実行されていません。正常とは見なさないでください。

継続して確認したいテストには、コンテキストの数を検査するテストを用意します。先ほどの `ContextRecorder` を使います。自分のプロジェクトに移すときは、`spring.factories` の登録と `junit-platform-launcher` のテスト依存関係も追加し、2 つのクラスを同じパッケージに置いてください。

`src/test/java/com/example/ContextCountTest.java`

```java
package com.example;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.platform.engine.discovery.DiscoverySelectors.selectClass;

import org.junit.jupiter.api.Test;
import org.junit.platform.launcher.core.LauncherDiscoveryRequestBuilder;
import org.junit.platform.launcher.core.LauncherFactory;
import org.junit.platform.launcher.listeners.SummaryGeneratingListener;

class ContextCountTest {
    @Test
    void orderTestUsesOneContext() {
        assertThat(countContexts(OrderTest.class)).isEqualTo(1);
    }

    static int countContexts(Class<?> testClass) {
        ContextRecorder.USED.clear();
        var result = new SummaryGeneratingListener();
        var request = LauncherDiscoveryRequestBuilder.request().selectors(selectClass(testClass)).build();
        LauncherFactory.create().execute(request, result);

        // A run that measured nothing must not pass.
        assertThat(result.getSummary().getTotalFailureCount()).as("failures").isZero();
        assertThat(result.getSummary().getTestsSucceededCount()).as("tests that passed").isPositive();
        assertThat(ContextRecorder.USED).as("recorded contexts").isNotEmpty();
        return ContextRecorder.USED.size();
    }
}
```

指定したテストを `@Nested` も含めて実際に実行し、使われたコンテキストが 1 つかどうかを調べます。失敗したテストがある場合、成功したテストがない場合、コンテキストが記録されていない場合は失敗します。ただし、`@Nested` クラスだけが無効になっている場合は、外側のテストだけで 1 になって成功するため、検出できません。

```sh
./run.sh 4.2.1 -Dtest=ContextCountTest
```

| 状況（Boot 4.2.1） | 結果 |
| --- | --- |
| `@ContextConfiguration` あり | 成功 |
| `@ContextConfiguration` なし | 失敗: `expected: 1` / `but was: 3` |
| `spring.factories` なし | 失敗: `[recorded contexts]` |
| `OrderTest` に `@Disabled` | 失敗: `[tests that passed]` |

`ContextRecorder` は静的なリストを使うため、1 つの JVM 内でテストを並列実行するプロジェクトには向きません。Gradle では実行していません。

比較コードを自分で書く場合は、外側のクラスの `@Autowired` フィールドを `@Nested` の中から読まないでください。4.2.1 ではコンテキストが 2 つ起動したのに、2 つのフィールドを `==` で比べた結果は `true` でした。`@Nested` のテストを実行するとき、外側のインスタンスにも内側のコンテキストの Bean が注入されるためです。

## まとめ

- 4.2 に上げる前に、`@SpringBootTest(classes = ...)` を使い、かつ `@Nested` や継承があるテストを探します。
- 最も外側のクラスか共通の親クラスの 1 か所にだけ `@ContextConfiguration` を追加します。
- アップグレード前後の `missCount` を比べます。

Maven Failsafe を使っている場合は、同じアップグレードで [`-DskipTests` の動作が変わる問題](/ja/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)もあわせて確認してください。

実験が終わったらフォルダーを削除します。

```sh
cd .. && rm -rf nested-lab
```
