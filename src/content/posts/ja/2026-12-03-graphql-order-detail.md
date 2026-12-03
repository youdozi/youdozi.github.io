---
{
  "title": "GraphQL入門 — 注文詳細APIで画面に必要なフィールドだけを取得する",
  "description": "注文詳細を例に、GraphQLのフィールド選択、null、部分的なエラーと、Spring Bootでのフィールドの対応付けや一括取得を解説します。",
  "language": "ja",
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
  "reviewScope": "GraphQL仕様とGraphQL・Springの公式ドキュメントを参照し、スキーマ、クエリ、変数、レスポンスの整合性を確認しました。Spring Bootサーバーやデータベースでは実行していません。",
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

モバイルの注文カードに必要なのは、注文番号とステータスだけです。注文詳細画面には、商品、数量、配送状況も必要です。GraphQLでは、両方の画面が同じ `order` フィールドを使い、それぞれ必要なレスポンスフィールドを選べます。サーバーは取得可能なフィールドと型をスキーマで定義し、リゾルバーでフィールドの値を取得します。 [GraphQLのスキーマ](https://graphql.org/learn/schema/) · [GraphQLのクエリ](https://graphql.org/learn/queries/)

## スキーマでAPIの契約を定める

このスキーマでは注文IDの指定が必須で、`order` は `null` を返すことがあります。注文が見つかっても、未出荷なら `shipment` は `null` になることがあります。`items: [OrderItem!]!` ではリスト自体にも各要素にも `null` を許可しません。空のリストは返せます。 [GraphQL仕様の型システム](https://spec.graphql.org/September2025/#sec-Type-System)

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

この例では読み取り用の `Query` だけを定義しています。注文キャンセルなどの状態変更は `Mutation` に、配送状況の変化をイベントとして受け取る機能は `Subscription` に定義できます。 [GraphQLのミューテーション](https://graphql.org/learn/mutations/) · [GraphQLのサブスクリプション](https://graphql.org/learn/subscriptions/)

## 画面に必要なフィールドを選ぶ

詳細画面は次のクエリを送り、変数に `{"id":"9001"}` を渡します。一覧の簡易カードなら、同じ `order(id: $id)` で `id` と `status` だけを選べば十分です。 [GraphQLのクエリと変数](https://graphql.org/learn/queries/)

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

![詳細画面が注文ID 9001を指定してOrderDetailを送信します。サーバーはスキーマのQuery.orderを解決し、ステータスPAIDとnullのshipmentを含む選択済みフィールドを返します。](/assets/img/architecture/graphql-order-detail-ja.svg)

図は、詳細画面からのリクエストが未出荷の注文のレスポンスになるまでの流れを示します。

支払い済みで未出荷の注文のレスポンス例です。`shipment` は選択されたフィールドなので、値がない場合も `null` として含まれます。リクエストから `shipment` を外すと、レスポンスにも含まれません。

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

クライアントは `data` と `errors` の両方を確認します。たとえば、配送サービスの呼び出しに失敗した場合、注文情報を返しつつ `shipment` を `null` にして、失敗内容を `errors` に含めることができます。これにより、画面で未出荷と配送情報の取得失敗を区別できます。`!` が付いたフィールドでエラーが起きると、影響が `null` を許す上位フィールドまで伝わることがあります。 [GraphQLの実行エラー処理](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Spring Bootでフィールドをどう結び付けるか

Spring Bootではスキーマファイルを `src/main/resources/graphql/` 以下に置き、Spring for GraphQLのアノテーションでJavaメソッドをフィールドに結び付けられます。 [Spring BootのGraphQL設定](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Spring for GraphQLのコントローラー](https://docs.spring.io/spring-graphql/reference/controllers.html)

| スキーマのフィールド | Springでの対応付け |
| --- | --- |
| `Query.order` | `@QueryMapping` を付けたメソッドで注文IDを受け取り、現在のユーザーに閲覧権限がある注文を返します。 |
| `Order.id`、`Order.status` | 返された注文オブジェクトの対応するプロパティを読み取ります。 |
| `Order.shipment` | 配送情報が別のサービスにある場合は、`@SchemaMapping` で結び付けて、このフィールドが要求されたときに取得します。 |
| 注文一覧の `Order.shipment` | 複数の注文の配送状況をまとめて取得できる場合は、`@BatchMapping` を使います。 |

レスポンスのフィールド数とデータベースのクエリ数は個別に確認します。注文取得時にすでに明細を読み込む実装なら、レスポンスから `items` を省いてもデータベースの処理量は変わりません。一覧で配送状況を要求し、注文ごとに別の問い合わせを実行すると、最初の一覧取得に注文数分の問い合わせが加わるN+1問題が起こり得ます。一括取得に変えたら、SQLの実行回数と外部呼び出しの回数が実際に減ったかを確認します。 [Springのバッチマッピング](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [GraphQLのパフォーマンス](https://graphql.org/learn/performance/)

## GraphQLの導入を検討する場面

モバイルアプリ、Webサイト、管理画面が同じ注文データを異なる組み合わせで頻繁に取得するなら、GraphQLを検討する価値があります。利用する画面が少なく、レスポンスの形式が安定していれば、`GET /orders/{id}` のようなREST APIでも契約をシンプルに保てます。

まずは注文詳細と一覧を比較します。他の顧客の注文を閲覧できないこと、フィールド追加でデータベースや外部APIへの呼び出しが何回増えるか、配送情報の取得だけが失敗した場合も画面に注文情報が表示されるかを確認します。一覧ではページサイズに上限を設け、ネストの深いクエリが多いAPIでは深さやコストの制限も検討します。 [GraphQLの認可](https://graphql.org/learn/authorization/) · [GraphQLのページネーション](https://graphql.org/learn/pagination/) · [GraphQLのセキュリティ](https://graphql.org/learn/security/)

注文のスキーマとレスポンスは動作説明用の例です。Spring Bootサーバーやデータベースでは実行していません。
