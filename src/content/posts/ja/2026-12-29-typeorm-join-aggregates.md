---
{
  "title": "TypeORMで2つの一対多関係を結合するとCOUNTとSUMが膨らむ理由",
  "description": "注文明細と支払いのLEFT JOINで集計値が膨らむ現象を再現し、COUNT(DISTINCT)と結合前の集計をSQLiteで検証します。",
  "language": "ja",
  "translationKey": "2026-12-29-typeorm-join-aggregates",
  "routeSlug": "2026-12-29-typeorm-join-aggregates",
  "kind": "post",
  "publishedAt": "2026-12-29T08:45:37+09:00",
  "categories": [
    "database"
  ],
  "tags": [
    "typeorm",
    "sql",
    "sqlite",
    "querybuilder"
  ],
  "reviewedAt": "2026-12-29",
  "reviewStatus": "source-audited",
  "reviewScope": "TypeORMとSQLiteの公式ドキュメントを確認し、TypeORM 1.1.4とSQLite 3.54.1でQueryBuilderの例と生成SQLを実行して、結合後の行と注文別の集計値を照合しました。",
  "reviewSources": [
    "https://github.com/typeorm/typeorm/releases/tag/1.1.4",
    "https://registry.npmjs.org/-/package/typeorm/dist-tags",
    "https://typeorm.io/docs/drivers/sqlite/",
    "https://typeorm.io/docs/query-builder/select-query-builder/",
    "https://www.sqlite.org/lang_aggfunc.html"
  ]
}
---

明細が2件、支払いが3件ある注文について、2つの一対多関係を同じクエリで `LEFT JOIN` すると6行になります。その結果を集計すると、明細数は6、支払総額は5000になります。子テーブルをそれぞれ注文単位で集計してから結合すると、明細数は2、支払総額は2500になります。集計値が膨らむのは、SQLが結合結果の各行を集計するためです。

## 実行環境と入力データ

