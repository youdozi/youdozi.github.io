---
{
  "language": "ja",
  "translationKey": "2026-12-25-quarkus-flyway-init-exit-code",
  "routeSlug": "2026-12-25-quarkus-flyway-init-exit-code",
  "title": "マイグレーションは失敗したのにデプロイは成功した：Quarkus 4 の init-and-exit が返す終了コード 0",
  "description": "Quarkus 4.0.2.1 の init-and-exit ジョブは、拡張機能の組み合わせによっては、Flyway のマイグレーションが失敗しても終了コード 0 で終わります。4 つの組み合わせを繰り返し実行して比較し、デプロイ前にスキーマのバージョンを確認するスクリプトを紹介します。",
  "categories": [
    "java"
  ],
  "tags": [
    "quarkus",
    "flyway",
    "postgresql",
    "kubernetes",
    "ci"
  ],
  "kind": "post",
  "publishedAt": "2026-12-25T22:51:00+09:00",
  "reviewedAt": "2026-12-25",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（arm64）、Java 21.0.1、Maven 3.10.0、PostgreSQL 17.12 で Quarkus 4.0.2.1 と 3.40.2.1 を実行しました。Java 25.0.1 と Spring Boot 4.2.1 でも一部を確認しました。Kubernetes、ネイティブイメージ、Flyway CLI、PostgreSQL 以外の DB は試していません。",
  "reviewSources": [
    "https://github.com/quarkusio/quarkus/issues/59589",
    "https://github.com/quarkusio/quarkus/pull/59599",
    "https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/core/service/impl/ServiceGraph.java",
    "https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/runtime/ApplicationLifecycleManager.java",
    "https://github.com/quarkusio/quarkus/blob/4.0.2.1/extensions/flyway/deployment/src/main/java/io/quarkus/flyway/deployment/FlywayProcessor.java",
    "https://quarkus.io/guides/init-tasks",
    "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase",
    "https://kubernetes.io/docs/concepts/workloads/controllers/job/"
  ]
}
---

Quarkus 4.0.2.1 で `quarkus.init-and-exit=true` を使い、マイグレーションだけを実行するジョブは、**Flyway が失敗しても終了コード 0 で終わることがあります。** デプロイのパイプラインはこれを成功とみなし、新しいバージョンをデプロイします。

同じマイグレーションを、組み合わせごとに 20 回ずつ失敗させた結果です。

| Quarkus | `quarkus-smallrye-fault-tolerance` | 終了コード | V2 の適用 |
| --- | --- | --- | --- |
| 4.0.2.1 | あり | **0** (20/20) | されていない |
| 4.0.2.1 | なし | 1 (20/20) | されていない |
| 3.40.2.1 | あり | 1 (20/20) | されていない |
| 3.40.2.1 | なし | 1 (20/20) | されていない |

- この方法でマイグレーションを実行しているなら、終了コードだけに頼らず、**必要なスキーマのバージョンが適用されたかを、デプロイ前に DB で確認してください。** スクリプトは後半にあります。
- fault-tolerance 拡張を外すのは解決策ではありません。たまたま順序が変わるだけで、保証はありません。

