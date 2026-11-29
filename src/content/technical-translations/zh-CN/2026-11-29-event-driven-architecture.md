---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-11-29-event-driven-architecture",
  "routeSlug": "2026-11-29-event-driven-architecture",
  "kind": "post",
  "title": "事件驱动架构：订单接收后，谁来处理后续工作？",
  "description": "通过网店示例区分订单接收和确认，并了解事务发件箱、重复投递和乱序事件。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-event-driven-architecture.md",
  "sourceSha256": "b0e7e5683dbab19081a20a7670c2b7532378975383c031a0596365a0fd2a0b0a",
  "draftSha256": "296a0d02e80972b4386191e403323c71989fe390536ec1692aa499280b3915b8",
  "manifestPath": ".pipeline/technical-translations/batch-169/manifest.json",
  "manifestSha256": "48012380bcea345baf0a839511bc6fb5cacf8eaf81806413211ab70284ef9c05",
  "publishedAt": "2026-11-29T05:27:03.064Z",
  "updatedAt": "2026-11-29T05:27:03.064Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 236,
    "approvedAt": "2026-11-29T05:27:03.064Z",
    "basis": "The owner explicitly requested publication of the approved event-driven architecture draft using the established nine-language workflow; PR #236 records the selected article and its seven pinned translations."
  }
}
---

网店收到订单后，要通知客户、在运营后台显示订单，还要把它计入统计。如果订单 API 直接调用所有这些服务，通知服务器一慢，订单响应也可能变慢。这里用一家网店举例说明。

在事件驱动架构中，订单服务发布**已接收订单这一事实**。通知服务和统计服务收到同一事件，各自处理。订单服务无需等到通知发出或统计更新就可以返回接收结果。首先要确定**客户看到“已接收订单”时，意味着哪些工作已经完成**。[Microsoft Azure 架构中心的事件驱动架构](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)

## 区分订单接收与订单确认

`PlaceOrder` 是请求服务接收订单的**命令**。订单服务可以拒绝无效请求。`OrderPlaced` 是服务接收订单后发布的**事件**。通知服务发送接收通知，统计服务统计订单数量。以后运营后台也可以订阅同一事件。只要原有事件包含所需信息，就不用在订单 API 中添加对后台的调用。

例如，如果还要锁定库存并取得支付授权，客户看到的状态可以是**订单已接收 · 待确认**。两个条件都满足后，再确认订单并发布 `OrderConfirmed`。如果无法锁定库存，就要记录失败状态并做后续处理。如果此前已取得支付授权，可能需要撤销授权。事件名称、订单状态和客户看到的文案应表达同一个意思。

## 订单已保存，事件仍可能丢失

假设进程刚把订单提交到数据库，还没发布事件就退出了。客户的订单仍在数据库中，但通知和统计服务无从得知。如果先发布事件，而数据库写入失败，消费者就可能处理一个不存在的订单。

一种处理方式是使用**事务发件箱**。在同一个数据库事务中写入订单行和待发布的事件行。独立的转发任务读取已提交的事件并发送给消息代理。如果转发任务在订单提交后停止，它重启时仍能在数据库中找到待发布的记录。[AWS 的事务发件箱模式](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![订单行和发件箱行一同提交。接收响应和向消息代理发布事件各自进行。订阅方收到事件后分别发送通知、更新计数和更新运营后台。](/assets/diagrams/technical/zh-CN-2026-11-29-event-driven-architecture.svg)

提交后，返回接收结果与转发任务发布事件可以各自进行。发送通知、统计计数和更新运营后台是各订阅方处理后的独立结果。图中展示的是成功流程。

用 Python 3 运行下面的单订单示例。列表模拟消息代理，输出各行表示订阅方的处理结果。为了便于阅读，演示按固定顺序调用各部分。在实际架构中，转发任务可以独立于响应处理已提交的记录。示例只展示成功流程，省略重试和去重。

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

本次示例的预期输出如下。

```text
Order received: order-1
Notification: order-1
Order count: +1
Dashboard: order-1
```

## 重复收到事件时，业务结果只生效一次

消息代理可能已接收事件，但转发任务还没在发件箱中标记完成就停止了。重启后，转发任务可能再次发布同一个 `eventId`。如果统计消费者每次都把订单数加一，一笔订单就会被统计两次。

统计消费者可以对 `eventId` 设置唯一约束，并在**同一个数据库事务中写入处理记录和更新计数**。如果这个 ID 已处理，就跳过计数更新。通过外部服务发送邮件之类的操作无法加入同一个事务，需要另外处理，例如使用发送服务支持的幂等键。[AWS 关于重复消息的注意事项](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues)

有些业务也关心顺序。如果运营后台先收到某个订单的 `OrderCancelled`，随后才收到延迟的 `OrderPlaced`，只按接收事件更新就可能让已取消订单恢复。对于这个当前状态投影，在每个事件中附带订单版本。即使投影中还没有该订单，也要记录取消状态及其版本。延迟事件的版本较旧时，无法覆盖取消状态。需要累积变更的消费者仍可能需要那些较早的事件。

## 先确定响应前必须完成什么

引入事件时，先写明订单 API 返回成功的那一刻**必须成立的事实**。在这个例子里，订单接收记录和发件箱记录都要先保存。通知和统计晚一些完成也不会改变订单接收的含义，适合用事件拆分。

首次应用时，只拆出通知就够了。订单接收后立即停止转发任务，再重启并检查事件是否送达。还要检查发送同一事件两次是否会造成业务结果重复，以及能否用订单 ID 找到发布记录和消费失败。确认这三点后，就可以用同样的标准拆分其他后续工作。

想了解不同的 Kafka 消费者如何读取和重放相同记录，可以继续阅读现有实操文章。[Kafka 事件流：分区、消费者组、偏移量与重放](../2026-10-31-kafka-event-streaming/)
