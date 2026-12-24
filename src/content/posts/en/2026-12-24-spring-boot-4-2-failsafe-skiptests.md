---
{
  "language": "en",
  "translationKey": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "routeSlug": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "title": "After Upgrading to Spring Boot 4.2, -DskipTests Now Runs Integration Tests",
  "description": "With Failsafe 3.6.1 in Spring Boot 4.2, -DskipTests no longer skips integration tests. Compare 4.1.4 and 4.2.1 option by option, then keep the old behavior in the POM and add a CI check.",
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
  "reviewScope": "Ran Spring Boot 4.1.4 and 4.2.1 with Failsafe 3.5.6, 3.6.0, 3.6.1 and 3.7.0 on macOS 27.2.1, Java 21.0.1 and Maven 3.10.0. Also checked the scripts on Maven 3.8.8 and 3.9.5. Did not test deploy, Windows, Linux, custom report paths or parallel builds.",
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

After you upgrade Spring Boot from 4.1 to 4.2, `mvn verify -DskipTests` can start running your integration tests. Boot moves the managed Maven Failsafe plugin from 3.5.6 to 3.6.1, and **since Failsafe 3.6.0, `-DskipTests` skips only unit tests.** This is an [intentional change](https://github.com/apache/maven-surefire/pull/3371), not a bug.

- To skip both, pass **`-DskipTests -DskipITs`**. The result was the same on 4.1.4 and 4.2.1, so you can make this change before you upgrade.
- If changing the commands is hard, two lines in the POM's `<properties>` keep the old behavior.

This affects only Maven projects that meet all of these conditions. Gradle projects are not affected.

- The POM declares `maven-failsafe-plugin`.
- It uses the version set by `spring-boot-starter-parent` instead of its own. The same applies if you moved to 3.6.0 or later yourself.
- You run a command that passes through the integration test phase, such as `verify`, `install` or `deploy`. `mvn package` stops before it.

I ran everything on December 24, 2026, with macOS 27.2.1, Java 21.0.1 and Maven 3.10.0. I also checked both scripts on Maven 3.8.8 and 3.9.5.

## Where the behavior splits

Surefire and Failsafe are two plugins developed in the same repository. Surefire runs unit tests such as `*Test` in the `test` phase. Failsafe runs integration tests such as `*IT` in the `integration-test` phase, after packaging.

![Flow of mvn verify -DskipTests. In the test phase, Surefire skips the unit tests. The package phase builds the jar, and mvn package ends here. In the integration-test phase, the Failsafe version decides. Below 3.6.0, integration tests are skipped. From 3.6.0, Failsafe checks whether skipITs is true: if yes, they are skipped; if no, they run.](/assets/img/architecture/2026-12-24-spring-boot-4-2-failsafe-skiptests-en.svg)

The [3.6 changes page](https://maven.apache.org/surefire/maven-surefire-plugin/whats-new-3-6-x.html) and the [Failsafe documentation](https://maven.apache.org/surefire/maven-failsafe-plugin/examples/skipping-tests.html) both describe this change. The [Spring Boot 4.2 release notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes) list the upgrade to Failsafe 3.6.1, but I found no mention of `-DskipTests` there (checked December 24).

## Set up the lab

You need Java 17 or later, Maven, Bash and Perl.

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

Each test leaves a trace file in `target` when it runs.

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

`run.sh` changes the parent version, builds from `clean`, then uses the trace files and the number of XML reports to decide what ran.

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

## Compare 4.1.4 and 4.2.1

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

`yes/1` means the trace file exists and there is one report. `no/0` means neither exists. `failsafe` is the actual plugin version read from the log.

| Options | 4.1.4 unit | 4.1.4 integration | 4.2.1 unit | 4.2.1 integration |
| --- | --- | --- | --- | --- |
| None | Ran | Ran | Ran | Ran |
| `-DskipTests` | Skipped | Skipped | Skipped | **Ran** |
| `-DskipITs` | Ran | Skipped | Ran | Skipped |
| `-DskipTests -DskipITs` | Skipped | Skipped | Skipped | Skipped |
| `-Dmaven.test.skip=true` | Skipped | Skipped | Skipped | Skipped |

Only the `-DskipTests` row changed. Every exit code was 0, so where the integration tests pass, a longer build may be the only sign. If your deployment job has no test database or external service, the build can fail at this step.

## The cause is the Failsafe version

Keep Boot at 4.2.1 and change only the Failsafe version. Check `mvn package` as well.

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

On the same Boot 4.2.1, version 3.5.6 skipped the integration test, while 3.6.0 through 3.7.0 ran it. With `package`, Failsafe was never invoked. `install -DskipTests` ran the integration test, just like `verify`.

Pinning Failsafe to 3.5.6 also removes the symptom, but it takes you off the version Boot manages. I recommend one of the fixes below instead.

## Fix 1: pass both options

```sh
mvn verify -DskipTests -DskipITs
```

If you have only a few build commands, this is the clearest fix. Pass the options as separate arguments. When I passed `"-DskipTests -DskipITs"` as a single shell argument, both Boot versions ran all the unit and integration tests.

`-Dmaven.test.skip=true` is not an equivalent replacement because it also skips test compilation. When I put a compile error in the integration test, the build failed with `-DskipTests -DskipITs` but succeeded with `-Dmaven.test.skip=true`.

## Fix 2: keep the old behavior in the POM

If many repositories or scripts rely on `-DskipTests`, link the two properties in each POM or in a shared parent POM. Change `<properties>` in `pom.xml` as follows.

```xml
<properties>
  <java.version>17</java.version>
  <skipTests>false</skipTests>
  <skipITs>${skipTests}</skipITs>
</properties>
```

The example in the Failsafe documentation is slightly different. It keeps the `skipTests` default in `<properties>` but puts `skipITs` in the plugin configuration.

```xml
<configuration>
  <skipITs>${skipTests}</skipITs>
</configuration>
```

I applied each approach and ran four commands.

```sh
./run.sh 4.2.1 verify
./run.sh 4.2.1 verify -DskipTests
./run.sh 4.2.1 verify -DskipITs
./run.sh 4.2.1 verify -DskipTests -DskipITs=false
```

| Options | Linked properties: unit / integration | Plugin configuration (documented example): unit / integration |
| --- | --- | --- |
| None | Ran / Ran | Ran / Ran |
| `-DskipTests` | Skipped / Skipped | Skipped / Skipped |
| `-DskipITs` | Ran / Skipped | Ran / **Ran** |
| `-DskipTests -DskipITs=false` | Skipped / Ran | Skipped / **Skipped** |

With the value set directly in the plugin configuration, `-DskipITs` on the command line is ignored, because explicit POM configuration takes precedence over a user property. **That is why I recommend linking the properties.** Builds behave as before by default, and you can still turn only the integration tests off or on.

## Compare intent with results in CI

Instead of checking the options by eye, check that the build did what you intended. `check-its.sh` wraps the build and fails in these cases:

- `run`: no integration tests actually ran. A missing report also fails.
- `skip`: an integration test report was written, or the log does not show that every Failsafe run skipped its tests. This includes builds where Failsafe never ran.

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

Restore `pom.xml` to its original state, then run two passing cases and three failing ones.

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

The third case is the situation in this post. A build that never reaches Failsafe, like the fifth, does not pass either. The script also failed in `run` mode when every integration test was `@Disabled` or only a report from an earlier build was left, and in `skip` mode when only one of two modules skipped its tests.

In a deployment job, put it in front of the build command, for example `./check-its.sh skip ./mvnw -B clean verify -DskipTests -DskipITs`.

It has limits:

- It judges the build after it finishes, so it cannot stop integration tests from running. Wrap `verify`, not `deploy`, so that it stops before anything is deployed. `mvn deploy` goes through the integration test phase again, so pass the same skip options when you run it afterward.
- `run` looks only at the total. It does not notice if a single module ran zero tests.
- It reads log messages, so in `skip` mode a correct build fails if you use `-q` or force colored output.
- I did not test projects with custom report paths or parallel builds with `-T`.

### The opposite problem: zero tests run

Failsafe 3.6.0 had a [bug](https://github.com/apache/maven-surefire/issues/3465) where certain include patterns ran no tests and the build still succeeded. To reproduce it, add this Failsafe configuration and run with 3.6.0.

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

Versions 3.5.6 and 3.6.1 ran one test, but 3.6.0 ran zero and the build succeeded. `check-its.sh run` failed that build. Boot 4.2.0 and 4.2.1 use the fixed 3.6.1, so check this only if you set 3.6.0 yourself.

Maven's `-DfailIfNoTests=true` also failed that build. However, it let a build with a leftover `-DskipITs` pass.

## Summary

- Before you move to 4.2, search your CI and deployment scripts for `skipTests`.
- Add `-DskipITs` wherever you meant to skip integration tests too.
- If there are too many places to fix, link `skipITs` to `${skipTests}` in `<properties>`.

If you use `@Nested` with `@SpringBootTest(classes = ...)`, also check for the [application starting again](/en/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/) after the same upgrade.

Delete the folder when you are done.

```sh
cd .. && rm -rf failsafe-lab
```
