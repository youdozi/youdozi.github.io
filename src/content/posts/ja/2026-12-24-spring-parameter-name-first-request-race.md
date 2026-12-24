---
{
  "language": "ja",
  "translationKey": "2026-12-24-spring-parameter-name-first-request-race",
  "routeSlug": "2026-12-24-spring-parameter-name-first-request-race",
  "title": "デプロイ直後の最初のリクエストだけたまに失敗する: -parameters を付けても出る Spring のパラメーター名エラー",
  "description": "-parameters を付けていても、最初の同時リクエストでまれに出る Name for argument of type エラーを再現します。Spring Framework 7.0.11 と 7.1.0 の競合状態をオプションの付け忘れと見分け、対処法を比較します。",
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
  "reviewScope": "macOS 27.2.1、Java 21.0.1、Maven 3.10.0 で、Spring Framework 7.0.10、7.0.11、7.0.12、7.1.0、7.1.1 の MethodParameter と、Spring Boot 4.2.0、4.2.1 への HTTP リクエストを実行しました。Boot 4.0 と 4.1 は POM の確認のみです。WebFlux、メッセージング、Kotlin、Windows、Linux は試していません。",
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

Spring Boot アプリの起動直後に同じ API へリクエストが集中すると、そのうちの 1 件がまれに 500 で失敗し、次のログが残ることがあります。

```text
java.lang.IllegalArgumentException: Name for argument of type [java.lang.String] not specified, and parameter name information not available via reflection. Ensure that the compiler uses the '-parameters' flag.
```

メッセージは `-parameters` コンパイルオプションの確認を促しています。しかし、オプションを有効にしているのに**ある API への最初の同時リクエストでだけ**発生し、次からは成功するなら、Spring Framework 7.0.11 と 7.1.0 の[競合状態のバグ](https://github.com/spring-projects/spring-framework/issues/37754)かもしれません。2026 年 12 月 24 日時点で修正版が出ているので、**Spring Boot をパッチバージョン 1 つ分上げれば解決します。**

| 影響を受ける Boot | 含まれる Framework | 上げる先 | 含まれる Framework |
| --- | --- | --- | --- |
| 4.0.10 | 7.0.11 | 4.0.11 | 7.0.12 |
| 4.1.3 | 7.0.11 | 4.1.4 | 7.0.12 |
| 4.2.0 | 7.1.0 | 4.2.1 | 7.1.1 |

この表は各バージョンの `spring-boot-dependencies` の POM で確認しました。実際の HTTP リクエストは 4.2.0 と 4.2.1 で試しています。

## `-parameters` の付け忘れと見分ける

どちらの問題も、例外メッセージとステータスコードは同じです。違いは**同じ API をもう一度呼んだとき**に現れます。次の表は、後述の実験で確認した結果です。

| 確認する点 | 競合状態 | `-parameters` の付け忘れ |
| --- | --- | --- |
| 失敗するリクエスト | その API への最初の同時リクエストの一部 | 名前を省略した API へのすべてのリクエスト |
| もう一度呼ぶと | 200 | 500 |
| クラスファイルの `MethodParameters` | ある | ない |
| `spring-core` のバージョン | 7.0.11 または 7.1.0 | 関係なし |

競合状態は毎回起きるわけではありません。デプロイ後にエラーが出なかったとしても、影響のないバージョンだとは限らないため、症状より先にバージョンを確認してください。

## 2 つのリクエストが重なると起きること

`@PathVariable String shop` のように名前を省略すると、Spring はパラメーター名 `shop` をクラスファイルから探します。見つけた名前は `MethodParameter` オブジェクトに保存され、このオブジェクトは同じ API を処理するリクエスト間で共有されます。名前がまだ保存されていないときに 2 つのリクエストが重なると、次の順序になることがあります。

![リクエスト A と B が同じ MethodParameter の名前を初めて読む順序。どちらも parameterName から null を読む。A は名前を見つけて parameterName に shop を保存し、discoverer を null にしてから shop を返し、200 で終わる。その後 B が discoverer を読むと null なので、名前を調べない。7.0.11 と 7.1.0 では、B は先に読んでローカル変数に持っていた null を返して 500 になる。7.0.12 と 7.1.1 では、フィールドを再読して shop を返すので 200 になる。](/assets/img/architecture/2026-12-24-spring-parameter-name-first-request-race-ja.svg)

`discoverer` は、名前を探すオブジェクト `parameterNameDiscoverer` を略したものです。リクエスト B は、名前が保存される前に `parameterName` を読み、名前を調べ終えた後に `discoverer` を読みました。そのため、名前はすでに保存されているのに、先に読んだ `null` を返してしまいます。

[修正](https://github.com/spring-projects/spring-framework/commit/5220ef1bd439b18689d85eabe4c2199b671b41e1)では、最後にローカル変数を返す代わりに、フィールドを読み直します。7.1.0 と 7.1.1 の差分から要点だけを抜き出すと、次のとおりです。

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

このバグは、一度見つけた名前をリクエストのたびに調べ直さないようにした [7.0.11 の性能改善](https://github.com/spring-projects/spring-framework/issues/37625)で入りました。7.0.10 も最後にフィールドを読んでいたため、この問題はありません。

## `MethodParameter` だけで再現する

macOS 27.2.1、Apple M2、Java 21.0.1 で実行しました。実験には Java 21 以降、Maven、Bash が必要です。ほかの作業で負荷の高いマシンで測った値で、回数は実行のたびに大きく変わります。

```sh
mkdir first-request-lab && cd first-request-lab
```

`Race.java` は、まだ誰も読んでいない `MethodParameter` を次々に作り、複数のスレッドから同時に名前を読みます。遅延の挿入や、デバッガーによる順序の強制はしていません。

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

`rounds` は 10 秒間に試したオブジェクトの数、`null` は名前を得られなかった読み取りの数です。スレッドを 2 つに減らした結果（`Race 2`）も表にまとめました。

| バージョン | 4 スレッド: 試した数 | `null` | 2 スレッド: 試した数 | `null` |
| --- | --- | --- | --- | --- |
| 7.0.10 | 287,995 | 0 | 1,287,992 | 0 |
| 7.0.11 | 500,383 | 12,988 | 1,674,060 | 69,259 |
| 7.0.12 | 476,671 | 0 | 2,321,838 | 0 |
| 7.1.0 | 654,786 | 129,164 | 2,348,577 | 310 |
| 7.1.1 | 376,280 | 0 | 2,162,255 | 0 |

`null` が出たのは 7.0.11 と 7.1.0 だけでした。ほかのバージョンの 0 は、この回数では発生しなかったという意味で、それだけで確率が 0 だと証明するものではありません。修正済みという判断は、前述のソースの差分と合わせたものです。7.0.11 と 7.1.0 の `MethodParameter` のソースは同一です。両者の差はタイミングや負荷によるものと考えられるので、バージョンごとの発生率とは見なさないでください。

## 実際の HTTP リクエストで再現する

API ごとの最初のリクエストは、アプリを起動するたびに一度しかありません。そこで、同じ形のハンドラーメソッドを 2,000 個作り、それぞれの最初のリクエストを 1 回の試行として数えます。1 つのメソッドに複数のパスを割り当てるだけでは、Spring が名前の情報を共有するため、メソッド自体を分ける必要があります。

`pom.xml` では、Boot のバージョンと `-parameters` の有無をコマンドから切り替えられるようにしました。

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

`generate.sh` は、名前を省略したコントローラーと、名前を明記したコントローラーを作ります。パラメーターは、注文検索 API のように 8 個あります。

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

`FirstRequests.java` は、API ごとに 16 件のリクエストを最後の 1 バイトだけ残して送り、続けてその 1 バイトを順に送って、ほぼ同時に届くようにします。すべてのレスポンスを受け取ったら、同じ API をもう一度呼びます。一度に 4 つの API を処理します。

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

`run.sh` は、アプリを新しく起動して上のプログラムを実行し、最後にアプリを終了します。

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

3 通りにビルドし、4.2.0 と 4.2.1 を比べます。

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

`first` は最初の同時リクエスト 32,000 件、`later` はその後に 1 件ずつ送ったリクエスト 2,000 件のステータスコードです。4.2.0 では最初の同時リクエストのうち 6 件が 500 になり、同じ API を呼び直した 2,000 件はすべて 200 でした。500 の件数は、ログに残った上記の例外の件数と一致しました。

これより前に、パラメーターが 2 個のハンドラー 500 個へ 8 件ずつ送ったときは、4,000 件を 2 回試しても一度も失敗しませんでした。リクエストが重なるタイミングはごく短いため、この実験ではパラメーターと同時リクエストを増やして、重なる機会を多くしています。この割合を本番環境の失敗確率と見なさないでください。

## 対処法を比べる

ほかの方法も同じ負荷で確認します。

```sh
./run.sh 4.2.0 true explicit 2000
./run.sh 4.2.0 true implicit 2000 warm
./run.sh 4.2.0 false implicit 100
./run.sh 4.2.0 false explicit 100
```

競合状態を調べる 4 つの構成は、毎回アプリを起動し直して 3 回ずつ、`-parameters` を外した 2 つの構成は 1 回ずつ実行しました。

| 構成 | 最初の同時リクエストでの 500（実行ごと） | 呼び直した結果 |
| --- | --- | --- |
| 4.2.0、名前を省略 | 32,000 件中 6、5、5 件 | すべて 200 |
| **4.2.1 に上げる** | 32,000 件中 0、0、0 件 | すべて 200 |
| 4.2.0、名前を明記 | 32,000 件中 0、0、0 件 | すべて 200 |
| 4.2.0、API ごとに事前に 1 回呼ぶ | 32,000 件中 0、0、0 件 | すべて 200 |
| 4.2.0、`-parameters` なし、名前を省略 | 1,600 件中 1,600 件 | すべて 500 |
| 4.2.0、`-parameters` なし、名前を明記 | 1,600 件中 0 件 | すべて 200 |

- **Boot のパッチバージョンを上げる**のが第一です。原因が修正され、コードの変更も要りません。Boot をそのままにして Framework だけを変える組み合わせは試していないため、勧めません。
- **名前を明記する**方法は、すぐに上げられないときに使えます。名前があれば、Spring は[この例外を投げる名前の検索を通りません](https://github.com/spring-projects/spring-framework/blob/v7.1.0/spring-web/src/main/java/org/springframework/web/method/annotation/AbstractNamedValueMethodArgumentResolver.java#L176-L189)。1 つでも書き漏らすと、そのパラメーターは影響を受けたままです。試したのは `@PathVariable` と `@RequestParam` だけですが、ソースでは `@RequestHeader` と `@CookieValue` も同じコードを通ります。アノテーションなしで受け取る `String status` は必須ではないため、動作を保つには `@RequestParam(name = "status", required = false)` と書きます。
- **事前に 1 回ずつ呼ぶ**方法には、名前を保存しておく効果があります。ただし、すべてのインスタンスで、トラフィックを受ける前に、すべての API を呼ぶ必要があります。Spring はパラメーターを順に処理するため、必須の値もすべて含めてください。認証で止まったり、途中で 400 になったりすると、残りの名前は保存されません。状態を変える API は事前に呼びにくく、ヘルスチェックを 1 つ呼んでもほかの API の準備にはなりません。一時しのぎと考えてください。

名前は次のように明記します。

```java
@GetMapping("/shops/{shop}/orders")
String orders(@PathVariable("shop") String shop, @RequestParam("status") String status) {
```

## 自分のアプリで確認する

**1. 実際に使われている `spring-core` のバージョンを調べます。** デプロイした JAR の中を直接見るのが最も確実です。

```sh
jar tf target/4.2.0-true/app.jar | grep spring-core
```

```text
BOOT-INF/lib/spring-core-7.1.0.jar
```

プロジェクトでは Maven か Gradle で確認します。7.0.11 か 7.1.0 なら影響を受けます。

```sh
# Maven
mvn dependency:tree -Dincludes=org.springframework:spring-core
# Gradle, in a project that has the wrapper
./gradlew dependencyInsight --configuration runtimeClasspath --dependency org.springframework:spring-core
```

Maven はこの実験プロジェクトで、Gradle は同じ依存関係を入れた別のプロジェクトで Gradle 8.14 を使って実行し、どちらも 7.1.0 と表示されることを確認しました。Gradle のコマンドは、Wrapper ではなくインストール済みの `gradle` で実行しました。

**2. デプロイしたクラスにパラメーター名があるかを見ます。** `com.example.ImplicitController` は、エラーが出たコントローラーに置き換えてください。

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

`-parameters` を外したビルドでは何も表示されませんでした。その場合に直すのは Spring のバージョンではなく、[コンパイルオプション](https://docs.spring.io/spring-boot/maven-plugin/using.html)です。

**3. ログで発生時刻を見ます。**

```sh
grep -E "threw exception .*Name for argument of type" app.log
```

例外を独自に処理していないデフォルト設定の Tomcat では、例外 1 件につき `ERROR` が 1 行出ます。`@ExceptionHandler` が `IllegalArgumentException` や `Exception` を処理していると、この行は出ず、ステータスコードも 500 とは限りません。その場合は、ハンドラーが残すログから `Name for argument of type` を探してください。

この `ERROR` の行にはリクエストのパスがないので、同じ時刻のアクセスログや APM でパスを探してください。そのパスが初めて呼ばれたときにだけエラーが発生し、その後の呼び出しが成功していれば、競合状態の可能性が高いといえます。同じパスが失敗し続けるなら、まず `-parameters` の付け忘れを疑ってください。

最初のリクエストは、起動直後ではなく数時間後に来ることもあります。基準は起動時刻ではなく、**その API の最初の呼び出し**です。

## まとめ

- `spring-core` が 7.0.11 か 7.1.0 なら、Boot を 4.0.11、4.1.4、4.2.1 以降に上げます。
- すぐに上げられないなら、`@PathVariable`、`@RequestParam`、`@RequestHeader` など、リクエストの値を受け取るパラメーターに名前をすべて書きます。
- 呼び直しても失敗し続けるなら、`-parameters` が抜けていないかを確認します。

WebFlux、メッセージング、Kotlin のコントローラーは試していません。Boot 4.2 へ上げる途中なら、[`-DskipTests` の動作の変化](/ja/posts/2026-12-24-spring-boot-4-2-failsafe-skiptests/)と [`@Nested` テストのコンテキスト再利用の問題](/ja/posts/2026-12-24-spring-boot-4-2-nested-context-reuse/)も確認してください。

実験が終わったらフォルダーを削除します。

```sh
cd .. && rm -rf first-request-lab
```
