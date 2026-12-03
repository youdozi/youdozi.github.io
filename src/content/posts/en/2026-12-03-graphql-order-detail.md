---
{
  "title": "GraphQL basics — Fetch only the fields an order screen needs",
  "description": "See how a GraphQL order detail query selects fields and handles nulls and partial errors, then learn how Spring Boot maps and batches field lookups.",
  "language": "en",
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
  "reviewScope": "Checked the GraphQL specification and official GraphQL and Spring docs, and verified that the schema, query, variables, and response agree. The example was not run against Spring Boot or a database.",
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

A mobile order card needs only the order number and status. The order detail screen also needs the products, quantities, and shipment status. With GraphQL, both screens use the same `order` field and select the response fields they need. The server defines available fields and types in a schema and uses resolvers to fetch field values. [GraphQL schemas](https://graphql.org/learn/schema/) · [GraphQL queries](https://graphql.org/learn/queries/)

## Define the API contract in the schema

In this schema, the order ID is required, and `order` can return `null`. Even when the order exists, `shipment` can be `null` if it has yet to ship. With `items: [OrderItem!]!`, both the list and each item in it must be non-null. An empty list is valid. [GraphQL type system specification](https://spec.graphql.org/September2025/#sec-Type-System)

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

The example defines only a read-only `Query`. A state change such as cancelling an order can go in `Mutation`, and a stream of shipment status updates can go in `Subscription`. [GraphQL mutations](https://graphql.org/learn/mutations/) · [GraphQL subscriptions](https://graphql.org/learn/subscriptions/)

## Select the fields the screen needs

The detail screen sends the query below with `{"id":"9001"}` as its variables. A small card in the order list can use the same `order(id: $id)` field and select just `id` and `status`. [GraphQL queries and variables](https://graphql.org/learn/queries/)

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

![The detail screen sends OrderDetail with order ID 9001. The server resolves Query.order from the schema and returns the selected fields, including PAID status and a null shipment.](/assets/img/architecture/graphql-order-detail-en.svg)

The diagram follows the detail screen’s request through to the response for an order that has yet to ship.

Here is an example response for a paid order that has yet to ship. The response includes the selected `shipment` field as `null` because there is no shipment value. When the request omits `shipment`, the response omits it too.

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

The client should check both `data` and `errors`. If the shipping service call fails, for example, the server can return the order information, set `shipment` to `null`, and describe the failure in `errors`. This lets the screen distinguish an order that has yet to ship from a failed shipment lookup. An error in a field marked `!` can propagate up to an enclosing nullable field. [GraphQL execution error handling](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Map fields in Spring Boot

In Spring Boot, put the schema file under `src/main/resources/graphql/` and use Spring for GraphQL annotations to map Java methods to fields. [Spring Boot GraphQL configuration](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Spring for GraphQL controllers](https://docs.spring.io/spring-graphql/reference/controllers.html)

| Schema field | How Spring resolves it |
| --- | --- |
| `Query.order` | A method annotated with `@QueryMapping` accepts the order ID and returns an order the current user is authorized to view. |
| `Order.id`, `Order.status` | Spring reads the corresponding properties of the returned order object. |
| `Order.shipment` | If shipment data lives in another service, use `@SchemaMapping` to look it up when this field is requested. |
| `Order.shipment` in an order list | Use `@BatchMapping` if you can fetch shipment status for several orders at once. |

Check the number of response fields and database queries separately. Omitting `items` does not reduce database work if the order lookup already reads the items. If a list requests shipment status and each order triggers its own lookup, the result can be an N+1 pattern, with one extra lookup per order after the initial list query. After batching, measure whether the number of SQL statements and external calls actually drops. [Spring batch mapping](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [GraphQL performance](https://graphql.org/learn/performance/)

## When GraphQL is worth considering

Consider GraphQL if the mobile app, website, and admin screens regularly need different combinations of the same order data. With few screens and a stable response shape, a REST endpoint such as `GET /orders/{id}` can also keep the contract simple.

Start by comparing order detail and list requests. Check that users cannot view another customer’s orders, measure how many database and external API calls a new field adds, and confirm that the screen still shows order information if only the shipment lookup fails. Cap the page size on lists, and consider depth or cost limits for APIs with deeply nested queries. [GraphQL authorization](https://graphql.org/learn/authorization/) · [GraphQL pagination](https://graphql.org/learn/pagination/) · [GraphQL security](https://graphql.org/learn/security/)

The order schema and response illustrate the behavior. They were not run against a Spring Boot server or a database.
