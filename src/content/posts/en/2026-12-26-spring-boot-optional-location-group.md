---
{
  "language": "en",
  "translationKey": "2026-12-26-spring-boot-optional-location-group",
  "routeSlug": "2026-12-26-spring-boot-optional-location-group",
  "title": "The Required Config File Is Missing but the App Starts: Spring Boot optional: and Semicolons",
  "description": "When a semicolon group of config locations starts with optional:, Spring Boot starts even if a required file in it is missing. Reproduce it on four versions and compare how commas, reordering and validation affect precedence.",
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
  "reviewScope": "Ran an app without a web server on Spring Boot 3.5.16, 4.0.11, 4.1.4 and 4.2.1, using macOS 27.2.1 (Apple M2) and JDK 21.0.1. Log levels and shell quoting were checked on 4.2.1 only. Linux, Windows, Docker, Kubernetes, configtree and Spring Cloud Config were not tested.",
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

If a config file without `optional:` is missing, Spring Boot is supposed to fail at startup. But when you group files with a semicolon, as in `optional:file:./local.properties;file:./payment.properties`, the app starts even though `payment.properties` does not exist. **The `optional:` at the front applies to the whole group.**

Here is what happens when `local.properties` exists and `payment.properties` does not. The table shortens them to `local` and `payment`.

| `spring.config.location` | Result |
| --- | --- |
| `optional:local;payment` | **starts** |
| `payment;optional:local` | fails |
| `optional:local,payment` | fails |

**The simplest fix is to replace the semicolon with a comma.** If you also use profile-specific files, though, that can change which value wins. And if you group folders rather than files, a missing folder can go unnoticed even with no `optional:` at all. Both cases are tested below.

The behavior was reported on December 19, 2026 as [Spring Boot issue #53249](https://github.com/spring-projects/spring-boot/issues/53249). When I checked on December 26, the issue was still waiting for triage, with no linked fix and no answer from the Spring team. Whether it is a bug or intended has not been decided. I ran everything below that same day on macOS 27.2.1 (Apple M2) with JDK 21.0.1, using Spring Boot 4.0.11, 4.1.4 and 4.2.1, plus 3.5.16, whose [open source support](https://spring.io/projects/spring-boot#support) has ended. Support for the 4.0 line also ends on December 31, 2026. All four versions gave the same results.

## The cause: the front of the group decides

![How files grouped with semicolons are processed. The group is split at the semicolons and each file is checked. If the file exists, its values are read. If not, Spring Boot checks whether that file is marked optional: and skips it if so. Otherwise it checks whether the group starts with optional:. If it does, even a required file is ignored, and the app starts with only a TRACE log. If it does not, the file is ignored only when on-not-found is ignore; otherwise startup fails with ConfigDataResourceNotFoundException.](/assets/img/architecture/2026-12-26-spring-boot-optional-location-group-en.svg)

The diagram shows the flow for grouped files. The red box is the problem this post is about.

- [`ConfigDataLocation.of()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L156) only checks whether the string starts with `optional:`. It receives the whole string before it is split at the semicolons, so the first file's prefix becomes the flag for the entire group.
- After [`split()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L108), each file has its own flag. A missing `optional:` file is skipped at this point.
- When a required file is missing, [`getNotFoundAction()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataImporter.java#L146) decides whether to fail. It looks at **the flag for the whole group**, not the one for that file.

The sources of `ConfigDataLocation` and `ConfigDataImporter` were identical in 4.0.11, 4.1.4, 4.2.1 and the `main` branch as of December 26.

The documentation says this:

- [Optional locations](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.optional-prefix): if a specified location does not exist, the application does not start. Use `optional:` for a location that may be missing.
- [Location groups](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.location-groups): locations separated by semicolons are all considered at the same level.

I found nothing saying that an `optional:` at the front of a group also covers the rest. The default locations shown in the documentation repeat the prefix on every item, as in `optional:classpath:/;optional:classpath:/config/`. From the documentation alone, it is easy to assume that the prefix applies item by item.

## Reproducing it

You need JDK 17 or later and Maven. The app has no web server, so it does not open a port. Put the files below in an empty folder.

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

`src/main/resources/application.properties` holds the default value that ships in the jar.

```properties
payment.endpoint=sandbox.example.com
```

`src/main/resources/group-start.properties` has no values. It is used later, when comparing the fixes.

```properties
# Intentionally has no values. Listed first, it makes a location group required.
```

Build `target/<version>/app.jar` for each version.

```sh
for v in 3.5.16 4.0.11 4.1.4 4.2.1; do mvn -q -Dboot.version="$v" package; done
```

`cases.sh` starts the app once per notation and records the exit code and the value it read. `present` is a file that exists; `absent` and `missing` do not.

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

This starts the app 46 times per version. Four versions took about two minutes on my machine. Here is the `spring.config.location` part of the output for 4.2.1.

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

- **With `optional:` at the front**, the missing required file went unnoticed whether it came second or third.
- **An `optional:` in the middle or at the end** applied only to its own file. A missing required file still fails.
- `label=null` means that no file was read, so there is no value.

All nine results were the same for `spring.config.additional-location` and `spring.config.import`. The documentation describes semicolon groups only for `spring.config.location`, but `import` splits them the same way. Writing `spring.config.import=optional:present.properties;missing.properties` inside a config file also let the app start.

Next, `spring.config.on-not-found`.

```text
[spring.config.on-not-found]
fail: optional:present ; missing           exit 0  label=present
fail: missing ; optional:present           exit 1  exception=ConfigDataResourceNotFoundException
ignore: optional:present ; missing         exit 0  label=present
ignore: missing ; optional:present         exit 0  label=present
```

The default is `fail` when you do not set it. That is why **setting `fail` explicitly changes nothing.** `ignore` ignores every missing file.

<a id="folders"></a>

## Folders go unnoticed even without optional:

The issue covers only files, but folders (locations ending in `/`) turned out to be checked even less strictly.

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

There is no `optional:` in `present-dir/ ; missing-dir/`, yet the app started. Putting the required folder first did not help either. Required folders are checked separately at the end, in [`checkMandatoryLocations()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataEnvironment.java#L371), and if any file in the group was loaded, the whole group counts as found. One existing folder is enough even if it is empty, as `empty-dir/ ; missing-dir/` shows.

With a comma, a missing folder makes startup fail. But **a folder that exists and is empty still passes.** If the folder was created but the files never arrived, a comma does not catch it.

I also checked profile-specific files.

```text
[profile prod]
present (no present-prod)                  exit 0  label=present
optional:present ; application-prod        exit 0  label=present
application-prod ; optional:present        exit 1  exception=ConfigDataResourceNotFoundException
```

- With the `prod` profile active, a missing `present-prod.properties` is not an error. Profile-specific files are only read if they exist.
- If you list `application-prod.properties` as a location yourself, it behaves like any other file. Grouped behind an `optional:` file, it also goes unnoticed.

## Why this is risky

If the jar contains a default, the app simply uses it when the required file is missing. Section `[4]` of the script in the next part shows this. The app used `live.example.com` when `payment.properties` was there. Without the file, it **started with `sandbox.example.com` and no error**. All values are fake.

The logs do not help much. I tried different log levels on 4.2.1: the missing file did not appear at INFO or DEBUG, nor with `--debug`. You need `--trace`, or TRACE for this package:

```sh
(cd work/4.2.1 && java -jar ../../target/4.2.1/app.jar \
  --spring.config.location='optional:file:./present.properties;file:./missing.properties' \
  --logging.level.org.springframework.boot.context.config=trace)
```

```text
TRACE ... ConfigDataImporter  : Ignoring missing config data resource 'file [missing.properties]' via location 'optional:file:./present.properties;file:./missing.properties'
```

The message you get when startup does fail also needs care. This is what `missing ; optional:present` printed.

```text
Description:

Config data resource 'file [missing.properties]' via location 'file:./missing.properties;optional:file:./present.properties' does not exist

Action:

Check that the value 'file:./missing.properties;optional:file:./present.properties' is correct, or prefix it with 'optional:'
```

If you follow the suggestion and put `optional:` in front of that value, **the whole group becomes optional.** That is exactly the problem described here.

<a id="fixes"></a>

## Comparing the fixes

`fixes.sh` tests four notations: whether each one catches the missing file, and which value wins when both files set the same property. It also uses `check-files.sh`, which checks files before the app starts.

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

Sections `[1]` to `[3]` come down to this:

| Notation | `payment` is missing | Both set the same property | `local-prod` exists too |
| --- | --- | --- | --- |
| `optional:local;payment` (original) | **starts** | `payment` | `local-prod` |
| `payment;optional:local` | fails | **`local`** | `local-prod` |
| `optional:local,payment` | fails | `payment` | **`payment`** |
| `group-start;optional:local;payment` | fails | `payment` | `local-prod` |

- **Use a comma**: this is one of the two workarounds suggested in the issue. Without profile-specific files, precedence stays the same, and it works for folders too. With profile-specific files, it changes. A group reads all the regular files first and then the profile-specific ones. With a comma, each location is read on its own, so `payment`, listed later, beats `local-prod`.
- **Put the required file first**: this is the other workaround from the issue. Later files win, so **values change if both files set the same property.** It does not work for folders.
- **Start the group with a required file that has no values**: `group-start.properties` is in the jar, so it always exists and makes the group required. It sets nothing, so precedence among the other files stays the same, and a missing file is caught. This does not work for folders either.

Do not use the jar's `application.properties` for this. In `[6]`, adding it to an `additional-location` group made **the jar's default override** `from-cwd`, the value set by `application.properties` in the current folder, because additional locations take precedence over the default ones. With `spring.config.location`, profile-specific files are the problem. On 4.2.1, I added an `application-prod.properties` to the jar and ran with `prod`, and its value beat the one in `payment.properties`. In both cases, `group-start.properties` kept the original value.

### Validate required values at startup

`Payment` in `App.java` checks two values with `@Validated` and `@NotBlank`. Section `[4]` shows both the benefit and the limit.

- `payment.api-key` has no default, so without the file, startup failed with `ConfigurationPropertiesBindException`.
- With the API key supplied through an environment variable, **the app started again, and the address was `sandbox.example.com`.** The jar's default had filled in `payment.endpoint`, so it was not blank.

To rely on validation, do not give a default to any property that must be changed in production.

### Check the files in the deployment script

`check-files.sh` stops with exit code 1 before the app starts if a file is missing. It does not depend on how Spring Boot interprets locations, and you can name the exact files that must be in a folder. The cost is a file list you maintain separately from the configuration.

## Finding it in your own configuration

`find-groups.sh` searches folders for groups that can hide a missing item. It prints required files in groups that start with `optional:`, and required folders in any group, then exits with code 1. A wrong path gives exit code 2.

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

Try it on four sample files.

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

`start.sh` puts the required file first, so it is not listed. **Exit code 0 does not prove that you have no risky groups.** The script misses values built from variables, split over several lines, containing a path with spaces, or injected by a deployment tool. It also misses YAML lists in brackets, such as `[optional:a.properties;b.properties]`, and groups that mix files and folders without a prefix such as `file:`. Check those in the environment where the app actually runs.

**Environment variables behave the same way.** In `[7]`, the app also started with the group in `SPRING_CONFIG_LOCATION`, and failed once I switched to a comma. You can set the same variable for a container, but I did not run this in Docker or Kubernetes.

**In a shell, you need quotes.** Without them, the shell ends the command at the semicolon.

```sh
# wrong: no quotes around the value
java -jar app.jar --spring.config.location=file:./present.properties;file:./missing.properties
```

In both bash and zsh, the app received only the first file and started normally. The shell then tried to run the rest as a command, reported that `file:./missing.properties` was not found, and returned exit code 127. With a server that keeps running, you will not see that error until the app exits.

## Summary

1. Find location settings that contain a semicolon, with `find-groups.sh` or a plain search.
2. If you do not use profile-specific files, switch to a comma. If you do, compare the values as in `[2]`. If the group contains only files, you can also start it with a required file that has no values, like `group-start.properties`.
3. Do not give defaults to values that must change in production, and validate them at startup. If you use folders, have the deployment script check the files inside them.

For which of command-line arguments, environment variables and system properties wins, see [why bootRun ignores the local profile](/en/posts/2026-12-19-spring-boot-gradle-local-profile/).

I tested only on macOS with JDK 21.0.1. I did not check Linux, Windows, `configtree:` locations or other configuration sources such as Spring Cloud Config. The behavior may change once the issue is handled, so run `cases.sh` again when you upgrade.
