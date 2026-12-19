---
{
  "title": "Java の SSL 証明書エラーを解決する：PKIX とトラストストアの実習",
  "description": "Java の HTTPS 接続で PKIX path building failed を再現し、専用の PKCS#12 トラストストアで復旧します。ホスト名の不一致やサーバーの証明書チェーン不足も切り分けます。",
  "language": "ja",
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
  "reviewScope": "macOS arm64 と Azul Zulu JDK 21.0.1 で、ループバック HTTPS の PKIX エラー、専用トラストストアによる復旧、ホスト名不一致と復旧、ストアのパスの誤りと復旧、既定設定での再失敗を確認しました。",
  "reviewSources": [
    "https://docs.oracle.com/en/java/javase/21/security/",
    "https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html",
    "https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html"
  ]
}
---

`PKIX path building failed` は、Java クライアントがサーバー証明書から信頼できる証明書まで有効なパスを構築できない場合に発生します。この実習では、一時的な自己署名証明書で HTTPS サーバーを起動します。公開証明書だけを格納した専用のトラストストア（TrustStore）をクライアントに指定すると、`200 OK` が返ります。同じトラストストアを指定して URL だけを変えると、ホスト名の検証で失敗します。

[Oracle Java SE 21 セキュリティ開発者ガイド](https://docs.oracle.com/en/java/javase/21/security/)は 2026 年 3 月版です。既定の信頼設定には [JSSE リファレンス](https://docs.oracle.com/en/java/javase/21/security/java-secure-socket-extension-jsse-reference-guide.html)、証明書の生成・エクスポート・インポートには [JDK 21 の keytool マニュアル](https://docs.oracle.com/en/java/javase/21/docs/specs/man/keytool.html)、サーバーの設定には [JDK 21 の HttpsServer API](https://docs.oracle.com/en/java/javase/21/docs/api/jdk.httpserver/com/sun/net/httpserver/HttpsServer.html) を参照しました。以下の結果は 2026 年 12 月 19 日に、macOS arm64、Azul Zulu OpenJDK 21.0.1+12-LTS、OpenSSL 4.1.0 の環境で別途確認しました。

## ループバック HTTPS で信頼とホスト名を確認する

![既定ストアで PKIX エラー、専用ストアで成功、localhost で名前不一致、IP に戻すと復旧。 パスを修正して復旧し、既定ストアで PKIX エラーが再発](/assets/img/architecture/2026-12-19-java-ssl-truststore-lab-ja.svg)

サーバーは `127.0.0.1` の空いているポートで待ち受けます。証明書の SAN（Subject Alternative Name）には `127.0.0.1` だけを登録します。最初のリクエストは JSSE の既定のトラストストアで失敗します。次のリクエストは、新しい JVM に専用のトラストストアを指定すると成功します。同じストアで `localhost` に接続すると名前の検証で失敗し、`127.0.0.1` に戻すと再び接続できます。続いて存在しないストアを指定すると初期化に失敗し、正しいパスに戻すと接続できます。最後に専用ストアの指定を外し、PKIX エラーが再発することを確かめます。

JDK 21 の `java`、`javac`、`keytool` と、Bash、OpenSSL が必要です。`localhost` を IPv4 のループバックアドレスに解決できる環境で、次の三つのファイルを同じディレクトリに保存してください。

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

実行するたびに一時ディレクトリとランダムなパスワードを作成します。`server.p12` にはサーバーの秘密鍵が入り、`client-trust.p12` にはローカルで生成した公開証明書だけが入ります。終了時にサーバーを停止し、一時ファイルを削除します。同じディレクトリで `bash run.sh` を実行してください。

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

## 実行結果

以下は `keytool` の進捗メッセージを省いたクライアントの出力です。三つの `200 OK` は、専用のトラストストアを指定したとき、URL を修正したとき、ストアのパスを戻したときの応答です。パスの誤りでは、根本原因の `KeyManagementException` を表示します。実習で再現したのは、PKIX パス構築の失敗、ホスト名の不一致、ストアファイルへのアクセス失敗です。

```text
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: No name matching localhost found
200 OK
Caused by: java.security.KeyManagementException: problem accessing trust store
200 OK
Exception in thread "main" javax.net.ssl.SSLHandshakeException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException: unable to find valid certification path to requested target
```

## 本番環境では何を修正するか

下の中間証明書の不足と有効期間は、本番環境での診断項目です。実習の再現対象外です。

| 症状 | 確認と復旧 |
| --- | --- |
| `PKIX path building failed` | サーバーが提示する証明書チェーンと、稼働中の JVM の信頼設定を確認します。中間証明書が欠けている場合はサーバー側のチェーンを修正します。承認済みの内部 CA が必要な場合は、管理者が提供する独立した経路で CA 証明書とフィンガープリントを照合してから、アプリケーションのトラストストアに追加します。 |
| `problem accessing trust store` | 稼働 JVM で使うストアのパス、読み取り権限、形式、パスワードを確認します。実習ではパスを修正すると接続が復旧しました。 |
| ホスト名または SAN の不一致 | URL の DNS 名や IP アドレスが証明書の SAN に合っているか確認します。正しい URL を使うか、実際のサービス名を含む証明書を発行し直します。 |
| `CertificateExpiredException` または `CertificateNotYetValidException` | チェーン内で検証に失敗した証明書の有効期間と実行環境の時計を確認します。時計を修正するか、証明書を更新し、同じ JVM と URL で再検証します。 |

この例は JSSE の既定のコンテキストを使います。`javax.net.ssl.trustStore` を指定した JVM では、既定の CA リストに代わって指定したストアが使われます。同じプロセスが別の HTTPS サービスにも接続する場合は、必要なトラストアンカーを管理するか、クライアントごとに TLS 設定を適用してください。フレームワークが独自に `SSLContext` を作る場合は、その設定も確認します。サーバーが提示した証明書を内容を確かめずに取り込んだり、証明書やホスト名の検証を無効にしたりすると、信頼性を確かめられなくなります。

JDK ベンダーによる eMudhra の信頼設定の変更や、稼働 JVM の CA 一覧を読み取り専用で確認する方法は、[eMudhra のトラストストアを調べる手順](/ja/posts/2026-10-30-jdk-emudhra-truststore/)を参照してください。
