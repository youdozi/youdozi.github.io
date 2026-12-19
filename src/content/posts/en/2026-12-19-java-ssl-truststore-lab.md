---
{
  "title": "Fix Java SSL Certificate Errors: PKIX and TrustStore Lab",
  "description": "Reproduce PKIX path building failed in Java HTTPS and recover with a dedicated PKCS#12 truststore. Distinguish hostname mismatches from missing server chain certificates.",
  "language": "en",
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
  "reviewScope": "On macOS arm64 with Azul Zulu JDK 21.0.1, verified the loopback PKIX failure, recovery with a dedicated truststore, hostname mismatch and recovery, an incorrect truststore path and recovery, and failure with default trust again.",
  "reviewSources": [
    "https://docs.oracle.com/en/java/javase/21/security/",
    "https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html",
    "https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html"
  ]
}
---

`PKIX path building failed` means the Java client could not build a valid path from the server certificate to a certificate it trusts. In this lab, you start an HTTPS server with a temporary self-signed certificate and get `200 OK` by pointing the client at a dedicated truststore that contains only the public certificate. Change just the URL and the same truststore still leaves you with a hostname mismatch.

The [Oracle Java SE 21 Security Developer’s Guide](https://docs.oracle.com/en/java/javase/21/security/) is dated March 2026. The lab uses the [JSSE reference guide](https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html) for default trust configuration, the [JDK 21 keytool manual](https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html) to generate, export and import the certificate, and the [JDK 21 HttpsServer API](https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html) to configure the server. The results below were recorded separately on December 19, 2026, on macOS arm64 with Azul Zulu OpenJDK 21.0.1+12-LTS and OpenSSL 4.1.0.

## Check trust and the hostname over loopback HTTPS

![Default trust fails PKIX. A dedicated store succeeds. localhost fails the name check. The IP restores the connection. A missing store fails. Restoring its path succeeds before retrying default trust.](/assets/img/architecture/2026-12-19-java-ssl-truststore-lab-en.svg)

The server binds to an ephemeral port on `127.0.0.1`. Its certificate lists only `127.0.0.1` in the Subject Alternative Name (SAN). The first request fails with default JSSE trust. The next succeeds when a fresh JVM uses the dedicated truststore. With the same store, a request to `localhost` fails the name check, and switching back to `127.0.0.1` restores the connection. The next request points to a missing store and fails during SSL context initialization. Restoring the path recovers the connection. The final request confirms that the PKIX error returns when you omit the dedicated store.

You need `java`, `javac`, and `keytool` from JDK 21, plus Bash and OpenSSL. Save the three files below in the same directory on a machine where `localhost` resolves to IPv4 loopback.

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

Each run generates a fresh temporary directory and a random password. The server's private key lives in `server.p12`. The `client-trust.p12` file contains only the public certificate generated locally. On exit, the script stops the server and removes its temporary files. Run `bash run.sh` in the same directory.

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

## Observed output

The client printed the lines below, with `keytool` progress messages omitted. The three `200 OK` responses follow the truststore change, the URL correction, and the path correction. For the path error, the script prints the underlying `KeyManagementException`. The lab reproduces three distinct symptoms: PKIX path failure, hostname mismatch, and failure to access the store file.

```text
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: No name matching localhost found
200 OK
Caused by: java.security.KeyManagementException: problem accessing trust store
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
```

## What should you fix in production?

The missing intermediate and validity checks below cover production scenarios outside this lab.

| Symptom | What to check and fix |
| --- | --- |
| `PKIX path building failed` | Inspect the chain the server sends and the trust configuration of the running JVM. If an intermediate is missing, fix the chain on the server. If you need an approved internal CA, verify the certificate and its fingerprint through an independent channel provided by your administrator before adding it to the application's truststore. |
| `problem accessing trust store` | Check the store path, read permissions, format, and password in the running JVM. Correcting the path restored the connection in this lab. |
| Hostname or SAN mismatch | Check that the URL’s DNS name or IP address matches the certificate’s SAN. Use the correct URL or reissue the certificate with the actual service name. |
| `CertificateExpiredException` or `CertificateNotYetValidException` | Check the validity period of the failing certificate in the chain and the clock on the runtime host. Correct the clock or renew the certificate, then test the same JVM and URL again. |

This example uses the default JSSE context. With `javax.net.ssl.trustStore` set, that JVM uses the specified store in place of the default CA list. If the process calls other HTTPS endpoints, maintain the trust anchors it needs or scope the TLS configuration to the individual client. If your framework creates its own `SSLContext`, inspect that configuration too. Blindly importing the certificate offered by a server or turning off certificate or hostname checks removes the assurance those checks provide.

For JDK vendor changes to eMudhra trust and a read-only inventory of the runtime’s CAs, see [checking the eMudhra truststore](/en/posts/2026-10-30-jdk-emudhra-truststore/).
