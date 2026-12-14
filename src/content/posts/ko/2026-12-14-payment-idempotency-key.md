---
{
  "title": "결제는 성공했는데 응답이 끊겼다 — 멱등성 키로 중복 결제 막기",
  "description": "Python과 SQLite로 승인 직후 연결을 끊고 같은 키와 새 키로 재시도합니다. 동시 요청 네 건의 결과와 결제사 승인 여부가 모호할 때의 복구 절차를 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-14-payment-idempotency-key",
  "routeSlug": "2026-12-14-payment-idempotency-key",
  "kind": "post",
  "publishedAt": "2026-12-14T17:58:49+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "idempotency",
    "payments",
    "api",
    "sqlite",
    "python"
  ],
  "reviewedAt": "2026-12-14",
  "reviewStatus": "source-audited",
  "reviewScope": "로컬 모의 승인과 재시도·동시 요청을 열 번 검증했다. 외부 결제사 동작은 공식 문서에서 확인했다.",
  "reviewSources": [
    "https://www.sqlite.org/lang_upsert.html",
    "https://docs.python.org/3.13/library/sqlite3.html",
    "https://docs.python.org/3.13/library/http.server.html",
    "https://docs.tosspayments.com/reference/using-api/authorization",
    "https://docs.stripe.com/api/idempotent_requests"
  ]
}
---

12,000원 결제 요청을 보낸 뒤 연결이 끊겼습니다. 다시 결제를 시도해도 될까요? 로컬 모의 결제 서버에서 응답을 일부러 끊고 확인해 보니, 같은 키로 다시 보냈을 때는 기존 승인 번호 `paid-1`이 돌아왔습니다. 키만 새로 발급해 보내자 같은 주문에 `paid-2`가 추가됐습니다.

[Graceful Shutdown 실험](/ko/posts/2026-12-14-spring-boot-graceful-shutdown/)에서는 요청을 처리하던 서버가 종료되면 클라이언트가 무엇을 받는지 살펴봤습니다. 이번에는 응답을 못 받은 그 순간에 서버가 어디까지 처리했는지 데이터베이스를 열어 봅니다.

## 결제 버튼을 누른 시점에 키를 저장한다

주문 A의 결제를 시작할 때 클라이언트가 멱등성 키 `k1`을 만들어 저장합니다. 서버는 이 키를 보고 지금 들어온 요청이 앞선 결제 시도의 연장인지 판단합니다. HTTP 요청을 보낼 때마다 키를 생성하는 코드를 재시도 루프 안에 넣으면 이 연결이 끊어집니다.

![주문 A의 첫 승인은 저장됐지만 응답은 유실됐다. 같은 키와 금액은 기존 승인을 반환하고, 같은 키에 다른 금액이면 거절한다. 새 키는 두 번째 승인을 만든다.](/assets/img/architecture/2026-12-14-payment-idempotency-key-ko.svg)

그림의 세 갈래는 첫 승인 이후에 보낸 요청들입니다. 서버가 키만 비교하면 13,000원으로 바뀐 요청에도 12,000원짜리 승인 결과를 돌려줄 수 있습니다. 그래서 이 예제는 키로 행을 찾은 다음 주문 번호와 금액을 함께 비교합니다. 통화는 원화로 고정했습니다.

## 응답이 사라진 순간을 재현하기

Python 3.13.0과 SQLite 3.45.3에서 아래 코드를 `pay.py`로 저장하고 `python3 pay.py`로 실행했습니다. 표준 라이브러리만 사용합니다. 한 가맹점의 결제 승인만 처리하며, 임시 DB에 행을 저장하는 일이 곧 모의 승인입니다. 실제 결제사에 연결하지 않습니다.

