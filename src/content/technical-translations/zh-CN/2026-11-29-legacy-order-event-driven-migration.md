---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-11-29-legacy-order-event-driven-migration",
  "routeSlug": "2026-11-29-legacy-order-event-driven-migration",
  "kind": "post",
  "title": "将旧订单系统迁移到事件驱动架构的顺序",
  "description": "保留订单 API 的成功语义，分阶段引入事务发件箱、管理端订单列表、通知和写入责任。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-event-driven-migration.md",
  "sourceSha256": "ed91e21207f7c23b3fc4a2f82cdbf39ced8319b31c3d29f8a5558a50466a19a3",
  "draftSha256": "5eb14cf7e3cb339cc95b1bf5114fe996e46ba65eeb2e006e129da51c6769a984",
  "manifestPath": ".pipeline/technical-translations/batch-170/manifest.json",
  "manifestSha256": "ee44bc1d1749d9e7e02986c050be0177835808ed24669365fdd4f54cad8688f6",
  "publishedAt": "2026-11-29T12:38:56.774Z",
  "updatedAt": "2026-11-29T12:38:56.774Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 237,
    "approvedAt": "2026-11-29T12:38:56.774Z",
    "basis": "The owner explicitly approved item 197 and requested publication of the article in nine languages. PR #237 records the selected article and its seven pinned translations."
  }
}
---

给正在运行的订单系统引入事件时，**可以先迁移管理端的订单列表**。订单接收和确认仍由旧系统负责，每次订单变更时记录事件。新的消费者用这些事件构建管理端列表。这样就能检查遗漏、重复和延迟，同时保持订单与支付的处理方式。