この問題は [Issue #59589](https://github.com/quarkusio/quarkus/issues/59589) で報告されています。修正する [PR #59599](https://github.com/quarkusio/quarkus/pull/59599) は、2026 年 12 月 25 日の時点でマージされていません。同日の Maven Central で最も新しい番号は、4.0 系が 4.0.2.1、3.40 系が 3.40.2.1 でした。

## 失敗が 0 に変わる順序

`init-and-exit` は、初期化が終わったらアプリを終了させる設定です。Quarkus の Kubernetes 拡張は、Flyway 用の Job を生成するときに[この設定を環境変数で渡します](https://quarkus.io/guides/init-tasks)。自分で有効にした覚えがなくても、使っている可能性があります。

起動時には 2 つの処理が動きます。1 つは Flyway のマイグレーション、もう 1 つは「コード 0 で終了する」という合図を出す終了サービスです。Quarkus は、先に記録された例外で終了コードを決めます。

![Quarkus 4.0.2.1 でマイグレーションが失敗したときの 2 つの順序。左は fault-tolerance がない場合。Flyway が先に失敗して最初の例外として記録され、終了サービスが 5 秒待ってから出す正常終了の合図は後ろに付くため、終了コードは 1 になる。右は fault-tolerance がある場合。終了サービスが先に 5 秒待ち、正常終了の合図を最初の例外として記録する。続いて Flyway が失敗するが、後ろに付くだけなので終了コードは 0 になる。](/assets/img/architecture/2026-12-25-quarkus-flyway-init-exit-code-ja.svg)

この順序は実行中にも確認できます。fault-tolerance ありのアプリを起動し、3 秒後にスレッドダンプを取ったところ、DB にはまだテーブルがなく、`main` スレッドは終了サービスの中で待っていました。

```text
"main" ... TIMED_WAITING (parking)
	at java.util.concurrent.CountDownLatch.await(...)
	at io.quarkus.runtime.init.InitializationTaskRecorder.preventFurtherRecorderSteps(InitializationTaskRecorder.java:49)
	at io.quarkus.runtime.init.InitializationTaskRecorder.exitIfNeeded(InitializationTaskRecorder.java:25)
	...
	at io.quarkus.core.service.impl.ServiceGraph.start(ServiceGraph.java:384)
```

終了サービスは、アプリが止まるのを最大 5 秒待ちます。しかしアプリはまだ起動の途中なので、この待機は必ずタイムアウトし、マイグレーションはその後でようやく始まります。4.0.2.1 の [ServiceGraph](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/core/service/impl/ServiceGraph.java) のソースを見ると、最初の例外だけが代表として残り、以降の例外はそこに付け加えられます。代表が正常終了の合図であれば、[終了コードは 0](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/runtime/ApplicationLifecycleManager.java) です。

PR の説明によると、4.0 では、終了サービスを初期化処理の後に実行するという順序が指定されていません。PR はその順序を追加するものです。

## 検証の準備

Java 21 以降、Maven、Bash、PostgreSQL 13 以降が必要です。`psql` などのクライアントだけでなく、サーバー側の `initdb` と `pg_ctl` にも `PATH` を通し、root 以外のユーザーで実行してください。既存の DB に触れないよう、一時的なサーバーを別に起動します。

```sh
mkdir migrate-lab && cd migrate-lab
mkdir -p src/main/resources/db/migration migrate
initdb -D pgdata -U postgres -A trust --locale=C -E UTF8 >/dev/null
pg_ctl -D pgdata -l pg.log -w \
  -o "-p 55439 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
export PGHOST=127.0.0.1 PGPORT=55439 PGUSER=postgres
```

`pom.xml` では、`ft` プロファイルで fault-tolerance 拡張の有無を切り替えます。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>migrate-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <quarkus.version>4.0.2.1</quarkus.version>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>io.quarkus.platform</groupId>
        <artifactId>quarkus-bom</artifactId>
        <version>${quarkus.version}</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>io.quarkus</groupId>
      <artifactId>quarkus-flyway</artifactId>
    </dependency>
    <dependency>
      <groupId>io.quarkus</groupId>
      <artifactId>quarkus-jdbc-postgresql</artifactId>
    </dependency>
    <dependency>
      <groupId>org.flywaydb</groupId>
      <artifactId>flyway-database-postgresql</artifactId>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>io.quarkus.platform</groupId>
        <artifactId>quarkus-maven-plugin</artifactId>
        <version>${quarkus.version}</version>
        <extensions>true</extensions>
        <executions>
          <execution>
            <goals>
              <goal>build</goal>
            </goals>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
  <profiles>
    <profile>
      <id>ft</id>
      <dependencies>
        <dependency>
          <groupId>io.quarkus</groupId>
          <artifactId>quarkus-smallrye-fault-tolerance</artifactId>
        </dependency>
      </dependencies>
    </profile>
  </profiles>
</project>
```

`src/main/resources/application.properties`

```properties
quarkus.datasource.db-kind=postgresql
quarkus.datasource.username=postgres
quarkus.datasource.jdbc.url=jdbc:postgresql://127.0.0.1:55439/postgres
quarkus.flyway.migrate-at-start=true
quarkus.flyway.placeholders.second_email=b@example.com
quarkus.flyway.placeholders.delay=0
quarkus.init-and-exit=true
```

V1 は注文を 2 件登録し、V2 はメールアドレスに一意インデックスを作ります。2 件のメールアドレスが同じなら V2 は失敗します。**同じビルドで成功と失敗の両方を起こせるように**、2 件目のメールアドレスは実行時に変えます。`delay` は、時間のかかるマイグレーションを再現するためのものです。

`src/main/resources/db/migration/V1__create_orders.sql`

```sql
CREATE TABLE orders (id bigint PRIMARY KEY, email text NOT NULL);
INSERT INTO orders VALUES (1, 'a@example.com'), (2, '${second_email}');
```

`src/main/resources/db/migration/V2__unique_email.sql`

```sql
SELECT pg_sleep(${delay});
CREATE UNIQUE INDEX orders_email_key ON orders (email);
```

`build.sh` は 4 つの組み合わせを 1 回ずつビルドします。

```bash
#!/usr/bin/env bash
# Build each combination once: apps/<version>-<plain|ft>
set -euo pipefail
mkdir -p apps
for version in 4.0.2.1 3.40.2.1; do
  for extra in plain ft; do
    profile=()
    [[ $extra == ft ]] && profile=(-Pft)
    mvn -B -q clean package -Dquarkus.version=$version ${profile[@]+"${profile[@]}"}
    rm -rf "apps/$version-$extra"
    mv target/quarkus-app "apps/$version-$extra"
    echo "built apps/$version-$extra"
  done
done
```

`run.sh` は実行のたびに DB を作り直し、終了コードに加えて、履歴テーブルのバージョンと、インデックスが実際にあるかどうかを集計します。

```bash
#!/usr/bin/env bash
# Usage: ./run.sh <app> <ok|fail> <delay seconds> <runs>
# Runs one built app on a new database each time and counts the outcomes.
set -euo pipefail
app=$1 scenario=$2 delay=$3 runs=$4
db="lab_$(tr -c 'a-z0-9\n' '_' <<<"${app}_${scenario}_$delay")"
sql() { psql -X -q -At "$@"; }
email=b@example.com
[[ $scenario == fail ]] && email=a@example.com

for ((i = 1; i <= runs; i++)); do
  sql -d postgres -c "SET client_min_messages = warning" \
    -c "DROP DATABASE IF EXISTS $db WITH (FORCE)" -c "CREATE DATABASE $db"
  code=0
  java ${JAVA_OPTS:-} -Dquarkus.datasource.jdbc.url="jdbc:postgresql://$PGHOST:$PGPORT/$db" \
    -Dquarkus.flyway.placeholders.second_email=$email \
    -Dquarkus.flyway.placeholders.delay="$delay" \
    -jar "apps/$app/quarkus-run.jar" >"$db.log" 2>&1 || code=$?
  version=$(sql -d "$db" -c "SELECT coalesce(max(version), 'none') FROM flyway_schema_history WHERE success")
  index=$(sql -d "$db" -c "SELECT CASE WHEN to_regclass('orders_email_key') IS NULL THEN 'no' ELSE 'yes' END")
  echo "exit=$code version=$version index=$index"
done | sort | uniq -c | sed "s/^ */$app $scenario delay=${delay}s: /; s/ exit=/ x exit=/"
```

## 4 つの組み合わせを比較する

```sh
chmod +x *.sh
./build.sh
{ for app in 4.0.2.1-ft 4.0.2.1-plain 3.40.2.1-ft 3.40.2.1-plain; do
    ./run.sh $app fail 0 20 &
    ./run.sh $app ok 0 5 &
  done; wait; } | sort -r
```

```text
built apps/4.0.2.1-plain
built apps/4.0.2.1-ft
built apps/3.40.2.1-plain
built apps/3.40.2.1-ft
4.0.2.1-plain ok delay=0s: 5 x exit=0 version=2 index=yes
4.0.2.1-plain fail delay=0s: 20 x exit=1 version=1 index=no
4.0.2.1-ft ok delay=0s: 5 x exit=0 version=2 index=yes
4.0.2.1-ft fail delay=0s: 20 x exit=0 version=1 index=no
3.40.2.1-plain ok delay=0s: 5 x exit=0 version=2 index=yes
3.40.2.1-plain fail delay=0s: 20 x exit=1 version=1 index=no
3.40.2.1-ft ok delay=0s: 5 x exit=0 version=2 index=yes
3.40.2.1-ft fail delay=0s: 20 x exit=1 version=1 index=no
```

`exit=0 version=1 index=no` が、この記事で扱う問題です。終了コードは成功なのに、V2 は適用されていません。成功したマイグレーションは 4 つの組み合わせすべてで 0 になり、インデックスもありました。

**実行のたびに結果が変わることはありませんでした。** 4.0.2.1 の 2 つのアプリを、Java 25.0.1 と CPU 1 個の設定（`-XX:ActiveProcessorCount=1`）でさらに 5 回ずつ実行し、ビルドも 3 回やり直しましたが、同じ結果でした。試した範囲では、タイミングではなく拡張機能の組み合わせで結果が分かれました。

ほかの拡張機能でも、4.0.2.1 で 5 回ずつ失敗させました。拡張機能を追加しただけで、エンティティ、REST エンドポイント、スケジュール処理は作っていません。

| 追加した拡張機能 | 終了コード |
| --- | --- |
| rest / smallrye-health / hibernate-orm / scheduler / kubernetes（1 つずつ） | 1 |
| rest-jackson + hibernate-orm-panache + smallrye-health | 1 |
| 上の組み合わせ + smallrye-fault-tolerance | **0** |

ほかの拡張機能なら安全、という意味ではありません。順序が指定されていない以上、拡張機能やバージョンが変われば、結果も変わる可能性があります。

### 時間のかかるマイグレーションは途中で打ち切られるか

終了の合図が先に出るなら、長いマイグレーションが終わる前に、プロセスが 0 で終了するかもしれません。V2 に 12 秒の待機を入れて確かめました。

```sh
{ for app in 4.0.2.1-ft 4.0.2.1-plain 3.40.2.1-ft 3.40.2.1-plain; do
    ./run.sh $app fail 12 3 &
    ./run.sh $app ok 12 3 &
  done; wait; } | sort -r
```

```text
4.0.2.1-plain ok delay=12s: 3 x exit=0 version=2 index=yes
4.0.2.1-plain fail delay=12s: 3 x exit=1 version=1 index=no
4.0.2.1-ft ok delay=12s: 3 x exit=0 version=2 index=yes
4.0.2.1-ft fail delay=12s: 3 x exit=0 version=1 index=no
3.40.2.1-plain ok delay=12s: 3 x exit=0 version=2 index=yes
3.40.2.1-plain fail delay=12s: 3 x exit=1 version=1 index=no
3.40.2.1-ft ok delay=12s: 3 x exit=0 version=2 index=yes
3.40.2.1-ft fail delay=12s: 3 x exit=1 version=1 index=no
```

途中で打ち切られることはありませんでした。この検証では 2 つの処理がどちらも `main` スレッドで順番に実行され、終了サービスが先でも、プロセスはマイグレーションが終わってから終了しました。2 つの処理が別のスレッドで動く構成は確認できていません。

### DB に接続できなくても 0

何も待ち受けていないポートに接続させてみました。

```sh
for app in 4.0.2.1-ft 4.0.2.1-plain 3.40.2.1-ft; do
  code=0
  java -Dquarkus.datasource.jdbc.url=jdbc:postgresql://127.0.0.1:1/none \
    -jar apps/$app/quarkus-run.jar >nodb.log 2>&1 || code=$?
  echo "$app exit=$code ERROR/WARN lines=$(grep -cE 'ERROR|WARN' nodb.log)"
done
```

```text
4.0.2.1-ft exit=0 ERROR/WARN lines=0
4.0.2.1-plain exit=1 ERROR/WARN lines=1
3.40.2.1-ft exit=1 ERROR/WARN lines=1
```

fault-tolerance ありの 4.0.2.1 は、**ERROR も WARN も 1 行も出さずに** 0 で終了しました。SQL の失敗なら Flyway が ERROR を残しますが、ここではそれすらありません。ログから `ERROR` を探す方法では、このケースを見逃します。

## デプロイスクリプトが失敗を見逃す様子

`deploy.sh` は、マイグレーションが 0 で終わればデプロイに進みます。2 番目の引数に `check` を渡すと、その間にスキーマを確認します。

```bash
#!/usr/bin/env bash
# Usage: ./deploy.sh <app> [check]
set -euo pipefail
java -Dquarkus.datasource.jdbc.url="jdbc:postgresql://$PGHOST:$PGPORT/$PGDATABASE" \
  -Dquarkus.flyway.placeholders.second_email="$SECOND_EMAIL" \
  -jar "apps/$1/quarkus-run.jar" >migrate.log 2>&1
echo "migration job: exit code 0"
if [[ ${2:-} == check ]]; then
  ./check-schema.sh src/main/resources/db/migration
fi
echo "deploying the new version"
```

次の節の `check-schema.sh` まで作ってから実行します。

```sh
chmod +x *.sh
try() {
  echo "[$1]"
  createdb "$1"
  code=0
  PGDATABASE=$1 SECOND_EMAIL=$2 ./deploy.sh 4.0.2.1-ft "${3:-}" || code=$?
  echo "deploy.sh exit code: $code"
}
try no_check a@example.com
try with_check a@example.com check
try with_check_ok b@example.com check
```

```text
[no_check]
migration job: exit code 0
deploying the new version
deploy.sh exit code: 0
[with_check]
migration job: exit code 0
FAIL: not applied: 2
deploy.sh exit code: 1
[with_check_ok]
migration job: exit code 0
OK: applied: 1 2
deploying the new version
deploy.sh exit code: 0
```

1 回目は、`set -e` があるのにデプロイまで進みました。確認を入れた 2 回目は止まり、マイグレーションが成功した 3 回目は通りました。

Kubernetes では実行していません。[ドキュメント](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase)によると、0 以外のコードで終了したコンテナは失敗として扱われ、[Job は Pod が正常に終了すると完了します](https://kubernetes.io/docs/concepts/workloads/controllers/job/)。終了コードが 0 なら、Job にも失敗を知る手段がありません。

## 解決策：終了コードではなくスキーマを確認する

`check-schema.sh` は、リポジトリにあるマイグレーションファイルから必要なバージョンを取り出し、`flyway_schema_history` に成功として記録されているかを調べます。1 つでも足りないか、履歴を読めなければ失敗します。

```bash
#!/usr/bin/env bash
# Usage: PGHOST=... PGDATABASE=... ./check-schema.sh <migration directory>
# Exit codes: 0 = every V*.sql version is applied, 1 = something is missing,
#             2 = wrong usage, no V*.sql files, or the history could not be read.
set -euo pipefail
dir=${1:-}
[[ -d $dir ]] || { echo "Usage: $0 <migration directory>" >&2; exit 2; }

# 1. Versions this release needs, taken from the file names (V1_2__x.sql -> 1.2).
required=$(find -L "$dir" -type f -name 'V*__*.sql' | sed -E 's|.*/V(.+)__.*|\1|; s/__.*//; s/_/./g' | sort -u)
[[ -n $required ]] || { echo "FAIL: no V*.sql files in $dir" >&2; exit 2; }

# 2. Versions the database recorded as successful.
applied=$(psql -X -At -v ON_ERROR_STOP=1 \
  -c "SELECT version FROM flyway_schema_history WHERE success AND version IS NOT NULL" | sort -u) ||
  { echo "FAIL: could not read flyway_schema_history" >&2; exit 2; }

# 3. Anything required but not applied fails the step.
missing=$(comm -23 <(echo "$required") <(echo "$applied") | paste -sd ' ' -)
[[ -z $missing ]] || { echo "FAIL: not applied: $missing" >&2; exit 1; }
echo "OK: applied: $(paste -sd ' ' - <<<"$required")"
```

失敗、未適用、成功を含む 6 つのケースで試しました。`failed_row` は失敗の行が残った状態、`gap` は最新バージョンだけがあり途中が抜けた状態で、この 2 つは手作業で作ったものです。

```sh
createdb empty
createdb -T with_check failed_row
psql -q -d failed_row -c "INSERT INTO flyway_schema_history VALUES
  (2, '2', 'unique email', 'SQL', 'V2__unique_email.sql', 0, 'postgres', now(), 1, false)"
createdb -T with_check_ok gap
psql -q -d gap -c "DELETE FROM flyway_schema_history WHERE version = '1'"
check() {
  echo "[$1]"
  code=0
  PGDATABASE=$1 ./check-schema.sh src/main/resources/db/migration || code=$?
  echo "exit code: $code"
}
check with_check
check failed_row
check gap
check empty
PGPORT=1 check with_check_ok
check with_check_ok
```

```text
[with_check]
FAIL: not applied: 2
exit code: 1
[failed_row]
FAIL: not applied: 2
exit code: 1
[gap]
FAIL: not applied: 1
exit code: 1
[empty]
ERROR:  relation "flyway_schema_history" does not exist
LINE 1: SELECT version FROM flyway_schema_history WHERE success AND ...
                            ^
FAIL: could not read flyway_schema_history
exit code: 2
[with_check_ok]
psql: error: connection to server at "127.0.0.1", port 1 failed: Connection refused
	Is the server running on that host and accepting TCP/IP connections?
FAIL: could not read flyway_schema_history
exit code: 2
[with_check_ok]
OK: applied: 1 2
exit code: 0
```

通ったのは、すべて適用された DB だけでした。

このステップは、その終了コードでデプロイを止められて初めて意味を持ちます。CI ならマイグレーションとデプロイの間に置きます。Job なら、アプリと確認を順に実行するスクリプトをコンテナのコマンドにします。その場合、イメージには Bash、`psql`、マイグレーションファイルが必要です。

限界もあります。

- 接続情報は、アプリと同じ DB を指すように合わせる必要があります。別の DB を確認しても意味がありません。
- 見るのは、履歴にバージョンがあるかどうかだけです。ファイルの内容が変わったか、後から誰かがインデックスを削除したかは分かりません。
- 見るのは、引数で渡したディレクトリの `V*__*.sql` だけです。マイグレーションの場所が複数ある場合や、ファイル名の規則を変えている場合は、スクリプトも直してください。
- リピータブルマイグレーション（`R__`）と Java のマイグレーションは確認しません。
- `baseline` から始めた DB では、それより前のバージョンが足りないと表示されます。基準バージョンより後のファイルだけを渡してください。
- 履歴テーブルの名前やスキーマを変えている場合は、クエリも直す必要があります。

## ほかの方法とその限界

### Flyway をアプリの外で実行する

マイグレーションを Flyway の Maven プラグインに移せば、Quarkus の起動順序とは無関係になります。`migrate/pom.xml` は同じ SQL ファイルを使います。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>migrate-only</artifactId>
  <version>1.0.0</version>
  <packaging>pom</packaging>
  <build>
    <plugins>
      <plugin>
        <groupId>org.flywaydb</groupId>
        <artifactId>flyway-maven-plugin</artifactId>
        <version>13.12.2</version>
        <configuration>
          <locations>
            <location>filesystem:${project.basedir}/../src/main/resources/db/migration</location>
          </locations>
          <placeholders>
            <second_email>${second_email}</second_email>
            <delay>0</delay>
          </placeholders>
        </configuration>
        <dependencies>
          <dependency>
            <groupId>org.flywaydb</groupId>
            <artifactId>flyway-database-postgresql</artifactId>
            <version>13.12.2</version>
          </dependency>
          <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <version>42.7.15</version>
          </dependency>
        </dependencies>
      </plugin>
    </plugins>
  </build>
</project>
```

```sh
for email in a b; do
  createdb "maven_$email"
  code=0
  mvn -B -q -f migrate/pom.xml flyway:migrate \
    -Dflyway.url="jdbc:postgresql://$PGHOST:$PGPORT/maven_$email" -Dflyway.user=postgres \
    -Dsecond_email=$email@example.com >maven.log 2>&1 || code=$?
  echo "second_email=$email@example.com exit=$code"
  PGDATABASE=maven_$email ./check-schema.sh src/main/resources/db/migration || true
done
```

```text
second_email=a@example.com exit=1
FAIL: not applied: 2
second_email=b@example.com exit=0
OK: applied: 1 2
```

失敗は 1、成功は 0 でした。その代わり、デプロイ環境に Maven と SQL ファイルが必要になり、Flyway のバージョンと設定も自分でアプリに合わせることになります。Flyway CLI と Gradle プラグインは実行していません。

### アプリの起動時に検証する

新しいバージョンのアプリ自身に確認させることもできます。マイグレーションを無効にし、検証だけを有効にします。

```sh
java -Dquarkus.datasource.jdbc.url=jdbc:postgresql://127.0.0.1:55439/with_check \
  -Dquarkus.init-and-exit=false -Dquarkus.flyway.migrate-at-start=false \
  -Dquarkus.flyway.validate-at-start=true \
  -jar apps/4.0.2.1-ft/quarkus-run.jar
```

適用されていないバージョンがあると、アプリは起動しません。ただし、同じ検証を `init-and-exit` と一緒に使っても効果はありませんでした。

| 4.0.2.1、fault-tolerance あり | `init-and-exit=false` | `init-and-exit=true` |
| --- | --- | --- |
| V2 がない DB | 起動に失敗、1 | **0** |
| 空の DB | 起動に失敗、1 | **0** |
| すべて適用された DB | 正常に起動 | 0 |

つまり、**マイグレーションのジョブではなく、実際に動き続けるアプリで有効にする必要があります。** 古いバージョンを止める前に、新しいバージョンの起動を確かめるデプロイで役立ちます。

`quarkus.flyway.active=false` の場合は、この検証も実行されません。V2 がない DB でもアプリが起動しました。Quarkus は Kubernetes のマニフェストを生成するとき、[アプリ側にこの値を設定する](https://github.com/quarkusio/quarkus/blob/4.0.2.1/extensions/flyway/deployment/src/main/java/io/quarkus/flyway/deployment/FlywayProcessor.java)ため、その構成ではこのままでは使えません。

### 3.40 にとどまる

まだ 4 に上げていないなら、修正版が出るまで 3.40.2.1 を使い続ける方法もあります。4 つの組み合わせの比較で失敗させた 40 回は、すべて 1 で終わりました。ただしアップグレードを先送りするだけなので、上げる前に確認ステップを入れておくほうがよいでしょう。

## Spring Boot の場合

同じ問題は再現しませんでした。Spring Boot 4.2.1 に `spring-boot-starter-flyway` を入れ、Web サーバーなし（`spring.main.web-application-type=none`）で、同じ SQL を成功と失敗で 5 回ずつ実行しました。失敗はすべて 1、成功はすべて 0 でした。

それでも、自作のジョブでは次の点を確認しておく価値があります。

- わざと失敗するマイグレーションを入れ、**パイプラインが本当に止まるか**を確かめます。
- `java -jar app.jar | tee migrate.log` のようにパイプを使うなら、`set -o pipefail` が必要です。ないと `tee` の終了コードが返ります。
- `check-schema.sh` は Flyway の履歴テーブルしか読まないので、PostgreSQL を使う Spring Boot アプリにも使えます。

終了コードと実際の結果が食い違う別の例として、[統合テストを 1 件も実行せずに成功するビルド](/ja/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)もあります。

## まとめ

- Quarkus 4.0.2.1 の `init-and-exit` でマイグレーションを実行しているなら、終了コード 0 を成功の証拠にしないでください。
- マイグレーションとデプロイの間にスキーマのバージョン確認を入れ、失敗、未適用、成功のすべてで試します。
- 修正版が出ても、わざと失敗させて確かめてから信頼します。

検証が終わったら、サーバーを止めてフォルダーを削除します。

```sh
pg_ctl -D pgdata -w stop
cd .. && rm -rf migrate-lab
```