먼저 `approve()`의 순서를 눈여겨보세요. 조회로 빈자리를 확인하고 나중에 쓰면 두 요청 모두 빈자리를 볼 수 있습니다. 여기서는 `k` 열의 고유 제약으로 삽입 여부를 결정합니다. [SQLite의 ON CONFLICT](https://www.sqlite.org/lang_upsert.html)로 같은 키의 삽입을 건너뛴 경우에도 이어서 저장된 행을 읽습니다.

```python
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from http.client import HTTPConnection, RemoteDisconnected
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from tempfile import TemporaryDirectory
from threading import Barrier, Thread


def approve(key, order, amount):
    with closing(sqlite3.connect(db, timeout=5)) as conn:
        with conn:
            conn.execute("""
                INSERT INTO approvals(k, order_id, krw)
                VALUES (?, ?, ?)
                ON CONFLICT(k) DO NOTHING
            """, (key, order, amount))
            ref, saved_order, saved_amount = conn.execute(
                "SELECT id, order_id, krw FROM approvals WHERE k=?",
                (key,)
            ).fetchone()
            if (order, amount) != (saved_order, saved_amount):
                return 409, "key_mismatch"
            return 200, f"paid-{ref}"


class Mock(BaseHTTPRequestHandler):
    def do_POST(self):
        key = self.headers["Idempotency-Key"]
        order = self.path.split("/")[-1]
        amount = int(self.rfile.read(int(self.headers["Content-Length"])))
        if order == "B":
            gate.wait(timeout=10)
        status, result = approve(key, order, amount)
        if self.headers.get("Drop-Reply") == "1":
            self.close_connection = True
            return
        self.send_response(status)
        self.end_headers()
        self.wfile.write(result.encode())


def pay(key, order="A", amount=12000, drop=False):
    headers = {"Idempotency-Key": key, "Drop-Reply": str(int(drop))}
    with closing(HTTPConnection(*server.server_address, timeout=15)) as c:
        c.request("POST", f"/pay/{order}", str(amount), headers)
        r = c.getresponse()
        return r.status, r.read().decode()


with TemporaryDirectory() as tmp:
    db = tmp + "/demo.db"
    with closing(sqlite3.connect(db)) as c:
        c.execute("""CREATE TABLE approvals(
            id INTEGER PRIMARY KEY, k TEXT NOT NULL UNIQUE,
            order_id TEXT NOT NULL, krw INTEGER NOT NULL
        )""")
        c.commit()

    gate = Barrier(4)
    with ThreadingHTTPServer(("127.0.0.1", 0), Mock) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            try:
                pay("k1", drop=True)
            except RemoteDisconnected:
                print("lost", "RemoteDisconnected")
            with closing(sqlite3.connect(db)) as c:
                print("before retry", c.execute(
                    "SELECT id, order_id, krw FROM approvals"
                ).fetchall())
            print("retry", pay("k1"))
            print("changed", pay("k1", amount=13000))
            print("new key", pay("k2"))
            with ThreadPoolExecutor(4) as pool:
                replies = list(pool.map(pay, ["k3"] * 4, ["B"] * 4))
                print("race", len(replies), sorted(set(replies)))
            with closing(sqlite3.connect(db)) as c:
                print("rows", c.execute(
                    "SELECT order_id, COUNT(*) FROM approvals "
                    "GROUP BY order_id ORDER BY order_id"
                ).fetchall())
        finally:
            server.shutdown()
```

`approve()`가 반환될 때 [sqlite3 연결의 컨텍스트 관리자](https://docs.python.org/3.13/library/sqlite3.html#how-to-use-the-connection-context-manager)가 열린 트랜잭션을 커밋합니다. 그 뒤 `Drop-Reply`가 설정된 요청은 상태 줄을 보내기 전에 연결을 닫습니다. 이 헤더와 주문 B의 동시 출발 장치는 실험용입니다. [http.server](https://docs.python.org/3.13/library/http.server.html)는 로컬 재현에만 사용하세요.

## 재시도 전에 행이 있었는지 확인한다

임시 DB를 새로 만들어 10번 실행했습니다. 아래는 HTTP 접근 로그를 제외한 표준 출력으로, 열 번 모두 같았습니다.

```text
lost RemoteDisconnected
before retry [(1, 'A', 12000)]
retry (200, 'paid-1')
changed (409, 'key_mismatch')
new key (200, 'paid-2')
race 4 [(200, 'paid-3')]
rows [('A', 2), ('B', 1)]
```

- **응답 유실.** `before retry`는 첫 연결이 끊긴 뒤 재시도하기 전에 별도 DB 연결로 읽은 값입니다. 이미 주문 A에 12,000원이 기록돼 있습니다. 이 줄이 있어야 재시도가 최초 승인을 만든 경우와 구분할 수 있습니다.
- **키 재사용.** `k1`과 12,000원을 다시 보내면 `paid-1`을 돌려줍니다. 금액만 13,000원으로 바꾸면 이 서버는 `409 key_mismatch`로 거절합니다.
- **키 교체.** `k2`로 원래 금액을 보내자 주문 A에 승인 행이 두 개가 됐습니다. 주문당 한 번만 결제할 수 있어야 한다면 주문 상태와 승인 내역에도 그 제약이 필요합니다. 분할 결제를 허용하는 서비스라면 주문 전체보다 개별 결제 시도를 단위로 삼는 편이 맞습니다.
- **동시 요청.** 주문 B는 서버 스레드 네 개가 모두 도착한 뒤 `Barrier`를 통과합니다. 네 요청 모두 `paid-3`을 받았고 행은 하나였습니다. `race`의 4는 응답 수이고 뒤의 목록은 중복을 제거한 결과입니다.

## 실제 결제사가 먼저 승인했다면

실험에서는 한 번의 DB 커밋으로 승인이 끝납니다. 운영 환경에서는 결제사가 이미 승인했는데 우리 서버가 그 결과를 저장하기 전에 멈출 수 있습니다. 이때 우리 DB에 승인 행이 없다는 이유로 새 키를 만들어 보내면 중복 결제가 생길 수 있습니다.

결제사 호출 전에 인증된 가맹점, 작업 종류, 주문 번호, 금액·통화, 결제사에 보낼 키를 결제 시도에 저장해 두세요. 응답이 모호하면 그 시도를 **결과 확인 중**으로 두고 결제사 조회 API나 검증한 웹훅으로 승인 여부를 맞춥니다. 같은 요청을 다시 보낼 때도 결제사가 보장하는 키 유효 기간과 오류 처리 규칙을 확인해야 합니다.

예를 들어 [토스페이먼츠의 멱등키 헤더 문서](https://docs.tosspayments.com/reference/using-api/authorization)는 첫 사용일부터 15일간 키가 유효하고, 앞선 요청을 처리 중이면 `409 IDEMPOTENT_REQUEST_PROCESSING`이 올 수 있다고 설명합니다. 이 글의 금액 불일치와는 대응이 다릅니다. [Stripe API v1](https://docs.stripe.com/api/idempotent_requests)은 실행이 시작된 요청의 첫 응답이 `500`이어도 같은 키로 그 결과를 다시 받을 수 있습니다. 두 결제사의 동작은 공식 문서에서 확인했습니다.

따라서 결제 화면에 ‘다시 시도’ 버튼을 만들 때는 앱을 껐다 켠 뒤에도 이전 결제 시도와 키를 찾을 수 있는지부터 시험해 보세요. 이 실습에서도 중복 승인이 생긴 순간은 연결이 끊겼을 때가 아니라, 이미 승인된 주문에 새 키를 보냈을 때였습니다.
