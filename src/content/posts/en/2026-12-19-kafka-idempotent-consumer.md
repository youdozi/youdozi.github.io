---
{
  "title": "Kafka duplicate order events: a consumer idempotency lab",
  "description": "Reproduce a consumer stop after the order DB commits and before the Kafka offset commit, then use a unique event ID to apply the order change once.",
  "language": "en",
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
  "reviewScope": "Compared the official Apache Kafka 4.2 documentation with a local Python 3.13.0 and SQLite 3.45.3 exercise. No Kafka broker or external API was used.",
  "reviewSources": [
    "https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html",
    "https://kafka.apache.org/42/design/design/#message-delivery-semantics",
    "https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/"
  ]
}
---
If a consumer exits after applying the order event at offset 7, the stored offset can still be 7. In the lab, processing the same event again increased the order quantity from 3 to 6. Registering the event ID and updating the order in one transaction kept the quantity at 3 on the second run and let the consumer move to the next offset.

The [Kafka event streaming introduction](/en/posts/2026-10-31-kafka-event-streaming/) covers partitions, consumer groups, and publication and replay on a real broker. Here we reproduce the duplicate update that can occur between the DB commit and the offset commit.

## Commit the event ID with the order change

![On replay of the order at offset 7, skip the update if the event ID already exists. Roll back both DB writes on failure, or replay from offset 7 if the consumer stops after the DB commit.](/assets/img/architecture/2026-12-19-kafka-idempotent-consumer-en.svg)

Give `processed.event_id` a unique constraint and try to register it with `INSERT … ON CONFLICT(event_id) DO NOTHING`. Increase the quantity only if this transaction inserted the ID. When the ID already exists, the DB transaction still completes normally, so the consumer can commit the offset. Other DB errors fail processing.

Keep the event ID stable when resending or replaying the same logical event. Distinct events for the same order need distinct IDs. If different consumers with separate purposes share one table, scope the key to each processing purpose and retain the records for as long as replay must remain safe.

## Reproduce a stop and a rollback locally

The example uses only the Python 3.13 standard library. Save the code as `replay.py` and run `python3 replay.py`. Each scenario starts in a separate temporary directory with an empty processed-event table and a quantity of 0. The sole input is an event at offset 7 that adds 3 units to order `order-42`.

The `next-offset` file stands in for the committed position to read from. The first consumer process either exits with `os._exit(23)` right after committing the DB or raises an exception before the DB commit to trigger a rollback. The parent opens the DB again to read its state, then starts a new consumer process in the same directory. The exercise reproduces a single record and a process exit without a Kafka broker or client. The file checkpoint is a simulation.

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

This output was recorded on December 19, 2026, on arm64 macOS with Python 3.13.0 and SQLite 3.45.3. `units` is the order quantity, `applications` counts the increments, `seen` counts processed-event rows, and `next` is the committed position to read from. `none` marks a retry without an injected fault.

```text
plain/stop: exit=23, units=3, applications=1, seen=0, next=7
plain/none: exit=0, units=6, applications=2, seen=0, next=8
guarded/stop: exit=23, units=3, applications=1, seen=1, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
guarded/rollback: exit=1, units=0, applications=0, seen=0, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
```

Without the unique constraint in the processing path, the same event increased the order quantity twice (`applications=2`). With the constraint, replay skipped the order update and moved the offset to 8 (`applications=1`). An exception before the DB commit returned the order quantity and processed-event count to 0 and left the offset at 7. The retry registered the ID, applied the increment once, and advanced to 8.

## What Kafka and external systems guarantee

The Kafka behavior below follows the **official Apache Kafka 4.2 documentation**, checked on December 19, 2026. The [4.2.0 release announcement](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/) is dated February 17, 2026.

- **Producer idempotence.** With compatible settings, `enable.idempotence` prevents the producer's internal retries from writing duplicate copies of a record to the Kafka log within the producer session. Two separate application calls to `send()` are never merged by event ID. [Producer configs](https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence) · [KafkaProducer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html)
- **Consumer offsets and the DB.** In Kafka, set `enable.auto.commit=false` and manually commit the next read position per partition once processing is committed in the DB. Never advance the committed position past an unprocessed record. A Kafka transaction can commit input offsets with output topic records, and output consumers can use `read_committed` to read committed transaction results. An external DB has a separate transaction. [KafkaConsumer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html) · [Kafka delivery semantics](https://kafka.apache.org/42/design/design/#message-delivery-semantics)
- **External APIs.** Recording an ID in the DB transaction alone cannot limit payment or email effects to one. You can write the order change and an outbox row in the same DB transaction and retry the call, but the destination needs to recognize the same idempotency key for retries to avoid duplicate effects after a lost response. The lab made no external calls. For bounding retry counts and the total time of an HTTP call in Spring, see [testing WebClient timeouts and retries](/en/posts/2026-10-30-webclient-timeout-retry/).
