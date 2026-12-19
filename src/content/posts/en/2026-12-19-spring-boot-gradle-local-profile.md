---
{
  "title": "Why the local profile is missing from Spring Boot Gradle bootRun",
  "description": "Reproduce a missing local profile in Gradle bootRun and use HTTP responses to check the precedence of --args, environment variables, and JVM system properties.",
  "language": "en",
  "translationKey": "2026-12-19-spring-boot-gradle-local-profile",
  "routeSlug": "2026-12-19-spring-boot-gradle-local-profile",
  "kind": "post",
  "publishedAt": "2026-12-19T20:41:49+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "springboot",
    "gradle",
    "bootrun",
    "spring profiles"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked official Spring Boot, Gradle, and IntelliJ documentation and verified six loopback HTTP responses on macOS with JDK 21.0.1, Spring Boot 4.2.1, and Gradle Wrapper 9.9.4.",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/gradle-plugin/running.html",
    "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order",
    "https://docs.spring.io/spring-boot/reference/features/profiles.html",
    "https://docs.gradle.org/9.9.4/userguide/build_environment.html",
    "https://docs.gradle.org/9.9.4/javadoc/org/gradle/api/tasks/JavaExec.html",
    "https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1",
    "https://www.jetbrains.com/help/idea/program-arguments-and-environment-variables.html",
    "https://www.jetbrains.com/help/idea/run-debug-gradle.html"
  ]
}
---
If `./gradlew bootRun -Dspring.profiles.active=local` leaves the `local` profile inactive, try `./gradlew bootRun --args='--spring.profiles.active=local'`. The `-D` flag sets a system property in the Gradle JVM. `bootRun` launches the application in a separate JVM, and `--args` supplies its startup arguments. [Spring Boot bootRun documentation](https://docs.spring.io/spring-boot/gradle-plugin/running.html) · [Gradle build environment documentation](https://docs.gradle.org/9.9.4/userguide/build_environment.html)

## Set up a profile and a value to check

The lab ran on macOS (arm64) with JDK 21.0.1, Spring Boot 4.2.1, and Gradle Wrapper 9.9.4. Use `JAVA_HOME` pointing to JDK 21 and have `curl` and `unzip` available. Free port 18080 and use a shell without environment variables or JVM options that override profiles or the port. These commands download a temporary project from Spring Initializr and display the Wrapper version. [Spring Boot 4.2.1 release](https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1) · [Initializr project setup guide](/en/posts/2023-09-07-springboot-initializer/)

```bash
lab_dir=$(mktemp -d)
cd "$lab_dir"
curl -fsSG https://start.spring.io/starter.zip \
  --data-urlencode type=gradle-project \
  --data-urlencode language=java \
  --data-urlencode bootVersion=4.2.1 \
  --data-urlencode javaVersion=21 \
  --data-urlencode dependencies=web \
  --data-urlencode groupId=com.example \
  --data-urlencode artifactId=profiles \
  --data-urlencode packageName=com.example.profiles \
  -o project.zip
unzip -q project.zip
./gradlew --version
```

Replace `src/main/java/com/example/profiles/ProfilesApplication.java` with the code below. One diagnostic request reports both the active profiles and the configured value.

```java
package com.example.profiles;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class ProfilesApplication {
    private final Environment environment;

    public ProfilesApplication(Environment environment) {
        this.environment = environment;
    }

    public static void main(String[] args) {
        SpringApplication.run(ProfilesApplication.class, args);
    }

    @GetMapping(value = "/profile-check", produces = "text/plain")
    public String profileCheck() {
        String active = String.join(",", environment.getActiveProfiles());
        return "active=" + (active.isEmpty() ? "(none)" : active) + "\n"
                + "label=" + environment.getRequiredProperty("demo.label") + "\n";
    }
}
```

Replace `src/main/resources/application.properties` with the following. The server binds to loopback.

```properties
server.address=127.0.0.1
server.port=18080
demo.label=base
```

Create `application-local.properties` in the same directory. When `local` is active, this file overrides the base value of `demo.label`. If you set `spring.profiles.active` in a file, put it in the base configuration file. Profile-specific files cannot activate profiles with that property. [Spring Boot profiles documentation](https://docs.spring.io/spring-boot/reference/features/profiles.html)

```properties
demo.label=local
```

![Routes from Gradle to Spring. Bare -D stays in the Gradle JVM. Spring reads app arguments, app JVM properties, and environment variables. If it selects local, the profile file supplies the response label.](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-en.svg)

The diagram shows the order of the three inputs in this lab and how selecting `local` changes the response. [Spring Boot external configuration precedence](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

## Compare four Wrapper invocations

Run these commands one at a time in the first terminal. Once the app starts, send the check request from a second terminal. Press Ctrl+C in the first terminal to stop the app before running the next command.

```bash
./gradlew bootRun
./gradlew bootRun -Dspring.profiles.active=local
./gradlew bootRun --args='--spring.profiles.active=local'
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun
```

```bash
curl -fsSi http://127.0.0.1:18080/profile-check
```

All four requests returned HTTP 200 in the lab. The response bodies contained these lines.

| Invocation | Active profile | Configured value |
| --- | --- | --- |
| Plain `bootRun` | `active=(none)` | `label=base` |
| Gradle with `-Dspring.profiles.active=local` | `active=(none)` | `label=base` |
| App argument `--spring.profiles.active=local` via `--args` | `active=local` | `label=local` |
| `SPRING_PROFILES_ACTIVE=local` | `active=local` | `label=local` |

The endpoint prints `(none)` when `getActiveProfiles()` returns an empty array. Spring uses its default profile in this state. By default, the process that `JavaExec` starts inherits the environment variables. [Spring Boot profiles documentation](https://docs.spring.io/spring-boot/reference/features/profiles.html) · [Gradle JavaExec API](https://docs.gradle.org/9.9.4/javadoc/org/gradle/api/tasks/JavaExec.html)

## Forward a JVM property and reproduce a conflict

To supply a system property to the application JVM, append this block to `build.gradle`. It reads `-PlocalProfile=…` and sets `spring.profiles.active` in the JVM launched by `bootRun` when a value is present. [Spring Boot example for passing system properties](https://docs.spring.io/spring-boot/gradle-plugin/running.html#running-your-application.passing-system-properties)

```groovy
tasks.named('bootRun') {
    def localProfile = providers.gradleProperty('localProfile').orNull
    if (localProfile != null) {
        systemProperty 'spring.profiles.active', localProfile
    }
}
```

Run these two commands in turn and send the same HTTP request for each run. In the first, the app JVM's `local` overrides the environment variable's `qa`. In the second, the app argument's `local` overrides the JVM's `staging` and the environment variable's `qa`. The inputs in this lab rank **app arguments > app JVM system properties > environment variables**. [Spring Boot external configuration precedence](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.order)

```bash
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=local
SPRING_PROFILES_ACTIVE=qa ./gradlew bootRun -PlocalProfile=staging \
  --args='--spring.profiles.active=local'
```

![Captured HTTP output. Bare Wrapper -D yielded active=(none) and label=base. The two conflicting configurations each yielded active=local and label=local.](/assets/img/architecture/2026-12-19-spring-boot-gradle-local-profile-terminal.png)

The capture shows the response status lines and bodies from the lab. For your run, look for **HTTP 200 and both lines below** to confirm that Spring activated `local` and applied its settings file. If you see HTTP 200 with `label=base`, check where the profile setting was sent and which input took precedence. Press Ctrl+C to stop the app after the final check.

```text
active=local
label=local
```

## If the result differs in IntelliJ

Check your run configuration type first. In a **Gradle** configuration, pass `--args='--spring.profiles.active=local'` to the `bootRun` task. In an **Application** configuration that runs the main class directly, choose one of `--spring.profiles.active=local` in **Program arguments**, `-Dspring.profiles.active=local` in **VM options**, or `SPRING_PROFILES_ACTIVE=local` in **Environment variables**. Compare the result with the same HTTP request. The IntelliJ field locations were checked against the official documentation. [IntelliJ Gradle run configuration](https://www.jetbrains.com/help/idea/run-debug-gradle.html) · [IntelliJ application arguments and options](https://www.jetbrains.com/help/idea/program-arguments-and-environment-variables.html) · [Open and run the Spring Boot project in IntelliJ](/en/posts/2023-09-10-springboot-intellij-import/)
