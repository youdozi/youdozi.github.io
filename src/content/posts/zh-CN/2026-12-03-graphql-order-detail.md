---
{
  "title": "GraphQL 入门 — 订单详情 API 只获取页面需要的字段",
  "description": "通过订单详情示例了解 GraphQL 的字段选择、null 和部分错误，以及如何在 Spring Boot 中映射字段和批量查询。",
  "language": "zh-CN",
  "translationKey": "2026-12-03-graphql-order-detail",
  "routeSlug": "2026-12-03-graphql-order-detail",
  "kind": "post",
  "publishedAt": "2026-12-03T21:28:04+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "graphql",
    "spring-boot",
    "api"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "已核对 GraphQL 规范及 GraphQL 和 Spring 官方文档，并检查了模式、查询、变量和响应是否一致。示例未在 Spring Boot 服务器或数据库上运行。",
  "reviewSources": [
    "https://graphql.org/learn/schema/",
    "https://graphql.org/learn/queries/",
    "https://spec.graphql.org/September2025/#sec-Type-System",
    "https://graphql.org/learn/mutations/",
    "https://graphql.org/learn/subscriptions/",
    "https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors",
    "https://docs.spring.io/spring-boot/reference/web/spring-graphql.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping",
    "https://graphql.org/learn/performance/",
    "https://graphql.org/learn/authorization/",
    "https://graphql.org/learn/pagination/",
    "https://graphql.org/learn/security/"
  ]
}
---

移动端的订单卡片只需要订单号和状态。订单详情页还需要商品、数量和发货状态。使用 GraphQL 时，两个页面都可以用同一个 `order` 字段，各自选择响应中需要的字段。服务器用模式定义可查询的字段及类型，并通过解析器获取字段值。 [GraphQL 模式](https://graphql.org/learn/schema/) · [GraphQL 查询](https://graphql.org/learn/queries/)

## 用模式定义 API 契约

在下面的模式中，订单 ID 为必填项，`order` 可以返回 `null`。即使找到了订单，如果还未发货，`shipment` 也可以是 `null`。`items: [OrderItem!]!` 表示列表本身及其中每个元素都不能为 `null`，但可以返回空列表。 [GraphQL 规范中的类型系统](https://spec.graphql.org/September2025/#sec-Type-System)

```graphql
type Query {
  order(id: ID!): Order
}

type Order {
  id: ID!
  status: OrderStatus!
  items: [OrderItem!]!
  shipment: Shipment
}

enum OrderStatus {
  PAID
  SHIPPED
  CANCELLED
}

type OrderItem {
  sku: String!
  quantity: Int!
}

type Shipment {
  status: String!
}
```

示例只定义了用于读取的 `Query`。取消订单这类状态变更可以定义在 `Mutation` 中，接收发货状态变更事件的功能可以定义在 `Subscription` 中。 [GraphQL 变更](https://graphql.org/learn/mutations/) · [GraphQL 订阅](https://graphql.org/learn/subscriptions/)

## 选择页面需要的字段

订单详情页发送下面的查询，并传入变量 `{"id":"9001"}`。列表中的简洁订单卡片可以使用相同的 `order(id: $id)`，只选择 `id` 和 `status`。 [GraphQL 查询和变量](https://graphql.org/learn/queries/)

```graphql
query OrderDetail($id: ID!) {
  order(id: $id) {
    id
    status
    items {
      sku
      quantity
    }
    shipment {
      status
    }
  }
}
```

![详情页发送 OrderDetail，请求订单 ID 9001。服务器按模式解析 Query.order，并返回选中的字段，其中状态为 PAID，shipment 为 null。](/assets/img/architecture/graphql-order-detail-zh-CN.svg)

图中展示了从详情页发出请求，到返回尚未发货的订单数据的过程。

以下是已支付但尚未发货的订单响应示例。查询选中了 `shipment`，而该字段没有值，因此响应中包含 `shipment: null`。如果请求省略 `shipment`，响应也会省略该字段。

```json
{
  "data": {
    "order": {
      "id": "9001",
      "status": "PAID",
      "items": [
        {"sku": "TOTE-NVY", "quantity": 1}
      ],
      "shipment": null
    }
  }
}
```

客户端应同时检查 `data` 和 `errors`。例如，调用发货服务失败时，服务器可以继续返回订单信息，将 `shipment` 设为 `null`，并在 `errors` 中报告失败。这样页面就能区分尚未发货和未能获取发货信息。带 `!` 的字段出现错误时，影响可能向上传递，直到允许 `null` 的上层字段。 [GraphQL 规范中的执行错误处理](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## 如何在 Spring Boot 中映射字段

在 Spring Boot 中，可以把模式文件放在 `src/main/resources/graphql/` 下，再用 Spring for GraphQL 的注解把 Java 方法映射到字段。 [Spring Boot 的 GraphQL 配置](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Spring for GraphQL 控制器](https://docs.spring.io/spring-graphql/reference/controllers.html)

| 模式字段 | Spring 中的映射方式 |
| --- | --- |
| `Query.order` | 带 `@QueryMapping` 注解的方法接收订单 ID，并返回当前用户有权查看的订单。 |
| `Order.id`、`Order.status` | 读取返回的订单对象中对应的属性。 |
| `Order.shipment` | 如果发货信息由另一个服务提供，可以用 `@SchemaMapping` 映射，只在请求该字段时查询。 |
| 订单列表中的 `Order.shipment` | 如果能一次查询多笔订单的发货状态，可以用 `@BatchMapping` 批量获取。 |

响应字段数和数据库查询次数要分别检查。如果查询订单的代码已经读取了订单项，即使响应里省略 `items`，数据库的工作量也不会改变。如果请求订单列表中的发货状态时每笔订单都单独查一次，就可能出现 N+1 问题，即在最初的列表查询之后，每笔订单再增加一次查询。改为批量查询后，检查 SQL 执行次数和外部调用次数是否真的减少了。 [Spring 批量映射](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [GraphQL 性能](https://graphql.org/learn/performance/)

## 什么时候值得考虑 GraphQL

如果移动应用、网站和管理界面经常需要同一套订单数据的不同组合，就值得考虑 GraphQL。如果使用这些数据的页面较少，响应格式也比较稳定，`GET /orders/{id}` 这样的 REST API 同样能让契约保持简单。

可以先比较订单详情与列表。确认用户无法查看其他客户的订单，测量新增字段会增加多少数据库查询和外部 API 调用，并确认只有发货查询失败时页面仍然显示订单信息。为列表设置每页条数上限。对于经常处理多层嵌套查询的 API，也可以考虑限制查询深度或成本。 [GraphQL 授权](https://graphql.org/learn/authorization/) · [GraphQL 分页](https://graphql.org/learn/pagination/) · [GraphQL 安全](https://graphql.org/learn/security/)

这里的订单模式和响应仅用于说明行为。示例未在 Spring Boot 服务器和数据库上实际运行。
