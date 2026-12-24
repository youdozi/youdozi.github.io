---
{
  "title": "Kafkaの注文イベントの重複処理とコンシューマーの冪等性",
  "description": "注文DBのコミット後、Kafkaのオフセットをコミットする前にコンシューマーが終了する状況を再現し、イベントIDの一意制約で注文数量の二重加算を防ぎます。",
  "language": "ja",
  "translationKey": "2026-12-19-kafka-idempotent-consumer",
  "routeSlug": "2026-12-19-kafka-idempotent-consumer",
  "kind": "post",
  "publishedAt": "2026-12-19T18:39:58+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "kafka",
    "idempotency",
    "offset"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Apache Kafka 4.2の公式ドキュメントを参照し、Python 3.13.0とSQLite 3.45.3でローカル実験を行いました。Kafkaブローカーや外部APIは使用していません。",
  "reviewSources": [
    "https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html",
    "https://kafka.apache.org/42/design/design/#message-delivery-semantics",
    "https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/"
  ]
}
---
オフセット7の注文イベントをDBに反映した直後にコンシューマーが終了すると、保存されたオフセットは7のままです。実験では、同じイベントを再処理すると注文数量が3から6に増えました。イベントIDの登録と注文の更新を同じトランザクションに入れると、2回目の実行でも数量は3のままで、次のオフセットに進みました。

[Kafkaイベントストリーミング入門](/ja/posts/2026-10-31-kafka-event-streaming/)では、パーティションやコンシューマーグループ、実際のブローカーへの発行と再処理を扱います。ここでは、DBのコミットとオフセットのコミットの間で起きる二重反映を再現します。

## イベントIDの登録と注文の更新をまとめてコミットする

![オフセット7の注文イベントを再処理する際、イベントIDが登録済みなら数量の更新を省く。トランザクションが失敗したら両方の書き込みをロールバックし、DBコミット後に終了したらオフセット7から読み直す。](/assets/img/architecture/2026-12-19-kafka-idempotent-consumer-ja.svg)

`processed.event_id` に一意制約を付け、`INSERT … ON CONFLICT(event_id) DO NOTHING` で登録を試みます。このトランザクションでIDを新規登録できた場合だけ、注文数量を加算します。IDが登録済みでもDBトランザクションは正常に完了するため、その後にオフセットをコミットできます。それ以外のDBエラーでは処理を失敗させます。

同じ論理イベントを再送・再処理するときは、元のイベントIDを使います。同じ注文に対しても別々のイベントには別々のIDが必要です。用途の異なるコンシューマーがテーブルを共有する場合は、処理の用途ごとにキーの範囲を分け、再処理による二重反映を防ぐ必要がある期間は処理記録を保持します。

## プロセスの終了とロールバックをローカルで再現する

Python 3.13の標準ライブラリだけを使います。コードを `replay.py` として保存し、`python3 replay.py` を実行してください。シナリオごとに別の一時ディレクトリを用意し、処理記録が空で注文数量が0の状態から始めます。入力は、注文 `order-42` の数量を3増やすオフセット7のイベント1件です。

`next-offset` ファイルで、コミット済みの次の読み取り位置を模擬します。最初のコンシューマープロセスは、DBコミット直後に `os._exit(23)` で終了するか、DBコミット直前の例外でトランザクションをロールバックします。親プロセスがDBを開き直して状態を取得し、同じディレクトリで新しいコンシューマープロセスを起動します。Kafkaブローカーやクライアントを使わず、1件のレコードとプロセス終了だけを再現します。ファイルによるチェックポイントは実験用です。