上一篇区分了订单接收与确认，也讨论了 API 响应前必须完成哪些工作。这里保留现有订单 API 的契约，看看读取、通知和写入责任该按什么顺序迁移。订单系统是虚构示例，以下标准用于制定迁移计划。[事件驱动架构：订单接收后，谁来处理后续工作？](https://youdozi.github.io/en/posts/2026-11-29-event-driven-architecture/)

## 1. 先写清现有订单契约

`POST /orders` 返回成功时，客户期待什么？如果现有 API 返回的是**库存已预留、支付已授权的订单**，引入事件之后，同一个成功响应仍应保留原意。如果想先接收订单、稍后处理支付，应先在客户界面和 API 契约中写明 `PENDING` 的含义和失败时的行为。

示例采用以下三项迁移标准。

| 业务 | 迁移期间要保留的行为 |
| --- | --- |
| 订单确认 | 现有订单 API 检查库存和支付结果后才响应。 |
| 管理端订单列表 | 允许短暂延迟。如果超过容许时间，可以切回旧查询路径。 |
| 订单通知 | 同一订单的同一通知只发送一次。重试和交接期间也适用。 |

划清边界后，就可以在同一个应用里加入事件记录和消费，从验证过的功能开始逐个迁移。[Microsoft Azure 的 Strangler Fig 模式](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. 在现有订单事务中加入发件箱

旧订单代码更新 `orders` 时，在**同一个数据库事务**里向 `outbox` 写入事件。例如，订单以 `CONFIRMED` 状态提交时，留下待发布的 `OrderConfirmed` 事件。如果事务回滚，订单变更和发件箱记录都不会生效。独立发布器读取已提交的记录并发送给消息代理。[AWS 事务发件箱模式](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

事件包含 `eventId`、`orderId`、`orderVersion`、`eventType` 和 `schemaVersion`。用 `eventId` 识别重复投递，用 `orderVersion` 判断读模型对该订单更新到了哪个版本。检查所有订单更新代码和批处理任务，确认每条改变订单状态的路径都写入发件箱。

如果发布器刚发给消息代理就停止，可能因为还没标记发布完成而再次发送同一条消息。消费者应按可能重复投递来设计。示例中的读取消费者**在同一事务中提交已处理的 `eventId` 记录和读表更新**，随后向消息代理确认。提交前停止，消息会再次处理。提交后再次收到消息，则凭处理记录跳过重复项。[AWS 事务发件箱关于重复和顺序的注意事项](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![消费者接收订单事件并跳过重复项。遇到新事件时记录其 ID，检查并更新版本，再提交事务并发送确认。](/assets/diagrams/technical/zh-CN-2026-11-29-legacy-order-event-driven-migration.svg)

图和伪代码展示读取消费者的处理流程。输入事件包含管理端列表所需的全部订单状态。处理记录受事件 ID 的唯一约束保护，读表按订单原子地比较和更新版本。事务失败时回滚，无须确认消息。

```text
consume(event):
    transaction:
        if insert_processed_if_absent(event.eventId):
            upsert_admin_order_if_newer(
                event.orderId, event.orderVersion, event.adminState
            )
    acknowledge(event)
```

## 3. 并行比较结果后再切换读取

管理端继续读取旧数据库，同时用订单源数据的快照填充独立读表，由消费者应用后续变更。**把快照基准点和开始读取变更的位置一起确定**，这样才能覆盖回填期间到达的订单。

本例的事件包含列表所需的完整订单状态。消费者只应用更高的 `orderVersion`。应用已送达的版本 4 后，即使已发货的版本 3 迟到，页面也不会回退到旧状态。如果事件只携带差量，应判断是否需要被跳过的版本，并另行定义缺失恢复或重放规则。

切换前比较同一订单、同一版本的状态和金额。读模型版本落后时，先记为**投影延迟**，超过容许时间仍未追上再调查。先让内部运营人员使用新列表，再核对筛选、排序和分页。出现问题时关闭读切换开关，回到旧列表。这阶段的写入方保持原样，新保存的订单可以留在原处。

## 4. 逐步交接通知发送责任

读结果持续一致后再处理订单通知。起初，新的消费者**只计算并记录本来要发的通知**，实际发送仍由旧代码负责。用历史发送记录核对新的发送意图，找出遗漏或重复。

切换发送时，为每笔订单固定一条通知路径。例如只让新消费者处理开关打开后接收的订单，此前的订单由旧路径完成。如果两条路径都可能发送同一个通知，就用 `orderId + notificationType` 这样的**共享业务键**控制重复。消息的 `eventId` 无法单独识别旧路径已经发出的通知。

请求邮件服务后发生超时时，应用可能看到失败，服务商却已经接收。服务商支持幂等键时，用同一个键重试，也可以查询发送结果后决定是否重试。两种办法都不可用时，暂停自动重发并留待人工对账。回退时，**把新订单交还旧发送路径**。已进队列的通知在指定路径上完成，或在核对发送状态后移交。

## 5. 确认能回退的范围后再移交写入责任

如果拆分管理端列表和通知已经解决运营问题，订单写入可以留在旧系统。确需迁移库存预留或支付写入时，先选一个**能由单方负责写入**的范围，例如一个功能或一个租户。切换边界应以实际更新的库存或支付状态为准。如果两个租户更新同一库存，仅按租户路由仍会共享写入责任。

只要旧代码能读懂新状态，而且进行中的写入已有明确归属，就可以切回旧路由。新系统一旦写入旧版无法解析的状态，或已在外部完成支付授权，仅回退路由无法恢复系统。先处理进行中的工作，再与权威记录对账，必要时执行释放库存预留或取消支付等业务补偿。[Microsoft Azure 的渐进式替换模式](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

### 切换前要复现的故障

| 如何触发故障 | 通过标准 |
| --- | --- |
| 回滚订单事务 | 订单变更和待发布事件都不生效。 |
| 发布器发给消息代理后立即停止 | 从未标记发布完成的记录恢复发送，重复投递不会重复更新读模型。 |
| 在最新版本之后发送较旧版本 | 查询页面保留较新的状态。 |
| 让邮件请求超时 | 只有同一个幂等键或发送结果查询能防止重复时，才自动重试。 |
| 刚切换就停止新消费者 | 新订单可以安全回到旧路径，仍可追踪处理中的订单和通知。 |

第一次部署可以很小。**在现有订单事务中加入发件箱，构建一个内部管理端读模型作比较。** 确认变更能无遗漏地追上、重复得到控制并且读取可以切回，再决定下一项要迁移的功能。
