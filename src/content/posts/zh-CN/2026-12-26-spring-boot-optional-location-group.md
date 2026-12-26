---
{
  "language": "zh-CN",
  "translationKey": "2026-12-26-spring-boot-optional-location-group",
  "routeSlug": "2026-12-26-spring-boot-optional-location-group",
  "title": "必需的配置文件不存在，应用却启动了：Spring Boot optional: 与分号的陷阱",
  "description": "用分号组合的配置位置如果以 optional: 开头，即使后面的必需文件不存在，Spring Boot 也会启动。本文在四个版本上复现，并比较逗号、调整顺序和启动校验对优先级的影响。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）和 JDK 21.0.1 上，用 Spring Boot 3.5.16、4.0.11、4.1.4、4.2.1 运行了没有 Web 服务器的应用。日志级别和 shell 引号只在 4.2.1 上确认。没有测试 Linux、Windows、Docker、Kubernetes、configtree 和 Spring Cloud Config。",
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

没有加 `optional:` 的配置文件如果不存在，Spring Boot 应该启动失败。但如果像 `optional:file:./local.properties;file:./payment.properties` 这样用分号组合，即使 `payment.properties` 不存在，应用也会启动。原因是**最前面的 `optional:` 会作用于整个组**。

下面是 `local.properties` 存在、`payment.properties` 不存在时的结果。表中简写为 `local` 和 `payment`。

| `spring.config.location` | 结果 |
| --- | --- |
| `optional:local;payment` | **启动** |
| `payment;optional:local` | 失败 |
| `optional:local,payment` | 失败 |

**最简单的办法是把分号换成逗号。** 不过，如果同时使用特定 profile 的文件，优先级可能会变。另外，如果组合的是文件夹而不是文件，那么即使完全没有 `optional:`，也会漏掉缺失的文件夹。这两种情况下文都会验证。

这个行为于 2026 年 12 月 19 日以 [Spring Boot issue #53249](https://github.com/spring-projects/spring-boot/issues/53249) 报告。我在 12 月 26 日查看时，该 issue 仍在等待分类，没有关联的修复 PR，Spring 团队也没有回复。它是缺陷还是有意为之，目前尚无定论。下面的结果是我当天在 macOS 27.2.1（Apple M2）和 JDK 21.0.1 上实际运行得到的，版本为 Spring Boot 4.0.11、4.1.4、4.2.1，以及[开源支持](https://spring.io/projects/spring-boot#support)已经结束的 3.5.16。4.0 系列的支持也将于 2026 年 12 月 31 日结束。四个版本的结果完全相同。

## 原因：整组是否可选由最前面决定

![用分号组合的文件的处理顺序。先按分号拆分，再逐个检查文件。文件存在就读取其中的值；不存在则看该文件是否带有 optional:，带有就跳过。如果没有，再看整组是否以 optional: 开头，如果是，即使是必需文件也会被忽略，应用照常启动，只留下 TRACE 日志。如果不是，只有 on-not-found 为 ignore 时才忽略并启动，否则以 ConfigDataResourceNotFoundException 启动失败。](/assets/img/architecture/2026-12-26-spring-boot-optional-location-group-zh-CN.svg)

图中是组合文件时的流程，红色方框就是本文讨论的问题。

- [`ConfigDataLocation.of()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L156) 只看字符串是否以 `optional:` 开头。它收到的是按分号拆分之前的整个字符串，所以第一个文件的前缀就成了整组的标记。
- 经过 [`split()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataLocation.java#L108) 拆分后，每个文件都有自己的标记。带 `optional:` 的文件如果不存在，会在这一步跳过。
- 必需文件不存在时，由 [`getNotFoundAction()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataImporter.java#L146) 决定是否失败。它看的不是该文件的标记，而是**整组的标记**。

在 4.0.11、4.1.4、4.2.1 和 12 月 26 日的 `main` 分支中，`ConfigDataLocation` 与 `ConfigDataImporter` 的源码完全相同。

官方文档是这样说明的：

- [可选位置](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.optional-prefix)：指定的位置不存在时，应用不会启动。允许缺失的位置要加上 `optional:`。
- [位置组](https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.files.location-groups)：用分号分隔的位置都视为同一级别。

我没有找到“组最前面的 `optional:` 也作用于其余位置”的说明。文档中列出的默认位置也是每一项都带有 `optional:`，例如 `optional:classpath:/;optional:classpath:/config/`。只看文档，很容易理解为逐项生效。

## 复现

需要 JDK 17 或更高版本，以及 Maven。应用没有 Web 服务器，不会打开端口。请把下面的文件放进一个空文件夹。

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

`src/main/resources/application.properties` 中写入会打包进 jar 的默认值。

```properties
payment.endpoint=sandbox.example.com
```

`src/main/resources/group-start.properties` 是没有任何值的文件，后面比较对策时会用到。

```properties
# Intentionally has no values. Listed first, it makes a location group required.
```

为每个版本生成 `target/<版本>/app.jar`。

```sh
for v in 3.5.16 4.0.11 4.1.4 4.2.1; do mvn -q -Dboot.version="$v" package; done
```

`cases.sh` 对每种写法都重新启动一次应用，记录退出码和读到的值。`present` 是存在的文件，`absent` 和 `missing` 是不存在的文件。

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

每个版本会启动应用 46 次。在我的环境中，四个版本大约用了 2 分钟。下面是 4.2.1 输出中 `spring.config.location` 的部分。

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

- **最前面是 `optional:` 时**，必需文件无论排在第二还是第三，缺失都没有被发现。
- **中间或末尾的 `optional:`** 只作用于自己的文件。必需文件不存在时仍会失败。
- `label=null` 表示没有读到任何文件，所以没有值。

`spring.config.additional-location` 和 `spring.config.import` 的九项结果也完全相同。文档只在 `spring.config.location` 部分介绍了分号组合，但 `import` 也会以同样的方式拆分。在配置文件中写 `spring.config.import=optional:present.properties;missing.properties`，应用同样会启动。

下面是更改 `spring.config.on-not-found` 的结果。

```text
[spring.config.on-not-found]
fail: optional:present ; missing           exit 0  label=present
fail: missing ; optional:present           exit 1  exception=ConfigDataResourceNotFoundException
ignore: optional:present ; missing         exit 0  label=present
ignore: missing ; optional:present         exit 0  label=present
```

不指定时默认就是 `fail`，所以**明确写上 `fail` 也不会有任何变化。** `ignore` 会忽略所有缺失的文件。

<a id="folders"></a>

## 文件夹即使没有 optional: 也会漏掉

issue 中只提到了文件，而文件夹（以 `/` 结尾的位置）的检查更宽松。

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

`present-dir/ ; missing-dir/` 中没有 `optional:`，应用却启动了。把必需的文件夹放在前面也一样。必需的文件夹最后由 [`checkMandatoryLocations()`](https://github.com/spring-projects/spring-boot/blob/v4.2.1/core/spring-boot/src/main/java/org/springframework/boot/context/config/ConfigDataEnvironment.java#L371) 单独检查，但只要从组中读到了任何一个文件，整组就算已找到。像 `empty-dir/ ; missing-dir/` 这样，只要有一个文件夹存在，即使是空的，结果也一样。

用逗号分隔时，缺少文件夹会导致启动失败。但是，**文件夹只要存在，即使是空的也能通过。** 如果只创建了文件夹而文件没有部署进去，逗号也拦不住。

我也检查了特定 profile 的文件。

```text
[profile prod]
present (no present-prod)                  exit 0  label=present
optional:present ; application-prod        exit 0  label=present
application-prod ; optional:present        exit 1  exception=ConfigDataResourceNotFoundException
```

- 启用 `prod` profile 时，缺少 `present-prod.properties` 不算错误。特定 profile 的文件本来就是存在时才读取。
- 如果把 `application-prod.properties` 直接写成位置，它就和普通文件一样。放在带 `optional:` 的文件后面组合时，同样会漏掉。

## 危险在哪里

即使必需文件缺失，只要 jar 里有默认值，应用就会用默认值运行。下一节脚本中的 `[4]` 就是这种情况。有 `payment.properties` 时应用使用 `live.example.com`，文件缺失时却**没有报错，直接用 `sandbox.example.com` 启动**。所有值都是虚构的。

通过日志也不容易发现。我在 4.2.1 上调整了日志级别，INFO 和 DEBUG 都没有出现缺失的文件，`--debug` 也一样。需要加上 `--trace`，或者像下面这样把级别降到 TRACE。

```sh
(cd work/4.2.1 && java -jar ../../target/4.2.1/app.jar \
  --spring.config.location='optional:file:./present.properties;file:./missing.properties' \
  --logging.level.org.springframework.boot.context.config=trace)
```

```text
TRACE ... ConfigDataImporter  : Ignoring missing config data resource 'file [missing.properties]' via location 'optional:file:./present.properties;file:./missing.properties'
```

反过来，正确失败时的提示也要小心。下面是 `missing ; optional:present` 失败时的输出。

```text
Description:

Config data resource 'file [missing.properties]' via location 'file:./missing.properties;optional:file:./present.properties' does not exist

Action:

Check that the value 'file:./missing.properties;optional:file:./present.properties' is correct, or prefix it with 'optional:'
```

如果照着提示在这个值前面加上 `optional:`，**整个组都会变成可选。** 这正是本文所说的问题。

<a id="fixes"></a>

## 比较各种对策

`fixes.sh` 针对四种写法，检查能否发现缺失的文件，以及两个文件设置同一属性时哪个值生效。它还会用到 `check-files.sh`，在启动前检查文件。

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

`[1]` 到 `[3]` 的结果整理如下。

| 写法 | 缺少 `payment` 时 | 两者设置同一属性 | 还有 `local-prod` 时 |
| --- | --- | --- | --- |
| `optional:local;payment`（原写法） | **启动** | `payment` | `local-prod` |
| `payment;optional:local` | 失败 | **`local`** | `local-prod` |
| `optional:local,payment` | 失败 | `payment` | **`payment`** |
| `group-start;optional:local;payment` | 失败 | `payment` | `local-prod` |

- **改用逗号**：这是 issue 中建议的两种办法之一。没有特定 profile 的文件时，优先级不变，对文件夹也有效。有这类文件时，优先级会变。用分号组合时，会先读完所有普通文件，再读特定 profile 的文件；用逗号时则逐个位置读取，所以写在后面的 `payment` 会覆盖 `local-prod`。
- **把必需文件放在前面**：这是 issue 中建议的另一种办法。写在后面的文件优先，所以**两个文件有相同属性时，值会改变。** 对文件夹无效。
- **在最前面放一个没有值的必需文件**：jar 中的 `group-start.properties` 始终存在，因此整组变为必需。它没有任何值，所以其他文件之间的优先级不变，同时能发现缺失的文件。这种办法对文件夹同样无效。

这个位置不要使用 jar 的 `application.properties`。在 `[6]` 中，把它放进 `additional-location` 的组后，当前文件夹的 `application.properties` 所设置的 `from-cwd` **被 jar 的默认值覆盖了**，因为附加位置的优先级高于默认位置。对 `spring.config.location` 来说，问题出在特定 profile 的文件上。我在 4.2.1 中把 `application-prod.properties` 放进 jar 并以 `prod` 运行，它的值覆盖了 `payment.properties` 的值。这两种情况下，使用 `group-start.properties` 都保持了原来的值。

### 启动时校验必需的值

`App.java` 中的 `Payment` 用 `@Validated` 和 `@NotBlank` 检查两个值。`[4]` 同时体现了它的作用和局限。

- `payment.api-key` 没有默认值，所以文件缺失时，应用因 `ConfigurationPropertiesBindException` 启动失败。
- 用环境变量提供 API 密钥后，**应用又能启动了，地址却是 `sandbox.example.com`。** 因为 `payment.endpoint` 已由 jar 中的默认值填充，并不为空。

如果要依靠校验，生产环境必须修改的属性就不要设置默认值。

### 在部署脚本中检查文件

文件缺失时，`check-files.sh` 会在应用启动之前以退出码 1 停止。它不受 Spring Boot 如何解析位置的影响，也可以直接指定文件夹中必须存在的文件。代价是文件列表需要与配置分开维护。

## 在自己的配置中查找

`find-groups.sh` 会搜索文件夹，找出可能掩盖缺失的组。它会输出以 `optional:` 开头的组中的必需文件，以及组中的必需文件夹，并以退出码 1 结束。路径错误时退出码为 2。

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

用四个示例文件试一下。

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

`start.sh` 把必需文件放在前面，所以没有列出。**退出码 0 并不能证明没有危险的组。** 用变量拼接的值、分成多行的值、路径中带空格的值，以及由部署工具注入的值都会漏掉。用方括号书写的 YAML 列表（如 `[optional:a.properties;b.properties]`），以及不带 `file:` 等前缀、混合了文件和文件夹的组，也会漏掉。这些值需要在实际运行的环境中确认。

**环境变量也一样。** 如 `[7]` 所示，把组写进 `SPRING_CONFIG_LOCATION` 后应用同样会启动，换成逗号则失败。容器中也可以用这个变量指定位置，但我没有在 Docker 和 Kubernetes 中运行过。

**在 shell 中需要加引号。** 不加引号时，shell 会在分号处截断命令。

```sh
# wrong: no quotes around the value
java -jar app.jar --spring.config.location=file:./present.properties;file:./missing.properties
```

在 bash 和 zsh 中，应用都只收到第一个文件并正常启动。随后 shell 试图把剩余部分当作命令执行，报告找不到 `file:./missing.properties`，并返回退出码 127。如果是持续运行的服务器，在应用退出之前都看不到这个错误。

## 总结

1. 用 `find-groups.sh` 或搜索功能，找出含有分号的位置设置。
2. 如果没有使用特定 profile 的文件，就换成逗号。如果使用了，请像 `[2]` 那样比较结果；如果组里只有文件，也可以在最前面放一个像 `group-start.properties` 这样没有值的必需文件。
3. 生产环境必须修改的值不要设置默认值，并在启动时校验。如果使用文件夹，让部署脚本检查其中的文件。

命令行参数、环境变量和系统属性哪个优先，可参阅 [bootRun 未应用 local profile 的原因](/zh-CN/posts/2026-12-19-spring-boot-gradle-local-profile/)。

我只在 macOS 和 JDK 21.0.1 上做了测试，没有检查 Linux、Windows、`configtree:` 位置，以及 Spring Cloud Config 等其他配置来源。issue 处理后行为可能会改变，升级版本时请重新运行 `cases.sh`。
