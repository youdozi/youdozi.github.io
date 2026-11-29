---
{
  "kind": "post",
  "publishedAt": "2026-11-29T05:26:35Z",
  "routeSlug": "2026-11-29-event-driven-architecture",
  "reviewedAt": "2026-11-29",
  "reviewStatus": "source-audited",
  "reviewSources": [
    "https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven",
    "https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html",
    "https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues",
    "https://youdozi.github.io/ko/posts/2026-10-31-kafka-event-streaming/"
  ],
  "reviewScope": "공식 문서와 기존 Kafka 실습 글을 대조하고, SQLite 설명 예제의 출력과 그림의 커밋 경계를 확인했습니다.",
  "language": "ko",
  "translationKey": "2026-11-29-event-driven-architecture",
  "title": "이벤트 드리븐 아키텍처, 주문이 접수된 뒤에는 누가 일할까?",
  "description": "주문 접수와 확정의 차이, 트랜잭셔널 아웃박스, 중복·역순 이벤트를 다루는 방법을 쇼핑몰 예시로 설명합니다.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ]
}
---

쇼핑몰에서 주문을 접수하면 고객에게 알림을 보내고, 운영 화면에 주문을 표시하고, 통계에도 반영해야 합니다. 주문 API가 이 모든 작업을 직접 호출하면, 알림 서버가 느려졌을 때 주문 응답까지 늦어질 수 있습니다. 여기서는 가상의 쇼핑몰을 예로 듭니다.

이벤트 드리븐 아키텍처에서는 주문 서비스가 **주문을 접수했다는 사실**을 발행합니다. 알림 서비스와 통계 서비스는 같은 이벤트를 받아 각자의 일을 합니다. 주문 서비스는 알림 발송이나 통계 집계가 끝날 때까지 기다리지 않고 접수 결과를 돌려줄 수 있습니다. 그러려면 먼저 고객에게 보여줄 **‘주문 접수’가 어디까지 완료됐다는 뜻인지** 정해야 합니다. [Microsoft Azure Architecture Center의 이벤트 드리븐 아키텍처](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)

## 주문 접수와 주문 확정을 구분한다

`PlaceOrder`는 주문을 접수해 달라는 **명령**입니다. 유효하지 않은 요청이라면 주문 서비스가 거절할 수 있습니다. `OrderPlaced`는 서비스가 주문을 접수한 뒤 발행하는 **이벤트**입니다. 알림 서비스는 접수 안내를 보내고, 통계 서비스는 접수 건수를 집계합니다. 나중에 운영 대시보드가 같은 이벤트를 구독하더라도, 기존 이벤트에 필요한 정보가 있다면 주문 API에 대시보드 호출을 추가할 필요가 없습니다.

예를 들어 재고 확보와 결제 승인이 남아 있다면 고객 화면에 **주문 접수 · 확인 중**이라고 표시합니다. 두 조건을 충족한 뒤 주문 상태를 확정하고 `OrderConfirmed`를 발행합니다. 재고를 확보하지 못했다면 실패 상태와 후속 처리가 필요합니다. 특히 결제가 먼저 승인됐다면 그 승인을 취소해야 할 수 있습니다. 이벤트 이름, 주문 상태, 고객에게 보여주는 문구가 같은 의미를 가져야 합니다.

## 주문은 저장됐는데 이벤트가 빠질 수 있다

주문을 DB에 커밋한 직후, 이벤트를 발행하기 전에 프로세스가 종료됐다고 가정해 봅시다. 고객의 주문은 DB에 남지만 알림과 통계는 그 주문을 알 수 없습니다. 발행부터 하고 DB 저장이 실패하면 소비자가 존재하지 않는 주문을 처리할 수 있습니다.

이때 쓸 수 있는 방법이 **트랜잭셔널 아웃박스**입니다. 주문 행과 발행할 이벤트 행을 같은 DB 트랜잭션에 저장합니다. 커밋된 이벤트는 별도 발행 작업이 읽어서 브로커로 보냅니다. 이렇게 하면 주문이 커밋된 뒤 발행 작업이 중단되더라도, 다시 시작했을 때 발행할 기록이 DB에 남습니다. [AWS의 트랜잭셔널 아웃박스 패턴](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![주문 행과 아웃박스 행을 함께 커밋한 뒤 접수 응답과 브로커 발행이 독립적으로 진행됩니다. 구독자는 발행된 이벤트를 받아 각각 알림, 집계, 화면 갱신을 처리합니다.](/assets/img/architecture/event-driven-architecture-ko.svg)

커밋 후 주문 접수 응답과 발행 작업은 서로 기다리지 않고 진행할 수 있습니다. 접수 알림, 통계 집계, 운영 화면 갱신은 구독자가 각자 처리한 결과입니다. 그림은 성공 흐름을 보여줍니다.

다음은 주문 한 건을 다루는 Python 3 예제입니다. 목록으로 브로커를 대신하고 구독자 처리 결과는 출력으로 표현합니다. 예제는 읽기 쉽도록 각 부분을 정해진 순서로 호출합니다. 실제 구조에서 발행 작업은 응답과 별개로 커밋된 행을 처리할 수 있습니다. 예제는 성공 흐름만 다루며 재시도와 중복 처리는 생략합니다.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL);
    CREATE TABLE outbox (order_id TEXT NOT NULL, event_type TEXT NOT NULL);
