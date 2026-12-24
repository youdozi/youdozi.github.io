---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-spring-parameter-name-first-request-race",
  "routeSlug": "2026-12-24-spring-parameter-name-first-request-race",
  "title": "部署后只有首批请求偶尔失败：已开启 -parameters 仍出现的 Spring 参数名错误",
  "description": "复现已开启 -parameters 却仍在首批并发请求中偶发的 Name for argument of type 错误，区分 Spring Framework 7.0.11、7.1.0 的竞态条件与漏加选项，并比较升级补丁版本和临时规避方法。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "spring-framework",
    "spring-mvc",
    "java",
    "concurrency"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T14:51:46+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1、Java 21.0.1、Maven 3.10.0 上运行了 Spring Framework 7.0.10、7.0.11、7.0.12、7.1.0、7.1.1 的 MethodParameter 测试，以及 Spring Boot 4.2.0、4.2.1 的 HTTP 请求。Boot 4.0 和 4.1 只核对了 POM。未测试 WebFlux、消息处理、Kotlin、Windows 和 Linux。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-framework/issues/37754",
    "https://github.com/spring-projects/spring-framework/issues/37755",
    "https://github.com/spring-projects/spring-framework/issues/37625",
    "https://github.com/spring-projects/spring-framework/commit/5220ef1bd439b18689d85eabe4c2199b671b41e1",
    "https://github.com/spring-projects/spring-framework/blob/v7.1.0/spring-web/src/main/java/org/springframework/web/method/annotation/AbstractNamedValueMethodArgumentResolver.java",
    "https://docs.spring.io/spring-boot/maven-plugin/using.html",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.0.10/spring-boot-dependencies-4.0.10.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.0.11/spring-boot-dependencies-4.0.11.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.3/spring-boot-dependencies-4.1.3.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.0/spring-boot-dependencies-4.2.0.pom",
    "https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.1/spring-boot-dependencies-4.2.1.pom"
  ]
}
---

Spring Boot 应用刚启动时，如果多个请求同时涌向同一个 API，其中一个可能会偶发地以 500 失败，并留下这样的日志：

```text
java.lang.IllegalArgumentException: Name for argument of type [java.lang.String] not specified, and parameter name information not available via reflection. Ensure that the compiler uses the '-parameters' flag.
```

