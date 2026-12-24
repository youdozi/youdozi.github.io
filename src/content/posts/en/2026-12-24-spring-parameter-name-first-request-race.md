---
{
  "language": "en",
  "translationKey": "2026-12-24-spring-parameter-name-first-request-race",
  "routeSlug": "2026-12-24-spring-parameter-name-first-request-race",
  "title": "Spring's -parameters Error That Hits Only the First Requests After a Deploy",
  "description": "Reproduce the Spring error \"Name for argument of type\" that appears only on first concurrent requests even with -parameters on. Tell the 7.0.11 and 7.1.0 race from a missing option, and compare the fixes.",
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
  "reviewScope": "Ran MethodParameter from Spring Framework 7.0.10, 7.0.11, 7.0.12, 7.1.0 and 7.1.1, and HTTP requests on Spring Boot 4.2.0 and 4.2.1, on macOS 27.2.1, Java 21.0.1 and Maven 3.10.0. For Boot 4.0 and 4.1 only the POMs were checked. WebFlux, messaging, Kotlin, Windows and Linux were not tested.",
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

Right after a Spring Boot application starts, several requests may hit the same API at once. In rare cases one of them fails with a 500 and leaves this in the log:

```text
java.lang.IllegalArgumentException: Name for argument of type [java.lang.String] not specified, and parameter name information not available via reflection. Ensure that the compiler uses the '-parameters' flag.
```

The message points at the `-parameters` compiler option. But if the option is on and the error appears **only during the first concurrent requests to an API**, with later requests succeeding, you may be hitting a [race condition](https://github.com/spring-projects/spring-framework/issues/37754) in Spring Framework 7.0.11 and 7.1.0. Fixed versions are available as of December 24, 2026, so **moving Spring Boot up one patch release is enough.**

| Affected Boot | Framework it manages | Upgrade to | Framework it manages |
| --- | --- | --- | --- |
| 4.0.10 | 7.0.11 | 4.0.11 | 7.0.12 |
| 4.1.3 | 7.0.11 | 4.1.4 | 7.0.12 |
| 4.2.0 | 7.1.0 | 4.2.1 | 7.1.1 |

I took these versions from each release's `spring-boot-dependencies` POM. The HTTP tests below ran on 4.2.0 and 4.2.1.

## Telling it apart from a missing `-parameters`

Both problems produce the same exception message and the same status code. The difference shows up **when you call the same API again**. The table reflects what I observed in the lab below.

| What to check | Race condition | Missing `-parameters` |
| --- | --- | --- |
| Which requests fail | Some of the first concurrent requests to that API | Every request to an API that omits the names |
| Calling it again | 200 | 500 |
| `MethodParameters` in the class file | Present | Absent |
| `spring-core` version | 7.0.11 or 7.1.0 | Any |

The race does not happen every time. A deployment without errors does not mean your version is unaffected, so check the version before you look for symptoms.

## What happens when two requests overlap

When you omit the name, as in `@PathVariable String shop`, Spring looks up the parameter name `shop` in the class file. It stores the name in a `MethodParameter` object, which all requests to that API share. If two requests overlap before the name is stored, this order is possible:

![The order in which requests A and B first read the name from the same MethodParameter. Both read null from parameterName. A finds the name, stores shop in parameterName, sets discoverer to null, returns shop and ends with 200. When B then reads discoverer, it is null, so B skips the lookup. On 7.0.11 and 7.1.0, B returns the null it kept in a local variable and gets 500. On 7.0.12 and 7.1.1, B rereads the field, returns shop and gets 200.](/assets/img/architecture/2026-12-24-spring-parameter-name-first-request-race-en.svg)

`discoverer` is short for `parameterNameDiscoverer`, the object that finds the name. Request B read `parameterName` before the name was stored, then read `discoverer` after the lookup had finished. The name is already there, yet B returns the `null` it read earlier.

[The fix](https://github.com/spring-projects/spring-framework/commit/5220ef1bd439b18689d85eabe4c2199b671b41e1) rereads the field at the end instead of returning the local variable. These are the lines that matter in the difference between 7.1.0 and 7.1.1:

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

The bug came in with [a performance improvement in 7.0.11](https://github.com/spring-projects/spring-framework/issues/37625) that stops Spring from looking up a known name again on every request. 7.0.10 also read the field at the end, so it does not have this problem.

## Reproduce it with `MethodParameter` alone

I ran everything on macOS 27.2.1, an Apple M2 and Java 21.0.1. You need Java 21 or later, Maven and Bash. The machine was busy with other work, and the counts vary widely from run to run.

```sh
mkdir first-request-lab && cd first-request-lab
```

`Race.java` keeps creating `MethodParameter` objects that nobody has read yet and has several threads read the name at the same time. It adds no delays and does not force the order with a debugger.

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

`rounds` is the number of objects tested in 10 seconds, and `null` is the number of reads that did not get a name. The table also includes a run with two threads (`Race 2`).

| Version | 4 threads: objects tested | `null` | 2 threads: objects tested | `null` |
| --- | --- | --- | --- | --- |
| 7.0.10 | 287,995 | 0 | 1,287,992 | 0 |
| 7.0.11 | 500,383 | 12,988 | 1,674,060 | 69,259 |
| 7.0.12 | 476,671 | 0 | 2,321,838 | 0 |
| 7.1.0 | 654,786 | 129,164 | 2,348,577 | 310 |
| 7.1.1 | 376,280 | 0 | 2,162,255 | 0 |

Only 7.0.11 and 7.1.0 returned `null`. A 0 for the other versions means it did not occur in that many rounds; on its own, it does not prove the probability is zero. I consider the bug fixed because of these results together with the source change above. The `MethodParameter` source is identical in 7.0.11 and 7.1.0. The gap between them most likely comes from timing and load, so do not read it as a failure rate per version.

## Reproduce it with real HTTP requests

Each API has only one first request per application start. So I generate 2,000 handler methods of the same shape and count the first requests to each one as a separate attempt. They have to be separate methods: if you map several paths to one method, Spring shares the name information between them.

The `pom.xml` lets you switch the Boot version and `-parameters` from the command line.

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

`generate.sh` writes one controller that omits the names and one that spells them out. Each method has eight parameters, like an order search API.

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

For each API, `FirstRequests.java` sends 16 requests except for their last byte, then sends those last bytes one after another so that the requests complete almost simultaneously. Once all responses are in, it calls the same API one more time. It works on four APIs at a time.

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

`run.sh` starts a fresh application, runs that program and stops the application.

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

Create three builds and compare 4.2.0 with 4.2.1.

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

`first` shows the status codes of the 32,000 first concurrent requests, and `later` those of the 2,000 single requests that followed. On 4.2.0, 6 of the first concurrent requests returned 500, while all 2,000 repeat calls to the same APIs returned 200. The number of 500s matched the number of these exceptions in the log.

In an earlier attempt with 500 two-parameter handlers and 8 requests each, I sent 4,000 requests twice and saw no failure at all. The window for the overlap is very short, so this lab uses more parameters and more concurrent requests to create more chances. Do not read this ratio as a failure probability for production.

## Compare the fixes

Test the other options under the same load.

```sh
./run.sh 4.2.0 true explicit 2000
./run.sh 4.2.0 true implicit 2000 warm
./run.sh 4.2.0 false implicit 100
./run.sh 4.2.0 false explicit 100
```

I ran the four race setups three times each, with a fresh application every time, and the two setups without `-parameters` once each.

| Setup | 500s among the first concurrent requests (per run) | Repeat calls |
| --- | --- | --- |
| 4.2.0, names omitted | 6, 5, 5 of 32,000 | All 200 |
| **Upgraded to 4.2.1** | 0, 0, 0 of 32,000 | All 200 |
| 4.2.0, explicit names | 0, 0, 0 of 32,000 | All 200 |
| 4.2.0, each API called once in advance | 0, 0, 0 of 32,000 | All 200 |
| 4.2.0, no `-parameters`, names omitted | 1,600 of 1,600 | All 500 |
| 4.2.0, no `-parameters`, explicit names | 0 of 1,600 | All 200 |

- **Upgrade to the Boot patch release** first. It fixes the cause without code changes. I did not test keeping Boot and changing only Framework, so I do not recommend it.
- **Write the names explicitly** if you cannot upgrade right away. With a name present, Spring [skips the lookup that throws this exception](https://github.com/spring-projects/spring-framework/blob/v7.1.0/spring-web/src/main/java/org/springframework/web/method/annotation/AbstractNamedValueMethodArgumentResolver.java#L176-L189). If you miss a parameter in a method, that parameter is still affected. I tested only `@PathVariable` and `@RequestParam`, but in the source `@RequestHeader` and `@CookieValue` go through the same code. A bare `String status` without an annotation is optional, so write it as `@RequestParam(name = "status", required = false)` to keep its behavior.
- **Calling each API once in advance** works because it stores the names. But you have to call every API, on every instance, before it receives traffic. Spring processes parameters in order, so the call must also include every required value: if security blocks it, or it fails with a 400 partway through, the remaining names are not stored. APIs that change state are hard to call in advance, and a single health check does not prepare the other APIs. Treat it as a stopgap.

Explicit names look like this:

```java
@GetMapping("/shops/{shop}/orders")
String orders(@PathVariable("shop") String shop, @RequestParam("status") String status) {
```

## Check your own application

**1. Find the `spring-core` version you actually run.** Looking inside the deployed JAR is the most reliable way.

```sh
jar tf target/4.2.0-true/app.jar | grep spring-core
```

```text
BOOT-INF/lib/spring-core-7.1.0.jar
```

In a project, use Maven or Gradle. You are affected if the version is 7.0.11 or 7.1.0.

```sh
# Maven
mvn dependency:tree -Dincludes=org.springframework:spring-core
# Gradle, in a project that has the wrapper
./gradlew dependencyInsight --configuration runtimeClasspath --dependency org.springframework:spring-core
```

I ran the Maven command in this lab project, and the Gradle one with Gradle 8.14 in a separate project with the same dependency. Both reported 7.1.0. For Gradle I used an installed `gradle` rather than the wrapper.

**2. Check whether the deployed classes contain parameter names.** Replace `com.example.ImplicitController` with the controller that failed.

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

The build without `-parameters` printed nothing. In that case, fix the [compiler option](https://docs.spring.io/spring-boot/maven-plugin/using.html), not the Spring version.

**3. Look at when the errors occurred.**

```sh
grep -E "threw exception .*Name for argument of type" app.log
```

With Tomcat's default logging and no exception handling of your own, each exception produces one `ERROR` line. If an `@ExceptionHandler` handles `IllegalArgumentException` or `Exception`, that line is missing and the status may not be 500. In that case, look for `Name for argument of type` in whatever your handler logs.

The `ERROR` line does not include the request path, so find the path in the access log or APM for the same time. If the error appears only when that path was first called and later calls succeeded, the race is the likely cause. If the same path keeps failing, suspect a missing `-parameters` first.

The first request may come hours after startup, not right after it. What matters is not the start time but **the first call to that API**.

## Summary

- If `spring-core` is 7.0.11 or 7.1.0, upgrade Boot to at least 4.0.11, 4.1.4 or 4.2.1.
- If you cannot upgrade now, write the name on every parameter bound from the request, such as `@PathVariable`, `@RequestParam` and `@RequestHeader`.
- If repeat calls keep failing, check whether `-parameters` is missing.

I did not test WebFlux, messaging or Kotlin controllers. If you are moving to Boot 4.2, also check [the change in how `-DskipTests` behaves](/en/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/) and [context reuse in `@Nested` tests](/en/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/).

Remove the folder when you are done.

```sh
cd .. && rm -rf first-request-lab
```
