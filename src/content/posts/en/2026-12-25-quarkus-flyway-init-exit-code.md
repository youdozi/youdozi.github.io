---
{
  "language": "en",
  "translationKey": "2026-12-25-quarkus-flyway-init-exit-code",
  "routeSlug": "2026-12-25-quarkus-flyway-init-exit-code",
  "title": "The Migration Failed but the Deployment Went Ahead: Exit Code 0 from Quarkus 4 init-and-exit",
  "description": "On Quarkus 4.0.2.1, an init-and-exit job can exit with code 0 after a failed Flyway migration, depending on its extensions. See repeated runs of four combinations and a script that checks the schema version before you deploy.",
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
  "reviewScope": "Ran Quarkus 4.0.2.1 and 3.40.2.1 with macOS 27.2.1 (arm64), Java 21.0.1, Maven 3.10.0 and PostgreSQL 17.12. Some checks also used Java 25.0.1 and Spring Boot 4.2.1. Not tested on Kubernetes, as a native image, with the Flyway CLI or with databases other than PostgreSQL.",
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

On Quarkus 4.0.2.1, a job that uses `quarkus.init-and-exit=true` just to run migrations **can exit with code 0 even when Flyway fails.** Your deployment pipeline reads that as success and rolls out the new version.

Here is the same migration, made to fail 20 times in each combination.

| Quarkus | `quarkus-smallrye-fault-tolerance` | Exit code | V2 applied |
| --- | --- | --- | --- |
| 4.0.2.1 | Yes | **0** (20/20) | No |
| 4.0.2.1 | No | 1 (20/20) | No |
| 3.40.2.1 | Yes | 1 (20/20) | No |
| 3.40.2.1 | No | 1 (20/20) | No |

- If you run migrations this way, don't rely on the exit code alone. **Check in the database that the schema versions you need are applied before you deploy.** There is a script for that below.
- Removing the fault-tolerance extension is not a fix. It happens to change the order, but nothing guarantees it.

This is reported as [issue #59589](https://github.com/quarkusio/quarkus/issues/59589). The fix, [PR #59599](https://github.com/quarkusio/quarkus/pull/59599), was not merged as of December 25, 2026. On that day the highest 4.0 and 3.40 versions on Maven Central were 4.0.2.1 and 3.40.2.1.

## How a failure turns into 0

`init-and-exit` stops the application once initialization is done. When the Quarkus Kubernetes extension generates a Job for Flyway, it [sets this option through an environment variable](https://quarkus.io/guides/init-tasks), so you may be using it without having turned it on yourself.

Two things run at startup. One is the Flyway migration. The other is an exit service that signals "stop with code 0". Quarkus picks the exit code from whichever exception was recorded first.

![Two orders when a migration fails on Quarkus 4.0.2.1. Left, without fault-tolerance: Flyway fails first and is recorded as the first exception. The exit service waits 5 seconds, and its clean-exit signal is attached afterwards, so the exit code is 1. Right, with fault-tolerance: the exit service waits 5 seconds first and its clean-exit signal is recorded as the first exception. Flyway then fails, but that failure is only attached, so the exit code is 0.](/assets/img/architecture/2026-12-25-quarkus-flyway-init-exit-code-en.svg)

You can see this order while the application runs. I started the application with fault-tolerance and took a thread dump 3 seconds later. The database had no tables yet, and the `main` thread was waiting in the exit service.

```text
"main" ... TIMED_WAITING (parking)
	at java.util.concurrent.CountDownLatch.await(...)
	at io.quarkus.runtime.init.InitializationTaskRecorder.preventFurtherRecorderSteps(InitializationTaskRecorder.java:49)
	at io.quarkus.runtime.init.InitializationTaskRecorder.exitIfNeeded(InitializationTaskRecorder.java:25)
	...
	at io.quarkus.core.service.impl.ServiceGraph.start(ServiceGraph.java:384)
```

The exit service waits up to 5 seconds for the application to stop. The application is still starting, though, so this wait always times out, and only then does the migration begin. In the 4.0.2.1 source, [ServiceGraph](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/core/service/impl/ServiceGraph.java) keeps the first exception as the main one and attaches later ones to it. If the main one is the clean-exit signal, [the exit code is 0](https://github.com/quarkusio/quarkus/blob/4.0.2.1/core/runtime/src/main/java/io/quarkus/runtime/ApplicationLifecycleManager.java).

According to the PR, nothing in 4.0 says that the exit service must run after the initialization tasks. The PR adds that ordering.

## Set up the lab

You need Java 21 or later, Maven, Bash and PostgreSQL 13 or later. The server programs `initdb` and `pg_ctl` must be on your `PATH`, not just client tools such as `psql`. Run everything as a non-root user. A separate temporary server keeps your existing databases out of it.

```sh
mkdir migrate-lab && cd migrate-lab
mkdir -p src/main/resources/db/migration migrate
initdb -D pgdata -U postgres -A trust --locale=C -E UTF8 >/dev/null
pg_ctl -D pgdata -l pg.log -w \
  -o "-p 55439 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start
export PGHOST=127.0.0.1 PGPORT=55439 PGUSER=postgres
```

In `pom.xml`, the `ft` profile adds the fault-tolerance extension.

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

V1 inserts two orders, and V2 creates a unique index on the email. If the two emails are the same, V2 fails. The second email is set at run time, so **the same build can both succeed and fail**. `delay` imitates a migration that takes a long time.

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

`build.sh` builds each of the four combinations once.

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

`run.sh` creates a new database for every run. It records the exit code, the version in the history table and whether the index really exists, then counts identical results.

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

## Compare the four combinations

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

`exit=0 version=1 index=no` is the problem this article is about. The exit code says success, but V2 was not applied. Successful migrations exited with 0 in all four combinations, and the index was there.

**The result did not vary from run to run.** I ran both 4.0.2.1 applications 5 more times each on Java 25.0.1 and with a single CPU (`-XX:ActiveProcessorCount=1`), and rebuilt them three times. Nothing changed. Within what I tested, the set of extensions decided the result, not timing.

I also made the migration fail 5 times each with other extensions on 4.0.2.1. I only added the extensions. The applications had no entities, REST endpoints or scheduled methods.

| Added extensions | Exit code |
| --- | --- |
| rest / smallrye-health / hibernate-orm / scheduler / kubernetes (one at a time) | 1 |
| rest-jackson + hibernate-orm-panache + smallrye-health | 1 |
| The combination above + smallrye-fault-tolerance | **0** |

This doesn't mean the other extensions are safe. Since the order isn't specified, a different extension or version could change it again.

### Is a long migration cut off?

If the exit signal comes first, the process might exit with 0 before a long migration finishes. I added a 12-second wait to V2 to find out.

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

It wasn't cut off. In this lab both tasks ran one after the other on the `main` thread, so the process ended after the migration even when the exit service went first. I could not check a setup where the two run on different threads.

### 0 even without a database

Next, I pointed the application at a port where nothing was listening.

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

With fault-tolerance, 4.0.2.1 exited with 0 **without a single ERROR or WARN line**. When SQL fails, Flyway at least logs an ERROR. Here you don't even get that, so searching the log for `ERROR` misses this case.

## Watch a deployment script miss the failure

`deploy.sh` goes on to deploy if the migration exits with 0. Pass `check` as the second argument to check the schema in between.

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

Create `check-schema.sh` from the next section first, then run this.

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

The first run reached the deployment despite `set -e`. The second, with the check, stopped. The third, where the migration succeeded, passed.

I did not run this on Kubernetes. According to the [documentation](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-phase), a container that exits with a non-zero code counts as failed, and a [Job is complete once its Pod terminates successfully](https://kubernetes.io/docs/concepts/workloads/controllers/job/). If the exit code is 0, the Job has no way to know about the failure.

## The fix: check the schema, not the exit code

`check-schema.sh` takes the required versions from the migration files in your repository and checks that `flyway_schema_history` records each one as successful. It fails if any is missing or if it can't read the history.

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

I tested six cases, including a failed migration, one that was never applied and a successful one. I set up two of them by hand: `failed_row` has a leftover row for a failed migration, and `gap` has the latest version but is missing an earlier one.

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

Only the fully migrated database passed.

This step helps only if its exit code blocks the deployment. In CI, put it between the migration and the deployment. In a Job, make the container command a script that runs the application and then the check. The image then needs Bash, `psql` and the migration files.

It has limits.

- The connection settings must point to the same database as the application. Checking a different one proves nothing.
- It only looks for versions in the history. It can't tell whether a file has changed or whether someone dropped the index later.
- It only sees `V*__*.sql` files in the directory you pass. If you use several migration locations or custom file naming, adapt the script.
- It doesn't check repeatable migrations (`R__`) or Java migrations.
- On a database that started from a `baseline`, it reports earlier versions as missing. Pass it only the files after the baseline version.
- If you renamed the history table or moved it to another schema, change the query too.

## Other options and their limits

### Run Flyway outside the application

If you move the migration to the Flyway Maven plugin, Quarkus's startup order no longer matters. `migrate/pom.xml` uses the same SQL files.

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

The failure returned 1 and the success returned 0. In exchange, your deployment environment needs Maven and the SQL files, and you have to keep the Flyway version and settings in line with the application yourself. I didn't run the Flyway CLI or the Gradle plugin.

### Validate when the application starts

You can also let the new version check for itself. Turn migration off and validation on.

```sh
java -Dquarkus.datasource.jdbc.url=jdbc:postgresql://127.0.0.1:55439/with_check \
  -Dquarkus.init-and-exit=false -Dquarkus.flyway.migrate-at-start=false \
  -Dquarkus.flyway.validate-at-start=true \
  -jar apps/4.0.2.1-ft/quarkus-run.jar
```

If a version hasn't been applied, the application doesn't start. Combined with `init-and-exit`, the same validation was useless.

| 4.0.2.1 with fault-tolerance | `init-and-exit=false` | `init-and-exit=true` |
| --- | --- | --- |
| Database missing V2 | Fails to start, 1 | **0** |
| Empty database | Fails to start, 1 | **0** |
| Everything applied | Starts normally | 0 |

So **turn it on in the application that will keep running, not in the migration job.** It helps when your rollout confirms that the new version is up before it removes the old one.

With `quarkus.flyway.active=false`, this validation doesn't run either: the application started on the database missing V2. Quarkus [sets that value on the application side](https://github.com/quarkusio/quarkus/blob/4.0.2.1/extensions/flyway/deployment/src/main/java/io/quarkus/flyway/deployment/FlywayProcessor.java) when it generates Kubernetes manifests, so you can't use this option as is in that setup.

### Stay on 3.40

If you haven't moved to 4 yet, you can stay on 3.40.2.1 until a fixed version is out. All 40 failures in the four-way comparison exited with 1. This only postpones the upgrade, though, so it is better to add the check before you upgrade.

## What about Spring Boot?

I could not reproduce the problem there. I ran the same SQL 5 times for each outcome on Spring Boot 4.2.1 with `spring-boot-starter-flyway` and no web server (`spring.main.web-application-type=none`). Every failure exited with 1 and every success with 0.

A few things are still worth checking in a job you built yourself.

- Add a migration that fails on purpose and see **whether the pipeline really stops**.
- If you use a pipe, as in `java -jar app.jar | tee migrate.log`, you need `set -o pipefail`. Without it, you get the exit code of `tee`.
- `check-schema.sh` reads only Flyway's history table, so you can also use it with a Spring Boot application on PostgreSQL.

For another case where the exit code and the real result disagree, see [a build that succeeds while running 0 integration tests](/en/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/).

## Summary

- If you run migrations with `init-and-exit` on Quarkus 4.0.2.1, don't treat exit code 0 as proof of success.
- Add a schema version check between the migration and the deployment, and test it with a failed, an unapplied and a successful migration.
- Once a fixed version is out, make a migration fail on purpose before you trust it.

When you're done, stop the server and delete the folder.

```sh
pg_ctl -D pgdata -w stop
cd .. && rm -rf migrate-lab
```