""")
broker = []

def place_order(order_id):
    with db:
        db.execute("INSERT INTO orders VALUES (?, ?)", (order_id, "received"))
        db.execute("INSERT INTO outbox VALUES (?, ?)", (order_id, "OrderPlaced"))
    return f"Order received: {order_id}"

def relay():
    for event in db.execute("SELECT order_id, event_type FROM outbox"):
        broker.append(event)

def subscribers(event):
    order_id, event_type = event
    if event_type == "OrderPlaced":
        return [f"Notification: {order_id}", "Order count: +1", f"Dashboard: {order_id}"]

print(place_order("order-1"))
relay()
print(*subscribers(broker[0]), sep="\n")
```

한 번 실행했을 때의 예상 출력입니다.

```text
Order received: order-1
Notification: order-1
Order count: +1
Dashboard: order-1
```

## 같은 이벤트가 다시 와도 업무 결과는 한 번만 반영한다

브로커가 이벤트를 받았지만, 발행 작업이 아웃박스에 완료를 표시하기 전에 멈출 수 있습니다. 작업이 재시작되면 같은 `eventId`를 다시 발행할 수 있습니다. 이때 통계 소비자가 매번 주문 수를 1씩 올리면 주문 한 건이 두 건으로 집계됩니다.

통계 소비자는 `eventId`에 고유 제약을 걸고, **처리 기록 저장과 집계 갱신을 같은 DB 트랜잭션**으로 묶을 수 있습니다. 이미 처리한 ID라면 집계를 건너뜁니다. 외부 이메일 발송처럼 같은 트랜잭션에 넣을 수 없는 작업은 발송 서비스가 지원하는 멱등성 키를 활용하는 등 별도의 방법이 필요합니다. [AWS의 중복 메시지 처리 고려사항](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues)

순서가 중요한 업무도 있습니다. 운영 화면이 같은 주문의 `OrderCancelled`를 먼저 받고 뒤늦게 `OrderPlaced`를 받으면, 접수 이벤트만 보고 취소된 주문을 되살릴 수 있습니다. 현재 주문 상태를 표시하는 이 예에서는 이벤트에 주문별 버전을 담습니다. 화면에 주문이 아직 없어도 취소 상태와 그 버전을 함께 저장해 두면, 뒤늦게 온 접수 이벤트의 버전이 더 오래됐을 때 취소 상태를 덮어쓰지 않게 할 수 있습니다. 변경분을 누적하는 소비자에게는 앞선 이벤트도 필요할 수 있습니다.

## 응답 전에 끝나야 하는 일부터 정한다

이벤트를 도입할 때는 주문 API가 성공을 반환하는 순간 **반드시 참이어야 하는 사실**을 먼저 적어보세요. 이 예에서는 ‘주문 접수와 아웃박스 기록이 저장됐다’가 응답 전에 충족되어야 합니다. 알림과 통계는 늦게 반영돼도 접수 자체의 의미가 바뀌지 않으므로, 이벤트로 분리하기 좋은 후보입니다.

첫 적용에서는 알림 하나만 분리해도 충분합니다. 주문 접수 직후 발행 작업을 중단했다가 다시 시작해 이벤트가 전달되는지 확인합니다. 같은 이벤트를 두 번 보내도 업무 결과가 중복되지 않는지, 실패했을 때 주문 ID로 발행 기록과 소비 실패를 찾을 수 있는지도 점검합니다. 이 세 가지가 확인되면 다른 후속 작업도 같은 기준으로 분리할 수 있습니다.

Kafka에서 서로 다른 소비자가 같은 기록을 읽고 다시 처리하는 방법은 기존 실습 글에서 이어서 볼 수 있습니다. [Kafka 이벤트 스트리밍 — 파티션·컨슈머 그룹·오프셋과 재처리](https://youdozi.github.io/ko/posts/2026-10-31-kafka-event-streaming/)
