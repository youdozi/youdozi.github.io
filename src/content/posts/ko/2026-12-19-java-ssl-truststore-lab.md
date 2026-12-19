---
{
  "title": "Java SSL 인증서 오류 해결: PKIX 실패와 TrustStore 실습",
  "description": "Java HTTPS에서 PKIX path building failed를 재현하고 전용 PKCS#12 TrustStore로 복구합니다. 호스트명 불일치와 서버 인증서 체인 누락을 구분하는 방법도 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-java-ssl-truststore-lab",
  "routeSlug": "2026-12-19-java-ssl-truststore-lab",
  "kind": "post",
  "publishedAt": "2026-12-19T18:14:41+09:00",
  "categories": [
    "security",
    "jdk"
  ],
  "tags": [
    "java",
    "jdk",
    "tls",
    "truststore",
    "security"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS arm64와 Azul Zulu JDK 21.0.1에서 루프백 HTTPS의 PKIX 실패, 전용 TrustStore로 복구, 호스트명 불일치와 복구, 잘못된 저장소 경로와 복구, 기본 설정의 재실패를 확인했습니다.",
  "reviewSources": [
    "https://docs.oracle.com/en/java/javase/21/security/",
    "https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html",
    "https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html"
  ]
}
---

`PKIX path building failed`는 Java 클라이언트가 서버 인증서에서 신뢰하는 인증서까지 유효한 경로를 만들지 못했을 때 나타납니다. 이 실습에서는 임시 자체 서명 인증서로 HTTPS 서버를 열고, 그 공개 인증서만 담은 전용 TrustStore를 클라이언트에 지정해 `200 OK`를 받습니다. 같은 TrustStore를 유지한 채 URL만 바꾸면 호스트명 검사에서 실패합니다.

[Oracle Java SE 21 보안 개발자 가이드](https://docs.oracle.com/en/java/javase/21/security/)는 2026년 3월판입니다. 기본 JSSE 신뢰 설정은 [JSSE 레퍼런스](https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html), 인증서 생성·내보내기·가져오기는 [JDK 21 keytool 매뉴얼](https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html), 서버 구성은 [JDK 21 HttpsServer API](https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html)를 참고했습니다. 아래 실행 결과는 2026년 12월 19일에 별도로 확인했습니다. 환경은 macOS arm64, Azul Zulu OpenJDK 21.0.1+12-LTS와 OpenSSL 4.1.0입니다.

## 루프백 HTTPS에서 신뢰와 호스트명을 확인하기

![기본 저장소에서 PKIX 실패, 전용 저장소로 성공, localhost에서 이름 오류, IP로 복구. 경로 오류와 복구를 확인한 뒤 기본 신뢰로 PKIX 실패 재현](/assets/img/architecture/2026-12-19-java-ssl-truststore-lab-ko.svg)

서버는 `127.0.0.1`의 임의 포트에 바인딩합니다. 인증서의 SAN(Subject Alternative Name)에는 `127.0.0.1`만 들어갑니다. 첫 요청은 기본 JSSE TrustStore로 실패하고, 새 JVM에서 전용 TrustStore를 지정하면 성공합니다. 같은 저장소로 `localhost`를 요청하면 이름이 불일치하고, 주소를 `127.0.0.1`로 되돌리면 다시 성공합니다. 이어 존재하지 않는 저장소 경로로 초기화 실패를 확인하고 올바른 경로로 복구합니다. 마지막에는 전용 설정을 빼고 PKIX 실패가 돌아오는지 확인합니다.

JDK 21의 `java`, `javac`, `keytool`, Bash, OpenSSL이 필요합니다. 로컬에서 `localhost`가 IPv4 루프백으로 해석되는 환경에서 아래 파일 세 개를 같은 디렉터리에 저장하세요.

### `LocalHttps.java`

```java
import com.sun.net.httpserver.HttpsConfigurator;
import com.sun.net.httpserver.HttpsServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

public class LocalHttps {
    public static void main(String[] args) throws Exception {
        char[] password = System.getenv("LAB_PASSWORD").toCharArray();
        var keys = KeyStore.getInstance("PKCS12");
        try (var input = Files.newInputStream(Path.of(args[0]))) {
            keys.load(input, password);
        }
        var managers = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        managers.init(keys, password);
        var tls = SSLContext.getInstance("TLS");
        tls.init(managers.getKeyManagers(), null, null);

        var server = HttpsServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setHttpsConfigurator(new HttpsConfigurator(tls));
        server.createContext("/", exchange -> {
            byte[] body = "OK".getBytes(StandardCharsets.UTF_8);
            try (exchange) {
                exchange.sendResponseHeaders(200, body.length);
                exchange.getResponseBody().write(body);
            }
        });
        server.start();
        System.out.println(server.getAddress().getPort());
    }
}
```

### `Fetch.java`

```java
import java.net.Proxy;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

public class Fetch {
    public static void main(String[] args) throws Exception {
        if (args.length == 2) {
            System.setProperty("javax.net.ssl.trustStore", args[1]);
            System.setProperty("javax.net.ssl.trustStoreType", "PKCS12");
            System.setProperty("javax.net.ssl.trustStorePassword", System.getenv("LAB_PASSWORD"));
        }

        var https = (HttpsURLConnection) URI.create(args[0]).toURL()
                .openConnection(Proxy.NO_PROXY);
        https.setConnectTimeout(5000);
        https.setReadTimeout(5000);
        try {
            int status = https.getResponseCode();
            try (var response = https.getInputStream()) {
                System.out.printf("%d %s%n", status, new String(response.readAllBytes(), StandardCharsets.UTF_8));
            }
        } finally {
            https.disconnect();
        }
    }
}
```

### `run.sh`

실행할 때마다 새 임시 디렉터리와 임의 비밀번호를 만듭니다. `server.p12`에는 서버 개인 키가, `client-trust.p12`에는 직접 생성한 공개 인증서만 들어갑니다. 스크립트 종료 시 서버를 멈추고 임시 파일을 지웁니다. 같은 디렉터리에서 `bash run.sh`를 실행하세요.

```bash
(
  set -euo pipefail
  umask 077
  lab=$(mktemp -d)
  server_pid=
  cleanup() {
    if [ -n "$server_pid" ]; then
      kill "$server_pid" 2>/dev/null || true
      wait "$server_pid" 2>/dev/null || true
    fi
    rm -rf -- "$lab"
  }
  trap cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  LAB_PASSWORD=$(openssl rand -hex 16)
  export LAB_PASSWORD
  keytool -genkeypair -alias local-https -keyalg RSA -keysize 2048 \
    -dname "CN=Local HTTPS Lab" -ext "SAN=IP:127.0.0.1" -validity 2 \
    -storetype PKCS12 -keystore "$lab/server.p12" -storepass:env LAB_PASSWORD
  keytool -exportcert -rfc -alias local-https -keystore "$lab/server.p12" \
    -storepass:env LAB_PASSWORD -file "$lab/server.pem"
  keytool -importcert -noprompt -alias local-https -file "$lab/server.pem" \
    -storetype PKCS12 -keystore "$lab/client-trust.p12" -storepass:env LAB_PASSWORD

  javac --add-modules jdk.httpserver -d "$lab" LocalHttps.java Fetch.java
  java --add-modules jdk.httpserver -cp "$lab" LocalHttps "$lab/server.p12" \
    > "$lab/port" &
  server_pid=$!
  for attempt in {1..50}; do
    [ -s "$lab/port" ] && break
    sleep 0.1
  done
  port=$(cat "$lab/port")
  [ -n "$port" ] || { echo "HTTPS server did not start" >&2; exit 1; }

  fetch() {
    java -Djava.net.preferIPv4Stack=true -cp "$lab" Fetch "$@"
  }
  expect_failure() {
    expected=$1
    shift
    if fetch "$@" > "$lab/client.log" 2>&1; then
      echo "Unexpected HTTPS success" >&2
      exit 1
    fi
    grep -m 1 -F "$expected" "$lab/client.log" || { cat "$lab/client.log"; exit 1; }
  }

  url="https://127.0.0.1:$port/"
  expect_failure 'PKIX path building failed' "$url"
  fetch "$url" "$lab/client-trust.p12"
  expect_failure 'No name matching localhost found' "https://localhost:$port/" "$lab/client-trust.p12"
  fetch "$url" "$lab/client-trust.p12"
  expect_failure 'problem accessing trust store' "$url" "$lab/missing.p12"
  fetch "$url" "$lab/client-trust.p12"
  expect_failure 'PKIX path building failed' "$url"
)
```

## 실제 실행 결과

아래는 `keytool` 진행 메시지를 생략한 클라이언트 출력입니다. 세 번의 `200 OK`는 전용 TrustStore 적용, URL 복구, 저장소 경로 복구의 결과입니다. 경로 오류에서는 내부 원인인 `KeyManagementException`을 표시했습니다. 재현한 세 증상은 PKIX 경로 실패, 호스트명 불일치, 저장소 파일 접근 실패입니다.

```text
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: No name matching localhost found
200 OK
Caused by: java.security.KeyManagementException: problem accessing trust store
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
```

## 운영 환경에서는 무엇을 수정하나요?

중간 인증서 누락과 유효 기간은 운영 진단 항목입니다. 이 실습은 그 두 조건을 재현하지 않습니다.

| 증상 | 확인할 것과 복구 방법 |
| --- | --- |
| `PKIX path building failed` | 서버가 제공하는 체인과 실제 실행 JVM의 신뢰 설정을 확인합니다. 중간 인증서가 빠졌다면 서버의 인증서 체인을 수정합니다. 승인된 내부 CA가 필요한 경우, 관리자가 별도 경로로 제공한 CA 인증서와 지문을 대조한 뒤 애플리케이션의 TrustStore에 반영합니다. |
| `problem accessing trust store` | 실행 JVM에서 전용 저장소의 경로와 읽기 권한, 형식과 비밀번호를 확인합니다. 실습에서는 경로를 고치면 연결이 복구됐습니다. |
| 이름 또는 SAN 불일치 | 요청 URL의 이름이나 IP가 인증서 SAN과 맞는지 확인합니다. 올바른 URL을 사용하거나 실제 서비스 이름을 포함한 인증서를 재발급합니다. |
| `CertificateExpiredException` 또는 `CertificateNotYetValidException` | 검증에 실패한 체인 구성원의 유효 기간과 실행 환경의 시각을 확인합니다. 시계를 바로잡거나 해당 인증서를 갱신한 뒤 같은 JVM과 URL로 재검증합니다. |

이 예제는 기본 JSSE 컨텍스트를 쓰며 `javax.net.ssl.trustStore`를 지정한 JVM에서는 그 저장소를 사용합니다. 이 설정은 기본 CA 목록에 인증서를 덧붙이는 방식이 아닙니다. 다른 HTTPS 대상도 호출하는 프로세스라면 필요한 신뢰 앵커를 함께 관리하거나 해당 클라이언트의 TLS 설정 범위를 좁히세요. 프레임워크가 별도 `SSLContext`를 만들면 그 설정도 확인하세요. 서버가 제시한 인증서를 무조건 가져오거나 인증서·호스트명 검사를 끄면 원래 확인해야 할 신뢰 조건을 잃습니다.

JDK 공급자별 eMudhra 신뢰 변경과 실제 런타임의 CA 목록을 조사하려면 [eMudhra 신뢰 저장소 점검](/ko/posts/2026-10-30-jdk-emudhra-truststore/)을 참고하세요.
