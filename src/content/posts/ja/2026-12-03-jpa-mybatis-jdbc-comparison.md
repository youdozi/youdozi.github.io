---
{
  "title": "Spring Data JPA、MyBatis、Spring Data JDBC の比較 — 注文ステータスを変えると何が違うのか",
  "description": "同じ注文のキャンセルと管理画面の一覧を題材に、3つのツールの書き込み範囲、取得方法、確認すべき点を比較します。",
  "language": "ja",
  "translationKey": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "routeSlug": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "kind": "post",
  "publishedAt": "2026-12-03T10:28:51+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-data-jpa",
    "mybatis",
    "spring-data-jdbc"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "保存と取得の動作は公式ドキュメントと照合しました。注文ケースは説明用です。例の実行や、実際の SQL および性能の計測は行っていません。",
  "reviewSources": [
    "https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html",
    "https://mybatis.org/mybatis-3/sqlmap-xml.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html",
    "https://mybatis.org/spring/transactions.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html"
  ]
}
---

注文をキャンセルするとき、変わる値は `orders.status` だけかもしれません。データベースに発行される SQL は、注文の保存方法によって変わります。Spring Data JPA は永続化コンテキストが管理するエンティティの変更を反映します。MyBatis は開発者が書いた `UPDATE` を実行します。Spring Data JDBC のデフォルトの `save()` は注文と注文明細をひとまとまりとして保存します。

## 同じ注文モデルで比べる

`orders` にはステータスと顧客 ID、`order_items` には購入時の SKU、単価、数量を保存するとします。注文と明細はまとめて管理します。複数の注文で共有する顧客や商品は別に管理します。このモデルでキャンセルと管理画面向けの注文検索を比べます。 [EC サイトのデータベース設計](/ja/posts/2026-11-22-commerce-database-design/)

| 比較項目 | Spring Data JPA | MyBatis | Spring Data JDBC |
| --- | --- | --- | --- |
| 標準的な使い方 | エンティティとその関連をマッピングし、JPA プロバイダーが SQL を生成する | 開発者が SQL と検索結果のマッピングを定義する | リポジトリが集約単位の基本的な CRUD 用 SQL を生成する |
| 既存注文のステータス変更 | トランザクション中に管理されているエンティティの変更をフラッシュ時に反映する | ステータスを変える `UPDATE` を実行し、影響を受けた行数を取得する | デフォルトの `save()` は明細の削除、注文の更新、明細の再挿入の順に処理する |
| 管理画面の注文検索 | 派生クエリ、DTO を返す JPQL、ネイティブ SQL を使える | 結合、集計、動的な条件を SQL で記述し、結果を DTO にマッピングする | 単純な検索はリポジトリに置き、複雑な画面は専用 SQL と DTO で処理できる |

表は各ツールの標準的な使い方を示しています。 [JPA の永続化ドキュメント](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html) · [MyBatis のマッパードキュメント](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC の永続化ドキュメント](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 注文のキャンセルで見る書き込みの違い

Spring Data JPA ではトランザクション内で注文を取得し、`order.cancel()` を呼び出せます。永続化コンテキストが管理するエンティティであれば、フィールドの変更を検知し、フラッシュ時にデータベースへ反映します。この仕組みをダーティチェックと呼びます。どのステータスでキャンセルできるかはエンティティのメソッドにまとめられます。また `@Version` を使った楽観的ロックで、並行リクエストが変更を上書きするのを防げます。実際の `UPDATE` に含まれる列と取得クエリの回数は、マッピングや JPA プロバイダーの設定によって異なります。 [JPA のトランザクションドキュメント](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html)

MyBatis ではステータス遷移の条件を SQL に書けます。次のマッパー XML の断片は、支払い待ちの注文だけをキャンセルします。MyBatis に登録したマッパーの名前空間内に置き、注文 ID を `@Param("orderId")` で受け取る `int cancelPending(...)` メソッドに対応させます。`orders.id` は主キーで、`PENDING` は支払い待ちを表すと仮定します。 [MyBatis のマッパードキュメント](https://mybatis.org/mybatis-3/sqlmap-xml.html)

図は、1回の条件付き更新の結果を、影響を受けた行数からどう判断するかを示します。

![注文 ID が一致し PENDING の行だけを更新します。1行ならキャンセルを反映し、0行なら注文なし、またはステータスが異なります。](/assets/img/architecture/jpa-mybatis-jdbc-cancellation-ja.svg)

```xml
<update id="cancelPending">
  UPDATE orders
  SET status = 'CANCELLED'
  WHERE id = #{orderId}
    AND status = 'PENDING'
</update>
```

影響を受けた行が1行なら、キャンセルが反映されています。0行なら、注文が存在しないか、現在のステータスがキャンセル条件を満たしていません。API が両者を区別するには、別の取得クエリと応答を決めるルールが必要です。キャンセル履歴を残す場合は、MyBatis-Spring で更新と履歴の記録を同じサービス層のトランザクションにまとめられます。 [MyBatis-Spring のトランザクションドキュメント](https://mybatis.org/spring/transactions.html)

Spring Data JDBC は注文をルート、明細を子とする集約を保存します。顧客のように複数の注文で共有するデータは、ID や `AggregateReference` で参照できます。既存注文のステータスだけを変えても、デフォルトの `save()` は明細を削除し、注文を更新してから明細を再挿入します。明細が多くステータスが頻繁に変わるなら、書き込みコストを確認し、専用の `UPDATE` を検討します。専用 SQL を追加する際は、ステータス条件とバージョンの検査をあわせて設計します。 [JDBC のマッピングドキュメント](https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html) · [JDBC の永続化ドキュメント](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 管理画面の注文検索で見る読み取りの違い

管理画面に直近50件の注文番号、ステータス、顧客名、明細数だけを表示するとします。JPA で注文を取得した後、ループで遅延読み込みの顧客や明細にアクセスすると、最初の取得に続いて追加のクエリが発行されることがあります。これが N+1 問題です。DTO に必要な値だけを取得します。エンティティが必要な画面なら、`@EntityGraph` などで取得範囲を決め、実際の SQL を確認します。MyBatis では結合や集計をマッパーに明記し、同じ DTO を返せます。Spring Data JDBC でも専用 SQL を使えば、注文集約全体を読み込まずに表示できます。 [JPA のクエリドキュメント](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html) · [MyBatis のマッパードキュメント](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC の永続化ドキュメント](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## プロジェクトで選ぶ基準

- **Spring Data JPA** は、ドメインオブジェクトのステータス変更が多く、エンティティマッピングとダーティチェックを活用したい場合に適しています。主要な画面の取得範囲と実行 SQL を確認します。
- **MyBatis** は、複雑な検索や集計が多い場合や、検証済みのレガシー SQL を維持する場合に適しています。コードレビューでステータス遷移の条件と結果のマッピングをあわせて確認します。
- **Spring Data JDBC** は、親と子のライフサイクルが一致し、小さな集約をまとめて読み書きすることが多い場合に適しています。子が多い集約では、部分変更に伴う書き込みコストを確認します。

導入前に、同じデータでステータス変更1件と管理画面の一覧1ページを比べます。キャンセル要求が競合したときに成功が1回だけ記録されるか、ステータスの変更で明細にどんな書き込みが発生するか、一覧の取得で何回 SQL が実行されるかを確認します。

保存と取得の動作は公式ドキュメントと照合しました。注文ケースは説明用です。例の実行や、実際の SQL および性能の計測は行っていません。
