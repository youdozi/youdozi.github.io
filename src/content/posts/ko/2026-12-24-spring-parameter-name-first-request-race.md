---
{
  "language": "ko",
  "translationKey": "2026-12-24-spring-parameter-name-first-request-race",
  "routeSlug": "2026-12-24-spring-parameter-name-first-request-race",
  "title": "배포 직후 첫 요청만 가끔 실패한다: -parameters를 켰는데도 나는 Spring 파라미터 이름 오류",
  "description": "-parameters를 켰는데도 첫 동시 요청에서 가끔 나는 Name for argument of type 오류를 재현합니다. Spring Framework 7.0.11과 7.1.0의 경쟁 상태를 옵션 누락과 구분하고, Boot 패치 버전과 우회 방법을 비교합니다.",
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
  "reviewScope": "macOS 27.2.1, Java 21.0.1, Maven 3.10.0에서 Spring Framework 7.0.10, 7.0.11, 7.0.12, 7.1.0, 7.1.1의 MethodParameter와 Spring Boot 4.2.0, 4.2.1의 HTTP 요청을 실행했습니다. Boot 4.0과 4.1은 POM만 확인했고 WebFlux, 메시징, Kotlin, Windows와 Linux는 시험하지 않았습니다.",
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

Spring Boot 앱을 띄운 직후 같은 API에 요청이 몰리면 그중 하나가 드물게 500으로 실패하고 다음 로그를 남길 수 있습니다.

```text
java.lang.IllegalArgumentException: Name for argument of type [java.lang.String] not specified, and parameter name information not available via reflection. Ensure that the compiler uses the '-parameters' flag.
```

메시지는 `-parameters` 컴파일 옵션을 확인하라고 하지만, 옵션을 켰는데도 **어떤 API의 첫 동시 요청에서만** 나고 다음 요청부터 성공한다면 Spring Framework 7.0.11과 7.1.0의 [경쟁 상태 버그](https://github.com/spring-projects/spring-framework/issues/37754)일 수 있습니다. 2026년 12월 24일 기준으로 수정 버전이 나와 있으니 **Spring Boot를 패치 버전 하나만 올리면 됩니다.**

| 영향받는 Boot | 포함된 Framework | 올릴 버전 | 포함된 Framework |
| --- | --- | --- | --- |
| 4.0.10 | 7.0.11 | 4.0.11 | 7.0.12 |
| 4.1.3 | 7.0.11 | 4.1.4 | 7.0.12 |
| 4.2.0 | 7.1.0 | 4.2.1 | 7.1.1 |

이 표는 각 버전의 `spring-boot-dependencies` POM에서 확인했습니다. 실제 HTTP 요청은 4.2.0과 4.2.1로 시험했습니다.

## `-parameters` 누락과 구분하기

두 문제는 예외 메시지도 상태 코드도 같습니다. 차이는 **같은 API를 다시 호출했을 때** 드러납니다. 아래는 뒤의 실습에서 확인한 결과입니다.

| 확인할 것 | 경쟁 상태 | `-parameters` 누락 |
| --- | --- | --- |
| 실패하는 요청 | 그 API의 첫 동시 요청 중 일부 | 이름을 적지 않은 API의 모든 요청 |
| 다시 호출하면 | 200 | 500 |
| 클래스 파일의 `MethodParameters` | 있음 | 없음 |
| `spring-core` 버전 | 7.0.11 또는 7.1.0 | 버전과 무관 |

경쟁 상태는 매번 나지 않습니다. 배포 후 오류가 없었다고 해서 영향이 없는 버전이라는 뜻은 아니므로, 증상보다 버전을 먼저 확인하세요.

## 두 요청이 겹치면 생기는 일

`@PathVariable String shop`처럼 이름을 생략하면 Spring은 매개변수 이름 `shop`을 클래스 파일에서 찾습니다. 찾은 이름은 `MethodParameter` 객체에 저장하고, 이 객체는 같은 API를 처리하는 요청들이 함께 씁니다. 이름이 아직 없을 때 두 요청이 겹치면 다음 순서가 나올 수 있습니다.

![요청 A와 B가 같은 MethodParameter의 이름을 처음 조회하는 순서. 둘 다 parameterName에서 null을 읽는다. A는 이름을 찾아 parameterName에 shop을 저장하고 discoverer를 null로 바꾼 뒤 shop을 반환해 200으로 끝난다. 그 뒤 B가 discoverer를 읽으면 null이라 조회를 건너뛴다. 7.0.11과 7.1.0은 B가 앞서 읽어 둔 지역 변수 null을 반환해 500이 되고, 7.0.12와 7.1.1은 필드를 다시 읽어 shop을 반환하므로 200이 된다.](/assets/img/architecture/2026-12-24-spring-parameter-name-first-request-race-ko.svg)

`discoverer`는 이름을 찾는 객체인 `parameterNameDiscoverer`를 줄인 것입니다. 요청 B는 이름이 저장되기 전에 `parameterName`을 읽고, 조회가 끝난 뒤에 `discoverer`를 읽었습니다. 그래서 이름이 이미 저장됐는데도 자기가 읽어 둔 `null`을 돌려줍니다.

[수정](https://github.com/spring-projects/spring-framework/commit/5220ef1bd439b18689d85eabe4c2199b671b41e1)은 마지막에 지역 변수 대신 필드를 다시 읽는 것입니다. 7.1.0과 7.1.1의 소스 차이에서 핵심만 추리면 다음과 같습니다.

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

이 버그는 이미 찾은 이름을 요청마다 다시 찾지 않게 한 [7.0.11의 성능 개선](https://github.com/spring-projects/spring-framework/issues/37625)에서 들어왔습니다. 7.0.10도 마지막에 필드를 읽었으므로 이 문제가 없습니다.

## `MethodParameter`만 떼어 재현하기

macOS 27.2.1, Apple M2, Java 21.0.1에서 실행했습니다. 실습에는 Java 21 이상, Maven, Bash가 필요합니다. 다른 작업으로 바쁜 컴퓨터에서 잰 값이라 횟수는 실행할 때마다 크게 달라집니다.

```sh
mkdir first-request-lab && cd first-request-lab
```

`Race.java`는 아무도 읽지 않은 `MethodParameter`를 계속 새로 만들고, 여러 스레드가 동시에 이름을 읽게 합니다. 지연을 넣거나 디버거로 순서를 강제하지 않습니다.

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

`rounds`는 10초 동안 시험한 객체 수, `null`은 이름을 받지 못한 조회 수입니다. 스레드를 2개로 줄인 결과(`Race 2`)도 함께 정리했습니다.

| 버전 | 스레드 4개: 시험한 객체 | `null` | 스레드 2개: 시험한 객체 | `null` |
| --- | --- | --- | --- | --- |
| 7.0.10 | 287,995 | 0 | 1,287,992 | 0 |
| 7.0.11 | 500,383 | 12,988 | 1,674,060 | 69,259 |
| 7.0.12 | 476,671 | 0 | 2,321,838 | 0 |
| 7.1.0 | 654,786 | 129,164 | 2,348,577 | 310 |
| 7.1.1 | 376,280 | 0 | 2,162,255 | 0 |

`null`은 7.0.11과 7.1.0에서만 나왔습니다. 나머지 버전의 0은 이 횟수 안에서 나오지 않았다는 뜻이지, 그 자체로 확률이 0이라는 증명은 아닙니다. 수정됐다는 판단은 앞의 소스 차이를 함께 본 것입니다. 7.0.11과 7.1.0의 `MethodParameter` 소스는 같습니다. 둘의 차이는 실행 시점과 부하에서 온 것으로 보이니 버전별 발생률로 읽지 마세요.

## 실제 HTTP 요청으로 재현하기

앱을 한 번 띄우면 API마다 첫 요청은 한 번뿐입니다. 그래서 모양이 같은 핸들러 메서드를 2,000개 만들고, 각각의 첫 요청을 한 번의 시도로 셉니다. 메서드 하나에 경로만 여러 개 붙이면 Spring이 이름 정보를 공유하므로 메서드 자체를 따로 만들어야 합니다.

`pom.xml`은 Boot 버전과 `-parameters` 사용 여부를 명령에서 바꿀 수 있게 했습니다.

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

`generate.sh`는 이름을 생략한 컨트롤러와 이름을 직접 적은 컨트롤러를 만듭니다. 매개변수는 주문 검색 API처럼 8개입니다.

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

`FirstRequests.java`는 API마다 요청 16개를 마지막 1바이트만 남기고 보낸 뒤, 그 바이트를 이어서 보내 거의 동시에 도착하게 합니다. 응답을 모두 받으면 같은 API를 한 번 더 호출합니다. 한 번에 API 4개씩 진행합니다.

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

`run.sh`는 앱을 새로 띄우고 위 프로그램을 실행한 다음 앱을 종료합니다.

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

세 가지로 빌드하고 4.2.0과 4.2.1을 비교합니다.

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

`first`는 첫 동시 요청 32,000건, `later`는 그 뒤 한 번씩 보낸 요청 2,000건의 상태 코드입니다. 4.2.0에서는 첫 동시 요청 6건이 500이었고, 같은 API를 다시 호출한 2,000건은 모두 200이었습니다. 500의 수는 로그에 남은 위 예외의 수와 같았습니다.

앞서 매개변수 2개짜리 핸들러 500개에 요청을 8개씩 보냈을 때는 4,000건을 두 번 시도해 한 번도 실패하지 않았습니다. 요청이 겹치는 시점이 아주 짧아서, 이 실습은 매개변수와 동시 요청을 늘려 겹칠 기회를 키운 것입니다. 이 비율을 운영 환경의 실패 확률로 읽지 마세요.

## 해결 방법 비교

나머지 방법도 같은 부하로 확인합니다.

```sh
./run.sh 4.2.0 true explicit 2000
./run.sh 4.2.0 true implicit 2000 warm
./run.sh 4.2.0 false implicit 100
./run.sh 4.2.0 false explicit 100
```

경쟁 상태를 보는 네 구성은 앱을 매번 새로 띄워 3번씩, `-parameters`를 뺀 두 구성은 1번씩 실행했습니다.

| 구성 | 첫 동시 요청의 500 (실행별) | 다시 호출한 결과 |
| --- | --- | --- |
| 4.2.0, 이름 생략 | 32,000건 중 6, 5, 5건 | 모두 200 |
| **4.2.1로 올림** | 32,000건 중 0, 0, 0건 | 모두 200 |
| 4.2.0, 이름을 직접 적음 | 32,000건 중 0, 0, 0건 | 모두 200 |
| 4.2.0, API마다 미리 한 번 호출 | 32,000건 중 0, 0, 0건 | 모두 200 |
| 4.2.0, `-parameters` 없음, 이름 생략 | 1,600건 중 1,600건 | 모두 500 |
| 4.2.0, `-parameters` 없음, 이름을 직접 적음 | 1,600건 중 0건 | 모두 200 |

- **Boot 패치 버전으로 올리기**가 우선입니다. 원인이 고쳐지고 코드도 바꾸지 않습니다. Boot는 그대로 두고 Framework만 바꾸는 조합은 시험하지 않았으므로 권하지 않습니다.
- **이름을 직접 적기**는 바로 올릴 수 없을 때 쓸 수 있습니다. 이름이 있으면 Spring이 [이 예외를 내는 이름 조회를 거치지 않습니다](https://github.com/spring-projects/spring-framework/blob/v7.1.0/spring-web/src/main/java/org/springframework/web/method/annotation/AbstractNamedValueMethodArgumentResolver.java#L176-L189). 한 메서드에서 하나라도 빠뜨리면 그 매개변수는 여전히 영향을 받습니다. 시험한 것은 `@PathVariable`과 `@RequestParam`뿐이지만, 소스에서는 `@RequestHeader`와 `@CookieValue`도 같은 코드를 거칩니다. 애너테이션 없이 받는 `String status`는 필수 값이 아니므로, 동작을 유지하려면 `@RequestParam(name = "status", required = false)`로 적으세요.
- **미리 한 번씩 호출하기**는 이름을 저장해 두는 효과가 있습니다. 하지만 모든 인스턴스에서, 트래픽을 받기 전에, 모든 API를 호출해야 합니다. Spring은 매개변수를 차례로 처리하므로 필수 값도 모두 넣어야 합니다. 인증에서 막히거나 중간에 400이 나면 나머지 이름은 저장되지 않습니다. 상태를 바꾸는 API는 미리 호출하기도 어렵고, 헬스 체크 하나로는 다른 API가 준비되지 않습니다. 임시방편으로만 보세요.

이름을 직접 적는 방법은 다음과 같습니다.

```java
@GetMapping("/shops/{shop}/orders")
String orders(@PathVariable("shop") String shop, @RequestParam("status") String status) {
```

## 내 앱에서 확인하기

**1. 실제로 쓰는 `spring-core` 버전을 찾습니다.** 배포한 JAR을 직접 보는 방법이 가장 확실합니다.

```sh
jar tf target/4.2.0-true/app.jar | grep spring-core
```

```text
BOOT-INF/lib/spring-core-7.1.0.jar
```

프로젝트에서는 Maven이나 Gradle로 확인합니다. 7.0.11이나 7.1.0이면 영향을 받습니다.

```sh
# Maven
mvn dependency:tree -Dincludes=org.springframework:spring-core
# Gradle, in a project that has the wrapper
./gradlew dependencyInsight --configuration runtimeClasspath --dependency org.springframework:spring-core
```

Maven은 이 실습 프로젝트에서, Gradle은 같은 의존성을 넣은 별도 프로젝트에서 Gradle 8.14로 실행해 7.1.0이 나오는 것을 확인했습니다. Gradle 명령은 Wrapper 대신 설치된 `gradle`로 실행했습니다.

**2. 배포한 클래스에 매개변수 이름이 있는지 봅니다.** `com.example.ImplicitController` 자리에 오류가 난 컨트롤러를 넣습니다.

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

`-parameters`를 뺀 빌드에서는 아무것도 나오지 않았습니다. 이때는 Spring 버전이 아니라 [컴파일 옵션](https://docs.spring.io/spring-boot/maven-plugin/using.html)을 고쳐야 합니다.

**3. 로그에서 발생 시점을 봅니다.**

```sh
grep -E "threw exception .*Name for argument of type" app.log
```

예외를 따로 처리하지 않는 기본 설정의 Tomcat에서는 예외 한 건이 `ERROR` 한 줄로 나옵니다. `@ExceptionHandler`가 `IllegalArgumentException`이나 `Exception`을 처리하면 이 줄이 없고 상태 코드도 500이 아닐 수 있으니, 그런 앱에서는 처리기가 남기는 로그에서 `Name for argument of type`을 찾으세요.

이 `ERROR` 줄에는 요청 경로가 없으므로 같은 시각의 접근 로그나 APM에서 경로를 찾으세요. 오류가 그 경로를 처음 호출했을 때만 나고 이후 호출은 성공했다면 경쟁 상태일 가능성이 큽니다. 같은 경로가 계속 실패한다면 `-parameters` 누락을 먼저 의심하세요.

첫 요청은 앱을 시작한 직후가 아니라 몇 시간 뒤일 수도 있습니다. 기준은 시작 시각이 아니라 **그 API의 첫 호출**입니다.

## 정리

- `spring-core`가 7.0.11이나 7.1.0이면 Boot를 4.0.11, 4.1.4, 4.2.1 이상으로 올립니다.
- 당장 올릴 수 없으면 `@PathVariable`, `@RequestParam`, `@RequestHeader`처럼 요청 값을 받는 매개변수에 이름을 모두 적습니다.
- 다시 호출해도 계속 실패하면 `-parameters`가 빠졌는지 확인합니다.

WebFlux와 메시징, Kotlin 컨트롤러는 시험하지 않았습니다. Boot 4.2로 올리는 중이라면 [`-DskipTests`의 동작 변화](/ko/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)와 [`@Nested` 테스트의 컨텍스트 재사용 문제](/ko/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)도 확인하세요.

실습이 끝나면 폴더를 지웁니다.

```sh
cd .. && rm -rf first-request-lab
```