这条消息让你检查 `-parameters` 编译选项。但如果选项已经开启，错误**只出现在某个 API 的首批并发请求中**，之后的请求都成功，那么遇到的可能是 Spring Framework 7.0.11 和 7.1.0 的[竞态条件 bug](https://github.com/spring-projects/spring-framework/issues/37754)。截至 2026 年 12 月 24 日，修复版本已经发布，**把 Spring Boot 升级一个补丁版本即可解决。**

| 受影响的 Boot | 包含的 Framework | 升级到 | 包含的 Framework |
| --- | --- | --- | --- |
| 4.0.10 | 7.0.11 | 4.0.11 | 7.0.12 |
| 4.1.3 | 7.0.11 | 4.1.4 | 7.0.12 |
| 4.2.0 | 7.1.0 | 4.2.1 | 7.1.1 |

表中的版本来自各版本的 `spring-boot-dependencies` POM。真实 HTTP 请求的测试使用了 4.2.0 和 4.2.1。

## 与漏加 `-parameters` 区分开

两种问题的异常消息和状态码完全相同，区别在于**再次调用同一个 API 时**的表现。下表是后文实验中确认的结果。

| 检查项 | 竞态条件 | 漏加 `-parameters` |
| --- | --- | --- |
| 失败的请求 | 该 API 首批并发请求中的一部分 | 发往省略了名称的 API 的所有请求 |
| 再次调用 | 200 | 500 |
| class 文件中的 `MethodParameters` | 有 | 没有 |
| `spring-core` 版本 | 7.0.11 或 7.1.0 | 与版本无关 |

竞态条件并非每次都会触发。部署后没有报错，不代表所用版本不受影响，所以请先查版本，再看症状。

## 两个请求重叠时会发生什么

像 `@PathVariable String shop` 这样省略名称时，Spring 会从 class 文件中查找参数名 `shop`。找到的名称保存在 `MethodParameter` 对象里，处理同一个 API 的请求共用这个对象。如果名称尚未保存时有两个请求重叠，就可能出现下面的顺序：

![请求 A 和 B 首次从同一个 MethodParameter 读取名称的顺序。两者都从 parameterName 读到 null。A 找到名称，把 shop 写入 parameterName，再把 discoverer 置为 null，然后返回 shop，以 200 结束。此后 B 读取 discoverer 时得到 null，于是跳过查找。在 7.0.11 和 7.1.0 中，B 返回先前存入局部变量的 null，结果是 500。在 7.0.12 和 7.1.1 中，B 重新读取字段并返回 shop，结果是 200。](/assets/img/architecture/2026-12-24-spring-parameter-name-first-request-race-zh-CN.svg)

`discoverer` 是 `parameterNameDiscoverer` 的简写，也就是负责查找名称的对象。请求 B 在名称保存之前读取了 `parameterName`，又在查找完成之后读取了 `discoverer`。因此名称明明已经保存，B 却返回了自己先前读到的 `null`。

[修复方法](https://github.com/spring-projects/spring-framework/commit/5220ef1bd439b18689d85eabe4c2199b671b41e1)是最后不再返回局部变量，而是重新读取字段。以下是 7.1.0 与 7.1.1 差异的节选：

```diff
-				parameterName = parameterNames[this.parameterIndex];
-				this.parameterName = parameterName;
+				this.parameterName = parameterNames[this.parameterIndex];
 			}
 			this.parameterNameDiscoverer = null;
 		}
-		return parameterName;
+		return this.parameterName;
```

这个 bug 源自 [7.0.11 的一项性能改进](https://github.com/spring-projects/spring-framework/issues/37625)，它让 Spring 不再为每个请求重复查找已知的名称。7.0.10 最后同样读取字段，所以没有这个问题。

## 只用 `MethodParameter` 复现

运行环境为 macOS 27.2.1、Apple M2、Java 21.0.1。实验需要 Java 21 或更高版本、Maven 和 Bash。测试时电脑上还有其他繁重任务，每次运行得到的次数差别很大。

```sh
mkdir first-request-lab && cd first-request-lab
```

`Race.java` 不断创建从未被读取过的 `MethodParameter`，让多个线程同时读取名称。它没有插入延迟，也没有用调试器强制执行顺序。

```java
import java.lang.reflect.Method;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.core.DefaultParameterNameDiscoverer;
import org.springframework.core.MethodParameter;
import org.springframework.core.SpringVersion;

public class Race {
    static final int SECONDS = 10;
    static int threads;
    static final AtomicInteger finished = new AtomicInteger();
    static final AtomicInteger nulls = new AtomicInteger();
    static volatile MethodParameter shared;
    static volatile int round;

    public void handler(String id) {}

    public static void main(String[] args) throws Exception {
        threads = Integer.parseInt(args[0]);
        Method method = Race.class.getMethod("handler", String.class);
        for (int i = 0; i < threads; i++) {
            Thread.ofPlatform().daemon().start(Race::readNames);
        }
        long end = System.nanoTime() + SECONDS * 1_000_000_000L;
        int rounds = 0;
        while (System.nanoTime() < end) {
            finished.set(0);
            shared = new MethodParameter(method, 0);
            round = ++rounds; // Release all threads on a parameter nobody has read yet.
            while (finished.get() < threads) {
                Thread.onSpinWait();
            }
        }
        System.out.printf("spring-core %s threads=%d rounds=%d null=%d%n",
                SpringVersion.getVersion(), threads, rounds, nulls.get());
    }

    static void readNames() {
        for (int next = 1; ; next++) {
            while (round < next) {
                Thread.onSpinWait();
            }
            MethodParameter parameter = shared;
            // Spring MVC makes these two calls while resolving an argument.
            parameter.initParameterNameDiscovery(DefaultParameterNameDiscoverer.getSharedInstance());
            if (parameter.getParameterName() == null) {
                nulls.incrementAndGet();
            }
            finished.incrementAndGet();
        }
    }
}
```

```sh
base=https://repo1.maven.org/maven2
curl -sfO "$base/commons-logging/commons-logging/1.3.5/commons-logging-1.3.5.jar"
for v in 7.0.10 7.0.11 7.0.12 7.1.0 7.1.1; do
  curl -sfO "$base/org/springframework/spring-core/$v/spring-core-$v.jar"
done
javac -parameters -cp spring-core-7.1.0.jar -d out Race.java
for v in 7.0.10 7.0.11 7.0.12 7.1.0 7.1.1; do
  java -cp "out:spring-core-$v.jar:commons-logging-1.3.5.jar" Race 4
done
```

```text
spring-core 7.0.10 threads=4 rounds=287995 null=0
spring-core 7.0.11 threads=4 rounds=500383 null=12988
spring-core 7.0.12 threads=4 rounds=476671 null=0
spring-core 7.1.0 threads=4 rounds=654786 null=129164
spring-core 7.1.1 threads=4 rounds=376280 null=0
```

`rounds` 是 10 秒内测试的对象数，`null` 是没有拿到名称的读取次数。下表还列出了把线程减到 2 个（`Race 2`）的结果。

| 版本 | 4 个线程：测试对象数 | `null` | 2 个线程：测试对象数 | `null` |
| --- | --- | --- | --- | --- |
| 7.0.10 | 287,995 | 0 | 1,287,992 | 0 |
| 7.0.11 | 500,383 | 12,988 | 1,674,060 | 69,259 |
| 7.0.12 | 476,671 | 0 | 2,321,838 | 0 |
| 7.1.0 | 654,786 | 129,164 | 2,348,577 | 310 |
| 7.1.1 | 376,280 | 0 | 2,162,255 | 0 |

只有 7.0.11 和 7.1.0 出现了 `null`。其他版本的 0 表示在这些次数内没有出现，单凭它并不能证明概率为零。判断问题已修复，是把这些结果与前面的源码差异结合起来得出的。7.0.11 和 7.1.0 的 `MethodParameter` 源码完全相同，两者的差异很可能来自时序和负载，请不要当作各版本的发生率。

## 用真实 HTTP 请求复现

应用每启动一次，每个 API 只有一次“首次请求”。因此我生成了 2,000 个形式相同的处理器方法，把每个方法的首批请求算作一次尝试。只给同一个方法映射多个路径是不行的，因为 Spring 会共用名称信息，所以方法本身必须分开。

`pom.xml` 允许在命令行切换 Boot 版本以及是否使用 `-parameters`。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>first-request-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <boot.version>4.2.0</boot.version>
    <with.parameters>true</with.parameters>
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
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
  </dependencies>
  <build>
    <directory>target/${boot.version}-${with.parameters}</directory>
    <finalName>app</finalName>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <configuration>
          <parameters>${with.parameters}</parameters>
        </configuration>
      </plugin>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
        <version>${boot.version}</version>
        <executions>
          <execution>
            <goals>
              <goal>repackage</goal>
            </goals>
          </execution>
        </executions>
      </plugin>
    </plugins>
  </build>
</project>
```

```sh
mkdir -p src/main/java/com/example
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

`generate.sh` 生成两个控制器，一个省略名称，一个显式写出名称。每个方法有 8 个参数，类似订单搜索 API。

```bash
#!/usr/bin/env bash
# Writes two controllers with 2000 handler methods each. They differ only in the explicit names.
set -euo pipefail
write() {
  awk -v class="$1" -v path="$2" -v named="$3" '
    function name(value) { return named ? "(\"" value "\")" : "" }
    BEGIN {
      print "package com.example;"
      print "import org.springframework.web.bind.annotation.*;"
      print "@RestController class " class " {"
      for (n = 1; n <= 2000; n++) {
        print "    @GetMapping(\"/" path "/" n "/{shop}\")"
        print "    String orders" n "("
        print "            @PathVariable" name("shop") " String shop,"
        split("status buyer from to sort page size", query, " ")
        for (i = 1; i <= 7; i++)
          print "            @RequestParam" name(query[i]) " String " query[i] (i < 7 ? "," : ") {")
        print "        return shop + page;"
        print "    }"
      }
      print "}"
    }' > "src/main/java/com/example/$1.java"
}
write ImplicitController implicit 0
write ExplicitController explicit 1
```

`FirstRequests.java` 对每个 API 先发送 16 个请求，但都留下最后 1 个字节，然后依次补发这个字节，让请求几乎同时到达。收到全部响应后，再调用同一个 API 一次。程序每次同时处理 4 个 API。

```java
import java.io.IOException;
import java.net.Socket;
import java.util.ArrayList;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

/** Usage: java FirstRequests.java <port> <implicit|explicit> <handlers> [warm] */
public class FirstRequests {
    static final int APIS_AT_ONCE = 4;
    static final int REQUESTS_PER_API = 16;
    static final Map<String, Integer> first = new ConcurrentSkipListMap<>();
    static final Map<String, Integer> later = new ConcurrentSkipListMap<>();
    static final AtomicInteger failedHandlers = new AtomicInteger();

    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(args[0]);
        int handlers = Integer.parseInt(args[2]);
        boolean warm = args.length > 3;
        try (var pool = Executors.newFixedThreadPool(APIS_AT_ONCE)) {
            var calls = IntStream.rangeClosed(1, handlers).<Callable<Void>>mapToObj(n -> () -> {
                callHandler(port, "/" + args[1] + "/" + n, warm);
                return null;
            }).toList();
            for (var call : pool.invokeAll(calls)) {
                call.get(); // Stop if any connection failed.
            }
        }
        System.out.printf("%s%s handlers=%d failedHandlers=%d first=%s later=%s%n",
                args[1], warm ? "+warm" : "", handlers, failedHandlers.get(), first, later);
    }

    static void callHandler(int port, String path, boolean warm) throws IOException {
        String request = "GET " + path + "/A?status=PAID&buyer=kim&from=1&to=2&sort=id&page=1&size=20 HTTP/1.1\r\n"
                + "Host: 127.0.0.1\r\nConnection: close\r\n\r\n";
        if (warm) {
            status(complete(open(port, request)));
        }
        // Send everything except the last byte, then complete all requests together.
        var sockets = new ArrayList<Socket>();
        for (int i = 0; i < REQUESTS_PER_API; i++) {
            sockets.add(open(port, request));
        }
        for (Socket socket : sockets) {
            complete(socket);
        }
        boolean failed = false;
        for (Socket socket : sockets) {
            String status = status(socket);
            first.merge(status, 1, Integer::sum);
            failed |= !status.equals("200");
        }
        if (failed) {
            failedHandlers.incrementAndGet();
        }
        later.merge(status(complete(open(port, request))), 1, Integer::sum);
    }

    static Socket open(int port, String request) throws IOException {
        var socket = new Socket("127.0.0.1", port);
        socket.setTcpNoDelay(true);
        socket.getOutputStream().write(request.substring(0, request.length() - 1).getBytes());
        return socket;
    }

    static Socket complete(Socket socket) throws IOException {
        socket.getOutputStream().write('\n');
        return socket;
    }

    static String status(Socket socket) throws IOException {
        try (socket) {
            // "HTTP/1.1 200 ..." -> "200"
            return new String(socket.getInputStream().readAllBytes()).substring(9, 12);
        }
    }
}
```

`run.sh` 重新启动应用，运行上面的程序，最后停止应用。

```bash
#!/usr/bin/env bash
# Usage: ./run.sh <Spring Boot version> <-parameters: true|false> <FirstRequests arguments...>
set -euo pipefail
name=$1-$2
shift 2
port=${PORT:-18080}
java -jar "target/$name/app.jar" --server.address=127.0.0.1 --server.port="$port" >"$name.log" 2>&1 &
server=$!
trap 'kill $server 2>/dev/null; wait $server 2>/dev/null || true' EXIT
until grep -q 'Started App' "$name.log"; do
  kill -0 $server # Stop here if the application failed to start.
  sleep 0.2
done
echo "$name $(java FirstRequests.java "$port" "$@")"
```

分别构建三份 JAR，先比较 4.2.0 和 4.2.1。

```sh
chmod +x generate.sh run.sh
./generate.sh
mvn -B -q package -Dboot.version=4.2.0
mvn -B -q package -Dboot.version=4.2.1
mvn -B -q package -Dboot.version=4.2.0 -Dwith.parameters=false

./run.sh 4.2.0 true implicit 2000
./run.sh 4.2.1 true implicit 2000
```

```text
4.2.0-true implicit handlers=2000 failedHandlers=6 first={200=31994, 500=6} later={200=2000}
4.2.1-true implicit handlers=2000 failedHandlers=0 first={200=32000} later={200=2000}
```

`first` 是 32,000 个首批并发请求的状态码，`later` 是随后逐个发送的 2,000 个请求的状态码。在 4.2.0 中，首批并发请求里有 6 个返回 500，而再次调用同一批 API 的 2,000 个请求全部返回 200。500 的数量与日志中上述异常的数量一致。

在此之前，我曾向 500 个只有 2 个参数的处理器方法各发送 8 个请求，这样的 4,000 个请求试了两轮，一次都没有失败。请求重叠的时间窗口极短，所以本实验增加了参数和并发请求，以提高重叠的机会。请不要把这个比例当作生产环境的失败概率。

## 比较解决办法

用同样的负载测试其他方法。

```sh
./run.sh 4.2.0 true explicit 2000
./run.sh 4.2.0 true implicit 2000 warm
./run.sh 4.2.0 false implicit 100
./run.sh 4.2.0 false explicit 100
```

检验竞态条件的四种配置各运行 3 次，每次都重新启动应用；去掉 `-parameters` 的两种配置各运行 1 次。

| 配置 | 首批并发请求中的 500（每次运行） | 再次调用的结果 |
| --- | --- | --- |
| 4.2.0，省略名称 | 32,000 个中 6、5、5 个 | 全部 200 |
| **升级到 4.2.1** | 32,000 个中 0、0、0 个 | 全部 200 |
| 4.2.0，显式写出名称 | 32,000 个中 0、0、0 个 | 全部 200 |
| 4.2.0，每个 API 提前调用一次 | 32,000 个中 0、0、0 个 | 全部 200 |
| 4.2.0，无 `-parameters`，省略名称 | 1,600 个中 1,600 个 | 全部 500 |
| 4.2.0，无 `-parameters`，显式写出名称 | 1,600 个中 0 个 | 全部 200 |

- **升级 Boot 补丁版本**是首选。它修复了根本原因，也不需要改代码。我没有测试保持 Boot 不变、只更换 Framework 的组合，因此不推荐这样做。
- **显式写出名称**适合暂时无法升级的情况。只要写了名称，Spring 就[不会执行会抛出此异常的名称查找](https://github.com/spring-projects/spring-framework/blob/v7.1.0/spring-web/src/main/java/org/springframework/web/method/annotation/AbstractNamedValueMethodArgumentResolver.java#L176-L189)。方法中只要漏写一个，那个参数仍会受影响。我只测试了 `@PathVariable` 和 `@RequestParam`，但从源码看，`@RequestHeader` 和 `@CookieValue` 也走同一段代码。没有注解的 `String status` 不是必填参数，要保持原有行为，请写成 `@RequestParam(name = "status", required = false)`。
- **提前把每个 API 调用一次**可以让名称先保存下来。但必须在每个实例上、在接收流量之前，调用所有 API。Spring 按顺序处理参数，所以请求还必须带齐所有必填值：如果被认证拦截，或中途返回 400，其余名称就不会保存。会改变状态的 API 很难提前调用，只调用一个健康检查接口也不会让其他 API 准备好。请只把它当作临时措施。

显式写出名称的方式如下：

```java
@GetMapping("/shops/{shop}/orders")
String orders(@PathVariable("shop") String shop, @RequestParam("status") String status) {
```

## 检查自己的应用

**1. 查明实际使用的 `spring-core` 版本。** 直接查看已部署的 JAR 最可靠。

```sh
jar tf target/4.2.0-true/app.jar | grep spring-core
```

```text
BOOT-INF/lib/spring-core-7.1.0.jar
```

在项目中可以用 Maven 或 Gradle 查看。如果是 7.0.11 或 7.1.0，就会受影响。

```sh
# Maven
mvn dependency:tree -Dincludes=org.springframework:spring-core
# Gradle, in a project that has the wrapper
./gradlew dependencyInsight --configuration runtimeClasspath --dependency org.springframework:spring-core
```

Maven 命令在本实验项目中运行，Gradle 命令在另一个依赖相同的项目中用 Gradle 8.14 运行，两者都显示 7.1.0。运行 Gradle 命令时，我用的是已安装的 `gradle`，而不是 Wrapper。

**2. 检查已部署的类中是否有参数名。** 请把 `com.example.ImplicitController` 换成报错的控制器。

```sh
mkdir -p unpacked && (cd unpacked && jar xf ../target/4.2.0-true/app.jar BOOT-INF/classes)
javap -v -cp unpacked/BOOT-INF/classes com.example.ImplicitController | grep -m 1 -A 3 'MethodParameters:'
```

```text
    MethodParameters:
      Name                           Flags
      shop
      status
```

去掉 `-parameters` 的构建没有任何输出。这时要改的不是 Spring 版本，而是[编译选项](https://docs.spring.io/spring-boot/maven-plugin/using.html)。

**3. 在日志中查看发生时间。**

```sh
grep -E "threw exception .*Name for argument of type" app.log
```

使用 Tomcat 默认配置且没有自行处理异常时，每个异常对应一行 `ERROR`。如果 `@ExceptionHandler` 处理了 `IllegalArgumentException` 或 `Exception`，就不会有这一行，状态码也未必是 500。这时请在处理器自己记录的日志中查找 `Name for argument of type`。

这行 `ERROR` 不包含请求路径，因此要到同一时刻的访问日志或 APM 中查找路径。如果错误只出现在该路径首次被调用时，之后的调用都成功，就很可能是竞态条件。如果同一路径持续失败，请先怀疑漏加了 `-parameters`。

首次请求也可能在启动几小时后才到来，而不一定紧跟着启动。判断的依据不是启动时间，而是**该 API 的首次调用**。

## 总结

- 如果 `spring-core` 是 7.0.11 或 7.1.0，把 Boot 升级到 4.0.11、4.1.4、4.2.1 或更高版本。
- 如果暂时无法升级，为所有接收请求值的参数写明名称，例如 `@PathVariable`、`@RequestParam` 和 `@RequestHeader`。
- 如果再次调用仍然失败，检查是否漏加了 `-parameters`。

WebFlux、消息处理和 Kotlin 控制器未经测试。如果正在升级到 Boot 4.2，也请留意 [`-DskipTests` 的行为变化](/zh-CN/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)和 [`@Nested` 测试的上下文复用问题](/zh-CN/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)。

实验结束后删除文件夹。

```sh
cd .. && rm -rf first-request-lab
```
