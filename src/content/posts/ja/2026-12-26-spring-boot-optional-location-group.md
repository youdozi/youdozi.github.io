---
{
  "language": "ja",
  "translationKey": "2026-12-26-spring-boot-optional-location-group",
  "routeSlug": "2026-12-26-spring-boot-optional-location-group",
  "title": "必須の設定ファイルがないのにアプリが起動した：Spring Bootのoptional:とセミコロンの落とし穴",
  "description": "セミコロンでまとめた設定の場所がoptional:で始まると、後ろの必須ファイルがなくてもSpring Bootは起動します。4つのバージョンで再現し、カンマ、順序の変更、検証が優先順位に与える影響まで比べます。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "springboot",
    "configuration",
    "spring.config.location",
    "deployment"
  ],
  "kind": "post",
  "publishedAt": "2026-12-26T17:20:31+09:00",
  "reviewedAt": "2026-12-26",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）とJDK 21.0.1で、Spring Boot 3.5.16、4.0.11、4.1.4、4.2.1のWebサーバーなしのアプリを実行しました。ログレベルとシェルの引用符は4.2.1だけで確認しました。Linux、Windows、Docker、Kubernetes、configtree、Spring Cloud Configは試していません。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/issues/53249",
    "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.optional-prefix",
    "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.location-groups",
    "https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java",
    "https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataImporter.java",
    "https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataEnvironment.java"
  ]
}
---

`optional:`を付けていない設定ファイルがなければ、Spring Bootは起動に失敗するはずです。ところが`optional:file:./local.properties;file:./payment.properties`のようにセミコロンでまとめると、`payment.properties`がなくてもアプリが起動します。**先頭の`optional:`がグループ全体に適用されるため**です。

`local.properties`はあり、`payment.properties`はないときの結果です。表では`local`、`payment`と略しています。

| `spring.config.location` | 結果 |
| --- | --- |
| `optional:local;payment` | **起動する** |
| `payment;optional:local` | 失敗 |
| `optional:local,payment` | 失敗 |

**最も簡単な対策は、セミコロンをカンマに変えることです。** ただし、プロファイル別のファイルも使っていると優先順位が変わることがあります。また、ファイルではなくフォルダーをまとめた場合は、`optional:`がまったくなくても、足りないフォルダーを見逃します。どちらも以下で確かめます。

