---
{
  "title": "用 Gradle dependencyInsight 查看 Lombok 版本",
  "description": "查看 Gradle 实际选中的 Lombok 版本，理解 runtimeClasspath 为什么没有匹配结果，并复现、修复缺少注解处理器导致的 getter 编译错误。",
  "language": "zh-CN",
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
  "reviewScope": "对照了 Gradle、Lombok 和 IntelliJ 的官方文档，并用 Gradle 9.9.4 和 JDK 21.0.1 验证了各配置的解析结果、编译失败和恢复过程。",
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
如果在 `runtimeClasspath` 中查不到 Lombok，可以查询同一模块的 `compileClasspath` 和 `annotationProcessor`。Gradle 会报告所查询配置选中的版本。本实验只在 `compileOnly` 和 `annotationProcessor` 中声明 Lombok，因此运行时类路径里没有 Lombok，编译时仍会生成 `getName()`。[Gradle dependencyInsight 文档](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:identifying-reason-dependency-selection) · [Lombok 的 Gradle 配置](https://projectlombok.org/setup/gradle)

[在 Spring Boot 和 IntelliJ 中配置 Lombok 的入门指南](/zh-CN/posts/2023-09-15-springboot-intellij-lombok/)涵盖应用和测试的配置。这里使用纯 Gradle 项目检查解析结果，再删除一行声明，验证 getter 在什么条件下消失。

## 创建最小 Java 项目

实测环境为 macOS（arm64）、JDK 21.0.1、Gradle Wrapper 9.9.4 和 Lombok 1.18.48。将 `JAVA_HOME` 指向 JDK 21 并把它的 `bin` 目录加入 `PATH`，准备 Gradle 9.9.4 用于生成 Wrapper，并确保终端能访问 Maven Central 和 Gradle 分发服务器。创建一个空目录，再添加下面三个文件。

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

`compileOnly` 让源码能够引用 `@Getter` 类型，`annotationProcessor` 让编译过程能够加载 Lombok 处理器。标有 `@Getter` 的 `name` 字段默认会生成 `getName()`。[Gradle Java 插件的依赖配置](https://docs.gradle.org/current/userguide/java_plugin.html#sec:java_plugin_and_dependency_management) · [Lombok @Getter 文档](https://projectlombok.org/features/GetterSetter)

## 查询各配置选中的 Lombok 版本

```bash
gradle wrapper --gradle-version 9.9.4
for cfg in runtimeClasspath compileClasspath annotationProcessor; do
  ./gradlew --console=plain dependencyInsight \
    --dependency org.projectlombok:lombok --configuration "$cfg"
done
```

| 查询配置 | 实测结果 |
| --- | --- |
| `runtimeClasspath` | 无匹配的依赖项 |
| `compileClasspath` | `org.projectlombok:lombok:1.18.48` |
| `annotationProcessor` | `org.projectlombok:lombok:1.18.48` |

Gradle 分别解析了两个配置中的版本。如果项目通过 BOM、依赖约束或插件管理版本，请查看报告首行选中的版本。遇到 `请求版本 -> 选中版本` 时，读取箭头右边的值，再看下方的版本选择原因。多模块项目应查询出错模块，例如运行 `./gradlew :app:dependencyInsight --dependency org.projectlombok:lombok --configuration annotationProcessor`。[Gradle 版本选择原因](https://docs.gradle.org/current/userguide/viewing_debugging_dependencies.html#sec:understanding_the_selection_reasons)

![runtimeClasspath 中没有 Lombok，compileClasspath 和 annotationProcessor 都选中 1.18.48。移除处理器后，getName() 调用无法通过编译，恢复后程序输出 notebook。](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-zh-CN.svg)

图中列出了最初的三项查询结果，以及移除和恢复处理器后编译结果的变化。

## 移除处理器，重现 getter 编译错误

保留两行声明，先编译项目，再仅使用编译后的类运行程序。

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
```

实测编译成功，输出了 `notebook`。接下来只删除 `build.gradle` 中的 `annotationProcessor` 一行，再运行下面的命令。`clean` 会清除上次编译生成的类文件。

```bash
./gradlew --console=plain dependencyInsight \
  --dependency org.projectlombok:lombok --configuration annotationProcessor
./gradlew --console=plain clean compileJava
```

实测处理器配置中已无匹配依赖项。编译器仍能通过 `compileOnly` 读取 `@Getter` 类型，但在调用 `getName()` 的位置报告了以下错误。

```text
error: cannot find symbol
  symbol:   method getName()
  location: class Item
```

恢复删除的 `annotationProcessor` 声明，再次检查结果。

```bash
./gradlew --console=plain clean compileJava
java -cp build/classes/java/main Item
javap -classpath build/classes/java/main Item
```

实测编译成功，程序输出了 `notebook`。`javap` 输出包含 `public java.lang.String getName();`。运行程序时，类路径只包含编译后的类目录。

![实际终端输出。runtimeClasspath 没有匹配的 Lombok 依赖，另外两个配置选中 1.18.48。getName() 编译失败后，恢复构建并运行程序，输出 notebook。](/assets/img/architecture/2026-12-19-gradle-lombok-dependency-insight-terminal.png)

终端截图依次展示了筛选出的输出，包括三项依赖查询、移除处理器后的编译失败，以及恢复后程序的输出。

## 只有 IntelliJ 编辑器把 getter 标红时

请先在相同模块和 JDK 上通过 Wrapper 运行 `clean compileJava`。如果 Wrapper 构建也失败，检查 `annotationProcessor` 选中的版本和项目 JDK。如果只有测试源码出错，请检查 `testCompileOnly`、`testAnnotationProcessor` 和 `compileTestJava`。[Lombok 各源集的配置](https://projectlombok.org/setup/gradle)

如果 Wrapper 构建成功，编辑器仍然标红，请重新加载 Gradle 项目，检查 IntelliJ 的 Gradle JVM 和 Lombok 支持。如果 IntelliJ 自身的构建也失败，请检查该模块的注解处理配置。这里的 IDE 排查依据官方文档，以上实验结果来自 Wrapper 和 JDK 命令。[IntelliJ 注解处理设置](https://www.jetbrains.com/help/idea/annotation-processors-support.html) · [Lombok 的 IntelliJ 支持说明](https://projectlombok.org/setup/intellij)
