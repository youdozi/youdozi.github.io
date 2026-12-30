---
{
  "language": "ja",
  "translationKey": "2026-12-31-firecrawl-only-main-content",
  "routeSlug": "2026-12-31-firecrawl-only-main-content",
  "title": "FirecrawlのonlyMainContentを有効にすると何が消える？",
  "description": "検証用のHTMLをFirecrawlでMarkdownに変換し、メニューの除去と見出し・段落・コード・注意書きの保持を別々に確認します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "firecrawl",
    "markdown",
    "web-scraping"
  ],
  "kind": "post",
  "publishedAt": "2026-12-31T00:39:18+09:00",
  "reviewedAt": "2026-12-31",
  "reviewStatus": "source-audited",
  "reviewScope": "Firecrawl公式のScrapeドキュメントとセルフホスティングガイドを確認しました。Apple SiliconのmacOS 27.2.1でDocker Engine 24.0.5、Compose 2.20.2、Python 3.13.0を使い、ダイジェストで固定したFirecrawl v2 APIを実行しました。検証用ページ1枚の応答2件と、ローカルAPIがキャッシュ用の項目を拒否したことを確認しました。",
  "reviewSources": [
    "https://docs.firecrawl.dev/features/scrape",
    "https://docs.firecrawl.dev/api-reference/endpoint/scrape",
    "https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md"
  ]
}
---

