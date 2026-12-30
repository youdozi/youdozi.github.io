---
{
  "language": "en",
  "translationKey": "2026-12-31-firecrawl-only-main-content",
  "routeSlug": "2026-12-31-firecrawl-only-main-content",
  "title": "What does Firecrawl remove with onlyMainContent enabled?",
  "description": "Compare Firecrawl Markdown from one synthetic HTML page and check menu removal separately from retention of the heading, paragraph, code, and caution.",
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
  "reviewScope": "Checked the official Firecrawl Scrape and self-hosting documentation. Ran the digest-pinned Firecrawl v2 API on Apple Silicon macOS 27.2.1 with Docker Engine 24.0.5, Compose 2.20.2, and Python 3.13.0. Verified two responses for one synthetic page and the local API’s rejection of cache fields.",
  "reviewSources": [
    "https://docs.firecrawl.dev/features/scrape",
    "https://docs.firecrawl.dev/api-reference/endpoint/scrape",
    "https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md"
  ]
}
---

On this synthetic page, Firecrawl’s `onlyMainContent: true` removed the menu and a caution inside the article’s `<aside>`. The heading, paragraph, and code block survived. Before choosing which Markdown to index, check menu removal and content retention separately. [Firecrawl Scrape documentation](https://docs.firecrawl.dev/features/scrape)

## Fix the HTML and request options

Save this as `fixture.html` in an empty working directory. The menu link sits in `<nav>`. The heading, paragraph, code, and caution sit in `<article>`, with the caution in its own `<aside>`.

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

![Two v2 scrape requests fetch the same synthetic HTML. With onlyMainContent false, the menu and caution remain. With true, both are absent. Both outputs retain the heading, paragraph, and code block.](/assets/img/architecture/2026-12-31-firecrawl-only-main-content-en.svg)

Both requests use the same URL, format, and timeout. The diagram compares the Markdown from successful responses.

## Reproduce with a local Firecrawl API

The run used Apple Silicon macOS `27.2.1`, Docker Engine `24.0.5`, Compose `2.20.2`, and Python `3.13.0`. The Firecrawl v2 API container ran `linux/arm64` with Node.js `22.23.5`. The digest below pins the image built on December 30, 2026 UTC. Save the file as `compose.yaml` in the same directory. The API port binds to host loopback, and the fixture stays on the Docker network. The setup allows requests to private addresses and disables database authentication for this local exercise. [Firecrawl self-hosting guide](https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md)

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

Save this as `compare.py`. It sends `false` and then `true` to `POST /v2/scrape` and prints `data.markdown` from each successful response. An API or source-page failure stops the comparison. [Scrape API reference](https://docs.firecrawl.dev/api-reference/endpoint/scrape)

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

Start Compose and wait for the API to respond before running the comparison. The final command removes the exercise containers and volumes.

```sh
docker compose -p firecrawl-content up -d
curl -fsS --retry 20 --retry-all-errors --retry-delay 2 http://127.0.0.1:3002/ > /dev/null
python3 compare.py
docker compose -p firecrawl-content down -v
```

An initial request included `maxAge: 0` and `storeInCache: false` from the cloud API reference. This local image rejected both fields with HTTP `400 BAD_REQUEST`. Both comparison requests omit those fields, and the API logs show that Playwright fetched the same URL for each request.

## Compare the actual Markdown

These are the results of one successful request per setting. The API and source page both returned HTTP `200` for each request. The lines after each status are the actual `data.markdown` strings.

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

### Menu removal

| Check | `false` | `true` |
| --- | --- | --- |
| `Manual menu` link in `<nav>` | Present | Absent |

### Content retention

| Check | `false` | `true` |
| --- | --- | --- |
| Heading `Vent calibration` | Present | Present |
| Paragraph `Record the pressure before adjusting the vent.` | Present | Present |
| Indented code block `valve = "closed"` | Present | Present |
| Caution in `<aside>`, `Caution: disconnect power first.` | Present | Absent |

These two responses describe the pinned image and HTML layout above. Before collecting content with `true`, check the menu links and required text separately on the templates you plan to scrape. If a required passage disappears, inspect the `false` output as input for your own cleanup rules.
