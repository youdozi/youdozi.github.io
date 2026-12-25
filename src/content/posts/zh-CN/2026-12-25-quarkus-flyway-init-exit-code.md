---
{
  "language": "zh-CN",
  "translationKey": "2026-12-25-quarkus-flyway-init-exit-code",
  "routeSlug": "2026-12-25-quarkus-flyway-init-exit-code",
  "title": "迁移失败了，部署却成功了：Quarkus 4 init-and-exit 返回的退出码 0",
  "description": "在 Quarkus 4.0.2.1 中，init-and-exit 任务在某些扩展组合下，即使 Flyway 迁移失败也会以退出码 0 结束。本文反复运行四种组合进行对比，并提供在部署前检查 schema 版本的脚本。",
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
  "reviewScope": "在 macOS 27.2.1（arm64）、Java 21.0.1、Maven 3.10.0 和 PostgreSQL 17.12 上运行了 Quarkus 4.0.2.1 与 3.40.2.1，部分检查还使用了 Java 25.0.1 和 Spring Boot 4.2.1。未测试 Kubernetes、原生镜像、Flyway CLI 以及 PostgreSQL 以外的数据库。",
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

在 Quarkus 4.0.2.1 中，用 `quarkus.init-and-exit=true` 只执行迁移的任务，**即使 Flyway 失败，也可能以退出码 0 结束。** 部署流水线会把它当作成功，继续部署新版本。

下面是让同一个迁移在每种组合下各失败 20 次的结果。

| Quarkus | `quarkus-smallrye-fault-tolerance` | 退出码 | V2 是否应用 |
| --- | --- | --- | --- |
| 4.0.2.1 | 有 | **0** (20/20) | 否 |
| 4.0.2.1 | 无 | 1 (20/20) | 否 |
| 3.40.2.1 | 有 | 1 (20/20) | 否 |
| 3.40.2.1 | 无 | 1 (20/20) | 否 |

- 如果你用这种方式执行迁移，不要只看退出码，**部署前请到数据库中确认所需的 schema 版本已经应用。** 脚本见下文。
- 去掉 fault-tolerance 扩展不是解决办法。它只是碰巧改变了顺序，并没有任何保证。

这个问题已在 [issue #59589](https://github.com/quarkusio/quarkus/issues/59589) 中报告。截至 2026 年 12 月 25 日，修复它的 [PR #59599](https://github.com/quarkusio/quarkus/pull/59599) 尚未合并。当天 Maven Central 上 4.0 和 3.40 系列的最高版本分别是 4.0.2.1 和 3.40.2.1。

## 失败是怎样变成 0 的

`init-and-exit` 会在初始化完成后结束应用。Quarkus 的 Kubernetes 扩展在为 Flyway 生成 Job 时，会[通过环境变量启用它](https://quarkus.io/guides/init-tasks)。所以即使没有亲手打开过，你也可能正在使用它。

启动时会执行两件事：一是 Flyway 迁移，二是发出“以退出码 0 结束”信号的退出服务。Quarkus 根据最先记录的异常决定退出码。

![Quarkus 4.0.2.1 中迁移失败时的两种顺序。左侧没有 fault-tolerance：Flyway 先失败，被记录为第一个异常；退出服务等待 5 秒后发出的正常退出信号附加在后，退出码为 1。右侧有 fault-tolerance：退出服务先等待 5 秒，把正常退出信号记录为第一个异常；随后 Flyway 失败，但只附加在后，退出码为 0。](/assets/img/architecture/2026-12-25-quarkus-flyway-init-exit-code-zh-CN.svg)

运行过程中也能看到这个顺序。启动带 fault-tolerance 的应用，3 秒后获取线程转储，此时数据库里还没有任何表，`main` 线程正在退出服务中等待。

```text
"main" ... TIMED_WAITING (parking)
	at java.util.concurrent.CountDownLatch.await(...)
	at io.quarkus.runtime.init.InitializationTaskRecorder.preventFurtherRecorderSteps(InitializationTaskRecorder.java:49)
	at io.quarkus.runtime.init.InitializationTaskRecorder.exitIfNeeded(InitializationTaskRecorder.java:25)
	...
	at io.quarkus.core.service.impl.ServiceGraph.start(ServiceGraph.java:384)
```

退出服务最多等待 5 秒，让应用停止。但应用还在启动过程中，这段等待必然超时，之后迁移才会开始。从 4.0.2.1 的 [ServiceGraph](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/core/service/impl/ServiceGraph.java) 源码可以看到，只有第一个异常会作为主异常保留，之后的异常都附加在它上面。如果主异常是正常退出信号，[退出码就是 0](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/runtime/ApplicationLifecycleManager.java)。

根据 PR 的说明，4.0 没有规定退出服务必须在初始化任务之后执行。这个 PR 补上了这一顺序。

## 准备实验

需要 Java 21 或更高版本、Maven、Bash 和 PostgreSQL 13 或更高版本。除 `psql` 等客户端工具外，服务器程序 `initdb` 和 `pg_ctl` 也必须在 `PATH` 中，并请以非 root 用户运行。为了不影响已有的数据库，这里单独启动一个临时服务器。

```sh
mkdir migrate-lab && cd migrate-lab
mkdir -p src/main/resources/db/migration migrate
initdb -D pgdata -U postgres -A trust --locale=C -E UTF8 >/dev/null
pg_ctl -D pgdata -l pg.log -w \
  -o "-p 55439 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
export PGHOST=127.0.0.1 PGPORT=55439 PGUSER=postgres
```

`pom.xml` 用 `ft` profile 控制是否加入 fault-tolerance 扩展。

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

V1 插入两条订单，V2 为邮箱创建唯一索引。两个邮箱相同时，V2 就会失败。**为了让同一个构建既能成功也能失败**，第二个邮箱在运行时指定。`delay` 用来模拟耗时较长的迁移。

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

`build.sh` 对四种组合各构建一次。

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

`run.sh` 每次运行都会新建数据库，除了退出码，还会统计历史表中的版本以及索引是否真的存在。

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

## 对比四种组合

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

`exit=0 version=1 index=no` 就是本文要说的问题：退出码显示成功，V2 却没有应用。迁移成功时，四种组合的退出码都是 0，索引也都存在。

**结果并没有时好时坏。** 我把 4.0.2.1 的两个应用分别在 Java 25.0.1 和单 CPU 设置（`-XX:ActiveProcessorCount=1`）下各多运行了 5 次，又重新构建了三次，结果都一样。在测试范围内，决定结果的是扩展组合，而不是执行时序。

我还在 4.0.2.1 上换用其他扩展，各失败 5 次。这里只添加了扩展，没有编写实体、REST 端点或定时任务。

| 添加的扩展 | 退出码 |
| --- | --- |
| rest / smallrye-health / hibernate-orm / scheduler / kubernetes（每次一个） | 1 |
| rest-jackson + hibernate-orm-panache + smallrye-health | 1 |
| 上述组合 + smallrye-fault-tolerance | **0** |

这并不表示其他扩展就是安全的。既然顺序没有规定，换了扩展或版本，结果就可能再次改变。

### 耗时较长的迁移会被中途打断吗

如果退出信号先发出，进程可能在长时间的迁移完成之前就以 0 结束。我在 V2 中加入 12 秒等待来验证。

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

没有被打断。在这个实验中，两件事都在 `main` 线程上依次执行，所以即使退出服务在前，进程也是在迁移结束后才退出。两者在不同线程上运行的配置，我没能验证。

### 连不上数据库也是 0

接着让应用连接一个没有任何程序监听的端口。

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

带 fault-tolerance 的 4.0.2.1 以 0 结束，**日志里连一行 ERROR 或 WARN 都没有**。SQL 失败时 Flyway 至少会记录 ERROR，这里连这个也没有。在日志中搜索 `ERROR` 的做法会漏掉这种情况。

## 部署脚本如何漏掉失败

只要迁移以 0 结束，`deploy.sh` 就会继续部署。把第二个参数设为 `check`，则会在中间检查 schema。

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

先创建好下一节的 `check-schema.sh`，再运行以下命令。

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

第一次运行虽然有 `set -e`，还是走到了部署。加入检查的第二次停了下来，迁移成功的第三次则顺利通过。

我没有在 Kubernetes 上实际运行。根据[文档](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase)，以非 0 退出码结束的容器会被视为失败，而 [Job 在 Pod 成功结束后就算完成](https://kubernetes.io/docs/concepts/workloads/controllers/job/)。如果退出码是 0，Job 也无从得知失败。

## 解决办法：检查 schema，而不是退出码

`check-schema.sh` 从仓库的迁移文件中取出所需版本，再核对 `flyway_schema_history` 是否把它们记录为成功。只要缺少任何一个版本，或者读不到历史记录，就会失败。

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

我测试了六种情况，包括失败、未应用和成功。其中两种是手工构造的：`failed_row` 留有一条失败记录，`gap` 有最新版本，但缺少中间的版本。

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

只有全部应用的数据库通过了检查。

只有当这一步的退出码能够阻止部署时，它才有意义。在 CI 中，把它放在迁移和部署之间；在 Job 中，用一个依次运行应用和检查的脚本作为容器命令。这时镜像里需要有 Bash、`psql` 和迁移文件。

它也有局限。

- 连接信息必须与应用指向同一个数据库。检查别的数据库没有意义。
- 它只看历史记录中有没有对应版本，无法知道文件内容是否改过，也不知道索引后来有没有被人删掉。
- 它只查看所传目录中的 `V*__*.sql`。如果有多个迁移目录，或改过文件命名规则，脚本也要相应修改。
- 不检查可重复迁移（`R__`）和 Java 迁移。
- 对于从 `baseline` 开始的数据库，它会报告更早的版本缺失。请只传入基线版本之后的文件。
- 如果改过历史表的名称或所在 schema，查询也要一并修改。

## 其他办法及其局限

### 在应用之外运行 Flyway

把迁移交给 Flyway Maven 插件，就不再受 Quarkus 启动顺序的影响。`migrate/pom.xml` 使用相同的 SQL 文件。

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

失败返回 1，成功返回 0。代价是部署环境需要 Maven 和 SQL 文件，而且要自行让 Flyway 的版本和配置与应用保持一致。Flyway CLI 和 Gradle 插件没有实际运行。

### 在应用启动时校验

也可以让新版本的应用自己检查：关闭迁移，只开启校验。

```sh
java -Dquarkus.datasource.jdbc.url=jdbc:postgresql://127.0.0.1:55439/with_check \
  -Dquarkus.init-and-exit=false -Dquarkus.flyway.migrate-at-start=false \
  -Dquarkus.flyway.validate-at-start=true \
  -jar apps/4.0.2.1-ft/quarkus-run.jar
```

只要有版本没有应用，应用就不会启动。但如果把同样的校验与 `init-and-exit` 一起使用，就不起作用了。

| 4.0.2.1，有 fault-tolerance | `init-and-exit=false` | `init-and-exit=true` |
| --- | --- | --- |
| 缺少 V2 的数据库 | 启动失败，1 | **0** |
| 空数据库 | 启动失败，1 | **0** |
| 全部应用的数据库 | 正常启动 | 0 |

也就是说，**要在实际持续运行的应用上开启，而不是在迁移任务上。** 如果你的部署流程会先确认新版本已经启动，再停掉旧版本，这个办法就有效。

当 `quarkus.flyway.active=false` 时，这项校验也不会执行，在缺少 V2 的数据库上应用照样启动了。Quarkus 在生成 Kubernetes 清单时会[在应用一侧设置这个值](https://github.com/quarkusio/quarkus/blob/4.0.2.1/extensions/flyway/deployment/src/main/java/io/quarkus/flyway/deployment/FlywayProcessor.java)，所以那种配置下不能直接使用这个办法。

### 留在 3.40

如果还没有升级到 4，也可以继续使用 3.40.2.1，直到修复版本发布。在四种组合的对比中，40 次失败全部以 1 结束。不过这只是推迟升级，最好在升级之前先加上检查步骤。

## 如果用的是 Spring Boot

没有复现同样的问题。我在 Spring Boot 4.2.1 中加入 `spring-boot-starter-flyway`，不启动 Web 服务器（`spring.main.web-application-type=none`），用相同的 SQL 让迁移成功和失败各运行 5 次。失败全部返回 1，成功全部返回 0。

即便如此，自己编写的任务仍然值得检查以下几点。

- 故意加入一个会失败的迁移，看**流水线是否真的停下来**。
- 如果像 `java -jar app.jar | tee migrate.log` 这样使用管道，就需要 `set -o pipefail`。否则得到的是 `tee` 的退出码。
- `check-schema.sh` 只读取 Flyway 的历史表，所以也可以用于使用 PostgreSQL 的 Spring Boot 应用。

退出码与实际结果不一致的另一个例子，是[一个集成测试都没运行却成功的构建](/zh-CN/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)。

## 总结

- 如果在 Quarkus 4.0.2.1 中用 `init-and-exit` 执行迁移，不要把退出码 0 当作成功的证据。
- 在迁移和部署之间加入 schema 版本检查，并用失败、未应用和成功三种情况进行测试。
- 修复版本发布后，也要先故意让迁移失败一次，确认无误再信任它。

实验结束后，停止服务器并删除文件夹。

```sh
pg_ctl -D pgdata -w stop
cd .. && rm -rf migrate-lab
```
