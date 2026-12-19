---
{
  "title": "Check the Lombok version with Gradle dependencyInsight",
  "description": "Find the resolved Lombok version, see why runtimeClasspath can omit it, and reproduce a missing getter by removing and restoring annotationProcessor.",
  "language": "en",
  "translationKey": "2026-12-19-gradle-lombok-dependency-insight",
  "routeSlug": "2026-12-19-gradle-lombok-dependency-insight",
  "kind": "post",
  "publishedAt": "2026-12-19T21:15:04+09:00",
  "categories": [
    "gradle"
  ],
  "tags": [
    "gradle",
    "lombok",
    "java"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked official Gradle, Lombok, and IntelliJ documentation and verified resolution, compilation failure, and recovery with Gradle 9.9.4 and JDK 21.0.1.",
  "reviewSources": [
    "https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection",
    "https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management",
    "https://projectlombok.org/setup/gradle",
    "https://projectlombok.org/features/GetterSetter",
    "https://www.jetbrains.com/help/idea/annotation-processors-support.html",
    "https://projectlombok.org/setup/intellij"
  ]
}
---
If Lombok is missing from `runtimeClasspath`, query `compileClasspath` and `annotationProcessor` in the same module. Gradle reports the version selected for the configuration you query. In this lab, Lombok is declared only in `compileOnly` and `annotationProcessor`, so Gradle generates `getName()` even though Lombok is absent from the runtime classpath. [Gradle dependencyInsight documentation](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection) · [Lombok Gradle setup](https://projectlombok.org/setup/gradle)

The [Spring Boot and IntelliJ Lombok setup guide](/en/posts/2023-09-15-springboot-intellij-lombok/) covers application and test setup. This lab uses plain Gradle to inspect resolved versions and removes one declaration to see when the getter goes missing.

## Create a minimal Java project

The lab ran on macOS (arm64) with JDK 21.0.1, Gradle Wrapper 9.9.4, and Lombok 1.18.48. Set `JAVA_HOME` to JDK 21, put its `bin` directory on `PATH`, have Gradle 9.9.4 available to generate the Wrapper, and use a shell with access to Maven Central and the Gradle distribution server. Create an empty directory and add the three files below.

`settings.gradle`

```groovy
rootProject.name = 'lombok-insight-lab'
```

`build.gradle`

```groovy
plugins {
    id 'java'
}

repositories {
    mavenCentral()
}

dependencies {
    compileOnly 'org.projectlombok:lombok:1.18.48'
    annotationProcessor 'org.projectlombok:lombok:1.18.48'
}
```

`src/main/java/Item.java`

```java
import lombok.Getter;

public class Item {
    @Getter
    private final String name = "notebook";

    public static void main(String[] args) {
        System.out.println(new Item().getName());
    }
}
```

`compileOnly` makes the `@Getter` type available to the source code. `annotationProcessor` makes Lombok's processor available during compilation. The default getter for the annotated `name` field is `getName()`. [Gradle Java plugin configurations](https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management) · [Lombok @Getter documentation](https://projectlombok.org/features/GetterSetter)

## Inspect the selected Lombok version in each configuration

```bash
gradle wrapper --gradle-version 9.9.4
for cfg in runtimeClasspath compileClasspath annotationProcessor; do
  ./gradlew --console=plain dependencyInsight \
    --dependency org.projectlombok:lombok --configuration "$cfg"
done
```

| Configuration | Observed result |
| --- | --- |
| `runtimeClasspath` | No matching dependency |
| `compileClasspath` | `org.projectlombok:lombok:1.18.48` |
| `annotationProcessor` | `org.projectlombok:lombok:1.18.48` |

Gradle resolved the version independently for each of the two configurations. If your project uses a BOM, a constraint, or a plugin to manage versions, check the selected version on the first line of the report. When you see `requested version -> selected version`, read the value on the right and check the selection reasons below it. In a multi-module project, scope the task to the failing module, for example `./gradlew :app:dependencyInsight --dependency org.projectlombok:lombok --configuration annotationProcessor`. [Gradle version selection reasons](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:understanding_the_selection_reasons)

![Lombok is absent from runtimeClasspath. compileClasspath and annotationProcessor select 1.18.48. Removing the processor breaks compilation at getName(), and restoring it lets the program print notebook.](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-en.svg)

The diagram shows the three initial query results and what happens to compilation when you remove or restore the processor.

## Remove the processor to reproduce the missing getter

With both declarations in place, compile the code and run it using only the compiled classes.

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
```

The build succeeded and printed `notebook`. Now delete only the `annotationProcessor` line from `build.gradle` and run the commands below. `clean` removes the classes from the previous build.

```bash
./gradlew --console=plain dependencyInsight \
  --dependency org.projectlombok:lombok --configuration annotationProcessor
./gradlew --console=plain clean compileJava
```

The processor configuration had no matching dependency. The compiler could still read the `@Getter` type through `compileOnly`, then reported the following error at the `getName()` call.

```text
error: cannot find symbol
  symbol:   method getName()
  location: class Item
```

Restore the `annotationProcessor` line and check the result again.

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
javap -classpath build/classes/java/main Item
```

Compilation succeeded and printed `notebook`. The `javap` output included `public java.lang.String getName();`. The run command's classpath contained only the compiled classes directory.

![Actual terminal output. runtimeClasspath has no Lombok match, and the other two configurations select 1.18.48. After the getName() compilation failure, the restored build prints notebook.](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-terminal.png)

The terminal capture shows selected output lines in sequence, from the three dependency queries to the failed build and the restored application output.

## When only the IntelliJ editor flags the getter

Start with `clean compileJava` from the Wrapper, using the same module and JDK. If the Wrapper build fails too, check the version selected in `annotationProcessor` and the project's JDK. If only test sources fail, check `testCompileOnly`, `testAnnotationProcessor`, and `compileTestJava`. [Lombok setup by source set](https://projectlombok.org/setup/gradle)

If the Wrapper succeeds and the editor still flags the getter, reload the Gradle project and check IntelliJ's Gradle JVM and Lombok support. If the IntelliJ build also fails, check the annotation processing profile for that module. These IDE checks follow the official documentation. The lab results above come from the Wrapper and JDK commands. [IntelliJ annotation processing settings](https://www.jetbrains.com/help/idea/annotation-processors-support.html) · [Lombok support in IntelliJ](https://projectlombok.org/setup/intellij)
