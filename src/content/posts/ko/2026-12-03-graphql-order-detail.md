---
{
  "title": "GraphQL 입문 — 주문 상세 API에서 화면에 필요한 필드만 가져오기",
  "description": "주문 상세 예제로 GraphQL의 필드 선택, null과 부분 오류를 이해하고 Spring Boot의 필드 연결과 배치 조회를 살펴본다.",
  "language": "ko",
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
  "reviewScope": "GraphQL 명세, GraphQL과 Spring 공식 문서를 대조하고 스키마·쿼리·변수·응답의 일관성을 확인했다. Spring Boot 서버와 DB에서는 실행하지 않았다.",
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

모바일 주문 카드에는 주문 번호와 상태만 필요하다. 주문 상세 화면에는 상품과 수량, 배송 상태도 필요하다. GraphQL에서는 두 화면이 같은 `order` 필드를 사용하면서 각자 필요한 응답 필드를 선택할 수 있다. 서버는 스키마로 조회할 수 있는 필드와 타입을 정하고, 리졸버로 각 필드의 값을 가져온다. [GraphQL 스키마](https://graphql.org/learn/schema/) · [GraphQL 쿼리](https://graphql.org/learn/queries/)

## 스키마로 API 계약을 정한다

아래 스키마에서 주문 ID는 필수 입력이고, `order`의 반환값은 `null`일 수 있다. 주문을 찾았더라도 아직 출고 전이면 `shipment`가 `null`일 수 있다. `items: [OrderItem!]!`은 항목 목록과 그 안의 각 항목에 `null`을 허용하지 않는다. 빈 목록은 반환할 수 있다. [GraphQL 명세의 타입 시스템](https://spec.graphql.org/September2025/#sec-Type-System)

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

예제는 조회용 `Query`만 정의한다. 주문 취소처럼 상태를 바꾸는 기능은 `Mutation`에, 배송 상태 변경을 이벤트로 받아보는 기능은 `Subscription`에 정의할 수 있다. [GraphQL 뮤테이션](https://graphql.org/learn/mutations/) · [GraphQL 구독](https://graphql.org/learn/subscriptions/)

## 화면이 필요한 필드를 고른다

주문 상세 화면은 아래 쿼리를 보내고, 변수에 `{"id":"9001"}`을 전달한다. 목록에서 쓰는 간단한 주문 카드라면 같은 `order(id: $id)`에서 `id`와 `status`만 선택하면 된다. [GraphQL 쿼리와 변수](https://graphql.org/learn/queries/)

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

![상세 화면이 주문 ID 9001로 OrderDetail을 요청한다. 서버가 스키마의 Query.order를 처리하고, 선택한 필드와 함께 결제 완료 상태와 null인 shipment를 반환한다.](/assets/img/architecture/graphql-order-detail-ko.svg)

그림은 상세 화면의 요청부터 출고 전 주문의 응답까지 보여준다.

결제가 끝났고 아직 출고되지 않은 주문의 응답 예시다. 선택한 필드인 `shipment`는 값이 없어 `null`로 포함된다. 요청에서 `shipment`를 빼면 응답에도 해당 필드가 빠진다.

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

클라이언트는 `data`와 `errors`를 함께 확인해야 한다. 예를 들어 배송 서비스 호출이 실패하면 주문 정보는 반환하면서 `shipment`를 `null`로 두고 `errors`에 실패 내용을 담을 수 있다. 따라서 아직 출고 전과 배송 정보를 가져오지 못함을 화면에서 구분할 수 있다. `!`가 붙은 필드에서 오류가 나면 `null`을 허용하는 상위 필드까지 영향이 전파될 수 있다. [GraphQL 명세의 실행 오류 처리](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Spring Boot에서 필드를 어디에 연결할까?

Spring Boot에서는 스키마 파일을 `src/main/resources/graphql/` 아래에 두고, Spring for GraphQL의 애너테이션으로 자바 메서드를 필드에 연결할 수 있다. [Spring Boot의 GraphQL 설정](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Spring for GraphQL 컨트롤러](https://docs.spring.io/spring-graphql/reference/controllers.html)

| 스키마 필드 | Spring에서 연결하는 방법 |
| --- | --- |
| `Query.order` | `@QueryMapping` 메서드가 주문 ID를 받아 현재 사용자에게 조회 권한이 있는 주문을 반환한다. |
| `Order.id`, `Order.status` | 반환된 주문 객체의 대응 속성을 읽는다. |
| `Order.shipment` | 배송 정보가 별도 서비스에 있다면 `@SchemaMapping`으로 연결해 이 필드를 요청했을 때 조회한다. |
| 주문 목록의 `Order.shipment` | 여러 주문의 배송 상태를 한꺼번에 조회할 수 있다면 `@BatchMapping`으로 묶는다. |

응답 필드 수와 DB 쿼리 수는 따로 확인해야 한다. 응답에서 `items`를 생략해도 주문 조회 코드가 이미 주문 항목을 읽었다면 DB 작업량은 그대로다. 반대로 주문 목록에서 배송 상태를 요청했을 때 주문마다 별도 조회를 하면 최초 목록 조회에 주문 수만큼 조회가 추가되는 N+1 문제가 생길 수 있다. 배치 조회를 적용한 뒤에는 SQL 실행 수와 외부 호출 수가 실제로 줄었는지 확인한다. [Spring의 배치 매핑](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [GraphQL 성능](https://graphql.org/learn/performance/)

## GraphQL을 도입할 만한 경우

모바일 앱, 웹, 관리자 화면이 같은 주문 데이터를 서로 다른 조합으로 자주 조회한다면 GraphQL을 검토할 만하다. 소비하는 화면이 적고 응답 형식이 안정적이면 `GET /orders/{id}` 같은 REST API로도 계약을 단순하게 유지할 수 있다.

도입을 검토한다면 주문 상세와 목록부터 비교해 보자. 다른 고객의 주문을 조회할 수 없는지, 필드를 추가했을 때 DB와 외부 API 호출이 얼마나 늘어나는지, 배송 조회만 실패해도 화면이 주문 정보를 표시하는지를 확인한다. 목록에는 페이지 크기 상한을 두고, 중첩 조회가 많은 API에는 깊이 또는 비용 제한도 검토한다. [GraphQL 인가](https://graphql.org/learn/authorization/) · [GraphQL 페이지네이션](https://graphql.org/learn/pagination/) · [GraphQL 보안](https://graphql.org/learn/security/)

주문 스키마와 응답은 동작을 설명하기 위한 예시다. Spring Boot 서버와 데이터베이스에서 직접 실행하지 않았다.
