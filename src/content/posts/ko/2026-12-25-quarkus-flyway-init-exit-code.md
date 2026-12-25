---
{
  "language": "ko",
  "translationKey": "2026-12-25-quarkus-flyway-init-exit-code",
  "routeSlug": "2026-12-25-quarkus-flyway-init-exit-code",
  "title": "마이그레이션은 실패했는데 배포는 성공했다: Quarkus 4 init-and-exit의 종료 코드 0",
  "description": "Quarkus 4.0.2.1의 init-and-exit 작업은 확장 조합에 따라 Flyway 마이그레이션이 실패해도 종료 코드 0으로 끝납니다. 네 조합을 반복 실행해 비교하고, 배포 전에 스키마 버전을 확인하는 스크립트를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1(arm64), Java 21.0.1, Maven 3.10.0, PostgreSQL 17.12에서 Quarkus 4.0.2.1과 3.40.2.1을 실행했습니다. Java 25.0.1과 Spring Boot 4.2.1도 일부 확인했습니다. Kubernetes, 네이티브 이미지, Flyway CLI, PostgreSQL 이외의 DB는 시험하지 않았습니다.",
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

Quarkus 4.0.2.1에서 `quarkus.init-and-exit=true`로 마이그레이션만 돌리는 작업은, **Flyway가 실패해도 종료 코드 0으로 끝날 수 있습니다.** 배포 파이프라인은 이를 성공으로 보고 새 버전을 배포합니다.

같은 마이그레이션을 조합마다 20번씩 실패시킨 결과입니다.

| Quarkus | `quarkus-smallrye-fault-tolerance` | 종료 코드 | V2 적용 |
| --- | --- | --- | --- |
| 4.0.2.1 | 있음 | **0** (20/20) | 안 됨 |
| 4.0.2.1 | 없음 | 1 (20/20) | 안 됨 |
| 3.40.2.1 | 있음 | 1 (20/20) | 안 됨 |
| 3.40.2.1 | 없음 | 1 (20/20) | 안 됨 |

- 이 방식으로 마이그레이션을 돌린다면 종료 코드만 믿지 말고, **배포 전에 필요한 스키마 버전이 적용됐는지 DB에서 확인하세요.** 아래에 스크립트가 있습니다.
- fault-tolerance 확장을 빼는 것은 해결책이 아닙니다. 순서가 우연히 바뀔 뿐, 보장되지는 않습니다.

[이슈 #59589](https://github.com/quarkusio/quarkus/issues/59589)로 보고된 문제이고, 수정하는 [PR #59599](https://github.com/quarkusio/quarkus/pull/59599)는 2026년 12월 25일 현재 병합되지 않았습니다. 이날 Maven Central에 있는 4.0과 3.40 계열의 가장 높은 버전은 4.0.2.1과 3.40.2.1이었습니다.

## 실패가 0으로 바뀌는 순서

`init-and-exit`는 초기화가 끝나면 앱을 종료하는 설정입니다. Quarkus의 Kubernetes 확장은 Flyway용 Job을 만들 때 [이 설정을 환경 변수로 넣습니다](https://quarkus.io/guides/init-tasks). 직접 켠 적이 없어도 쓰고 있을 수 있습니다.

시작할 때 두 작업이 실행됩니다. 하나는 Flyway 마이그레이션이고, 다른 하나는 "코드 0으로 끝내라"는 신호를 내는 종료 서비스입니다. Quarkus는 먼저 기록된 예외로 종료 코드를 정합니다.

![Quarkus 4.0.2.1에서 마이그레이션이 실패할 때의 두 순서. 왼쪽은 fault-tolerance가 없는 경우로, Flyway가 먼저 실패해 첫 예외로 기록되고 종료 서비스가 5초를 기다린 뒤 낸 정상 종료 신호는 뒤에 덧붙어 종료 코드가 1이다. 오른쪽은 fault-tolerance가 있는 경우로, 종료 서비스가 먼저 5초를 기다린 뒤 정상 종료 신호를 첫 예외로 기록하고, 그다음 Flyway가 실패하지만 뒤에 덧붙어 종료 코드가 0이다.](/assets/img/architecture/2026-12-25-quarkus-flyway-init-exit-code-ko.svg)

실행 중에도 이 순서가 보입니다. fault-tolerance가 있는 앱을 시작하고 3초 뒤에 스레드 덤프를 떴더니, DB에는 아직 테이블이 없고 `main` 스레드는 종료 서비스에서 기다리고 있었습니다.

```text
"main" ... TIMED_WAITING (parking)
	at java.util.concurrent.CountDownLatch.await(...)
	at io.quarkus.runtime.init.InitializationTaskRecorder.preventFurtherRecorderSteps(InitializationTaskRecorder.java:49)
	at io.quarkus.runtime.init.InitializationTaskRecorder.exitIfNeeded(InitializationTaskRecorder.java:25)
	...
	at io.quarkus.core.service.impl.ServiceGraph.start(ServiceGraph.java:384)
```

종료 서비스는 앱이 멈추기를 최대 5초 기다립니다. 하지만 앱은 아직 시작하는 중이라 이 대기는 늘 시간 초과로 끝나고, 마이그레이션은 그 뒤에야 시작됩니다. 4.0.2.1의 [ServiceGraph](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/core/service/impl/ServiceGraph.java) 소스를 보면 첫 예외만 대표로 남고 이후 예외는 거기에 덧붙습니다. 대표가 정상 종료 신호이면 [종료 코드는 0](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/runtime/ApplicationLifecycleManager.java)입니다.

PR의 설명에 따르면 4.0에서는 종료 서비스가 초기화 작업 뒤에 실행된다는 순서가 지정돼 있지 않습니다. PR은 그 순서를 추가합니다.

## 실습 준비

Java 21 이상, Maven, Bash, PostgreSQL 13 이상이 필요합니다. `psql` 같은 클라이언트뿐 아니라 서버 프로그램인 `initdb`와 `pg_ctl`도 `PATH`에 있어야 하며, root가 아닌 사용자로 실행합니다. 기존 DB를 건드리지 않도록 임시 서버를 따로 띄웁니다.

```sh
mkdir migrate-lab && cd migrate-lab
mkdir -p src/main/resources/db/migration migrate
initdb -D pgdata -U postgres -A trust --locale=C -E UTF8 >/dev/null
pg_ctl -D pgdata -l pg.log -w \
  -o "-p 55439 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
export PGHOST=127.0.0.1 PGPORT=55439 PGUSER=postgres
```

`pom.xml`에서는 `ft` 프로필로 fault-tolerance 확장을 넣고 뺍니다.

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

V1은 주문 두 건을 넣고, V2는 이메일에 유니크 인덱스를 만듭니다. 두 이메일이 같으면 V2가 실패합니다. **같은 빌드로 성공과 실패를 모두 만들려고** 두 번째 이메일을 실행할 때 바꿉니다. `delay`는 오래 걸리는 마이그레이션을 흉내 냅니다.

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

`build.sh`는 네 조합을 한 번씩만 빌드합니다.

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

`run.sh`는 실행할 때마다 DB를 새로 만들고, 종료 코드, 이력 테이블의 버전, 인덱스가 실제로 있는지를 함께 집계합니다.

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

## 네 조합 비교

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

`exit=0 version=1 index=no`가 이 글의 문제입니다. 종료 코드는 성공인데 V2는 적용되지 않았습니다. 성공한 마이그레이션은 네 조합 모두 0이었고 인덱스도 있었습니다.

**결과가 실행마다 흔들리지는 않았습니다.** 4.0.2.1의 두 앱을 Java 25.0.1과 CPU 1개 설정(`-XX:ActiveProcessorCount=1`)으로 5번씩 더 실행하고, 세 번 다시 빌드해도 같았습니다. 시험한 범위에서는 타이밍보다 확장 조합이 결과를 갈랐습니다.

다른 확장으로도 4.0.2.1에서 5번씩 실패시켰습니다. 확장만 추가했고 엔티티, REST 엔드포인트, 스케줄 작업은 만들지 않았습니다.

| 추가한 확장 | 종료 코드 |
| --- | --- |
| rest / smallrye-health / hibernate-orm / scheduler / kubernetes (하나씩) | 1 |
| rest-jackson + hibernate-orm-panache + smallrye-health | 1 |
| 위 조합 + smallrye-fault-tolerance | **0** |

나머지 확장이 안전하다는 뜻은 아닙니다. 순서가 지정되지 않았으니 확장이나 버전이 바뀌면 다시 달라질 수 있습니다.

### 오래 걸리는 마이그레이션은 중간에 끊기나

종료 신호가 먼저 나온다면 긴 마이그레이션이 끝나기 전에 프로세스가 0으로 끝날 수도 있습니다. V2에 12초 대기를 넣어 확인했습니다.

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

끊기지 않았습니다. 이 실습에서는 두 작업이 모두 `main` 스레드에서 차례로 실행돼, 종료 서비스가 먼저여도 마이그레이션이 끝난 뒤에 프로세스가 종료됐습니다. 두 작업이 다른 스레드에서 실행되는 구성은 확인하지 못했습니다.

### DB에 연결하지 못해도 0

아무도 듣지 않는 포트로 접속하게 했습니다.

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

fault-tolerance가 있는 4.0.2.1은 **ERROR나 WARN 한 줄 없이** 0으로 끝났습니다. SQL이 실패하면 Flyway가 ERROR를 남기지만, 여기서는 그것도 없습니다. 로그에서 `ERROR`를 찾는 방법으로는 이 경우를 놓칩니다.

## 배포 스크립트가 실패를 지나치는 모습

`deploy.sh`는 마이그레이션이 0으로 끝나면 배포로 넘어갑니다. 두 번째 인자로 `check`를 주면 그 사이에 스키마를 확인합니다.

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

다음 절의 `check-schema.sh`까지 만든 뒤 실행합니다.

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

첫 번째 실행은 `set -e`가 있는데도 배포까지 갔습니다. 확인 단계를 넣은 두 번째는 멈췄고, 마이그레이션이 성공한 세 번째는 통과했습니다.

Kubernetes에서는 직접 실행하지 않았습니다. [문서](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase)에 따르면 0이 아닌 코드로 끝난 컨테이너가 실패로 처리되고, [Job은 파드가 성공적으로 끝나면 완료됩니다](https://kubernetes.io/docs/concepts/workloads/controllers/job/). 종료 코드가 0이면 Job도 실패를 알 방법이 없습니다.

## 해결: 종료 코드 대신 스키마를 확인하기

`check-schema.sh`는 저장소의 마이그레이션 파일에서 필요한 버전을 뽑아, `flyway_schema_history`에 성공으로 기록됐는지 비교합니다. 하나라도 없거나 이력을 읽지 못하면 실패합니다.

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

실패, 미적용, 성공을 포함해 여섯 가지로 시험했습니다. `failed_row`는 실패 행이 남은 상태, `gap`은 최신 버전만 있고 중간이 빠진 상태를 손으로 만든 것입니다.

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

성공한 DB만 통과했습니다.

이 단계의 종료 코드가 배포를 막아야 의미가 있습니다. CI라면 마이그레이션과 배포 사이에 두고, Job이라면 앱과 확인을 차례로 실행하는 스크립트를 컨테이너 명령으로 씁니다. 이때는 이미지에 Bash와 `psql`, 마이그레이션 파일이 있어야 합니다.

한계도 있습니다.

- 앱과 같은 DB를 보도록 접속 정보를 맞춰야 합니다. 다른 DB를 확인하면 의미가 없습니다.
- 이력에 버전이 있는지만 봅니다. 파일 내용이 바뀌었는지, 인덱스를 나중에 누가 지웠는지는 모릅니다.
- 인자로 준 폴더의 `V*__*.sql`만 봅니다. 마이그레이션 위치가 여러 곳이거나 파일 이름 규칙을 바꿨다면 스크립트도 고쳐야 합니다.
- 반복 마이그레이션(`R__`)과 Java 마이그레이션은 확인하지 않습니다.
- `baseline`으로 시작한 DB에서는 그 이전 버전이 빠졌다고 나옵니다. 기준 버전 이후의 파일만 넘기세요.
- 이력 테이블의 이름이나 스키마를 바꿨다면 쿼리도 고쳐야 합니다.

## 다른 방법과 한계

### Flyway를 앱 밖에서 실행하기

마이그레이션을 Flyway Maven 플러그인으로 옮기면 Quarkus의 시작 순서와 무관해집니다. `migrate/pom.xml`은 같은 SQL 파일을 씁니다.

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

실패는 1, 성공은 0이었습니다. 대신 배포 환경에 Maven과 SQL 파일이 필요하고, Flyway 버전과 설정을 앱과 따로 맞춰야 합니다. Flyway CLI와 Gradle 플러그인은 실행해 보지 않았습니다.

### 앱이 뜰 때 검증하기

새 버전의 앱이 스스로 확인하게 할 수도 있습니다. 마이그레이션은 끄고 검증만 켭니다.

```sh
java -Dquarkus.datasource.jdbc.url=jdbc:postgresql://127.0.0.1:55439/with_check \
  -Dquarkus.init-and-exit=false -Dquarkus.flyway.migrate-at-start=false \
  -Dquarkus.flyway.validate-at-start=true \
  -jar apps/4.0.2.1-ft/quarkus-run.jar
```

적용되지 않은 버전이 있으면 앱이 뜨지 않습니다. 같은 검증을 `init-and-exit`와 함께 쓰면 소용이 없었습니다.

| 4.0.2.1, fault-tolerance 있음 | `init-and-exit=false` | `init-and-exit=true` |
| --- | --- | --- |
| V2가 빠진 DB | 시작 실패, 1 | **0** |
| 빈 DB | 시작 실패, 1 | **0** |
| 모두 적용된 DB | 정상 시작 | 0 |

즉 **마이그레이션 작업이 아니라 실제로 떠 있을 앱에 켜야 합니다.** 이전 버전을 내리기 전에 새 버전이 떴는지 확인하는 배포에서 효과가 있습니다.

`quarkus.flyway.active=false`이면 이 검증도 실행되지 않습니다. V2가 빠진 DB에서도 앱이 떴습니다. Quarkus가 Kubernetes 매니페스트를 만들 때 [앱 쪽에 이 값을 넣으므로](https://github.com/quarkusio/quarkus/blob/4.0.2.1/extensions/flyway/deployment/src/main/java/io/quarkus/flyway/deployment/FlywayProcessor.java) 그 구성에서는 그대로 쓸 수 없습니다.

### 3.40에 머물기

아직 4로 올리지 않았다면 수정판이 나올 때까지 3.40.2.1을 유지하는 것도 방법입니다. 네 조합 비교에서 실패시킨 40번은 모두 1로 끝났습니다. 다만 업그레이드를 미루는 것일 뿐이므로, 올리기 전에 확인 단계를 먼저 넣어 두는 편이 낫습니다.

## Spring Boot라면

같은 문제가 재현되지는 않았습니다. Spring Boot 4.2.1에 `spring-boot-starter-flyway`를 넣고 웹 서버 없이(`spring.main.web-application-type=none`) 같은 SQL을 5번씩 실행했더니, 실패는 모두 1, 성공은 모두 0이었습니다.

그래도 직접 만든 작업에서 다음은 확인할 만합니다.

- 일부러 실패하는 마이그레이션을 넣고 **파이프라인이 실제로 멈추는지** 봅니다.
- `java -jar app.jar | tee migrate.log`처럼 파이프를 쓴다면 `set -o pipefail`이 있어야 합니다. 없으면 `tee`의 종료 코드가 남습니다.
- `check-schema.sh`는 Flyway의 이력 테이블만 읽으므로 PostgreSQL을 쓰는 Spring Boot 앱에도 붙일 수 있습니다.

종료 코드와 실제 결과가 어긋나는 다른 사례로 [통합 테스트를 0개만 실행하고 성공하는 빌드](/ko/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)도 있습니다.

## 정리

- Quarkus 4.0.2.1에서 `init-and-exit`로 마이그레이션을 돌린다면 종료 코드 0을 성공의 증거로 쓰지 않습니다.
- 마이그레이션과 배포 사이에 스키마 버전 확인을 넣고, 실패·미적용·성공을 모두 시험합니다.
- 수정된 버전이 나와도 일부러 실패시켜 본 뒤에 믿습니다.

실습이 끝나면 서버를 멈추고 폴더를 지웁니다.

```sh
pg_ctl -D pgdata -w stop
cd .. && rm -rf migrate-lab
```
