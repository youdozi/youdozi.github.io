---
{
  "language": "zh-CN",
  "translationKey": "2026-12-31-firecrawl-only-main-content",
  "routeSlug": "2026-12-31-firecrawl-only-main-content",
  "title": "Firecrawl 开启 onlyMainContent 后会删掉哪些内容？",
  "description": "比较同一个合成 HTML 页面生成的 Firecrawl Markdown，分别检查菜单是否移除，以及标题、段落、代码和注意事项是否保留。",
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
  "reviewScope": "查阅了 Firecrawl 官方 Scrape 文档和自托管指南。在 Apple Silicon 的 macOS 27.2.1 上，使用 Docker Engine 24.0.5、Compose 2.20.2 和 Python 3.13.0 运行了以镜像摘要固定的 Firecrawl v2 API，核对了单个合成页面的两份响应，以及本地 API 对缓存字段的拒绝。",
  "reviewSources": [
    "https://docs.firecrawl.dev/features/scrape",
    "https://docs.firecrawl.dev/api-reference/endpoint/scrape",
    "https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md"
  ]
}
---

在这个合成页面上，Firecrawl 设置 `onlyMainContent: true` 后，菜单和文章内 `<aside>` 中的注意事项都被移除了，标题、段落和代码块仍然保留。在选择用于搜索索引的 Markdown 时，请分别检查菜单是否移除、必要内容是否保留。 [Firecrawl Scrape 文档](https://docs.firecrawl.dev/features/scrape)

## 固定 HTML 和请求条件

在空目录中将以下内容保存为 `fixture.html`。菜单链接放在 `<nav>` 中，标题、段落、代码和注意事项放在 `<article>` 中。注意事项单独放在文章内部的 `<aside>` 中。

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

![向同一个合成 HTML 页面发送两次 v2 scrape 请求。onlyMainContent 为 false 时，菜单和注意事项都保留。为 true 时，两者都消失。两份输出都保留了标题、段落和代码块。](/assets/img/architecture/2026-12-31-firecrawl-only-main-content-zh-CN.svg)

两次请求的 URL、输出格式和超时设置相同。图中比较的是成功响应中的 Markdown。

## 使用本地 Firecrawl 复现

实测环境为 Apple Silicon 上的 macOS `27.2.1`、Docker Engine `24.0.5`、Compose `2.20.2` 和 Python `3.13.0`。Firecrawl v2 API 容器使用 `linux/arm64` 和 Node.js `22.23.5`。下面的摘要固定的是于 2026 年 12 月 30 日 UTC 构建的镜像。将文件保存为同一目录中的 `compose.yaml`。API 端口仅绑定到宿主机的回环地址，测试页面只在 Docker 网络内提供。本地实验允许容器访问私有地址，并关闭数据库身份验证。 [Firecrawl 自托管指南](https://github.com/firecrawl/firecrawl/blob/main/SELF_HOST.md)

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

将下面的代码保存为 `compare.py`。脚本依次向 `POST /v2/scrape` 发送 `false` 和 `true`，并打印成功响应中的 `data.markdown`。如果 API 或源页面响应失败，脚本会停止比较。 [Scrape API 参考](https://docs.firecrawl.dev/api-reference/endpoint/scrape)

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

启动 Compose，等 API 能够响应后再运行比较。最后一条命令会删除实验使用的容器和数据卷。

```sh
docker compose -p firecrawl-content up -d
curl -fsS --retry 20 --retry-all-errors --retry-delay 2 http://127.0.0.1:3002/ > /dev/null
python3 compare.py
docker compose -p firecrawl-content down -v
```

最初的请求使用了云端 API 参考中列出的 `maxAge: 0` 和 `storeInCache: false`。本次使用的本地镜像拒绝了这两个字段，并返回 HTTP `400 BAD_REQUEST`。对照实验的两次请求均省略了这些字段。API 日志显示，两次请求都由 Playwright 抓取了同一个 URL。

## 比较实际生成的 Markdown

下面是每种设置各成功请求一次的结果。两次请求的 API 和源页面均返回了 HTTP `200`。每行状态之后是实际的 `data.markdown` 字符串。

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

### 菜单移除

| 检查项 | `false` | `true` |
| --- | --- | --- |
| `<nav>` 中的 `Manual menu` 链接 | 保留 | 缺失 |

### 正文保留

| 检查项 | `false` | `true` |
| --- | --- | --- |
| 标题 `Vent calibration` | 保留 | 保留 |
| 段落 `Record the pressure before adjusting the vent.` | 保留 | 保留 |
| 缩进代码块 `valve = "closed"` | 保留 | 保留 |
| `<aside>` 中的注意事项 `Caution: disconnect power first.` | 保留 | 缺失 |

这两份响应只反映上述镜像和 HTML 结构的结果。使用 `true` 采集之前，请在目标页面模板上分别检查菜单链接和必要文字。如果必要内容丢失，可以查看 `false` 的输出，据此确定自己的后处理规则。