この動作は2026年12月19日に[Spring Bootのissue #53249](https://github.com/spring-projects/spring-boot/issues/53249)として報告されました。12月26日に確認した時点で、issueはトリアージ待ちで、関連付けられた修正PRもSpringチームの回答もありませんでした。バグなのか意図した動作なのかは、まだ決まっていません。以下は、同じ日にmacOS 27.2.1（Apple M2）とJDK 21.0.1で、Spring Boot 4.0.11、4.1.4、4.2.1と、[オープンソースサポート](https://spring.io/projects/spring-boot#support)が終了した3.5.16を実際に動かした結果です。4.0系のサポートも2026年12月31日に終わります。4つのバージョンの結果はすべて同じでした。

## 原因：グループがoptionalかどうかは先頭で決まる

![セミコロンでまとめたファイルの処理順。グループをセミコロンで分け、ファイルごとに確認する。ファイルがあれば値を読み込み、なければそのファイルにoptional:があるかを見る。あれば飛ばす。なければグループの先頭がoptional:かを見て、そうであれば必須ファイルでも無視し、TRACEログだけを残してアプリを起動する。そうでなければon-not-foundがignoreのときだけ無視して起動し、それ以外はConfigDataResourceNotFoundExceptionで起動に失敗する。](/assets/img/architecture/2026-12-26-spring-boot-optional-location-group-ja.svg)

図はファイルをまとめたときの流れです。赤い枠がこの記事で扱う問題です。

- [`ConfigDataLocation.of()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L156)は、`optional:`で始まるかどうかだけを見ます。セミコロンで分ける前の文字列全体を受け取るので、最初のファイルの接頭辞がグループ全体の印になります。
- [`split()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L108)で分けた後は、ファイルごとに自分の印を持ちます。`optional:`の付いたファイルは、なければここで飛ばされます。
- 必須ファイルがないと、[`getNotFoundAction()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataImporter.java#L146)が失敗させるかどうかを決めます。このとき見るのは、そのファイルではなく**グループ全体の印**です。

`ConfigDataLocation`と`ConfigDataImporter`のソースは、4.0.11、4.1.4、4.2.1と12月26日時点の`main`ブランチで同一でした。

公式ドキュメントの説明は次のとおりです。

- [オプションの場所](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.optional-prefix)：指定した場所がなければアプリは起動しない。なくてもよい場所には`optional:`を付ける。
- [場所のグループ](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.location-groups)：セミコロンで区切った場所は、すべて同じレベルとして扱う。

グループの先頭の`optional:`が残りにも適用されるという説明は見つかりませんでした。ドキュメントに載っている既定の場所も、`optional:classpath:/;optional:classpath:/config/`のように項目ごとに`optional:`を付けています。ドキュメントだけを読むと、項目ごとに適用されると理解しやすい書き方です。

## 再現する

JDK 17以降とMavenが必要です。Webサーバーのないアプリなので、ポートは開きません。以下のファイルを空のフォルダーにまとめてください。

`pom.xml`

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>demo</groupId>
  <artifactId>app</artifactId>
  <version>1</version>
  <properties>
    <boot.version>4.2.1</boot.version>
    <maven.compiler.release>17</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-dependencies</artifactId>
        <version>${boot.version}</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-validation</artifactId>
    </dependency>
  </dependencies>
  <build>
    <!-- one output folder per Spring Boot version -->
    <directory>target/${boot.version}</directory>
    <finalName>app</finalName>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
        <version>${boot.version}</version>
        <executions>
          <execution>
            <goals><goal>repackage</goal></goals>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/java/demo/App.java`

```java
package demo;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.Banner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootVersion;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.validation.annotation.Validated;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(App.class);
        app.setBannerMode(Banner.Mode.OFF);
        app.setLogStartupInfo(false);
        try {
            app.run(args).close();
        } catch (RuntimeException ex) {
            System.out.println("exception=" + ex.getClass().getSimpleName());
            throw ex; // Spring Boot has already reported it; the JVM exits with 1
        }
    }

    @Bean
    ApplicationRunner show(Environment env) {
        return args -> System.out.printf("started boot=%s label=%s endpoint=%s api-key=%s%n",
                SpringBootVersion.getVersion(), env.getProperty("demo.label"),
                env.getProperty("payment.endpoint"), env.getProperty("payment.api-key"));
    }

    // Only active with --demo.validate=true, so the other cases run without it.
    @Configuration
    @ConditionalOnProperty("demo.validate")
    @EnableConfigurationProperties(Payment.class)
    static class Validation {
    }

    @Validated
    @ConfigurationProperties("payment")
    record Payment(@NotBlank String endpoint, @NotBlank String apiKey) {
    }
}
```

`src/main/resources/application.properties`には、jarに入る既定値を書きます。

```properties
payment.endpoint=sandbox.example.com
```

`src/main/resources/group-start.properties`は値のないファイルです。対策を比べるときに使います。

```properties
# Intentionally has no values. Listed first, it makes a location group required.
```

バージョンごとに`target/<バージョン>/app.jar`を作ります。

```sh
for v in 3.5.16 4.0.11 4.1.4 4.2.1; do mvn -q -Dboot.version="$v" package; done
```

`cases.sh`は書き方ごとにアプリを起動し直し、終了コードと読み込まれた値を記録します。`present`は存在するファイル、`absent`と`missing`は存在しないファイルです。

```bash
#!/bin/bash
# Usage: bash cases.sh [version ...]   Runs every location case on each app.jar.
cd "$(dirname "$0")" && HERE="$PWD"
[ $# -gt 0 ] || set -- 4.0.11 4.1.4 4.2.1

files() { # present, second and the two folders exist; absent and missing do not
  mkdir -p present-dir second-dir empty-dir
  echo 'demo.label=present' > present.properties
  echo 'demo.label=second' > second.properties
  echo 'demo.label=present-dir' > present-dir/application.properties
  echo 'demo.label=second-dir' > second-dir/application.properties
  echo 'spring.config.import=optional:present.properties;missing.properties' > import-bad.properties
  echo 'spring.config.import=missing.properties;optional:present.properties' > import-good.properties
}
run() { # name, then app arguments
  local name="$1" out code=0; shift
  out="$(java -XX:TieredStopAtLevel=1 -jar "$JAR" "$@" 2>&1)" || code=$?
  printf '%-42s exit %s  %s\n' "$name" "$code" \
    "$(grep -oE 'exception=.*|label=[^ ]*' <<< "$out" | head -1)"
}
P=file:./present.properties S=file:./second.properties
A=file:./absent.properties M=file:./missing.properties

all_cases() {
  echo "Spring Boot $V"
  for key in location additional-location import; do
    echo "[spring.config.$key]"
    run 'optional:present ; missing' "--spring.config.$key=optional:$P;$M"
    run 'missing ; optional:present' "--spring.config.$key=$M;optional:$P"
    run 'optional:present , missing' "--spring.config.$key=optional:$P,$M"
    run 'optional:absent ; present ; missing' "--spring.config.$key=optional:$A;$P;$M"
    run 'present ; optional:absent ; missing' "--spring.config.$key=$P;optional:$A;$M"
    run 'present ; missing ; optional:absent' "--spring.config.$key=$P;$M;optional:$A"
    run 'present ; missing' "--spring.config.$key=$P;$M"
    run 'optional:absent ; optional:missing' "--spring.config.$key=optional:$A;optional:$M"
    run 'optional:present ; second' "--spring.config.$key=optional:$P;$S"
  done
  echo '[spring.config.import inside a file]'
  run 'optional:present ; missing' --spring.config.location=file:./import-bad.properties
  run 'missing ; optional:present' --spring.config.location=file:./import-good.properties
  echo '[spring.config.on-not-found]'
  for value in fail ignore; do
    run "$value: optional:present ; missing" --spring.config.on-not-found=$value "--spring.config.location=optional:$P;$M"
    run "$value: missing ; optional:present" --spring.config.on-not-found=$value "--spring.config.location=$M;optional:$P"
  done
  echo '[folders]'
  local d=file:./present-dir/ s=file:./second-dir/ m=file:./missing-dir/ e=file:./empty-dir/
  run 'missing-dir/' "--spring.config.location=$m"
  run 'empty-dir/' "--spring.config.location=$e"
  run 'optional:present-dir/ ; missing-dir/' "--spring.config.location=optional:$d;$m"
  run 'missing-dir/ ; optional:present-dir/' "--spring.config.location=$m;optional:$d"
  run 'missing-dir/ ; optional:absent-dir/' "--spring.config.location=$m;optional:file:./absent-dir/"
  run 'present-dir/ ; missing-dir/' "--spring.config.location=$d;$m"
  run 'present ; missing-dir/' "--spring.config.location=$P;$m"
  run 'empty-dir/ ; missing-dir/' "--spring.config.location=$e;$m"
  run 'optional:present-dir/ , missing-dir/' "--spring.config.location=optional:$d,$m"
  run 'present-dir/ , missing-dir/' "--spring.config.location=$d,$m"
  echo '[profile prod]'
  run 'present (no present-prod)' --spring.profiles.active=prod "--spring.config.location=$P"
  run 'optional:present ; application-prod' --spring.profiles.active=prod "--spring.config.location=optional:$P;file:./application-prod.properties"
  run 'application-prod ; optional:present' --spring.profiles.active=prod "--spring.config.location=file:./application-prod.properties;optional:$P"
}

pids=(); failed=0
for V in "$@"; do
  JAR="$HERE/target/$V/app.jar"; mkdir -p "work/$V"
  (cd "work/$V" && files && all_cases > cases.txt 2>&1) & pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
for V in "$@"; do cat "work/$V/cases.txt"; done
exit "$failed"
```

```sh
bash cases.sh 3.5.16 4.0.11 4.1.4 4.2.1
```

アプリをバージョンごとに46回起動します。私の環境では、4つのバージョンで約2分かかりました。4.2.1の出力のうち、`spring.config.location`の部分です。

```text
[spring.config.location]
optional:present ; missing                 exit 0  label=present
missing ; optional:present                 exit 1  exception=ConfigDataResourceNotFoundException
optional:present , missing                 exit 1  exception=ConfigDataResourceNotFoundException
optional:absent ; present ; missing        exit 0  label=present
present ; optional:absent ; missing        exit 1  exception=ConfigDataResourceNotFoundException
present ; missing ; optional:absent        exit 1  exception=ConfigDataResourceNotFoundException
present ; missing                          exit 1  exception=ConfigDataResourceNotFoundException
optional:absent ; optional:missing         exit 0  label=null
optional:present ; second                  exit 0  label=second
```

- **先頭が`optional:`だと**、必須ファイルが2番目でも3番目でも見逃しました。
- **途中や最後の`optional:`は**、自分のファイルにだけ適用されました。必須ファイルがなければ失敗します。
- `label=null`は、読み込んだファイルがなく値が空だという意味です。

`spring.config.additional-location`と`spring.config.import`でも、9つの結果はすべて同じでした。ドキュメントがセミコロンのグループを説明しているのは`spring.config.location`の箇所だけですが、`import`でも同じように分割されました。設定ファイルの中に書いた`spring.config.import=optional:present.properties;missing.properties`でも、やはり起動しました。

`spring.config.on-not-found`を変えた結果です。

```text
[spring.config.on-not-found]
fail: optional:present ; missing           exit 0  label=present
fail: missing ; optional:present           exit 1  exception=ConfigDataResourceNotFoundException
ignore: optional:present ; missing         exit 0  label=present
ignore: missing ; optional:present         exit 0  label=present
```

指定しないときの既定値は`fail`です。そのため、**`fail`を明示しても何も変わりません。** `ignore`は、足りないファイルをすべて無視します。

<a id="folders"></a>

## フォルダーはoptional:がなくても見逃す

issueにはファイルの例しかありませんが、フォルダー（`/`で終わる場所）の判定はさらに緩いものでした。

```text
[folders]
missing-dir/                               exit 1  exception=ConfigDataLocationNotFoundException
empty-dir/                                 exit 0  label=null
optional:present-dir/ ; missing-dir/       exit 0  label=present-dir
missing-dir/ ; optional:present-dir/       exit 0  label=present-dir
missing-dir/ ; optional:absent-dir/        exit 1  exception=ConfigDataLocationNotFoundException
present-dir/ ; missing-dir/                exit 0  label=present-dir
present ; missing-dir/                     exit 0  label=present
empty-dir/ ; missing-dir/                  exit 0  label=null
optional:present-dir/ , missing-dir/       exit 1  exception=ConfigDataLocationNotFoundException
present-dir/ , missing-dir/                exit 1  exception=ConfigDataLocationNotFoundException
```

`present-dir/ ; missing-dir/`には`optional:`がありません。それでもアプリは起動し、必須のフォルダーを先に置いても同じでした。必須のフォルダーは最後に[`checkMandatoryLocations()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataEnvironment.java#L371)が別に確認しますが、グループの中でファイルを1つでも読み込んでいれば、グループ全体が見つかったものとして扱われます。`empty-dir/ ; missing-dir/`のように、空のフォルダーが1つあるだけでも同じです。

カンマで区切れば、足りないフォルダーがあると失敗します。ただし、**フォルダーがあれば、中が空でも通ります。** フォルダーだけが作られてファイルが届いていない状況は、カンマでも防げません。

プロファイル別のファイルも確かめました。

```text
[profile prod]
present (no present-prod)                  exit 0  label=present
optional:present ; application-prod        exit 0  label=present
application-prod ; optional:present        exit 1  exception=ConfigDataResourceNotFoundException
```

- `prod`プロファイルを有効にして`present-prod.properties`がなくても、エラーにはなりません。プロファイル別のファイルは、もともとあるときだけ読み込まれます。
- `application-prod.properties`を場所として直接書くと、普通のファイルと同じ扱いです。`optional:`の付いたファイルの後ろにまとめると、やはり見逃します。

## 何が危険なのか

必須ファイルがなくても、jarの中に既定値があれば、アプリはその値で動きます。次の節のスクリプトでは`[4]`がこの状況です。`payment.properties`があれば`live.example.com`を使うアプリが、ファイルがないと**エラーを出さずに`sandbox.example.com`で起動**しました。値はすべて架空のものです。

ログで気づくのも簡単ではありません。4.2.1でログレベルを変えてみると、INFOとDEBUGには足りないファイルが出ず、`--debug`でも同じでした。`--trace`を付けるか、次のようにTRACEまで下げる必要があります。

```sh
(cd work/4.2.1 && java -jar ../../target/4.2.1/app.jar \
  --spring.config.location='optional:file:./present.properties;file:./missing.properties' \
  --logging.level.org.springframework.boot.context.config=trace)
```

```text
TRACE ... ConfigDataImporter  : Ignoring missing config data resource 'file [missing.properties]' via location 'optional:file:./present.properties;file:./missing.properties'
```

逆に、正しく失敗したときの案内にも注意が必要です。`missing ; optional:present`が失敗したときの出力です。

```text
Description:

Config data resource 'file [missing.properties]' via location 'file:./missing.properties;optional:file:./present.properties' does not exist

Action:

Check that the value 'file:./missing.properties;optional:file:./present.properties' is correct, or prefix it with 'optional:'
```

値の前に`optional:`を付けるという提案にそのまま従うと、**グループ全体が任意になります。** この記事の問題は、まさにその状態です。

<a id="fixes"></a>

## 対策を比べる

`fixes.sh`は4つの書き方について、足りないファイルを検出できるか、2つのファイルが同じプロパティを設定したときにどちらの値が勝つかを確かめます。起動前にファイルを確認する`check-files.sh`も使います。

`check-files.sh`

```sh
#!/bin/sh
# Usage: sh check-files.sh <file ...> && java -jar app.jar ...
for f in "$@"; do
  [ -f "$f" ] && [ -r "$f" ] || { echo "required config file is missing or unreadable: $f" >&2; exit 1; }
done
```

`fixes.sh`

```bash
#!/bin/bash
# Usage: bash fixes.sh [version]   What each workaround changes. All values are fake.
cd "$(dirname "$0")" && HERE="$PWD"
V="${1:-4.2.1}" JAR="$HERE/target/${1:-4.2.1}/app.jar"
rm -rf "work/$V/fixes" && mkdir -p "work/$V/fixes" && cd "work/$V/fixes"
L=file:./local.properties Q=file:./payment.properties
START=classpath:/group-start.properties # always in the jar, sets nothing

run() { # name, then app arguments
  local name="$1" out code=0; shift
  out="$(java -XX:TieredStopAtLevel=1 -jar "$JAR" "$@" 2>&1)" || code=$?
  printf '%-46s exit %s  %s\n' "$name" "$code" \
    "$(grep -oE 'exception=.*|label=.*' <<< "$out" | head -1)"
}
four() { # the same four notations, with extra arguments
  run 'optional:local ; payment' "--spring.config.location=optional:$L;$Q" "$@"
  run 'payment ; optional:local' "--spring.config.location=$Q;optional:$L" "$@"
  run 'optional:local , payment' "--spring.config.location=optional:$L,$Q" "$@"
  run 'group-start ; optional:local ; payment' "--spring.config.location=$START;optional:$L;$Q" "$@"
}
payment() { printf 'demo.label=payment\npayment.endpoint=live.example.com\npayment.api-key=fake-live-key\n' > payment.properties; }

echo "Spring Boot $V"
echo 'demo.label=local' > local.properties
payment
echo '[1] both files set demo.label'; four
echo 'demo.label=local-prod' > local-prod.properties
echo '[2] local-prod.properties exists, profile prod'; four --spring.profiles.active=prod
rm local-prod.properties payment.properties
echo '[3] payment.properties is missing'; four

BAD="--spring.config.additional-location=optional:$L;$Q"
echo '[4] additional-location=optional:local ; payment, defaults come from the jar'
payment; run 'payment.properties present' "$BAD"
rm payment.properties; run 'payment.properties missing' "$BAD"
run '  + validation' "$BAD" --demo.validate=true
PAYMENT_API_KEY=fake-env-key run '  + validation, key from env' "$BAD" --demo.validate=true
echo '[5] check the file before starting'
code=0; sh "$HERE/check-files.sh" ./payment.properties && run 'started anyway' "$BAD" || code=$?
echo "check-files.sh exit $code"

echo '[6] ./application.properties sets payment.endpoint=from-cwd'
echo 'payment.endpoint=from-cwd' > application.properties
printf 'demo.label=payment\n' > payment.properties
run 'optional:local ; payment' "$BAD"
run 'jar application ; optional:local ; payment' "--spring.config.additional-location=classpath:/application.properties;optional:$L;$Q"
run 'group-start ; optional:local ; payment' "--spring.config.additional-location=$START;optional:$L;$Q"
rm payment.properties

echo '[7] SPRING_CONFIG_LOCATION instead of an argument'
SPRING_CONFIG_LOCATION="optional:$L;$Q" run 'optional:local ; payment'
SPRING_CONFIG_LOCATION="optional:$L,$Q" run 'optional:local , payment'
```

```sh
bash fixes.sh 4.2.1
```

```text
Spring Boot 4.2.1
[1] both files set demo.label
optional:local ; payment                       exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
payment ; optional:local                       exit 0  label=local endpoint=live.example.com api-key=fake-live-key
optional:local , payment                       exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
group-start ; optional:local ; payment         exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
[2] local-prod.properties exists, profile prod
optional:local ; payment                       exit 0  label=local-prod endpoint=live.example.com api-key=fake-live-key
payment ; optional:local                       exit 0  label=local-prod endpoint=live.example.com api-key=fake-live-key
optional:local , payment                       exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
group-start ; optional:local ; payment         exit 0  label=local-prod endpoint=live.example.com api-key=fake-live-key
[3] payment.properties is missing
optional:local ; payment                       exit 0  label=local endpoint=null api-key=null
payment ; optional:local                       exit 1  exception=ConfigDataResourceNotFoundException
optional:local , payment                       exit 1  exception=ConfigDataResourceNotFoundException
group-start ; optional:local ; payment         exit 1  exception=ConfigDataResourceNotFoundException
[4] additional-location=optional:local ; payment, defaults come from the jar
payment.properties present                     exit 0  label=payment endpoint=live.example.com api-key=fake-live-key
payment.properties missing                     exit 0  label=local endpoint=sandbox.example.com api-key=null
  + validation                                 exit 1  exception=ConfigurationPropertiesBindException
  + validation, key from env                   exit 0  label=local endpoint=sandbox.example.com api-key=fake-env-key
[5] check the file before starting
required config file is missing or unreadable: ./payment.properties
check-files.sh exit 1
[6] ./application.properties sets payment.endpoint=from-cwd
optional:local ; payment                       exit 0  label=payment endpoint=from-cwd api-key=null
jar application ; optional:local ; payment     exit 0  label=payment endpoint=sandbox.example.com api-key=null
group-start ; optional:local ; payment         exit 0  label=payment endpoint=from-cwd api-key=null
[7] SPRING_CONFIG_LOCATION instead of an argument
optional:local ; payment                       exit 0  label=local endpoint=null api-key=null
optional:local , payment                       exit 1  exception=ConfigDataResourceNotFoundException
```

`[1]`～`[3]`をまとめると次のようになります。

| 書き方 | `payment`がないとき | 両方が同じプロパティを設定 | `local-prod`もあるとき |
| --- | --- | --- | --- |
| `optional:local;payment`（元の書き方） | **起動する** | `payment` | `local-prod` |
| `payment;optional:local` | 失敗 | **`local`** | `local-prod` |
| `optional:local,payment` | 失敗 | `payment` | **`payment`** |
| `group-start;optional:local;payment` | 失敗 | `payment` | `local-prod` |

- **カンマで区切る**：issueで提案されている方法の1つです。プロファイル別のファイルがなければ優先順位は変わらず、フォルダーにも効きます。プロファイル別のファイルがあると変わります。グループは通常のファイルをすべて読み込んでからプロファイル別のファイルを読み込みますが、カンマでは場所ごとに読み込むため、後ろに書いた`payment`が`local-prod`に勝ちます。
- **必須ファイルを先に置く**：issueで提案されているもう1つの方法です。後ろに書いたファイルが勝つので、**2つのファイルに同じプロパティがあると値が変わります。** フォルダーには効きません。
- **値のない必須ファイルを先頭に置く**：jarに入れた`group-start.properties`は必ず存在するので、グループが必須になります。値がないため、ほかのファイルの優先順位は変わらず、足りないファイルを検出できます。これもフォルダーには効きません。

この位置にjarの`application.properties`を使ってはいけません。`[6]`で`additional-location`のグループに入れると、現在のフォルダーの`application.properties`が設定した`from-cwd`を、**jarの既定値が上書きしました。** 追加の場所は既定の場所より優先されるからです。`spring.config.location`では、プロファイル別のファイルが問題になります。4.2.1でjarに`application-prod.properties`を入れて`prod`で実行すると、その値が`payment.properties`の値に勝ちました。どちらの場合も、`group-start.properties`を使えば元の値のままでした。

### 起動時に必須の値を検証する

`App.java`の`Payment`は、`@Validated`と`@NotBlank`で2つの値を検査します。`[4]`には効果と限界の両方が表れています。

- `payment.api-key`には既定値がないので、ファイルがないと`ConfigurationPropertiesBindException`で失敗しました。
- APIキーを環境変数で渡すと**再び起動し、接続先は`sandbox.example.com`でした。** `payment.endpoint`はjarの既定値で埋まり、空ではないためです。

検証に頼るなら、本番で必ず変えるべきプロパティには既定値を置かないようにします。

### デプロイスクリプトでファイルを確認する

`check-files.sh`は、ファイルがなければアプリを起動する前に終了コード1で止まります。Spring Bootの解釈に左右されず、フォルダーの中にあるべきファイルも直接指定できます。その代わり、ファイルの一覧を設定とは別に管理する必要があります。

## 自分の設定から探す

`find-groups.sh`はフォルダーを検索し、足りないファイルやフォルダーを隠すおそれのあるグループを探します。先頭が`optional:`のグループにある必須ファイルと、グループに含まれる必須のフォルダーを出力し、終了コード1で終わります。パスが間違っていれば2です。

```bash
#!/bin/bash
# Usage: bash find-groups.sh <file or folder ...>   Lists location groups that can hide a missing item.
# Exit code: 0 nothing found, 1 found, 2 wrong path.
[ $# -gt 0 ] || { echo 'usage: find-groups.sh <file or folder ...>' >&2; exit 2; }
for path in "$@"; do [ -e "$path" ] || { echo "no such path: $path" >&2; exit 2; }; done
grep -HrnoIE "[^,=\"'<>[:space:]]+;[^,\"'<>[:space:]]+" "$@" |
awk '{
  split($0, at, ":"); prefix = at[1] ":" at[2] ":"
  group = substr($0, length(prefix) + 1); sub(/^spring\.config\.[a-z-]+:/, "", group)
  if (group !~ /(^|;)(optional:|file:|classpath:)/ && group !~ /\/;.*\/$/) next
  n = split(group, item, ";"); why = ""
  for (i = 1; i <= n; i++) {
    if (item[i] == "" || item[i] ~ /^optional:/) continue
    if (item[i] ~ /\/$/) why = why "\n    required folder: " item[i]
    else if (item[1] ~ /^optional:/) why = why "\n    required file: " item[i]
  }
  if (why != "") { print prefix " " group why; found = 1 }
} END { exit found }'
```

4つのサンプルファイルで試します。

```bash
mkdir -p samples
cat > samples/app.env <<'EOF'
SPRING_CONFIG_LOCATION='optional:file:./local.properties;file:./payment.properties'
EOF
cat > samples/application.properties <<'EOF'
spring.config.import=optional:local.properties;payment.properties
EOF
cat > samples/deploy.yaml <<'EOF'
value: "file:/etc/app/common/;file:/etc/app/payment/"
EOF
cat > samples/start.sh <<'EOF'
java -jar app.jar --spring.config.location='file:./payment.properties;optional:file:./local.properties'
EOF
bash find-groups.sh samples; echo "exit $?"
```

```text
samples/deploy.yaml:1: file:/etc/app/common/;file:/etc/app/payment/
    required folder: file:/etc/app/common/
    required folder: file:/etc/app/payment/
samples/app.env:1: optional:file:./local.properties;file:./payment.properties
    required file: file:./payment.properties
samples/application.properties:1: optional:local.properties;payment.properties
    required file: payment.properties
exit 1
```

必須ファイルを先に置いた`start.sh`は出てきません。**終了コード0は、危険なグループがないことの証明ではありません。** 変数で組み立てた値、複数行に分けた値、パスに空白を含む値、デプロイツールが注入する値は見逃します。`[optional:a.properties;b.properties]`のように角括弧で書いたYAMLのリストと、`file:`などの接頭辞なしでファイルとフォルダーを混ぜたグループも見逃します。こうした値は、実際に動く環境で確認してください。

**環境変数でも同じです。** `[7]`のように`SPRING_CONFIG_LOCATION`にグループを入れても起動し、カンマに変えると失敗しました。コンテナでもこの変数で場所を指定できますが、DockerとKubernetesでは実行していません。

**シェルでは引用符が必要です。** 引用符がないと、シェルはセミコロンでコマンドを区切ります。

```sh
# wrong: no quotes around the value
java -jar app.jar --spring.config.location=file:./present.properties;file:./missing.properties
```

bashでもzshでも、最初のファイルだけを受け取ったアプリが正常に起動しました。その後、シェルが残りをコマンドとして実行しようとして、`file:./missing.properties`が見つからないというエラーを出し、終了コード127を返しました。動き続けるサーバーなら、アプリが終了するまでこのエラーは出ません。

## まとめ

1. `find-groups.sh`や検索で、セミコロンを含む場所の設定を探します。
2. プロファイル別のファイルを使っていなければ、カンマに変えます。使っているなら`[2]`のように値を比べてください。ファイルだけのグループなら、`group-start.properties`のような値のない必須ファイルを先頭に置く方法もあります。
3. 本番で必ず変えるべき値には既定値を置かず、起動時に検証します。フォルダーを使うなら、デプロイスクリプトで中のファイルまで確認します。

コマンドライン引数、環境変数、システムプロパティのどれが優先されるかは、[bootRunでlocalプロファイルが適用されない理由](/ja/posts/2026-12-19-spring-boot-gradle-local-profile/)で扱いました。

試したのはmacOSとJDK 21.0.1だけです。Linux、Windows、`configtree:`の場所、Spring Cloud Configなどほかの設定ソースは確認していません。issueへの対応で動作が変わる可能性があるので、バージョンを上げるときは`cases.sh`をもう一度実行してみてください。
