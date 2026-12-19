---
{
  "title": "JDK 21 to 25 migration: Fix String Templates and STR compile errors",
  "description": "Compile the same STR source on JDK 21 and 25 with and without preview, then replace it with string concatenation and compare the output.",
  "language": "en",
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
  "reviewScope": "Self-verified on macOS arm64 with Azul Zulu 21.0.1 and Eclipse Temurin 25.0.1 using identical source, compiler and runtime flag checks, and output comparisons.",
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
If `STR."..."` worked on JDK 21 and fails with `illegal escape character` on JDK 25, you can migrate plain string assembly to `+` concatenation. JDK 25’s `--enable-preview` cannot restore JDK 21 String Templates. The [earlier guide to JDK 21 String Templates](/en/posts/2023-09-23-jdk-21-string-templates/) covers the removal and compares formatting APIs. This lab checks how the same source and the class built on JDK 21 each fail on JDK 25.

## What changed between JDK 21 and 25?

| JDK | String Templates |
| --- | --- |
| 21 | First preview. [JEP 430](https://openjdk.org/jeps/430) |
| 22 | Second preview. [JEP 459](https://openjdk.org/jeps/459) |
| 23 | The third preview proposal was withdrawn and the release omitted the feature. [JEP 465](https://openjdk.org/jeps/465) · [Oracle JDK 23 changes](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-23.html) |
| 24–25 | Unavailable. [Oracle language changes by release](https://docs.oracle.com/en/java/javase/25/language/java-language-changes-release.html) |

![Compile the same STR source on JDK 21 and 25. Enable preview and run it on JDK 21. After checking the JDK 25 compile error, switch to string concatenation and compare the new output on both JDKs with the original.](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-en.svg)

Use the JDK 21 preview run as the baseline, then build the replacement from source on both JDKs.

## Compile and run the same source

The lab ran on macOS arm64 with Azul Zulu 21.0.1 and Eclipse Temurin 25.0.1. In a fresh POSIX shell, set `JDK21` and `JDK25` to the absolute paths of the respective JDK directories containing `bin/javac` and `bin/java`. Run all blocks in order in that shell. Leave `set -e` off because some commands are expected to fail. The first block isolates sources and class files and unsets environment variables that can inject JVM options.

```sh
export LC_ALL=en_US.UTF-8
unset JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS JDK_JAVAC_OPTIONS _JAVA_OPTIONS CLASSPATH
lab=$(mktemp -d /tmp/string-templates.XXXXXX) || exit 1
cd "$lab" || exit 1
mkdir -p preview standard out/preview21 out/no-preview21 out/preview25 \
  out/no-preview25 out/old-release25 out/standard21 out/standard25
```

Save this source as `preview/Report.java`. The project defaults to `Atlas`, and the expression adds two completed tasks and three pending tasks.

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

On JDK 21, compiling without the preview flag reports that preview is disabled. Running the class built with preview also raises `UnsupportedClassVersionError` if the runtime flag is missing. With the flag at both stages, the program printed `Atlas: 5 tasks`. [Oracle JDK 21 preview guide](https://docs.oracle.com/en/java/javase/21/language/preview-language-and-vm-features.html)

```sh
"$JDK21/bin/javac" -version
"$JDK21/bin/javac" --release 21 -d out/no-preview21 preview/Report.java
"$JDK21/bin/javac" --enable-preview --release 21 -d out/preview21 preview/Report.java
"$JDK21/bin/java" -cp out/preview21 Report
"$JDK21/bin/java" --enable-preview -cp out/preview21 Report
```

On JDK 25, the same source produced `illegal escape character` with and without `--enable-preview`. The compiler rejects `--enable-preview --release 21` as an option combination before reading the source. The JDK 21 preview class also raised `UnsupportedClassVersionError` on JDK 25 with `--enable-preview`. Preview compilation and class execution are tied to the corresponding release. [OpenJDK preview rules](https://openjdk.org/jeps/12) · [JDK 25 javac manual](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html)

```sh
"$JDK25/bin/javac" -version
"$JDK25/bin/javac" --release 25 -d out/no-preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 25 -d out/preview25 preview/Report.java
"$JDK25/bin/javac" --enable-preview --release 21 -d out/old-release25 preview/Report.java
"$JDK25/bin/java" --enable-preview -cp out/preview21 Report
```

![Terminal output from the lab. With preview enabled, JDK 21 prints Atlas: 5 tasks. JDK 25 refuses to compile the same source. The string concatenation replacement matches the output for both inputs.](/assets/img/architecture/2026-12-19-jdk21-jdk25-string-templates-migration-terminal.png)

Excerpt from the terminal run, including the output comparison for the replacement below.

## Replace `STR` and compare the output

Save this version as `standard/Report.java`. Parentheses make `(completed + pending)` evaluate as a sum first. Without them, concatenation would append `2` and `3` in order, producing `23`.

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

Compile from source and run on both JDKs. For each input, `diff` compares stdout from the JDK 21 preview run with stdout from each replacement run. The loop stops if it finds a difference.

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

For both inputs, each `diff` returned exit status 0 with no output. These are the two lines printed by the JDK 25 replacement, one per input.

```text
Atlas: 5 tasks
QA 100%: 5 tasks
```

The comparison covers stdout for two inputs with a string and an integer sum. Port and test `FMT` number formatting and custom processor validation or escaping according to their own rules. Use bound parameters for SQL and a serializer for JSON. [JEP 430 processor examples](https://openjdk.org/jeps/430#User-defined-template-processors)