この検証用ページでは、Firecrawlで `onlyMainContent: true` を指定すると、メニューと、記事内の `<aside>` に置いた注意書きが消えました。見出し、段落、コードブロックは残りました。検索インデックスに入れるMarkdownを選ぶ前に、メニューが消えたかと、必要な内容が残ったかを別々に確認します。 [FirecrawlのScrapeドキュメント](https://docs.firecrawl.dev/features/scrape)

## HTMLとリクエスト条件をそろえる

空の作業ディレクトリに、次の内容を `fixture.html` として保存します。メニューのリンクは `<nav>` に置き、見出し、段落、コード、注意書きは `<article>` に入れます。注意書きだけは記事内の独立した `<aside>` に置きます。

```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Vent calibration</title></head>
<body>
  <nav><a href="/manual">Manual menu</a></nav>
  <main>
    <article>
      <h1>Vent calibration</h1>
      <p>Record the pressure before adjusting the vent.</p>
      <pre><code>valve = "closed"</code></pre>
      <aside><p>Caution: disconnect power first.</p></aside>
    </article>
  </main>
</body>
</html>
```

![同じ検証用HTMLにv2 scrapeリクエストを2回送ります。onlyMainContentがfalseのときはメニューと注意書きが残り、trueのときは両方とも消えます。見出し、段落、コードブロックはどちらの出力にも残ります。](/assets/img/architecture/2026-12-31-firecrawl-only-main-content-ja.svg)

URL、出力形式、タイムアウトは2回とも同じです。図では成功した応答のMarkdownを比較しています。

## ローカルのFirecrawlで再現する

Apple SiliconのmacOS `27.2.1` で、Docker Engine `24.0.5`、Compose `2.20.2`、Python `3.13.0` を使いました。Firecrawl v2 APIコンテナは `linux/arm64` で動作し、Node.jsは `22.23.5` でした。下のダイジェストはUTCで2026年12月30日に作成されたイメージを固定します。同じディレクトリに `compose.yaml` として保存してください。APIポートはホストのループバックにだけ公開し、検証用ページはDockerネットワーク内に置きます。このローカル実習ではプライベートアドレスへのリクエストを許可し、データベース認証を無効にします。 [Firecrawlのセルフホスティングガイド](https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md)

```yaml
x-firecrawl: &firecrawl ghcr.io/firecrawl/firecrawl@sha256:8883753d23bf43c0c51e2d095a30ed3b08c0a2cf456f84a333e92466718a83ba
services:
  api:
    image: *firecrawl
    ports:
      - "127.0.0.1:3002:3002"
    environment:
      HOST: "0.0.0.0"
      PORT: "3002"
      ENV: local
      USE_DB_AUTHENTICATION: "false"
      ALLOW_LOCAL_WEBHOOKS: "true"
      REDIS_URL: redis://redis:6379
      REDIS_RATE_LIMIT_URL: redis://redis:6379
      PLAYWRIGHT_MICROSERVICE_URL: http://playwright-service:3000/scrape
      POSTGRES_HOST: nuq-postgres
      POSTGRES_PORT: "5432"
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: postgres
      NUQ_RABBITMQ_URL: amqp://rabbitmq:5672
    depends_on:
      rabbitmq:
        condition: service_healthy
      nuq-postgres:
        condition: service_healthy
      redis:
        condition: service_started
      playwright-service:
        condition: service_started
      fixture:
        condition: service_started
  playwright-service:
    image: ghcr.io/firecrawl/playwright-service@sha256:2e41c0820636d8cb76917efddb4232f8fbff29c572967db73c2a1fd89e5bb884
    environment:
      PORT: "3000"
      ALLOW_LOCAL_WEBHOOKS: "true"
  redis:
    image: redis@sha256:7c001f908c1ff6b7cb87fabf75dce17abea4de0f4a4a1e26d94a43a7c2a4ddb2
  rabbitmq:
    image: rabbitmq@sha256:e582c0bc7766f3342496d8485efb5a1df782b5ce3886ad017e2eaae442311f69
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "check_running"]
      interval: 5s
      timeout: 5s
      retries: 12
  nuq-postgres:
    image: ghcr.io/firecrawl/nuq-postgres@sha256:62ffff2e0a94e4419c08283fcc159fe239b26b7f589ba896093ce777323f4f81
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: postgres
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]
      interval: 5s
      timeout: 5s
      retries: 12
  fixture:
    image: *firecrawl
    volumes:
      - ./fixture.html:/fixture.html:ro
    command:
      - node
      - -e
      - |
        const html = require("node:fs").readFileSync("/fixture.html")
        require("node:http").createServer((request, response) => {
          if (request.url === "/article") {
            response.writeHead(200, {"Content-Type": "text/html; charset=utf-8"})
            response.end(html)
          } else {
            response.writeHead(404).end()
          }
        }).listen(8080, "0.0.0.0")
    networks:
      default:
        aliases: [fixture.test]
```

次を `compare.py` として保存します。`POST /v2/scrape` に `false`、`true` の順に送り、成功した応答の `data.markdown` を表示します。APIや取得元ページの応答に問題があれば、比較を中止します。 [Scrape APIリファレンス](https://docs.firecrawl.dev/api-reference/endpoint/scrape)

```python
import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen

endpoint = "http://127.0.0.1:3002/v2/scrape"
options = {
    "url": "http://fixture.test:8080/article",
    "formats": ["markdown"],
    "timeout": 30000,
}

for only_main in (False, True):
    request = Request(
        endpoint,
        data=json.dumps({**options, "onlyMainContent": only_main}).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urlopen(request, timeout=45) as response:
            result = json.load(response)
            api_status = response.status
    except HTTPError as error:
        raise SystemExit(f"Firecrawl HTTP {error.code}: {error.read().decode()}") from error

    data = result.get("data", {})
    page_status = data.get("metadata", {}).get("statusCode")
    markdown = data.get("markdown")
    if not result.get("success") or page_status != 200 or not markdown:
        raise SystemExit(f"Unusable scrape: API {api_status}, page {page_status}")

    print(f"onlyMainContent={json.dumps(only_main)} | API {api_status} | page {page_status}")
    print(markdown)
```

Composeを起動し、APIが応答してから比較を実行します。最後のコマンドで実習用のコンテナとボリュームを削除します。

```sh
docker compose -p firecrawl-content up -d
curl -fsS --retry 20 --retry-all-errors --retry-delay 2 http://127.0.0.1:3002/ > /dev/null
python3 compare.py
docker compose -p firecrawl-content down -v
```

最初はクラウドAPIリファレンスに載っている `maxAge: 0` と `storeInCache: false` を指定しました。今回のローカルイメージは両方の項目を受け付けず、HTTP `400 BAD_REQUEST` を返しました。比較する2件のリクエストからは両方の項目を外しています。APIログでは、どちらもPlaywrightが同じURLを取得したことを確認しました。

## 実際のMarkdownを比較する

各設定で1回ずつ成功したリクエストの結果です。いずれもAPIと取得元ページの両方がHTTP `200` を返しました。各ステータス行の後に続くのは、実際の `data.markdown` の文字列です。

```markdown
onlyMainContent=false | API 200 | page 200
[Manual menu](http://fixture.test:8080/manual)

Vent calibration
================

Record the pressure before adjusting the vent.

    valve = "closed"

Caution: disconnect power first.
onlyMainContent=true | API 200 | page 200
Vent calibration
================

Record the pressure before adjusting the vent.

    valve = "closed"
```

### メニューの除去

| 確認項目 | `false` | `true` |
| --- | --- | --- |
| `<nav>` 内の `Manual menu` リンク | あり | なし |

### 本文の保持

| 確認項目 | `false` | `true` |
| --- | --- | --- |
| 見出し `Vent calibration` | あり | あり |
| 段落 `Record the pressure before adjusting the vent.` | あり | あり |
| インデント形式のコードブロック `valve = "closed"` | あり | あり |
| `<aside>` 内の注意書き `Caution: disconnect power first.` | あり | なし |

この結果は、上で固定したイメージとHTML構造で得た2件の応答に限られます。収集時に `true` を使う前に、対象のテンプレートでもメニューのリンクと必須の文言を別々に確認してください。必須の文言が消える場合は、`false` の出力も確認し、後処理の条件を決められます。
