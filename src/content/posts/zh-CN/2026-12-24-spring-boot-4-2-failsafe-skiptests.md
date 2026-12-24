---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "routeSlug": "2026-12-24-spring-boot-4-2-failsafe-skiptests",
  "title": "升级到 Spring Boot 4.2 后，加了 -DskipTests 仍会运行集成测试",
  "description": "Spring Boot 4.2 使用的 Failsafe 3.6.1 中，-DskipTests 不再跳过集成测试。本文逐项对比 4.1.4 与 4.2.1，并给出保持原有行为的 POM 配置和 CI 检查脚本。",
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
  "reviewScope": "在 macOS 27.2.1、Java 21.0.1、Maven 3.10.0 上运行了 Spring Boot 4.1.4 和 4.2.1，以及 Failsafe 3.5.6、3.6.0、3.6.1、3.7.0。脚本也在 Maven 3.8.8 和 3.9.5 上确认过。未测试 deploy、Windows、Linux、自定义报告路径和并行构建。",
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

把 Spring Boot 从 4.1 升级到 4.2 后，`mvn verify -DskipTests` 可能会开始运行集成测试。Boot 管理的 Maven Failsafe 插件从 3.5.6 升到了 3.6.1，而**从 Failsafe 3.6.0 起，`-DskipTests` 只跳过单元测试。** 这是[有意的变更](https://github.com/apache/maven-surefire/pull/3371)，不是 bug。

- 想两种测试都跳过，请同时传入 **`-DskipTests -DskipITs`**。它在 4.1.4 和 4.2.1 上结果相同，可以在升级前就先改好。
- 如果不方便改命令，在 POM 的 `<properties>` 中加两行即可保持原来的行为。

只有同时满足以下条件的 Maven 项目才会受影响，与 Gradle 项目无关。

- POM 中声明了 `maven-failsafe-plugin`。
- 没有自己指定版本，而是使用 `spring-boot-starter-parent` 设定的版本。自行升级到 3.6.0 或更高版本时也一样。
- 使用 `verify`、`install`、`deploy` 这类会经过集成测试阶段的命令。`mvn package` 在此之前就结束了。

运行结果于 2026 年 12 月 24 日在 macOS 27.2.1、Java 21.0.1、Maven 3.10.0 上取得。两个脚本也在 Maven 3.8.8 和 3.9.5 上确认过。

## 差异出在哪里

Surefire 和 Failsafe 是在同一个仓库中开发的两个插件。Surefire 在 `test` 阶段运行 `*Test` 之类的单元测试，Failsafe 则在打包之后的 `integration-test` 阶段运行 `*IT` 之类的集成测试。

![mvn verify -DskipTests 的执行流程。test 阶段，Surefire 跳过单元测试；package 阶段生成 jar，mvn package 到此结束。integration-test 阶段由 Failsafe 版本决定：低于 3.6.0 时跳过集成测试；3.6.0 及以上时检查 skipITs 是否为 true，是则跳过，否则运行集成测试。](/assets/img/architecture/2026-12-24-spring-boot-4-2-failsafe-skiptests-zh-CN.svg)

[3.6 变更说明](https://maven.apache.org/surefire/maven-surefire-plugin/whats-new-3-6-x.html)和 [Failsafe 文档](https://maven.apache.org/surefire/maven-failsafe-plugin/examples/skipping-tests.html)都写明了这一变更。而 [Spring Boot 4.2 发布说明](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.2-Release-Notes)只列出了升级到 Failsafe 3.6.1，没有找到关于 `-DskipTests` 的说明（12 月 24 日确认）。

## 准备实验

需要 Java 17 或更高版本、Maven、Bash 和 Perl。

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

两个测试运行时都会在 `target` 中留下痕迹文件。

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

`run.sh` 会切换父 POM 的版本，从 `clean` 开始构建，再根据痕迹文件和 XML 报告数量判断测试是否运行过。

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

## 对比 4.1.4 和 4.2.1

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

`yes/1` 表示痕迹文件存在且有 1 份报告，`no/0` 表示两者都没有。`failsafe` 是从日志中读取的实际插件版本。

| 选项 | 4.1.4 单元 | 4.1.4 集成 | 4.2.1 单元 | 4.2.1 集成 |
| --- | --- | --- | --- | --- |
| 无 | 运行 | 运行 | 运行 | 运行 |
| `-DskipTests` | 跳过 | 跳过 | 跳过 | **运行** |
| `-DskipITs` | 运行 | 跳过 | 运行 | 跳过 |
| `-DskipTests -DskipITs` | 跳过 | 跳过 | 跳过 | 跳过 |
| `-Dmaven.test.skip=true` | 跳过 | 跳过 | 跳过 | 跳过 |

只有 `-DskipTests` 这一行发生了变化。所有退出码都是 0，所以在集成测试能通过的环境里，除了构建变慢，很难察觉到异常。如果部署任务中没有测试用的数据库或外部服务，构建可能会在这一步失败。

## 原因是 Failsafe 的版本

保持 Boot 4.2.1 不变，只切换 Failsafe 版本，同时确认 `mvn package` 的行为。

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

同样是 Boot 4.2.1，使用 3.5.6 时会跳过，使用 3.6.0 到 3.7.0 时则会运行。执行 `package` 时根本没有调用 Failsafe。`install -DskipTests` 与 `verify` 一样，运行了集成测试。

把 Failsafe 固定在 3.5.6 也能消除这个现象，但会偏离 Boot 管理的版本，因此更推荐下面的方法。

## 解决方法 1：同时传入两个选项

```sh
mvn verify -DskipTests -DskipITs
```

如果构建命令只有几处，这种方法最清楚。两个选项必须分开传递。在 shell 中把 `"-DskipTests -DskipITs"` 作为一个参数传入时，两个 Boot 版本都运行了全部单元测试和集成测试。

`-Dmaven.test.skip=true` 不是等价的替代方案，因为它连测试编译也会跳过。在集成测试中加入一个编译错误后，使用 `-DskipTests -DskipITs` 时构建失败，使用 `-Dmaven.test.skip=true` 时却成功了。

## 解决方法 2：在 POM 中保持原来的行为

如果有很多仓库或脚本依赖 `-DskipTests`，可以在各自的 POM 或公共父 POM 中把两个属性关联起来。将 `pom.xml` 的 `<properties>` 改成下面这样。

```xml
<properties>
  <java.version>17</java.version>
  <skipTests>false</skipTests>
  <skipITs>${skipTests}</skipITs>
</properties>
```

Failsafe 文档中的示例略有不同：`skipTests` 的默认值放在 `<properties>` 中，`skipITs` 则写在插件配置里。

```xml
<configuration>
  <skipITs>${skipTests}</skipITs>
</configuration>
```

分别应用这两种方式，并运行四条命令。

```sh
./run.sh 4.2.1 verify
./run.sh 4.2.1 verify -DskipTests
./run.sh 4.2.1 verify -DskipITs
./run.sh 4.2.1 verify -DskipTests -DskipITs=false
```

| 选项 | 用属性关联：单元 / 集成 | 插件配置（文档示例）：单元 / 集成 |
| --- | --- | --- |
| 无 | 运行 / 运行 | 运行 / 运行 |
| `-DskipTests` | 跳过 / 跳过 | 跳过 / 跳过 |
| `-DskipITs` | 运行 / 跳过 | 运行 / **运行** |
| `-DskipTests -DskipITs=false` | 跳过 / 运行 | 跳过 / **跳过** |

如果直接在插件配置中写值，命令行上的 `-DskipITs` 会被忽略，因为 POM 中的显式配置优先于用户属性。**所以推荐用属性关联。** 平时的行为和以前一样，需要时也可以单独关闭或开启集成测试。

## 在 CI 中核对意图与结果

与其靠肉眼核对选项，不如确认构建是否符合预期。`check-its.sh` 会包装并执行构建命令，在以下情况下失败：

- `run`：实际运行的集成测试为 0 个。没有报告也算失败。
- `skip`：生成了集成测试报告，或者无法从日志确认 Failsafe 的每次执行都跳过了测试，包括 Failsafe 根本没有执行的情况。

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

把 `pom.xml` 恢复到最初的状态，然后运行两种正常情况和三种失败情况。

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

第三种就是本文讨论的情况。像第五种那样没有执行到 Failsafe 的构建，也不会被放行。此外，在 `run` 模式下，集成测试全部带有 `@Disabled` 或只剩下上一次构建的报告时，以及在 `skip` 模式下，两个模块中只有一个跳过测试时，脚本也都判为失败。

在部署任务中，把它放在构建命令前面即可，例如 `./check-its.sh skip ./mvnw -B clean verify -DskipTests -DskipITs`。

它也有局限：

- 判断在构建结束之后进行，因此无法阻止集成测试运行。应该用它包装 `verify` 而不是 `deploy`，这样才能在部署之前停下来。`mvn deploy` 会再次经过集成测试阶段，因此随后执行时也要传入相同的跳过选项。
- `run` 只看总数，无法发现某一个模块运行了 0 个测试。
- 它依赖日志文本，所以在 `skip` 模式下使用 `-q` 或强制彩色输出时，正常的构建也会失败。
- 没有测试过修改了报告路径的项目，以及使用 `-T` 的并行构建。

### 相反的情况：运行了 0 个测试

Failsafe 3.6.0 有一个 [bug](https://github.com/apache/maven-surefire/issues/3465)：使用某些 include 模式时，一个测试都没有运行，构建却显示成功。在 Failsafe 中加入以下配置，并使用 3.6.0 运行即可复现。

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

3.5.6 和 3.6.1 运行了 1 个测试，而 3.6.0 运行了 0 个，构建仍然成功。`check-its.sh run` 将这次构建判为失败。Boot 4.2.0 和 4.2.1 使用的是已修复的 3.6.1，因此只有自行指定 3.6.0 时才需要检查。

Maven 的 `-DfailIfNoTests=true` 也能让这次构建失败。不过，对于误留了 `-DskipITs` 的构建，它会直接放行。

## 总结

- 升级到 4.2 之前，在 CI 和部署脚本中搜索 `skipTests`。
- 在原本也想跳过集成测试的地方加上 `-DskipITs`。
- 如果要改的地方太多，就在 `<properties>` 中把 `skipITs` 关联到 `${skipTests}`。

如果同时使用 `@SpringBootTest(classes = ...)` 和 `@Nested`，也请检查同一次升级带来的[应用再次启动问题](/zh-CN/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)。

实验结束后删除文件夹。

```sh
cd .. && rm -rf failsafe-lab
```
