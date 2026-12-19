---
{
  "title": "从 JDK 21 升级到 JDK 25：修复 String Templates 移除后的 STR 编译错误",
  "description": "在 JDK 21 和 25 上用同一份 STR 源码验证预览选项和编译错误，再改用字符串拼接并比较输出。",
  "language": "zh-CN",
  "translationKey": "2026-12-19-jdk21-jdk25-string-templates-migration",
  "routeSlug": "2026-12-19-jdk21-jdk25-string-templates-migration",
  "kind": "post",
  "publishedAt": "2026-12-19T23:57:32+09:00",
  "categories": [
    "jdk"
  ],
  "tags": [
    "jdk21",
    "jdk25",
    "string templates",
    "java migration"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS arm64 上使用 Azul Zulu 21.0.1 和 Eclipse Temurin 25.0.1，自行核对同一份源代码的编译选项、运行选项以及替换前后的输出。",
  "reviewSources": [
    "https://openjdk.org/jeps/430",
    "https://openjdk.org/jeps/459",
    "https://openjdk.org/jeps/465",
    "https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html",
    "https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html",
    "https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html",
    "https://openjdk.org/jeps/12",
    "https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html"
  ]
}
---
如果能在 JDK 21 上运行的 `STR."..."` 到了 JDK 25 就报 `illegal escape character`，可以把普通字符串构造改为 `+` 拼接。JDK 25 的 `--enable-preview` 无法恢复 JDK 21 的 String Templates。[此前的 JDK 21 字符串模板指南](/zh-CN/posts/2023-09-23-jdk-21-string-templates/)介绍了移除过程，并比较了标准格式化 API。这次实验分别验证同一份源代码和 JDK 21 生成的类在 JDK 25 上如何失败。

## JDK 21 到 25 有哪些变化？

| JDK | String Templates |
| --- | --- |
| 21 | 首次预览。[JEP 430](https://openjdk.org/jeps/430) |
| 22 | 第二次预览。[JEP 459](https://openjdk.org/jeps/459) |
| 23 | 第三次预览提案撤回，正式版本未包含该功能。[JEP 465](https://openjdk.org/jeps/465) · [Oracle JDK 23 变更说明](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html) |
| 24–25 | 不支持。[Oracle 各版本语言变更说明](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html) |

![用 JDK 21 和 25 编译同一份 STR 源码。在 JDK 21 上启用预览并运行，在 JDK 25 上确认编译错误后改用字符串拼接，最后将两个 JDK 的新输出与原输出比较。](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-zh-CN.svg)

以 JDK 21 预览功能的运行输出为基准，再分别用两个 JDK 重新编译替换代码。

## 编译并运行同一份源代码

实测环境为 macOS arm64、Azul Zulu 21.0.1 和 Eclipse Temurin 25.0.1。打开一个新的 POSIX shell，将 `JDK21` 和 `JDK25` 分别设为各自 JDK 目录的绝对路径，目录中应有 `bin/javac` 和 `bin/java`。在同一个 shell 中依次执行所有命令块。部分命令预期会失败，请关闭 `set -e`。第一段命令隔离源文件和类文件，并清除可注入 JVM 选项的环境变量。

```sh
export LC_ALL=en_US.UTF-8
unset JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS JDK_JAVAC_OPTIONS _JAVA_OPTIONS CLASSPATH
lab=$(mktemp -d /tmp/string-templates.XXXXXX) || exit 1
cd "$lab" || exit 1
mkdir -p preview standard out/preview21 out/no-preview21 out/preview25 \
  out/no-preview25 out/old-release25 out/standard21 out/standard25
```

将以下源码保存为 `preview/Report.java`。默认项目名是 `Atlas`，表达式将 2 项已完成任务和 3 项待办任务相加。

```java
public class Report {
    public static void main(String[] args) {
        String project = args.length == 0 ? "Atlas" : args[0];
        int completed = 2;
        int pending = 3;
        System.out.println(STR."\{project}: \{completed + pending} tasks");
    }
}
```

在 JDK 21 上，编译时省略预览选项会报错，提示预览功能已禁用。成功编译后，运行时省略预览选项也会触发 `UnsupportedClassVersionError`。两个阶段都加上选项后，程序输出了 `Atlas: 5 tasks`。[Oracle JDK 21 预览功能指南](https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html)

```sh
"$JDK21/bin/javac" -version
"$JDK21/bin/javac" --release 21 -d out/no-preview21 preview/Report.java
"$JDK21/bin/javac" --enable-preview --release 21 -d out/preview21 preview/Report.java
"$JDK21/bin/java" -cp out/preview21 Report
"$JDK21/bin/java" --enable-preview -cp out/preview21 Report
```

在 JDK 25 上编译同一份源码时，无论是否加上 `--enable-preview`，都会报 `illegal escape character`。使用 `--enable-preview --release 21` 时，编译器还没读到源码就拒绝了这组参数。即使启用 `--enable-preview`，JDK 25 运行 JDK 21 生成的预览类也会抛出 `UnsupportedClassVersionError`。预览源码的编译和预览类的运行均受对应发行版本约束。[OpenJDK 预览规则](https://openjdk.org/jeps/12) · [JDK 25 javac 手册](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)

```sh
"$JDK25/bin/javac" -version
"$JDK25/bin/javac" --release 25 -d out/no-preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 25 -d out/preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 21 -d out/old-release25 preview/Report.java
"$JDK25/bin/java" --enable-preview -cp out/preview21 Report
```

![实验的实际终端输出。启用预览后，JDK 21 输出 Atlas: 5 tasks。JDK 25 拒绝编译同一份源码。改用字符串拼接后，两组输入的输出都一致。](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-terminal.png)

实际终端输出的节选，其中也包含下文替换代码的输出比较结果。

## 替换 `STR` 并比较输出

将这个版本保存为 `standard/Report.java`。`(completed + pending)` 中的括号让加法先执行。去掉括号会将 `2` 和 `3` 依次拼接到已有字符串上，得到 `23`。

```java
public class Report {
    public static void main(String[] args) {
        String project = args.length == 0 ? "Atlas" : args[0];
        int completed = 2;
        int pending = 3;
        System.out.println(project + ": " + (completed + pending) + " tasks");
    }
}
```

分别用两个 JDK 重新编译并运行。对每组输入，用 `diff` 将 JDK 21 预览程序的标准输出与两个替换程序各自的标准输出比较。发现差异时退出循环。

```sh
"$JDK21/bin/javac" --release 21 -d out/standard21 standard/Report.java || exit 1
"$JDK25/bin/javac" --release 25 -d out/standard25 standard/Report.java || exit 1

for project in "Atlas" "QA 100%"; do
  "$JDK21/bin/java" --enable-preview -cp out/preview21 Report "$project" > preview21.txt || exit 1
  "$JDK21/bin/java" -cp out/standard21 Report "$project" > standard21.txt || exit 1
  "$JDK25/bin/java" -cp out/standard25 Report "$project" > standard25.txt || exit 1
  diff -u preview21.txt standard21.txt || exit 1
  diff -u preview21.txt standard25.txt || exit 1
  cat standard25.txt
done
```

两组输入的所有 `diff` 都没有输出，退出状态均为 0。下面两行分别是 JDK 25 替换程序对每组输入实际输出的结果。

```text
Atlas: 5 tasks
QA 100%: 5 tasks
```

本实验的等价性仅覆盖这两组输入的标准输出，涉及字符串和整数求和。迁移 `FMT` 的数字格式化、自定义处理器的校验或转义时，需要按各自的规则改写并测试。SQL 使用绑定参数，JSON 使用序列化器。[JEP 430 处理器示例](https://openjdk.org/jeps/430#User-defined-template-processors)
