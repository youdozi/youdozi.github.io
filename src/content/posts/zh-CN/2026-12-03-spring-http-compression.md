---
{
  "title": "Spring Boot 响应压缩与客户端 gzip 请求——压缩的是哪一侧的正文？",
  "description": "区分两个 HTTP 标头的作用，了解如何启用 Spring Boot 响应压缩，以及如何发送和验证 gzip 压缩的 JSON 请求。",
  "language": "zh-CN",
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
  "reviewScope": "已对照 RFC 9110 以及 Spring Boot 和 curl 的官方文档。用 Python 3 复测了 gzip 压缩与解压，并确认字节一致。未运行 HTTP 示例。",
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

请求中的 `Accept-Encoding: gzip` 表示客户端能接收 gzip 压缩的**响应**。要压缩**请求**正文，客户端需要先用 gzip 压缩 JSON 字节，再加上 `Content-Encoding: gzip`。Spring Boot 的 `server.compression.enabled` 适用于服务器发送的响应。 [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Spring Boot 响应压缩文档](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| 目的 | 请求标头 | 谁压缩正文？ |
| --- | --- | --- |
| 接收体积更小的商品列表 | `Accept-Encoding: gzip` | 服务器压缩响应正文，并在响应中加上 `Content-Encoding: gzip` |
| 向采集服务器发送体积更小的一批事件 | `Content-Encoding: gzip` | 客户端压缩请求正文，接收端解压 |

两个标头可以出现在同一个请求中。客户端可以发送 gzip 压缩的事件，同时告诉服务器它也能接收 gzip 响应。`Content-Type: application/json` 表示解压后读取的数据格式。 [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![压缩响应时，客户端通过 Accept-Encoding 声明接受 gzip，服务器返回压缩后的 JSON。压缩请求时，客户端发送已经压缩的 JSON，由接收端解压。](/assets/img/architecture/spring-http-compression-zh-CN.svg)

两条路径中的 `Content-Encoding: gzip` 都随已经压缩的 JSON 正文一起发送。图中的响应路径展示了服务器满足压缩条件的情况。

## 启用 Spring Boot 响应压缩

在 `application.yml` 中加入以下配置。Spring Boot 文档给出的默认响应压缩阈值为 2 KB（2,048 字节）。这个示例只选用 `application/json`。如果服务也要压缩 HTML 或 CSS，把对应的类型加到 `mime-types` 中。 [Spring Boot 响应压缩文档](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

假设本地 `/api/products` 每次返回相同的 JSON 响应，大小超过 2 KB。在能够使用 Bash、`curl`、`grep`、`wc`、`gzip` 和 `cmp` 的环境中，向同一个 URL 分别发送带 `identity` 和 `gzip` 的请求，对比响应标头和正文大小。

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

如果使用了 gzip，`gzip.headers` 中会显示 `Content-Encoding: gzip`。解压后的正文和原文一致时，最后的 `cmp` 会成功退出。上述命令把压缩后的正文保存到文件，以便比较大小。使用 `curl --compressed` 时，curl 会自动解压响应正文，因此保存的文件大小与传输时压缩正文的大小不同。保存的标头中仍可能看到 `Content-Encoding: gzip`。 [curl `--compressed` 文档](https://curl.se/docs/manpage.html#--compressed)

## 从客户端发送 gzip 请求

对于事件采集这类单次请求可能包含大量 JSON 的 API，客户端可以压缩正文。下面的例子假设本地的 `/api/events` 明确支持 gzip 压缩的请求正文。`--data-binary` 会原样发送压缩后的字节。 [curl `--data-binary` 文档](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

接收端需要在解析 JSON 之前解压 gzip。如果由网关解压，网关应把解压后的正文转发给后端，并按转发的正文处理 `Content-Encoding` 和 `Content-Length`。如果由应用解压，应明确哪些端点支持 gzip，并分别限制收到的压缩数据大小和解压后的大小。服务器因不支持的内容编码而拒绝请求时，可以返回 `415 Unsupported Media Type`，并在响应的 `Accept-Encoding` 中告知支持的编码。 [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## 上线时需要验证什么

- **响应压缩。** 对比直接请求应用的响应和通过实际用户路径得到的响应。CDN 或代理可能负责压缩。如果路径使用了缓存，一起检查 `Vary: Accept-Encoding` 和缓存配置。 [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **请求压缩。** 分别发送未压缩和 gzip 压缩的同一份 JSON，确认业务结果一致。检查损坏的 gzip 数据或解压后超过大小限制的请求能否在保存数据前被拒绝。
- **压缩效果。** 用有代表性的数据测量正文大小、处理时间和 CPU 使用量。本地使用 Python 3 复测时，将上面的 `page_view` 事件重复 100 次，用 `json.dumps(..., separators=(',', ':'))` 序列化，再用 `gzip.compress(..., mtime=0)` 压缩。正文从 4,012 字节减到 97 字节，解压后的字节与原文一致。这个结果来自重复度很高的样本。包含 Spring Boot 服务器和代理的 HTTP 路径未做运行验证。

Spring 中的 HTTP 客户端选型见另一篇指南。 [WebClient 与 RestClient 对比](/zh-CN/posts/2026-10-31-webclient-restclient-comparison/)