2026-12-29に確認したところ、npmの `latest` タグはTypeORM 1.1.4を指していました。例はmacOS arm64、Node.js 24.13.0、TypeORM 1.1.4、sql.js 1.17.0で実行しました。`SELECT sqlite_version()` の結果は3.54.1でした。`sqljs` ドライバーを使うと、別のDBサーバーやディスク上のDBファイルを用意せず、SQLiteをメモリ上で実行できます。`synchronize: true` は、この例で新しく作るインメモリDBにテーブルを作成します。 [TypeORM 1.1.4のリリース](https://github.com/typeorm/typeorm/releases/tag/1.1.4) · [npmの配布タグ](https://registry.npmjs.org/-/package/typeorm/dist-tags) · [TypeORMのSQLiteドライバー](https://typeorm.io/docs/drivers/sqlite/)

2つの子テーブルはそれぞれ `order_id` で注文を参照します。個々の明細と支払いを対応付けるキーはありません。支払額は整数単位で保存します。支払い21と22は金額が同じ別々の行です。

| 注文ID | 明細ID | 支払いID（金額） |
| --- | --- | --- |
| 1 | 11, 12 | 21 (1000), 22 (1000), 23 (500) |
| 2 | — | — |
| 3 | 31 | — |
| 4 | — | 41 (700) |

![注文1の明細2行と支払い3行を先に結合すると6行になり、集計値は6と5000になる。注文別に集計してから結合すると1行に2と2500が残る。](/assets/img/architecture/2026-12-29-typeorm-join-aggregates-ja.svg)

図は、両方の子テーブルに行がある注文1の処理を示します。子行が片方または両方にない場合は、以下の実行結果で確認できます。

## QueryBuilderで実行する

空のディレクトリに依存パッケージをインストールし、JavaScriptのコードを `demo.mjs` として保存して、`node demo.mjs` を実行します。`getRawMany()` はSELECTの別名をキーに持つ行を返します。`getQueryAndParameters()` で集計クエリの生成SQLとバインド値も出力します。 [公式Select QueryBuilderドキュメント](https://typeorm.io/docs/query-builder/select-query-builder/)

```sh
npm init -y
npm install --save-exact typeorm@1.1.4 sql.js@1.17.0
```

```javascript
import { DataSource, EntitySchema } from "typeorm";

const Order = new EntitySchema({
  name: "Order",
  tableName: "orders",
  columns: { id: { type: Number, primary: true } },
});

const Line = new EntitySchema({
  name: "Line",
  tableName: "order_lines",
  columns: {
    id: { type: Number, primary: true },
    orderId: { type: Number, name: "order_id" },
  },
  relations: {
    order: { type: "many-to-one", target: "Order", joinColumn: { name: "order_id" }, nullable: false },
  },
});

const Payment = new EntitySchema({
  name: "Payment",
  tableName: "payments",
  columns: {
    id: { type: Number, primary: true },
    orderId: { type: Number, name: "order_id" },
    amount: { type: Number },
  },
  relations: {
    order: { type: "many-to-one", target: "Order", joinColumn: { name: "order_id" }, nullable: false },
  },
});

const db = await new DataSource({
  type: "sqljs",
  entities: [Order, Line, Payment],
  synchronize: true,
}).initialize();

try {
  console.log(await db.query("SELECT sqlite_version() AS sqlite"));
  await db.getRepository(Order).insert([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]);
  await db.getRepository(Line).insert([
    { id: 11, orderId: 1 }, { id: 12, orderId: 1 }, { id: 31, orderId: 3 },
  ]);
  await db.getRepository(Payment).insert([
    { id: 21, orderId: 1, amount: 1000 },
    { id: 22, orderId: 1, amount: 1000 },
    { id: 23, orderId: 1, amount: 500 },
    { id: 41, orderId: 4, amount: 700 },
  ]);

  const joined = db.createQueryBuilder(Order, "o")
    .leftJoin(Line, "l", "l.orderId = o.id")
    .leftJoin(Payment, "p", "p.orderId = o.id");

  const pairs = await joined.clone()
    .select("l.id", "line_id")
    .addSelect("p.id", "payment_id")
    .addSelect("p.amount", "amount")
    .where("o.id = :id", { id: 1 })
    .orderBy("l.id")
    .addOrderBy("p.id")
    .getRawMany();
  console.log(pairs.map(row => JSON.stringify(row)).join("\n"));

  const afterJoin = joined.clone()
    .select("o.id", "order_id")
    .addSelect("COUNT(l.id)", "line_count")
    .addSelect("SUM(p.amount)", "paid")
    .addSelect("COUNT(DISTINCT l.id)", "distinct_lines")
    .addSelect("SUM(DISTINCT p.amount)", "distinct_paid")
    .groupBy("o.id")
    .orderBy("o.id");

  const beforeJoin = db.createQueryBuilder(Order, "o")
    .select("o.id", "order_id")
    .addSelect("COALESCE(l.line_count, 0)", "line_count")
    .addSelect("COALESCE(p.paid, 0)", "paid")
    .leftJoin(
      qb => qb
        .select("l.orderId", "order_id")
        .addSelect("COUNT(*)", "line_count")
        .from(Line, "l")
        .groupBy("l.orderId"),
      "l", "l.order_id = o.id",
    )
    .leftJoin(
      qb => qb
        .select("p.orderId", "order_id")
        .addSelect("SUM(p.amount)", "paid")
        .from(Payment, "p")
        .groupBy("p.orderId"),
      "p", "p.order_id = o.id",
    )
    .orderBy("o.id");

  for (const query of [afterJoin, beforeJoin]) {
    const [sql, parameters] = query.getQueryAndParameters();
    console.log(sql, parameters);
    const rows = await query.getRawMany();
    console.log(rows.map(row => JSON.stringify(row)).join("\n"));
  }
} finally {
  await db.destroy();
}
```

## 2つの子テーブルを結合してから集計する

注文1の集計前の結合結果です。各明細IDは3件すべての支払いと組み合わされ、各支払いIDも2件の明細と組み合わされます。2つの子テーブルに該当する行がそれぞれN行とM行あり、どちらも空でなければ、1件の注文からN×M行が生成されます。

```jsonl
{"line_id":11,"payment_id":21,"amount":1000}
{"line_id":11,"payment_id":22,"amount":1000}
{"line_id":11,"payment_id":23,"amount":500}
{"line_id":12,"payment_id":21,"amount":1000}
{"line_id":12,"payment_id":22,"amount":1000}
{"line_id":12,"payment_id":23,"amount":500}
```

最初の集計クエリで生成されたSQLです。読みやすいように改行を加えています。バインド値は `[]` です。続く行は `getRawMany()` の実際の出力です。

```sql
SELECT "o"."id" AS "order_id",
  COUNT("l"."id") AS "line_count",
  SUM("p"."amount") AS "paid",
  COUNT(DISTINCT "l"."id") AS "distinct_lines",
  SUM(DISTINCT "p"."amount") AS "distinct_paid"
FROM "orders" "o"
LEFT JOIN "order_lines" "l" ON "l"."order_id" = "o"."id"
LEFT JOIN "payments" "p" ON "p"."order_id" = "o"."id"
GROUP BY "o"."id"
ORDER BY "o"."id" ASC;
```

```jsonl
{"order_id":1,"line_count":6,"paid":5000,"distinct_lines":2,"distinct_paid":1500}
{"order_id":2,"line_count":0,"paid":null,"distinct_lines":0,"distinct_paid":null}
{"order_id":3,"line_count":1,"paid":null,"distinct_lines":1,"distinct_paid":null}
{"order_id":4,"line_count":0,"paid":700,"distinct_lines":0,"distinct_paid":700}
```

`COUNT(DISTINCT l.id)` は同じ明細の主キーを一度だけ数えるため、結果は2です。`SUM(DISTINCT p.amount)` は支払いIDに関係なく、同じ金額を一度だけ足します。そのため、注文1では支払い21と22の1000が一度しか加算されず、`1000 + 500 = 1500` になります。実際の支払総額は `1000 + 1000 + 500 = 2500` です。 [SQLiteの集計関数](https://www.sqlite.org/lang_aggfunc.html)

`LEFT JOIN` は対応する子行がない注文も残し、子テーブル側の列を `NULL` で埋めます。そのため、注文2と4では `COUNT(l.id)` が0になります。注文2と3では、加算する値がないため `SUM(p.amount)` が `NULL` になります。

## 注文別の集計結果を結合する

明細のサブクエリは `order_id` ごとに `COUNT(*)` を求めます。この段階で数えるのは実際の明細行だけです。子テーブル側の列が `NULL` になるのは、後続の `LEFT JOIN` です。支払いのサブクエリは `order_id` ごとに `SUM(amount)` を求めます。各サブクエリは注文ごとに最大1行を返すため、両方の結果を結合しても外側のクエリは注文ごとに1行を保ちます。

2番目の集計クエリで生成されたSQLです。ここでも改行を加えています。バインド値は `[]` です。続く行は `getRawMany()` の実際の出力です。

```sql
SELECT "o"."id" AS "order_id",
  COALESCE(l.line_count, 0) AS "line_count",
  COALESCE(p.paid, 0) AS "paid"
FROM "orders" "o"
LEFT JOIN (
  SELECT "l"."order_id" AS "order_id", COUNT(*) AS "line_count"
  FROM "order_lines" "l"
  GROUP BY "l"."order_id"
) "l" ON l.order_id = "o"."id"
LEFT JOIN (
  SELECT "p"."order_id" AS "order_id", SUM("p"."amount") AS "paid"
  FROM "payments" "p"
  GROUP BY "p"."order_id"
) "p" ON p.order_id = "o"."id"
ORDER BY "o"."id" ASC;
```

```jsonl
{"order_id":1,"line_count":2,"paid":2500}
{"order_id":2,"line_count":0,"paid":0}
{"order_id":3,"line_count":1,"paid":0}
{"order_id":4,"line_count":0,"paid":700}
```

子行がない場合、その注文に対応するグループは作られません。外側の `LEFT JOIN` が集計値を `NULL` で埋めると、`COALESCE(..., 0)` が0を返します。この例の支払額は `NOT NULL` で、支払いがない場合の合計は0とします。注文2は `0 / 0`、明細だけがある注文3は `1 / 0`、支払いだけがある注文4は `0 / 700` になります。

この実験では2つの子テーブルを独立して集計し、注文単位で結果を返します。支払いと個々の明細の対応が必要な集計では、その関係と集計単位を別途定義する必要があります。検証したのは上記のSQLite環境での集計結果です。実行計画や性能、他のDB、本番データは検証範囲に含めていません。
