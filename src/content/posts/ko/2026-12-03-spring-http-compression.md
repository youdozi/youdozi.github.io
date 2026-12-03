---
{
  "title": "Spring Boot 응답 압축과 클라이언트 gzip 요청 — 어느 쪽 본문이 줄어들까?",
  "description": "Accept-Encoding과 Content-Encoding을 구분하고 Spring Boot의 응답 압축을 켜는 방법과 gzip 요청을 보내고 확인하는 방법을 살펴본다.",
  "language": "ko",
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
  "reviewScope": "RFC 9110과 Spring Boot·curl 공식 문서를 대조했다. Python 3에서 gzip 압축과 해제 후 바이트 일치를 재확인했다. HTTP 예제는 실행하지 않았다.",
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

요청의 `Accept-Encoding: gzip`은 클라이언트가 gzip으로 압축된 **응답**을 받을 수 있다는 뜻이다. **요청** 본문을 gzip으로 보내려면 클라이언트가 JSON 바이트를 실제로 압축하고 `Content-Encoding: gzip`을 붙인다. Spring Boot의 `server.compression.enabled`는 서버가 보내는 응답에 적용된다. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3) · [Spring Boot 응답 압축 문서](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

| 목적 | 요청 헤더 | 실제로 압축하는 쪽 |
| --- | --- | --- |
| 상품 목록 응답을 작게 받기 | `Accept-Encoding: gzip` | 서버가 응답 본문을 압축하고 응답에 `Content-Encoding: gzip`을 붙인다 |
| 수집 서버에 이벤트 묶음을 작게 보내기 | `Content-Encoding: gzip` | 클라이언트가 요청 본문을 압축하고 수신 측에서 해제한다 |

두 헤더는 한 요청에 함께 넣을 수 있다. 이벤트를 gzip으로 보내면서 응답도 gzip으로 받을 수 있다고 알리는 식이다. `Content-Type: application/json`은 압축을 푼 뒤 읽게 될 데이터 형식을 나타낸다. [RFC 9110 ` 8.4](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.4)

![응답 경로에서는 클라이언트가 Accept-Encoding으로 gzip을 허용하고 서버가 압축한 JSON을 돌려준다. 요청 경로에서는 클라이언트가 미리 압축한 JSON을 보내고 서버 측에서 해제한다.](/assets/img/architecture/spring-http-compression-ko.svg)

두 경로에서 `Content-Encoding: gzip`은 이미 압축된 JSON 본문을 따라간다. 그림의 응답 경로는 서버의 압축 조건을 충족한 경우다.

## Spring Boot 응답 압축 켜기

`application.yml`에 다음 설정을 넣는다. Spring Boot 문서가 명시한 응답 압축의 기본 최소 크기는 2KB(2,048바이트)다. 이 예제는 `application/json`만 압축 대상으로 지정한다. HTML이나 CSS도 압축할 서비스라면 `mime-types`에 필요한 유형을 포함한다. [Spring Boot 응답 압축 문서](https://docs.spring.io/spring-boot/how-to/webserver.html#howto.webserver.enable-response-compression)

```yaml
server:
  compression:
    enabled: true
    min-response-size: 2KB
    mime-types: application/json
```

로컬의 `/api/products`가 2KB를 넘는 고정 JSON 응답을 반환한다고 가정한다. Bash에서 `curl`, `grep`, `wc`, `gzip`, `cmp`를 사용할 수 있다면 같은 URL에 `identity`와 `gzip`을 각각 보내 응답 헤더와 본문 크기를 비교한다.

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

응답에 gzip이 적용되면 `gzip.headers`에 `Content-Encoding: gzip`이 표시된다. 마지막 `cmp`는 해제한 본문이 원본과 일치하면 성공한다. 위 명령은 압축 상태의 본문을 파일에 저장해 크기를 비교한다. `curl --compressed`를 쓰면 curl이 응답 본문을 자동으로 풀어 저장하므로 파일 크기가 압축 상태의 전송 본문 크기와 달라진다. 저장한 헤더에는 `Content-Encoding: gzip`이 남을 수 있다. [curl `--compressed` 문서](https://curl.se/docs/manpage.html#--compressed)

## 클라이언트에서 gzip 요청 보내기

이벤트 수집처럼 JSON을 많이 담는 API에서는 클라이언트가 본문을 압축할 수 있다. 아래 예제는 로컬 `/api/events`가 gzip 요청 본문을 지원한다는 계약을 전제로 한다. `--data-binary`는 압축한 바이트를 그대로 전송한다. [curl `--data-binary` 문서](https://curl.se/docs/manpage.html#--data-binary)

```bash
printf '%s' '{"events":[{"type":"page_view","page":"/products"}]}' > events.json
gzip -c events.json > events.json.gz

curl -i http://localhost:8080/api/events \
  -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' \
  --data-binary @events.json.gz
```

수신 측은 JSON을 파싱하기 전에 gzip을 해제해야 한다. 게이트웨이가 압축을 풀면 백엔드에 풀린 본문을 전달하고 `Content-Encoding`과 `Content-Length`도 전달하는 본문에 맞게 처리한다. 앱이 해제한다면 지원할 엔드포인트를 정하고 압축된 크기와 해제 후 크기를 각각 제한한다. 지원하지 않는 인코딩 때문에 요청을 거절할 때는 `415 Unsupported Media Type`과 함께 지원하는 방식을 응답의 `Accept-Encoding`으로 알릴 수 있다. [RFC 9110 ` 12.5.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.3)

## 운영에 적용할 때 확인할 것

- **응답 압축.** 앱에 직접 요청한 결과와 실제 사용자 경로의 응답을 비교한다. CDN이나 프록시가 압축을 맡을 수 있다. 캐시를 쓰는 경로라면 `Vary: Accept-Encoding`과 캐시 설정을 함께 확인한다. [RFC 9110 ` 12.5.5](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5)
- **요청 압축.** 같은 JSON을 압축 없이 보내거나 gzip으로 보내도 업무 결과가 같은지 확인한다. 손상된 gzip이나 해제 후 크기 제한을 넘긴 요청은 데이터를 저장하기 전에 거절되는지 확인한다.
- **압축 효과.** 대표 데이터의 본문 크기, 처리 시간, CPU 사용량을 함께 본다. 로컬에서 위 `page_view` 이벤트를 100개 반복하고 Python 3의 `json.dumps(..., separators=(',', ':'))`로 직렬화한 뒤 `gzip.compress(..., mtime=0)`으로 압축하니 4,012바이트에서 97바이트로 줄었다. 해제한 바이트는 원본과 일치했다. 반복이 많은 샘플에서 얻은 결과다. Spring Boot 서버와 프록시를 포함한 HTTP 경로는 실행 검증하지 않았다.

Spring에서 HTTP 클라이언트를 고르는 기준은 별도 글에서 다룬다. [WebClient와 RestClient 비교](/ko/posts/2026-10-31-webclient-restclient-comparison/)
