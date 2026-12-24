---
{
  "title": "Kafka 주문 이벤트 중복 처리와 컨슈머 멱등성 실습",
  "description": "DB 커밋 후 Kafka 오프셋 커밋 전에 컨슈머가 중단되는 상황을 재현하고, 이벤트 ID 유일 제약으로 주문 수량이 한 번만 늘어나는지 확인합니다.",
  "language": "ko",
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
  "reviewScope": "Apache Kafka 4.2 공식 문서와 Python 3.13.0·SQLite 3.45.3 로컬 실습을 대조했습니다. 실제 Kafka 브로커나 외부 API는 사용하지 않았습니다.",
  "reviewSources": [
    "https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html",
    "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html",
    "https://kafka.apache.org/42/design/design/#message-delivery-semantics",
    "https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/"
  ]
}
---
오프셋 7의 주문 이벤트를 DB에 반영한 직후 컨슈머가 종료되면, 저장된 오프셋은 여전히 7입니다. 실습에서 같은 이벤트를 다시 처리했더니 주문 수량이 3개에서 6개가 됐습니다. 이벤트 ID 등록과 주문 변경을 한 트랜잭션에 넣자, 두 번째 실행에서도 3개를 유지한 채 다음 오프셋으로 넘어갔습니다.

파티션과 컨슈머 그룹의 기본 동작, 실제 브로커에서의 발행과 재생은 [Kafka 이벤트 스트리밍 입문](/ko/posts/2026-10-31-kafka-event-streaming/)에서 다룹니다. 여기서는 DB 커밋과 오프셋 커밋 사이에 생기는 중복 반영을 재현합니다.

## 이벤트 ID와 주문 변경을 함께 커밋하기

![오프셋 7의 주문을 다시 읽을 때, 이벤트 ID가 이미 등록돼 있으면 수량 반영을 건너뛴다. 트랜잭션 실패 시 ID와 주문 변경을 함께 롤백하고, DB 커밋 후 중단 시 오프셋 7부터 다시 읽는다.](/assets/img/architecture/2026-12-19-kafka-idempotent-consumer-ko.svg)

`processed.event_id`에 유일 제약을 걸고 `INSERT … ON CONFLICT(event_id) DO NOTHING`으로 등록을 시도합니다. 이번 트랜잭션이 ID를 새로 등록한 경우에만 수량을 더합니다. 이미 등록된 ID를 읽어도 DB 트랜잭션은 정상적으로 끝나므로 이후에 오프셋을 커밋할 수 있습니다. 다른 DB 오류는 그대로 실패로 처리합니다.

이벤트 ID는 같은 논리 이벤트를 다시 보내거나 재생해도 유지해야 합니다. 주문 ID가 같은 별개 이벤트에는 서로 다른 ID가 필요합니다. 한 테이블을 서로 다른 소비 용도가 공유한다면 처리 범위별로 키를 나누고, 중복 방지가 필요한 재생 기간 동안 처리 기록을 보관합니다.

## 로컬에서 종료와 롤백 재현하기

Python 3.13 표준 라이브러리만 사용합니다. 코드를 `replay.py`로 저장하고 `python3 replay.py`를 실행하세요. 각 시나리오는 별도의 임시 디렉터리에서 빈 처리 기록과 수량 0으로 시작합니다. 입력은 오프셋 7에서 주문 `order-42`의 수량을 3 늘리는 이벤트 하나입니다.

`next-offset` 파일은 커밋된 다음 읽기 위치를 흉내 냅니다. 첫 소비자 프로세스는 DB 커밋 직후 `os._exit(23)`으로 종료되거나, DB 커밋 직전에 예외를 내서 롤백합니다. 부모 프로세스는 DB를 다시 열어 상태를 읽고, 같은 디렉터리에서 새 소비자 프로세스를 실행합니다. 실제 Kafka 브로커·클라이언트 없이 이 단일 레코드와 프로세스 종료만 재현하며, 파일 체크포인트는 운영용 오프셋 저장소가 아닙니다.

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

2026년 12월 19일 macOS arm64, Python 3.13.0, SQLite 3.45.3에서 실행한 출력입니다. `units`는 주문 수량, `applications`는 수량을 더한 횟수, `seen`은 처리 기록 수, `next`는 커밋된 다음 위치입니다. `none`은 장애를 주입하지 않은 재시도입니다.

```text
plain/stop: exit=23, units=3, applications=1, seen=0, next=7
plain/none: exit=0, units=6, applications=2, seen=0, next=8
guarded/stop: exit=23, units=3, applications=1, seen=1, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
guarded/rollback: exit=1, units=0, applications=0, seen=0, next=7
guarded/none: exit=0, units=3, applications=1, seen=1, next=8
```

유일 제약을 쓰지 않은 경우에는 같은 이벤트가 두 번 반영됐습니다(`applications=2`). 적용한 경우에는 재시도에서 주문을 건너뛰고 오프셋만 8로 옮겼습니다(`applications=1`). DB 커밋 전 예외에서는 주문 수량과 처리 기록이 모두 0으로 돌아갔고 오프셋은 7에 머물렀습니다. 재시도에서 ID를 등록하고 수량을 한 번 반영한 뒤 8로 옮겼습니다.

## Kafka와 외부 시스템의 보장 범위

아래 Kafka 동작은 2026년 12월 19일에 확인한 **Apache Kafka 4.2 공식 문서**를 기준으로 합니다. [4.2.0 릴리스 공지](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/)의 날짜는 2026년 2월 17일입니다.

- **프로듀서 멱등성.** `enable.idempotence`는 조건을 충족한 프로듀서 세션에서 클라이언트 내부 재시도로 Kafka 로그에 같은 레코드가 중복 기록되는 일을 막습니다. 애플리케이션이 별도로 호출한 두 번의 `send()`를 이벤트 ID로 합치지는 않습니다. [프로듀서 설정](https://kafka.apache.org/42/configuration/producer-configs/#enable.idempotence) · [KafkaProducer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/producer/KafkaProducer.html)
- **컨슈머 오프셋과 DB.** Kafka에서는 `enable.auto.commit=false`로 자동 커밋을 끄고 DB 커밋이 끝난 파티션의 다음 읽기 위치를 수동으로 커밋합니다. 미처리 레코드를 건너뛰어 커밋하면 안 됩니다. Kafka 트랜잭션은 입력 오프셋과 출력 토픽 기록을 함께 커밋할 수 있고, 출력 소비자는 `read_committed`로 커밋된 트랜잭션의 결과를 읽을 수 있습니다. 외부 DB의 트랜잭션은 별개입니다. [KafkaConsumer API](https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html) · [Kafka 전달 의미](https://kafka.apache.org/42/design/design/#message-delivery-semantics)
- **외부 API.** DB에 ID를 남기는 트랜잭션만으로 결제나 메일 호출을 한 번으로 제한할 수는 없습니다. 주문 변경과 outbox 행을 같은 DB 트랜잭션에 기록한 뒤 호출을 재시도할 수 있지만, 응답 유실 뒤에도 중복 효과를 막으려면 호출 대상이 동일한 멱등성 키를 인식해야 합니다. 이 실습에서는 외부 호출을 실행하지 않았습니다. Spring에서 HTTP 호출의 재시도 횟수와 전체 제한 시간을 정하는 방법은 [WebClient 타임아웃·재시도 테스트](/ko/posts/2026-10-30-webclient-timeout-retry/)에서 다룹니다.