```python
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from contextlib import closing

EVENT = ("order-42-added-1", "order-42", 3)
OFFSET = 7


def consume(directory, mode, fault):
    checkpoint = directory / "next-offset"
    if int(checkpoint.read_text()) != OFFSET:
        return

    event_id, order_id, quantity = EVENT
    with closing(sqlite3.connect(directory / "orders.db")) as db:
        with db:
            apply = True
            if mode == "guarded":
                inserted = db.execute(
                    "INSERT INTO processed(event_id) VALUES (?) "
                    "ON CONFLICT(event_id) DO NOTHING", (event_id,)
                )
                apply = inserted.rowcount == 1
            if apply:
                db.execute(
                    "UPDATE orders SET units = units + ?, "
                    "applications = applications + 1 WHERE id = ?",
                    (quantity, order_id),
                )
            if fault == "rollback":
                raise RuntimeError("injected before DB commit")

    if fault == "stop":
        os._exit(23)
    checkpoint.write_text(str(OFFSET + 1))


def run(mode, fault, expected):
    with TemporaryDirectory() as temp:
        directory = Path(temp)
        checkpoint = directory / "next-offset"
        checkpoint.write_text(str(OFFSET))
        with closing(sqlite3.connect(directory / "orders.db")) as db:
            db.executescript("""
                CREATE TABLE orders (id TEXT PRIMARY KEY, units INTEGER,
                                     applications INTEGER);
                CREATE TABLE processed (event_id TEXT NOT NULL UNIQUE);
                INSERT INTO orders VALUES ('order-42', 0, 0);
            """)

        for injected, status, state in zip(
            (fault, "none"), (23 if fault == "stop" else 1, 0), expected
        ):
            child = subprocess.run(
                [sys.executable, __file__, str(directory), mode, injected],
                capture_output=True, text=True,
            )
            if child.returncode != status or (
                injected == "rollback" and "RuntimeError: injected before DB commit"
                not in child.stderr
            ):
                raise AssertionError((child.returncode, child.stderr))

            with closing(sqlite3.connect(directory / "orders.db")) as db:
                units, applications = db.execute(
                    "SELECT units, applications FROM orders"
                ).fetchone()
                (seen,) = db.execute("SELECT COUNT(*) FROM processed").fetchone()
            observed = units, applications, seen, int(checkpoint.read_text())
            if observed != state:
                raise AssertionError((observed, state))
            print(f"{mode}/{injected}: exit={status}, units={units}, "
                  f"applications={applications}, seen={seen}, next={observed[-1]}")


if __name__ == "__main__":
    if len(sys.argv) == 4:
        consume(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
    else:
        run("plain", "stop", ((3, 1, 0, 7), (6, 2, 0, 8)))
        run("guarded", "stop", ((3, 1, 1, 7), (3, 1, 1, 8)))
        run("guarded", "rollback", ((0, 0, 0, 7), (3, 1, 1, 8)))
```

2026年12月19日に arm64 macOS、Python 3.13.0、SQLite 3.45.3 で実行した出力です。`units` は注文数量、`applications` は加算回数、`seen` は処理記録の行数、`next` はコミット済みの次の読み取り位置です。`none` は障害を注入しない再試行です。

```text
plain/stop: exit=23, units=3, applications=1, seen=0, next=7
plain/none: exit=0, units=6, applications=2, seen=0, next=8
guarded/stop: exit=23, units=3, applications=1, seen=1, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
guarded/rollback: exit=1, units=0, applications=0, seen=0, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
```

処理に一意制約を使わない場合、同じイベントが2回反映されました（`applications=2`）。使った場合は、再処理で注文の更新を省き、オフセットだけ8に進みました（`applications=1`）。DBコミット前に例外が発生すると、注文数量と処理記録数はどちらも0に戻り、オフセットは7に留まりました。再試行ではIDを登録し、数量を1回加算してから8に進みました。

## Kafkaと外部システムの保証範囲

以下のKafkaの動作は、2026年12月19日に確認した **Apache Kafka 4.2の公式ドキュメント**に基づきます。[4.2.0のリリース告知](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/)の日付は2026年2月17日です。

- **プロデューサーの冪等性。** 設定条件を満たすプロデューサーのセッション内では、`enable.idempotence` によりクライアント内部のリトライで同じレコードがKafkaのログに重複して書き込まれることを防げます。アプリケーションが個別に呼び出した2回の `send()` を、イベントIDでまとめることはありません。[プロデューサー設定](https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence) · [KafkaProducer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html)
- **コンシューマーのオフセットとDB。** Kafkaでは `enable.auto.commit=false` にし、DBのコミットが完了した範囲の次の読み取り位置をパーティションごとに手動でコミットします。未処理のレコードより先にコミットを進めてはいけません。Kafkaトランザクションでは入力オフセットと出力トピックのレコードをまとめてコミットでき、出力側のコンシューマーは `read_committed` でコミット済みの結果を読めます。外部DBのトランザクションは独立しています。[KafkaConsumer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html) · [Kafkaの配信セマンティクス](https://kafka.apache.org/42/design/design/#message-delivery-semantics)
- **外部API。** DBトランザクションにIDを記録しただけでは、決済やメール送信の効果を1回に抑えられません。注文の変更とoutbox行を同じDBトランザクションで記録し、外部呼び出しを再試行できます。応答が失われた後の再試行で効果の重複を防ぐには、呼び出し先が同じ冪等性キーを認識できる必要があります。実験では外部APIを呼び出していません。SpringでHTTP呼び出しの再試行回数と全体の制限時間を決める方法は、[WebClientのタイムアウトとリトライのテスト](/ja/posts/2026-10-30-webclient-timeout-retry/)で扱っています。
