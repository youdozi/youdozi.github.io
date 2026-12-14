---
{
  "title": "Spring Boot Graceful Shutdown — What Happens to a Request During Deployment?",
  "description": "Send SIGTERM and SIGKILL during a five-second request on embedded Tomcat. Compare the active response with a fresh connection and budget time for container shutdown.",
  "language": "en",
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
  "reviewScope": "Tested both signals and HTTP responses on JDK 21 and Spring Boot 3.5.16. Container behavior follows the linked documentation.",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/3.5/reference/web/graceful-shutdown.html",
    "https://docs.docker.com/reference/cli/docker/container/stop/",
    "https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/"
  ]
}
---
If a deployment starts while a customer is waiting for a report, will the response still arrive? I tried this with a Spring Boot endpoint that waits five seconds before returning a short body. When I sent `SIGTERM` during the request, the first client received `200 done`. A second client opening a new connection to the same URL half a second later got a connection refusal. A deployment test needs to cover both clients.

## Why the same endpoint produced two outcomes

[Spring Boot 3.5 enables graceful shutdown by default](https://docs.spring.io/spring-boot/3.5/reference/web/graceful-shutdown.html). When the application context closes, embedded Tomcat stops accepting new connections and waits for active requests to finish. One client already has a request inside the controller. The other still needs to establish a connection.

![During a report request, SIGTERM lets the active request finish with 200 while refusing a fresh connection. SIGKILL cuts off the active connection.](/assets/img/architecture/2026-12-14-spring-boot-graceful-shutdown-en.svg)

In both runs I sent the signal after the controller printed `REPORT_STARTED`. I ran each case twice on macOS with JDK 21.0.1, Spring Boot 3.5.16 and embedded Tomcat 10.1.55.

| Signal | Active request | New TCP connection | Signal to end of probe |
| --- | --- | --- | --- |
| SIGTERM | HTTP 200, body `done` | Refused after 0.5 s | 5.06 s, 5.11 s |
| SIGKILL | `RemoteDisconnected` | Refused after process exit | 0.01 s both times |

`SIGKILL` gives the JVM no opportunity to run its shutdown hooks. The first client lost the connection before it could read an HTTP status. Each second request used a fresh socket. A persistent connection or a proxy can change what you see. In particular, a connection refusal happens before an HTTP exchange, whereas a 503 means a server or proxy returned a response.

## Reproduce the timing

Create the following three files in an empty directory. I used JDK 21, Gradle 9.9.4 and Python 3.13. On macOS or Linux, make sure port 18080 is free. The app binds to loopback and the script signals only the Java process it starts.

**`build.gradle`** copies runtime dependencies into one directory so the probe can launch the JVM directly and obtain its PID.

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

**`src/main/java/demo/App.java`** keeps the request active for five seconds. The delay stands in for report generation. The endpoint sends a short string and does not stream a file.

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

**`probe.py`** starts a fresh app for each signal. It sends the first request on a worker thread and waits for the controller to log its entry before signaling the process. That keeps the point of interruption consistent even when startup times vary.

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

Run these commands in the exercise directory to give it its own Gradle project. A clean build needs access to Maven Central.

```bash
echo "rootProject.name = 'drain'" > settings.gradle
gradle classes copyLibs
python3 probe.py
```

In `SIGTERM.log`, I saw `REPORT_STARTED`, then `Commencing graceful shutdown`, then `Graceful shutdown complete`. Check the client's `first` value as well. The shutdown log alone cannot tell you whether the client read the entire body. The `elapsed` measurement includes the second connection attempt and the wait for process exit.

## Two questions to ask before a rollout

**Can a replacement instance serve new requests?** This experiment had a single server, so new connections had nowhere to go. In a rolling deployment, make sure the replacement is ready before shifting traffic off the old instance. Keep sending requests during the transition and compare client errors with access logs from each instance.

**Could the runtime kill the JVM too early?** The example sets `spring.lifecycle.timeout-per-shutdown-phase=10s` for each shutdown phase. By default, [Docker stop](https://docs.docker.com/reference/cli/docker/container/stop/) sends SIGTERM and follows up with SIGKILL if the process outlives the timeout. In [Kubernetes](https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/), the Pod termination grace period starts counting down before the `preStop` hook runs.

For example, if the Pod has 15 seconds and the hook takes eight, roughly seven seconds remain in the original budget. A phase that needs its full ten seconds would already be three seconds short. Allow time for other phases and cleanup as well. This is a budgeting example. I ran the probe on a local JVM and did not measure container shutdown.

For a write such as order creation, the transaction might already have committed by the time the connection drops. Look up the order by ID or reuse the same idempotency key on retry. The probe only establishes whether the client received the complete HTTP response.
