---
{
  "title": "Spring Boot Graceful Shutdown, 배포가 시작돼도 응답을 받을 수 있을까?",
  "description": "내장 Tomcat에서 5초짜리 요청을 실행하고 SIGTERM과 SIGKILL을 보냈습니다. 기존 응답과 새 연결의 차이, 컨테이너 종료 시간을 정하는 방법을 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-14-spring-boot-graceful-shutdown",
  "routeSlug": "2026-12-14-spring-boot-graceful-shutdown",
  "kind": "post",
  "publishedAt": "2026-12-14T16:11:00+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "tomcat",
    "graceful-shutdown",
    "kubernetes"
  ],
  "reviewedAt": "2026-12-14",
  "reviewStatus": "source-audited",
  "reviewScope": "JDK 21과 Spring Boot 3.5.16에서 두 종료 신호와 HTTP 응답을 확인했다. 컨테이너 종료 순서는 공식 문서로 확인했다.",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/3.5/reference/web/graceful-shutdown.html",
    "https://docs.docker.com/reference/cli/docker/container/stop/",
    "https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/"
  ]
}
---
사용자가 보고서를 기다리는 동안 서버를 내리면 응답은 어떻게 될까요? 5초 뒤에 짧은 응답을 보내는 Spring Boot 앱으로 시험했습니다. 처리 도중 `SIGTERM`을 보내자 먼저 들어온 요청은 `200 done`으로 끝났습니다. 그런데 신호를 보내고 0.5초 뒤에 같은 주소로 새 연결을 열자 거부됐습니다. 배포 상태를 확인할 때는 두 요청을 따로 봐야 합니다.

## 같은 주소에서 서로 다른 결과가 나온 이유

