---
language: en
translationKey: 2023-09-07-springboot-initializer
routeSlug: 2023-09-07-springboot-initializer
kind: post
categories:
  - springboot
tags:
  - springboot
  - springboot initializer
publishedAt: "2026-10-27T03:48:55+00:00"
title: Create and Test a Gradle Project with Spring Initializr
updatedAt: 2026-12-15T02:53:00.000Z
reviewedAt: "2026-12-13"
reviewStatus: revised
reviewScope: Initializr CLI, Wrapper and HTTP startup checked on macOS.
reviewSources:
  - https://start.spring.io/
  - https://start.spring.io/metadata/client
  - https://docs.spring.io/initializr/docs/current/reference/html/
  - https://docs.spring.io/spring-boot/4.1/system-requirements.html
  - https://docs.gradle.org/current/userguide/gradle_wrapper.html
  - https://docs.spring.io/spring-boot/4.2/system-requirements.html
  - https://docs.gradle.org/current/userguide/compatibility.html
  - https://docs.gradle.org/current/userguide/toolchains.html
description: Generate a Spring Boot project, inspect Java and Gradle settings,
  and test it with the Wrapper. Includes the core files of a working Boot 4.1.2
  project.
---
In Spring Initializr, select **Gradle - Groovy, Java 17, and Spring Web**. Unzip the project, enter the folder containing `gradlew`, run `./gradlew test`, then start the server with `./gradlew bootRun`. The starter has no controller, so HTTP 404 at `/` is expected once the server is running. If Gradle reports a Java version error, [check which JDK the Wrapper uses](#jdk-gradle) first.

The download command uses the default Boot release from [start.spring.io](https://start.spring.io/). The four reference files farther down come from a **Boot 4.1.2, Java 17, Gradle 9.8.2** project generated on October 27, 2026. When generating a new project, keep its own `build.gradle` and Wrapper.

## Processing flow

![Generate, inspect, test workflow](/assets/diagrams/2023-09-07-springboot-initializer-en.svg)

Generate the complete archive before running its Wrapper. A context test and a separately running HTTP application establish different things.

## Choose the project settings

| Setting | Example | Meaning |
| --- | --- | --- |
| Project / Language | Gradle - Groovy / Java | Build tooling and source language |
| Spring Boot | A stable release offered by the service | The four reference files pin 4.1.2 |
| Java / Packaging | 17 / Jar | Source toolchain and packaging |
| Group / Artifact | example / demo | Project identifiers |
| Package name | example.demo | Application package |
| Dependencies | Spring Web | Dependencies for an HTTP endpoint |

Click Generate in the UI or download the archive with the command below. **Confirm each command succeeds before running the next one.** Use an empty working directory to avoid overwriting an existing project.

```sh
curl --fail --show-error --location --get https://start.spring.io/starter.zip \
  --data-urlencode 'type=gradle-project' --data-urlencode 'language=java' \
  --data-urlencode 'baseDir=demo' --data-urlencode 'groupId=example' \
  --data-urlencode 'artifactId=demo' --data-urlencode 'name=Demo' \
  --data-urlencode 'packageName=example.demo' --data-urlencode 'packaging=jar' \
  --data-urlencode 'javaVersion=17' --data-urlencode 'dependencies=web' \
  --output demo.zip
unzip demo.zip
cd demo
java -version
./gradlew --version
./gradlew test
```

If generation returns HTTP 400, check the requested Boot version and dependency IDs before unzipping. To request Boot 4.1.2, add `--data-urlencode 'bootVersion=4.1.2'` to the `curl` command. The service can change the Wrapper version even when the Boot version stays the same. If the service rejects 4.1.2, generate again with the default and use the newly generated files for the exercise. [Current service metadata](https://start.spring.io/metadata/client) · [Initializr reference](https://docs.spring.io/initializr/docs/current/reference/html/)

## Inspect four core generated files

These are the four core files with formatting simplified. The full archive also includes Wrapper scripts, the Wrapper JAR and settings, and resource files. Copying only these four files into an empty directory does not create `./gradlew`.

### `settings.gradle`

```groovy
rootProject.name = 'demo'
```

### `build.gradle`

```groovy
plugins {
    id 'java'
    id 'org.springframework.boot' version '4.1.2'
    id 'io.spring.dependency-management' version '1.1.7'
}
group = 'example'
version = '0.0.1-SNAPSHOT'
java {
    toolchain { languageVersion = JavaLanguageVersion.of(17) }
}
repositories { mavenCentral() }
dependencies {
    implementation 'org.springframework.boot:spring-boot-starter-webmvc'
    testImplementation 'org.springframework.boot:spring-boot-starter-webmvc-test'
    testRuntimeOnly 'org.junit.platform:junit-platform-launcher'
}
tasks.named('test') { useJUnitPlatform() }
```

### `src/main/java/example/demo/DemoApplication.java`

```java
package example.demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DemoApplication.class, args);
    }
}
```

### `src/test/java/example/demo/DemoApplicationTests.java`

```java
package example.demo;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class DemoApplicationTests {
    @Test
    void contextLoads() {}
}
```

The generated Boot 4.1.2 project uses `spring-boot-starter-webmvc` and `spring-boot-starter-webmvc-test`. Start from the configuration generated for your selected release instead of mixing fragments from different Boot generations. The [Boot 4.1 system requirements](https://docs.spring.io/spring-boot/4.1/system-requirements.html) specify Java 17 or later and Gradle 8.x from 8.14 onward, or 9.x.

<span id="jdk-gradle"></span>

## Fix JDK and Gradle errors

`java -version` shows the terminal's Java, while `./gradlew --version` shows the Wrapper version and Gradle's JVM. Run `./gradlew -q javaToolchains` to see detected JDKs and compare them with `JavaLanguageVersion.of(17)` in `build.gradle`. Gradle can run on a different JVM from the JDK used to compile and test your project. [Gradle Java compatibility matrix](https://docs.gradle.org/current/userguide/compatibility.html) · [Gradle Toolchains](https://docs.gradle.org/current/userguide/toolchains.html)

- **Gradle says it needs JVM 17 or later.** Point `JAVA_HOME` at an installed JDK 17 and rerun the Wrapper.
- **`Cannot find a Java installation`** for Java 17 means Gradle could not find the requested toolchain. Install JDK 17 and check that it appears in `javaToolchains`. Gradle may start on JDK 21 while the project still requires 17.
- **`./gradlew: No such file or directory`** means you should check that you are in the extracted `demo` directory. For **`Permission denied`** on Unix-like systems, run `chmod +x gradlew`. In Windows Command Prompt, use `gradlew.bat`.

On macOS with JDK 17 installed, use the commands below in the current shell. On Linux, set `JAVA_HOME` to the path of the installed JDK 17.

```sh
export JAVA_HOME=$(/usr/libexec/java_home -v 17)
export PATH="$JAVA_HOME/bin:$PATH"
java -version
./gradlew --version
./gradlew -q javaToolchains
./gradlew test
```

If an older JDK prevented Gradle 9.x from starting, confirm that `--version` now shows Java 17 and that the test run ends with `BUILD SUCCESSFUL`. If the issue persists only in the IDE, select the same JDK as its Gradle JVM and reload the project.

When selecting **Java 21** in Initializr, check the generated Wrapper before setting `JAVA_HOME`. Gradle 8.4 can compile and test with a detected Java 21 toolchain while Gradle itself runs on Java 17. Gradle 8.5 is the first version that can also run Gradle itself on Java 21. The selected Spring Boot release can require a later Gradle version. [Gradle Java compatibility matrix](https://docs.gradle.org/current/userguide/compatibility.html#java) · [JDK 21 compilation check](/en/posts/2023-09-20-jdk-21-release/#compile-without-preview-flags)

## Distinguish tests from application startup

A passing `contextLoads()` means the test context starts. With no controller yet, a 404 response from `/` does not indicate startup failure. Run the application separately and stop it with Ctrl+C in that terminal.

```sh
./gradlew bootRun
```

Once the startup message appears, send a request from a second terminal.

```sh
curl -i http://localhost:8080/
```

The starter returns HTTP 404. If the connection is refused, check the `bootRun` log for startup and port information. If 8080 is already in use, restart with `./gradlew bootRun --args='--server.port=8081'` and send the request to 8081.

On December 13, 2026, the default download produced Boot 4.2.0 with a Gradle 9.9.4 Wrapper. On macOS the Wrapper rejected JDK 8. After switching to JDK 17, the test passed and `/` returned HTTP 404 after `bootRun`. With 8080 occupied, switching to 8081 restored the same response. Defaults can change, so check the [Spring Boot 4.2 requirements](https://docs.spring.io/spring-boot/4.2/system-requirements.html) and the generated Wrapper.

Commit the generated `build.gradle` and [Gradle Wrapper files](https://docs.gradle.org/current/userguide/gradle_wrapper.html) together.

Continue with [opening the project in IntelliJ and serving HTTP](/en/posts/2023-09-10-springboot-intellij-import/). See [Spring Boot release history and version relationships](/en/posts/2023-09-13-springboot-history/) for why Boot and Framework use different version numbers.

`contextLoads()` checks whether the application context starts. Once you add an HTTP endpoint or code that calls an external API, use the [WebTestClient and MockWebServer examples](/en/posts/2023-09-19-springboot-test-webclient/) to test the corresponding HTTP contract. Keep the dependencies aligned with your project's Spring Boot version.
