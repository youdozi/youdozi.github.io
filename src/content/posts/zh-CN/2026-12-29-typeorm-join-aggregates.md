---
{
  "title": "为什么 TypeORM 查询连接两个一对多关系后，COUNT 和 SUM 会偏大？",
  "description": "复现订单明细与付款经 LEFT JOIN 后的聚合偏差，并在 SQLite 中验证 COUNT(DISTINCT) 和先聚合再连接的写法。",
  "language": "zh-CN",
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
  "reviewScope": "查阅了 TypeORM 和 SQLite 官方文档，并在 TypeORM 1.1.4 和 SQLite 3.54.1 中运行 QueryBuilder 示例和生成的 SQL，核对连接结果与按订单汇总的结果。",
  "reviewSources": [
    "https://github.com/typeorm/typeorm/releases/tag/1.1.4",
    "https://registry.npmjs.org/-/package/typeorm/dist-tags",
    "https://typeorm.io/docs/drivers/sqlite/",
    "https://typeorm.io/docs/query-builder/select-query-builder/",
    "https://www.sqlite.org/lang_aggfunc.html"
  ]
}
---

一笔订单有 2 条明细和 3 笔付款。在同一条查询中对这两个一对多关系使用 `LEFT JOIN`，会得到 6 行。对这 6 行做聚合，明细数会变成 6，付款总额会变成 5000。把两张子表分别按订单聚合，再连接汇总结果，明细数就是 2，付款总额就是 2500。数值偏大是因为 SQL 对连接结果中的每一行都做了聚合。

## 运行环境和输入数据

2026-12-29 查阅 npm 时，`latest` 标签指向 TypeORM 1.1.4。示例在 macOS arm64、Node.js 24.13.0、TypeORM 1.1.4 和 sql.js 1.17.0 下运行。`SELECT sqlite_version()` 返回 3.54.1。使用 SQLite 的 `sqljs` 驱动，可以直接在内存中运行，无需单独的数据库服务器或磁盘上的数据库文件。`synchronize: true` 会在示例新建的内存数据库中创建表。 [TypeORM 1.1.4 发布记录](https://github.com/typeorm/typeorm/releases/tag/1.1.4) · [npm 分发标签](https://registry.npmjs.org/-/package/typeorm/dist-tags) · [TypeORM SQLite 驱动](https://typeorm.io/docs/drivers/sqlite/)

两张子表都通过 `order_id` 引用订单。单条明细与单笔付款之间没有用于配对的键。付款金额以整数单位存储，付款 21 和 22 是金额相同的两条记录。

| 订单 ID | 明细 ID | 付款 ID（金额） |
| --- | --- | --- |
| 1 | 11, 12 | 21 (1000), 22 (1000), 23 (500) |
| 2 | — | — |
| 3 | 31 | — |
| 4 | — | 41 (700) |

![订单 1 的 2 条明细和 3 笔付款先连接会得到 6 行，聚合结果为 6 和 5000。先按订单聚合再连接，得到 1 行，结果为 2 和 2500。](/assets/img/architecture/2026-12-29-typeorm-join-aggregates-zh-CN.svg)

图中展示了订单 1 的处理过程，它在两张子表中都有记录。只有一张子表有记录，或者两张都没有记录的情况，可以在下方的运行结果中看到。

## 运行 QueryBuilder 示例

在空目录中安装依赖，把 JavaScript 代码保存为 `demo.mjs`，然后运行 `node demo.mjs`。`getRawMany()` 返回以 SELECT 别名为键的数据行。示例还通过 `getQueryAndParameters()` 输出聚合查询生成的 SQL 和绑定值。 [Select QueryBuilder 官方文档](https://typeorm.io/docs/query-builder/select-query-builder/)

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

## 连接两张子表后再聚合

下面是订单 1 聚合前的连接结果。每个明细 ID 分别与 3 笔付款组合，每个付款 ID 也分别与 2 条明细组合。如果两个子集分别有 N 行和 M 行，且两边都非空，一笔订单就会产生 N×M 行。

```jsonl
{"line_id":11,"payment_id":21,"amount":1000}
{"line_id":11,"payment_id":22,"amount":1000}
{"line_id":11,"payment_id":23,"amount":500}
{"line_id":12,"payment_id":21,"amount":1000}
{"line_id":12,"payment_id":22,"amount":1000}
{"line_id":12,"payment_id":23,"amount":500}
```

下面是第一条聚合查询生成的 SQL，已添加换行以便阅读。绑定值为 `[]`，紧随其后的是 `getRawMany()` 的实际输出。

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

`COUNT(DISTINCT l.id)` 对每个明细主键只计数一次，因此返回 2。`SUM(DISTINCT p.amount)` 按金额去重，与付款 ID 无关。订单 1 的付款 21 和 22 因此只贡献一次 1000，得到 `1000 + 500 = 1500`。实际付款总额是 `1000 + 1000 + 500 = 2500`。 [SQLite 聚合函数](https://www.sqlite.org/lang_aggfunc.html)

没有匹配的子行时，`LEFT JOIN` 仍会保留订单，并用 `NULL` 填充子表列。因此，订单 2 和 4 的 `COUNT(l.id)` 返回 0。订单 2 和 3 没有可加的付款金额，`SUM(p.amount)` 返回 `NULL`。

## 连接按订单汇总的结果

明细子查询按 `order_id` 计算 `COUNT(*)`。此时它只统计真实的明细行，子表列为 `NULL` 的情况要到后续 `LEFT JOIN` 时才会出现。付款子查询按 `order_id` 计算 `SUM(amount)`。每个子查询对每笔订单最多返回 1 行，因此连接两个结果后，外层查询仍为每笔订单保留 1 行。

下面是第二条聚合查询生成的 SQL，同样添加了换行。绑定值为 `[]`，紧随其后的是 `getRawMany()` 的实际输出。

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

子集为空时，不会为该订单生成分组。外层 `LEFT JOIN` 把缺失的聚合值填为 `NULL`，此时 `COALESCE(..., 0)` 返回 0。示例中的付款金额为 `NOT NULL`，无付款时总额记为 0。订单 2 的结果是 `0 / 0`，只有明细的订单 3 为 `1 / 0`，只有付款的订单 4 为 `0 / 700`。

这个实验适用于两个子集独立聚合、按订单返回结果的情况。如果聚合依赖付款与某条明细之间的对应关系，需要另行定义这种关系和聚合粒度。本次验证仅涵盖上述 SQLite 环境下的结果，执行计划、性能、其他数据库和生产数据均不在验证范围内。
