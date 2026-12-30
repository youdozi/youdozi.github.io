---
{
  "language": "ko",
  "translationKey": "2026-12-31-firecrawl-only-main-content",
  "routeSlug": "2026-12-31-firecrawl-only-main-content",
  "title": "Firecrawl onlyMainContent를 켜면 본문에서 무엇이 빠질까?",
  "description": "합성 HTML 한 페이지의 Firecrawl Markdown을 비교해 메뉴 제거와 제목·문단·코드·주의 문구의 보존 여부를 따로 확인합니다.",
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
  "reviewScope": "Firecrawl 공식 Scrape 문서와 자체 호스팅 안내를 확인했습니다. Apple Silicon의 macOS 27.2.1에서 Docker Engine 24.0.5, Compose 2.20.2, Python 3.13.0으로 다이제스트를 고정한 Firecrawl v2 API를 실행했습니다. 합성 페이지 한 장의 두 응답과 로컬 API의 캐시 옵션 거절을 확인했습니다.",
  "reviewSources": [
    "https://docs.firecrawl.dev/features/scrape",
    "https://docs.firecrawl.dev/api-reference/endpoint/scrape",
    "https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md"
  ]
}
---

이 합성 페이지에서 Firecrawl의 `onlyMainContent: true`는 메뉴와 함께 본문 안의 `<aside>` 주의 문구도 제거했습니다. 제목·문단·코드 블록은 남았습니다. 검색 인덱스에 넣을 Markdown을 고를 때는 메뉴가 빠졌는지와 필요한 내용이 남았는지를 따로 확인하세요. [Firecrawl Scrape 문서](https://docs.firecrawl.dev/features/scrape)

## 비교할 HTML과 요청 고정하기

빈 작업 디렉터리에 다음을 `fixture.html`로 저장합니다. 메뉴 링크는 `<nav>`에, 제목·문단·코드·주의 문구는 `<article>`에 둡니다. 주의 문구는 본문 안에 있지만 별도의 `<aside>` 요소로 표시합니다.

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

![같은 합성 HTML에 두 번 v2 scrape 요청을 보냅니다. onlyMainContent를 false로 두면 메뉴와 주의 문구가 남고, true로 두면 둘 다 빠집니다. 제목, 문단, 코드 블록은 두 출력에 남았습니다.](/assets/img/architecture/2026-12-31-firecrawl-only-main-content-ko.svg)

두 요청의 URL·형식·타임아웃은 같습니다. 그림은 정상 응답에서 꺼낸 Markdown만 비교합니다.

## 로컬 Firecrawl로 재현하기

Apple Silicon의 macOS `27.2.1`에서 Docker Engine `24.0.5`, Compose `2.20.2`, Python `3.13.0`으로 실행했습니다. Firecrawl v2 API 컨테이너는 `linux/arm64`, Node.js `22.23.5`였으며, 2026년 12월 30일 UTC에 만들어진 이미지의 다이제스트를 아래에 고정했습니다. 같은 디렉터리에 `compose.yaml`을 저장합니다. API 포트는 호스트의 루프백에만 열고, 합성 페이지는 Docker 네트워크에만 둡니다. 로컬 테스트를 위해 컨테이너의 사설 주소 요청을 허용하고 DB 인증을 끈 구성입니다. [Firecrawl 자체 호스팅 안내](https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md)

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

아래 코드를 `compare.py`로 저장합니다. `POST /v2/scrape`로 `false`, `true`를 차례대로 보내고 성공 응답에서 `data.markdown`을 출력합니다. API나 원본 페이지 응답이 실패하면 추출 결과로 해석하지 않습니다. [Scrape API 레퍼런스](https://docs.firecrawl.dev/api-reference/endpoint/scrape)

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

Compose를 시작하고 API가 응답한 뒤 비교를 실행합니다. 다음 명령에는 실습 컨테이너와 볼륨을 정리하는 명령도 포함했습니다.

```sh
docker compose -p firecrawl-content up -d
curl -fsS --retry 20 --retry-all-errors --retry-delay 2 http://127.0.0.1:3002/ > /dev/null
python3 compare.py
docker compose -p firecrawl-content down -v
```

먼저 클라우드 API 레퍼런스에 있는 `maxAge: 0`과 `storeInCache: false`를 넣어 봤습니다. 이 로컬 이미지는 두 필드를 인식하지 못해 HTTP `400 BAD_REQUEST`를 반환했습니다. 아래 비교에서는 두 요청 모두에서 해당 필드를 뺐으며, API 로그에서 둘 다 Playwright로 같은 URL을 읽은 것을 확인했습니다.

## 실제 Markdown에서 메뉴와 본문 확인하기

아래는 각 설정을 한 번씩 실행한 결과입니다. 두 요청에서 API와 원본 페이지가 모두 HTTP `200`을 반환했습니다. 각 상태 줄 다음은 `data.markdown`에 담긴 실제 문자열입니다.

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

### 메뉴 제거

| 검사 항목 | `false` | `true` |
| --- | --- | --- |
| `<nav>`의 `Manual menu` 링크 | 있음 | 없음 |

### 본문 보존

| 검사 항목 | `false` | `true` |
| --- | --- | --- |
| 제목 `Vent calibration` | 있음 | 있음 |
| 문단 `Record the pressure before adjusting the vent.` | 있음 | 있음 |
| 들여쓴 코드 블록 `valve = "closed"` | 있음 | 있음 |
| `<aside>`의 주의 문구 `Caution: disconnect power first.` | 있음 | 없음 |

이 결과는 위 이미지와 HTML 배치에서 얻은 두 응답에 한정됩니다. `true`를 수집에 쓰기 전, 대상 템플릿에서도 메뉴 링크와 필수 문구를 각각 검사하세요. 주의 문구처럼 빠지면 안 되는 내용이 사라진다면 `false` 결과도 함께 확인해 후처리 기준을 정할 수 있습니다.
