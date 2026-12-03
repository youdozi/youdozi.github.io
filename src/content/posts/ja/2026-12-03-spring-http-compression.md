---
{
  "title": "Spring Bootのレスポンス圧縮とクライアントからのgzipリクエスト — どちらの本文が小さくなる？",
  "description": "HTTPヘッダーの役割を整理し、Spring Bootでレスポンス圧縮を有効にする方法と、gzipで圧縮したJSONリクエストの送信・確認方法を説明します。",
  "language": "ja",
  "translationKey": "2026-12-03-spring-http-compression",
  "routeSlug": "2026-12-03-spring-http-compression",
  "kind": "post",
  "publishedAt": "2026-12-03T15:16:35+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "http",
    "gzip"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "RFC 9110とSpring Boot・curlの公式ドキュメントを確認しました。Python 3でgzip圧縮と展開を再現し、バイト列の一致を確認しました。HTTPの例は実行していません。",
  "reviewSources": [
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5",
    "https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression",
    "https://curl.se/docs/manpage.html#--compressed",
    "https://curl.se/docs/manpage.html#--data-binary"
  ]
}
---

リクエストの`Accept-Encoding: gzip`は、クライアントがgzipで圧縮された**レスポンス**を受け取れるという意味です。**リクエスト**本文をgzipで送るには、クライアントがJSONのバイト列を圧縮して`Content-Encoding: gzip`を付けます。Spring Bootの`server.compression.enabled`は、サーバーが送るレスポンスに適用されます。 [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Spring Bootのレスポンス圧縮](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| 目的 | リクエストヘッダー | 本文を圧縮する側 |
| --- | --- | --- |
| 商品一覧のレスポンスを小さくして受け取る | `Accept-Encoding: gzip` | サーバーがレスポンス本文を圧縮し、レスポンスに`Content-Encoding: gzip`を付けます |
| イベントの一括データを小さくして収集サーバーに送る | `Content-Encoding: gzip` | クライアントがリクエスト本文を圧縮し、受信側が展開します |

2つのヘッダーを同じリクエストに入れることもできます。たとえば、クライアントはイベントをgzipで送ると同時に、gzipのレスポンスも受け取れると伝えられます。`Content-Type: application/json`は、展開後に読み取るデータの形式を示します。 [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![レスポンス圧縮ではクライアントがAccept-Encodingでgzipを受け入れ、サーバーが圧縮したJSONを返します。リクエスト圧縮ではクライアントが圧縮済みのJSONを送り、受信側が展開します。](/assets/img/architecture/spring-http-compression-ja.svg)

どちらの経路でも、`Content-Encoding: gzip`は圧縮済みのJSON本文に付きます。上段はサーバーの圧縮条件を満たした場合のレスポンスです。

## Spring Bootでレスポンス圧縮を有効にする

`application.yml`に次の設定を追加します。Spring Bootのドキュメントでは、レスポンスを圧縮する最小サイズのデフォルトは2 KB（2,048バイト）です。この例では`application/json`だけを対象にします。HTMLやCSSも圧縮する場合は、必要な種類を`mime-types`に追加します。 [Spring Bootのレスポンス圧縮](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

ローカルの`/api/products`が、2 KBを超える同じJSONレスポンスを毎回返すとします。Bashと`curl`、`grep`、`wc`、`gzip`、`cmp`が使える環境で、同じURLに`identity`と`gzip`のリクエストを1回ずつ送り、レスポンスヘッダーと本文のサイズを比較します。

```bash
url=http://localhost:8080/api/products

curl -fsS -D plain.headers -o response.json \
  -H 'Accept-Encoding: identity' "$url"

curl -fsS -D gzip.headers -o response.gz \
  -H 'Accept-Encoding: gzip' "$url"

grep -i '^content-encoding:' gzip.headers
wc -c response.json response.gz
gzip -dc response.gz | cmp response.json -
```

gzipが適用されると、`gzip.headers`に`Content-Encoding: gzip`が表示されます。最後の`cmp`は展開した本文が元の本文と一致すれば成功します。この例では、サイズを比較するために圧縮されたままの本文をファイルに保存します。`curl --compressed`を使うとcurlがレスポンス本文を自動で展開するため、保存したファイルと転送時の圧縮本文ではサイズが異なります。保存したヘッダーには`Content-Encoding: gzip`が残ることがあります。 [curlの`--compressed`](https://curl.se/docs/manpage.html#--compressed)

## クライアントからgzipリクエストを送る

イベント収集など、1回のリクエストに多くのJSONデータを含むAPIでは、クライアントで本文を圧縮できます。この例では、ローカルの`/api/events`がgzipで圧縮したリクエスト本文に対応していることが前提です。`--data-binary`は圧縮したバイト列をそのまま送ります。 [curlの`--data-binary`](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

受信側はJSONを解析する前にgzipを展開する必要があります。ゲートウェイが展開するなら、展開済みの本文をバックエンドに送り、`Content-Encoding`と`Content-Length`も送る本文に合わせて処理します。アプリで展開するなら、対応するエンドポイントを決め、圧縮時と展開後のサイズに別々の上限を設けます。未対応のコンテンツ符号化を理由にリクエストを拒否する場合は、`415 Unsupported Media Type`を返し、レスポンスの`Accept-Encoding`で対応する方式を知らせることができます。 [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## 本番適用時の確認

- **レスポンス圧縮。** アプリに直接リクエストした場合と、ユーザーが実際に使う経路のレスポンスを比較します。CDNやプロキシが圧縮する場合もあります。キャッシュを使う経路では`Vary: Accept-Encoding`とキャッシュ設定を併せて確認します。 [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **リクエスト圧縮。** 同じJSONを未圧縮とgzipの両方で送り、処理結果が同じか確認します。壊れたgzipや、展開後のサイズが上限を超えたリクエストは、データを保存する前に拒否されることも確認します。
- **圧縮の効果。** 代表的なデータで本文サイズ、処理時間、CPU使用量を確認します。ローカルのPython 3では、上の`page_view`イベントを100個繰り返し、`json.dumps(..., separators=(',', ':'))`でシリアライズして`gzip.compress(..., mtime=0)`で圧縮すると、4,012バイトから97バイトになりました。展開後のバイト列は元のバイト列と一致しました。繰り返しの多いサンプルでの結果です。Spring Bootサーバーとプロキシを含むHTTP経路は実行していません。

SpringのHTTPクライアントの選び方は別の記事で解説しています。 [WebClientとRestClientの比較](/ja/posts/2026-10-31-webclient-restclient-comparison/)
