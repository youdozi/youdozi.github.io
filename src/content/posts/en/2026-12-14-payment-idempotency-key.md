---
{
  "title": "The payment went through, but the reply was lost — Retrying with an idempotency key",
  "description": "Drop an HTTP reply after a SQLite commit, retry with the same key and a fresh key, then race four requests against a local Python payment server.",
  "language": "en",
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
  "reviewScope": "Ran ten local mock payment trials with retries and concurrent requests. Provider behavior is based on official documentation.",
  "reviewSources": [
    "https://www.sqlite.org/lang_upsert.html",
    "https://docs.python.org/3.13/library/sqlite3.html",
    "https://docs.python.org/3.13/library/http.server.html",
    "https://docs.tosspayments.com/reference/using-api/authorization",
    "https://docs.stripe.com/api/idempotent_requests"
  ]
}
---

The connection dropped after I sent a payment request for KRW 12,000. Was it safe to try again? On a local mock payment server, retrying with the same key returned the original approval, `paid-1`. Changing only the key created a second approval for the same order, `paid-2`.

In the [Graceful Shutdown experiment](/en/posts/2026-12-14-spring-boot-graceful-shutdown/), I looked at what the client sees when a server stops mid-request. This time I opened the database after the connection dropped, before sending the retry.

## Save the key when checkout starts

When the customer starts paying for order A, the client creates and saves an idempotency key, `k1`. The server uses the key to recognize subsequent requests for that payment attempt. Generating a fresh key inside the HTTP retry loop breaks the connection between those requests.

![Order A is approved but the reply is lost. Reusing the key and amount returns the original approval. A different amount is rejected, while a new key creates a second approval.](/assets/img/architecture/2026-12-14-payment-idempotency-key-en.svg)

The three branches show requests sent after the first approval. A server that checks only the key could return a receipt for KRW 12,000 when the client now wants to pay KRW 13,000. The example looks up the key, then compares both the order ID and the amount. The currency is always KRW.

## Drop the reply after the commit

I saved the following as `pay.py` and ran `python3 pay.py` with Python 3.13.0 and SQLite 3.45.3. It uses only the standard library. The server handles one operation for one merchant. Inserting a row into a temporary database is the entire mock approval. No payment provider receives a request.

Start with the order of operations in `approve()`. If two requests check for an empty slot before inserting, both can see it as empty. Here, a unique constraint on `k` decides which insert succeeds. Even when [SQLite’s ON CONFLICT clause](https://www.sqlite.org/lang_upsert.html) skips an insert, the next statement reads the row for that key.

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

As `approve()` returns, the [sqlite3 connection context manager](https://docs.python.org/3.13/library/sqlite3.html#how-to-use-the-connection-context-manager) commits the open transaction. Only then does the handler check `Drop-Reply` and close the connection before sending a status line. That header and the barrier for order B are test controls. Keep [http.server](https://docs.python.org/3.13/library/http.server.html) confined to the local exercise.

## Check for a row before retrying

I ran the script ten times with a fresh database each time. Standard output was identical across all ten runs. The HTTP access logs are omitted here.

```text
lost RemoteDisconnected
before retry [(1, 'A', 12000)]
retry (200, 'paid-1')
changed (409, 'key_mismatch')
new key (200, 'paid-2')
race 4 [(200, 'paid-3')]
rows [('A', 2), ('B', 1)]
```

- **Lost reply.** The `before retry` line comes from a separate database connection opened after the disconnect and before the retry. Order A already has a row for KRW 12,000. Without that observation, the retry itself might have created the first approval.
- **Same key.** Sending `k1` and KRW 12,000 again returns `paid-1`. Changing only the amount to KRW 13,000 produces `409 key_mismatch` under this server’s contract.
- **New key.** Sending the original amount with `k2` leaves order A with two approvals. If your business allows only one successful payment per order, enforce that rule in the order state and approval records too. For split payments, track each payment attempt separately.
- **Concurrent requests.** Four server threads wait at a `Barrier` for order B. All four receive `paid-3`, and the database contains one row for B. The 4 on the `race` line counts responses. The list shows the distinct results.

## What if the provider has already approved the payment?

In the experiment, one database commit completes an approval. In production, a provider can approve a charge just before your server crashes while recording the result. Generating a new key because the local approval row is missing can charge the customer twice.

Before calling the provider, persist the authenticated merchant, operation, order ID, amount, currency, and provider key with the payment attempt. If the outcome is unclear, keep the attempt **pending reconciliation**. Check the provider’s lookup API or a verified webhook before deciding what to do next. Consult the provider’s rules for key expiration and retries.

For example, [Toss Payments](https://docs.tosspayments.com/reference/using-api/authorization) documents a 15-day validity period from first use. A concurrent retry can return `409 IDEMPOTENT_REQUEST_PROCESSING` while the original request is still running. That requires a different response from the amount mismatch in this example. With [Stripe API v1](https://docs.stripe.com/api/idempotent_requests), once execution starts, retrying with the same key can replay the first response even if it was a `500`. These provider behaviors come from their documentation.

When you add a retry button, test whether the app can still recover the original attempt and its key after a restart. In this experiment, the second approval appeared only when the client sent a fresh key for an order that had already been paid.