[Spring Boot 3.5의 종료 절차](https://docs.spring.io/spring-boot/3.5/reference/web/graceful-shutdown.html)에서 Graceful Shutdown은 기본으로 켜져 있습니다. 애플리케이션 컨텍스트가 닫히면 내장 Tomcat은 새 연결을 받지 않고 이미 처리 중인 요청이 끝나기를 기다립니다. 이때 기존 요청이 돌려줄 응답을 기다리는 클라이언트와 지금 처음 접속하는 클라이언트는 서로 다른 상황에 놓입니다.

![보고서 요청 처리 중 SIGTERM을 받으면 새 연결은 거부되고 기존 요청은 200으로 완료된다. SIGKILL에서는 기존 연결이 끊긴다.](/assets/img/architecture/2026-12-14-spring-boot-graceful-shutdown-ko.svg)

두 번 모두 컨트롤러가 `REPORT_STARTED`를 출력한 뒤에 신호를 보냈습니다. 아래 표는 macOS에서 JDK 21.0.1, Spring Boot 3.5.16, 내장 Tomcat 10.1.55로 각 신호로 두 번씩 실행한 기록입니다.

| 신호 | 처리 중이던 요청 | 새 TCP 연결 | 신호부터 실험 종료까지 |
| --- | --- | --- | --- |
| SIGTERM | HTTP 200, 본문 `done` | 0.5초 뒤 연결 거부 | 5.06초, 5.11초 |
| SIGKILL | `RemoteDisconnected` | 프로세스 종료 후 연결 거부 | 두 번 모두 0.01초 |

`SIGKILL`은 JVM이 종료 훅을 실행할 기회도 주지 않습니다. 클라이언트는 HTTP 오류 응답을 읽기도 전에 연결을 잃었습니다. 두 번째 요청은 매번 새 소켓을 썼습니다. 기존 연결을 재사용하거나 프록시를 거치면 관측 결과가 달라질 수 있습니다. 특히 연결 거부와 HTTP 503은 구별해야 합니다. 503을 읽었다면 응답을 보낸 서버나 프록시가 있었다는 뜻입니다.

## 종료 시점을 맞춰 재현하기

빈 디렉터리에 다음 파일 세 개를 만듭니다. JDK 21, Gradle 9.9.4, Python 3.13을 사용했습니다. macOS나 Linux에서 18080 포트를 비워 두세요. 실험은 로컬 호스트에만 바인딩하고 스크립트가 직접 시작한 자바 프로세스에만 신호를 보냅니다.

**`build.gradle`** 에서 실행에 필요한 라이브러리를 한 곳에 복사합니다. 이렇게 하면 실행 중인 JVM의 PID를 바로 얻을 수 있습니다.

```groovy
plugins { id 'java' }
repositories { mavenCentral() }
dependencies {
    implementation platform('org.springframework.boot:spring-boot-dependencies:3.5.16')
    implementation 'org.springframework.boot:spring-boot-starter-web'
}
tasks.register('copyLibs', Copy) {
    from configurations.runtimeClasspath
    into layout.buildDirectory.dir('libs/runtime')
}
```

**`src/main/java/demo/App.java`** 에서 5초 동안 기다리는 이유는 종료 신호를 받을 때 요청이 처리 중인 상태를 만들기 위해서입니다. 실제 보고서 생성이나 파일 전송은 생략했습니다.

```java
package demo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class App {
    public static void main(String[] args) {
        SpringApplication.run(App.class, args);
    }

    @GetMapping("/report")
    public String report() throws InterruptedException {
        System.out.println("REPORT_STARTED");
        Thread.sleep(5000);
        return "done";
    }
}
```

**`probe.py`** 는 신호마다 앱을 새로 시작합니다. 첫 요청은 별도 스레드에서 보내고, 서버 로그로 요청이 시작된 것을 확인한 뒤 신호를 보냅니다. 서버 기동 시간이 달라도 같은 지점에서 비교할 수 있습니다.

```python
import http.client
import signal
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

def request():
    conn = http.client.HTTPConnection("127.0.0.1", 18080, timeout=10)
    try:
        conn.request("GET", "/report")
        res = conn.getresponse()
        return res.status, res.read().decode()
    except OSError as error:
        return type(error).__name__
    finally:
        conn.close()

def wait_for(marker):
    for _ in range(300):
        if marker in log.read_text():
            return
        if app.poll() is not None:
            break
        time.sleep(0.05)
    raise RuntimeError(f"Check {log} for {marker}")

for sig in (signal.SIGTERM, signal.SIGKILL):
    log = Path(sig.name + ".log")
    with log.open("w") as out, ThreadPoolExecutor(1) as pool:
        app = subprocess.Popen([
            "java", "-cp", "build/classes/java/main:build/libs/runtime/*",
            "demo.App", "--server.port=18080", "--server.address=127.0.0.1",
            "--spring.lifecycle.timeout-per-shutdown-phase=10s"
        ], stdout=out, stderr=subprocess.STDOUT)
        try:
            wait_for("Started App in")
            first = pool.submit(request)
            wait_for("REPORT_STARTED")
            start = time.monotonic()
            app.send_signal(sig)
            if sig == signal.SIGKILL:
                app.wait(timeout=5)
            else:
                time.sleep(0.5)
            second = request()
            print(sig.name, "first", first.result(), "second", second)
            app.wait(timeout=20)
            print("elapsed", round(time.monotonic() - start, 2), "s")
        finally:
            if app.poll() is None:
                app.kill()
                app.wait()
```

실습 폴더에서 다음 명령으로 독립된 Gradle 프로젝트를 만들고 실행합니다. 첫 빌드에는 Maven Central에 접근할 수 있어야 합니다.

```bash
echo "rootProject.name = 'drain'" > settings.gradle
gradle classes copyLibs
python3 probe.py
```

`SIGTERM.log`에서 `REPORT_STARTED` 다음에 `Commencing graceful shutdown`과 `Graceful shutdown complete`가 차례로 남았습니다. 클라이언트의 `first` 값도 확인하세요. 서버 종료 로그만으로는 클라이언트가 본문을 끝까지 읽었는지 알 수 없습니다. `elapsed`에는 두 번째 연결 시도와 프로세스 종료 확인 시간도 포함됩니다.

## 배포 환경에서 먼저 확인할 두 가지

**대체 인스턴스가 요청을 받을 준비가 됐는가?** 이번 실험은 서버가 한 대라 새 연결을 받을 곳이 없었습니다. 롤링 배포에서는 새 인스턴스가 준비된 뒤 기존 인스턴스로 향하는 트래픽을 줄여야 합니다. 전환 중에도 연속해서 요청을 보내고 인스턴스별 접근 로그와 클라이언트 오류를 함께 확인하세요.

**바깥에서 JVM을 먼저 강제 종료하지 않는가?** 예제의 `spring.lifecycle.timeout-per-shutdown-phase=10s`는 종료 단계별 대기 한도입니다. [Docker의 stop 명령](https://docs.docker.com/reference/cli/docker/container/stop/)은 별도 설정이 없으면 먼저 SIGTERM을 보내고, 제한 시간이 지나도 프로세스가 남아 있으면 SIGKILL을 보냅니다. [Kubernetes의 종료 유예 시간](https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/)은 `preStop`이 시작되기 전부터 줄어듭니다.

예를 들어 Pod에 15초를 주고 `preStop`이 8초를 썼다면 기본 유예 시간 중 남은 몫은 약 7초입니다. 이때 앱의 한 단계가 10초를 모두 쓸 수 있다고 가정하면 3초가 모자랍니다. 실제로는 다른 종료 단계와 정리 시간도 필요합니다. 이 계산은 설정 예시이며 컨테이너에서 측정한 값은 아닙니다.

마지막으로 주문 생성처럼 데이터가 바뀌는 요청은 응답이 끊긴 시점에 이미 커밋됐을 수 있습니다. 재시도 전에 주문 식별자로 처리 결과를 조회하거나 같은 멱등 키를 재사용하세요. 이 실험에서 확인한 범위는 HTTP 응답을 끝까지 받았는지까지입니다.
