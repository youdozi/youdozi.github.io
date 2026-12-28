---
{
  "title": "Why two one-to-many joins inflate COUNT and SUM in TypeORM",
  "description": "Reproduce inflated aggregates when joining order lines and payments, then verify COUNT(DISTINCT) and pre-aggregation in SQLite.",
  "language": "en",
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
  "reviewScope": "Checked the official TypeORM and SQLite documentation and compared the joined rows and per-order aggregates by running the QueryBuilder example and generated SQL in TypeORM 1.1.4 and SQLite 3.54.1.",
  "reviewSources": [
    "https://github.com/typeorm/typeorm/releases/tag/1.1.4",
    "https://registry.npmjs.org/-/package/typeorm/dist-tags",
    "https://typeorm.io/docs/drivers/sqlite/",
    "https://typeorm.io/docs/query-builder/select-query-builder/",
    "https://www.sqlite.org/lang_aggfunc.html"
  ]
}
---

An order with 2 lines and 3 payments becomes 6 rows when you use `LEFT JOIN` on both one-to-many relationships in the same query. Aggregating those rows gives a line count of 6 and a payment total of 5000. Aggregate each child table by order before joining, and the count is 2 and the total is 2500. The inflated numbers follow from SQL aggregating every row in the joined result.

## Environment and input

On 2026-12-29, the npm `latest` tag pointed to TypeORM 1.1.4. The example ran on macOS arm64 with Node.js 24.13.0, TypeORM 1.1.4, and sql.js 1.17.0. `SELECT sqlite_version()` returned 3.54.1. SQLite with the `sqljs` driver runs in memory without a separate database server or a database file on disk. `synchronize: true` creates the tables in this example's fresh in-memory database. [TypeORM release 1.1.4](https://github.com/typeorm/typeorm/releases/tag/1.1.4) · [npm distribution tags](https://registry.npmjs.org/-/package/typeorm/dist-tags) · [TypeORM SQLite driver](https://typeorm.io/docs/drivers/sqlite/)

Each child table references the order by `order_id`. There is no key pairing individual lines with payments. Amounts use integer units, and payments 21 and 22 are distinct rows with the same amount.

| Order ID | Line IDs | Payment IDs (amounts) |
| --- | --- | --- |
| 1 | 11, 12 | 21 (1000), 22 (1000), 23 (500) |
| 2 | — | — |
| 3 | 31 | — |
| 4 | — | 41 (700) |

![Joining order 1's 2 lines and 3 payments first produces 6 rows and aggregates of 6 and 5000. Grouping by order before the join leaves 1 row with 2 and 2500.](/assets/img/architecture/2026-12-29-typeorm-join-aggregates-en.svg)

The diagram follows order 1, which has rows in both child tables. The output below covers orders with one or both child sets empty.

## Run the QueryBuilder example

Install the dependencies in an empty directory, save the JavaScript block as `demo.mjs`, and run `node demo.mjs`. `getRawMany()` returns rows keyed by the SELECT aliases. The script uses `getQueryAndParameters()` to print the generated SQL and bound values for the aggregate queries. [Official Select QueryBuilder documentation](https://typeorm.io/docs/query-builder/select-query-builder/)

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

## Aggregate after joining the two child tables

The following rows are the join result for order 1 before aggregation. Each line ID appears with all 3 payments, and each payment ID appears with both lines. If the two child sets have N and M rows and both are nonempty, one order produces N×M joined rows.

```jsonl
{"line_id":11,"payment_id":21,"amount":1000}
{"line_id":11,"payment_id":22,"amount":1000}
{"line_id":11,"payment_id":23,"amount":500}
{"line_id":12,"payment_id":21,"amount":1000}
{"line_id":12,"payment_id":22,"amount":1000}
{"line_id":12,"payment_id":23,"amount":500}
```

Here is the SQL generated for the first aggregate query, with line breaks added for readability. Its bound values are `[]`. The rows that follow are the actual `getRawMany()` output.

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

`COUNT(DISTINCT l.id)` counts each line's primary key once, giving 2. `SUM(DISTINCT p.amount)` counts each amount once regardless of payment ID. Payments 21 and 22 therefore contribute 1000 only once, and the sum is `1000 + 500 = 1500`. The payment total is `1000 + 1000 + 500 = 2500`. [SQLite aggregate functions](https://www.sqlite.org/lang_aggfunc.html)

A `LEFT JOIN` keeps orders without matching child rows and fills the child columns with `NULL`. For orders 2 and 4, `COUNT(l.id)` therefore returns 0. For orders 2 and 3, `SUM(p.amount)` returns `NULL` because it has no values to add.

## Join the per-order aggregates

The line subquery computes `COUNT(*)` for each `order_id`. At that point it sees only actual line rows, before any `LEFT JOIN` can introduce a row with `NULL` in the child columns. The payment subquery computes `SUM(amount)` for each `order_id`. Each subquery returns at most 1 row per order, so joining the two results preserves 1 row per order in the outer query.

Here is the SQL generated for the second aggregate query, again with line breaks added. Its bound values are `[]`. The rows that follow are the actual `getRawMany()` output.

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

An empty child set produces no group for that order. When the outer `LEFT JOIN` fills its aggregate with `NULL`, `COALESCE(..., 0)` returns 0. Payment amounts are `NOT NULL` in this example, and the report uses 0 when there are no payments. The results are `0 / 0` for order 2, `1 / 0` for order 3 with lines only, and `0 / 700` for order 4 with payments only.

This experiment covers independent child aggregates reported per order. If an aggregate depends on matching a payment to a specific line, define that relationship and the unit of aggregation separately. The experiment verifies the results in the SQLite environment above. Execution plans, performance, other databases, and production data were outside the scope of verification.
