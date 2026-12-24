---
{
  "title": "Kafka 订单事件重复处理与消费者幂等实战",
  "description": "复现订单数据库已提交、Kafka 偏移量尚未提交时消费者退出的情况，用事件 ID 唯一约束避免重复增加订单数量。",
  "language": "zh-CN",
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
  "reviewScope": "对照 Apache Kafka 4.2 官方文档，在本地使用 Python 3.13.0 和 SQLite 3.45.3 实测。未使用 Kafka broker 或外部 API。",
  "reviewSources": [
    "https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html",
    "https://kafka.apache.org/42/design/design/#message-delivery-semantics",
    "https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/"
  ]
}
---
消费者处理完偏移量 7 的订单事件后，如果在数据库提交后立即退出，保存的偏移量可能仍是 7。实测中，再处理同一个事件时，订单数量从 3 增加到了 6。把事件 ID 登记和订单更新放进同一个事务后，第二次运行仍保留数量 3，并继续推进偏移量。

[Kafka 事件流入门](/zh-CN/posts/2026-10-31-kafka-event-streaming/)介绍了分区和消费者组，也演示了如何在真实 broker 上发布和重放事件。这里复现数据库提交和偏移量提交之间可能出现的重复更新。

## 在同一个事务里提交事件 ID 和订单更新

![重读偏移量 7 的订单事件时，若事件 ID 已存在则跳过数量更新。事务失败时回滚两处写入；数据库提交后若进程退出，则从偏移量 7 重读。](/assets/img/architecture/2026-12-19-kafka-idempotent-consumer-zh-CN.svg)

为 `processed.event_id` 添加唯一约束，通过 `INSERT … ON CONFLICT(event_id) DO NOTHING` 尝试登记事件。只有当前事务成功插入了 ID，才增加订单数量。即使 ID 已存在，数据库事务也会正常完成，随后可以提交偏移量。遇到其他数据库错误时，处理失败。

重发或重放同一个逻辑事件时，应保留原来的事件 ID。同一订单下的不同事件应使用不同 ID。如果用途不同的消费者共享同一张表，应按处理用途划分键的作用域，并在需要防止重放导致重复更新的这段时间内保留处理记录。

## 在本地复现进程退出和事务回滚

示例只使用 Python 3.13 标准库。将代码保存为 `replay.py`，运行 `python3 replay.py`。每种情形都从独立的临时目录开始，处理记录表为空，订单数量为 0。唯一的输入是偏移量 7 上的一条事件，将订单 `order-42` 的数量增加 3。

`next-offset` 文件模拟已经提交的下次读取位置。第一个消费者进程要么在数据库提交后立即调用 `os._exit(23)` 退出，要么在提交前抛出异常，触发回滚。父进程重新打开数据库读取状态，然后在同一目录启动新的消费者进程。实验仅复现单条记录和进程退出，未使用 Kafka broker 或客户端。文件检查点只用于模拟。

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

以下是 2026 年 12 月 19 日在 arm64 macOS、Python 3.13.0 和 SQLite 3.45.3 上实测的输出。`units` 是订单数量，`applications` 是增加数量的次数，`seen` 是处理记录数，`next` 是已提交的下次读取位置。`none` 表示这次重试没有注入故障。

```text
plain/stop: exit=23, units=3, applications=1, seen=0, next=7
plain/none: exit=0, units=6, applications=2, seen=0, next=8
guarded/stop: exit=23, units=3, applications=1, seen=1, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
guarded/rollback: exit=1, units=0, applications=0, seen=0, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
```

处理路径未使用唯一约束时，同一个事件生效了两次（`applications=2`）。使用唯一约束时，重放跳过了订单更新，只把偏移量推进到 8（`applications=1`）。数据库提交前抛出异常时，订单数量与处理记录数都回到 0，偏移量停在 7。重试登记了 ID、更新了一次数量，再把偏移量推进到 8。

## Kafka 与外部系统的保证范围

以下 Kafka 行为依据 2026 年 12 月 19 日查阅的 **Apache Kafka 4.2 官方文档**。[4.2.0 发布公告](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/)的日期为 2026 年 2 月 17 日。

- **生产者幂等性。** 在配置兼容的生产者会话内，`enable.idempotence` 会避免客户端内部重试把同一条记录重复写入 Kafka 日志。应用单独调用两次 `send()` 时，Kafka 不会按事件 ID 合并两次发送。[生产者配置](https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence) · [KafkaProducer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html)
- **消费者偏移量与数据库。** 在 Kafka 中将 `enable.auto.commit` 设为 `false`。数据库提交后，按分区手动提交下次读取位置，不能越过尚未处理的记录。Kafka 事务可以同时提交输入偏移量与输出主题记录，读取输出主题的消费者可用 `read_committed` 读取已提交事务的结果。外部数据库使用独立的事务。[KafkaConsumer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html) · [Kafka 投递语义](https://kafka.apache.org/42/design/design/#message-delivery-semantics)
- **外部 API。** 仅在数据库事务中登记 ID，无法保证扣款或发邮件只生效一次。可以将订单更新和 outbox 记录写入同一个数据库事务，再重试外部调用。要在响应丢失后避免重试造成重复效果，接收方必须识别同一个幂等键。实验没有发起外部调用。在 Spring 中如何限制 HTTP 调用的重试次数和总时长，可参阅 [WebClient 超时与重试测试](/zh-CN/posts/2026-10-30-webclient-timeout-retry/)。
