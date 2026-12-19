---
{
  "title": "Java SSL 证书错误排查：PKIX 失败与 TrustStore 实验",
  "description": "复现 Java HTTPS 的 PKIX path building failed，用独立的 PKCS#12 信任库恢复连接，并区分主机名不匹配和服务器证书链缺失。",
  "language": "zh-CN",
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
  "reviewScope": "在 macOS arm64 和 Azul Zulu JDK 21.0.1 上验证了回环 HTTPS 的 PKIX 失败、独立信任库恢复、主机名不匹配及恢复、信任库路径错误及恢复，以及重新使用默认信任库时再次失败。",
  "reviewSources": [
    "https://docs.oracle.com/en/java/javase/21/security/",
    "https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html",
    "https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html"
  ]
}
---

Java 客户端无法从服务器证书构建到受信任证书的有效路径时，会报 `PKIX path building failed`。本实验用临时自签名证书启动 HTTPS 服务，再让客户端使用仅包含该公开证书的独立 TrustStore（信任库），得到 `200 OK`。保留同一个信任库，只改 URL，就能看到主机名校验失败。

[Oracle Java SE 21 安全开发者指南](https://docs.oracle.com/en/java/javase/21/security/)为 2026 年 3 月版。默认信任配置参考 [JSSE 参考指南](https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html)，证书生成、导出和导入参考 [JDK 21 keytool 手册](https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html)，服务器配置参考 [JDK 21 HttpsServer API](https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html)。下文的运行结果单独于 2026 年 12 月 19 日记录，环境为 macOS arm64、Azul Zulu OpenJDK 21.0.1+12-LTS 和 OpenSSL 4.1.0。

## 在回环 HTTPS 上检查证书信任和主机名

![默认信任库触发 PKIX 错误，独立信任库连接成功，localhost 校验失败，恢复 IP 后成功。 修正路径后恢复，再用默认信任库复现 PKIX 错误](/assets/img/architecture/2026-12-19-java-ssl-truststore-lab-zh-CN.svg)

服务器绑定到 `127.0.0.1` 上的临时端口。证书的主题备用名称（SAN）里只有 `127.0.0.1`。第一次请求使用 JSSE 默认信任库并失败。第二次请求在新 JVM 中使用独立信任库并成功。继续使用同一个信任库访问 `localhost`，主机名校验会失败。地址改回 `127.0.0.1` 后，连接恢复。接下来指定一个不存在的信任库，TLS 上下文初始化失败，恢复正确路径后连接成功。最后省略独立信任库，确认 PKIX 错误再次出现。

需要 JDK 21 提供的 `java`、`javac` 和 `keytool`，以及 Bash 和 OpenSSL。请在 `localhost` 能解析到 IPv4 回环地址的环境中，将下面三个文件保存到同一个目录。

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

每次运行都会创建新的临时目录和随机密码。`server.p12` 中保存服务器私钥，`client-trust.p12` 只包含本地生成的公开证书。脚本退出时会停止服务器并删除临时文件。在同一个目录运行 `bash run.sh`。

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

## 实际运行结果

以下是省略 `keytool` 进度信息后的客户端输出。三次 `200 OK` 分别对应启用独立信任库、修正 URL 和恢复信任库路径。对路径错误，脚本展示底层的 `KeyManagementException`。实验复现了三种症状：PKIX 路径构建失败、主机名不匹配和信任库文件访问失败。

```text
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: No name matching localhost found
200 OK
Caused by: java.security.KeyManagementException: problem accessing trust store
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
```

## 生产环境中应该修复什么？

下面的中间证书缺失和有效期检查适用于生产排查，超出本实验的复现范围。

| 症状 | 检查与恢复 |
| --- | --- |
| `PKIX path building failed` | 检查服务器发送的证书链和运行中 JVM 的信任配置。如果缺少中间证书，在服务器上修复证书链。如果需要受批准的内部 CA，先通过管理员提供的独立渠道核对 CA 证书和指纹，再将其加入应用的信任库。 |
| `problem accessing trust store` | 检查运行中 JVM 所用的信任库路径、读取权限、格式和密码。实验中修正路径后恢复了连接。 |
| 主机名或 SAN 不匹配 | 检查 URL 中的域名或 IP 地址是否匹配证书的 SAN。使用正确的 URL，或重新签发包含实际服务名称的证书。 |
| `CertificateExpiredException` 或 `CertificateNotYetValidException` | 检查证书链中验证失败的证书是否在有效期内，并确认运行主机的时钟。校正时钟或更新证书，再用同一个 JVM 和 URL 验证。 |

本例使用 JSSE 默认上下文。设置 `javax.net.ssl.trustStore` 后，该 JVM 会使用指定的信任库来替代默认 CA 列表。如果进程还需要访问其他 HTTPS 服务，请管理这些服务所需的信任锚，或将 TLS 配置限制在单个客户端内。如果框架自行创建了 `SSLContext`，也要检查框架的配置。盲目导入服务器出示的证书或关闭证书、主机名校验，会失去相应的信任保障。

如果要了解各 JDK 发行方如何调整 eMudhra 信任，以及如何只读检查运行时的 CA 列表，请参阅 [eMudhra 信任库检查](/zh-CN/posts/2026-10-30-jdk-emudhra-truststore/)。
