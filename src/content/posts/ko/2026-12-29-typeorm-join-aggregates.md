---
{
  "title": "TypeORM에서 일대다 관계 두 개를 조인하면 COUNT와 SUM이 왜 부풀까?",
  "description": "주문 항목과 결제를 LEFT JOIN해 집계 오류를 재현하고, COUNT(DISTINCT)와 조인 전 집계를 SQLite에서 검증합니다.",
  "language": "ko",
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
  "reviewScope": "TypeORM 및 SQLite 공식 문서를 확인하고, TypeORM 1.1.4와 SQLite 3.54.1에서 QueryBuilder 예제와 생성 SQL을 실행해 조인 행과 주문별 집계값을 대조했습니다.",
  "reviewSources": [
    "https://github.com/typeorm/typeorm/releases/tag/1.1.4",
    "https://registry.npmjs.org/-/package/typeorm/dist-tags",
    "https://typeorm.io/docs/drivers/sqlite/",
    "https://typeorm.io/docs/query-builder/select-query-builder/",
    "https://www.sqlite.org/lang_aggfunc.html"
  ]
}
---

주문에 항목 2개와 결제 3건이 있을 때 두 일대다 관계를 한 쿼리에서 `LEFT JOIN`하면 주문 1건이 6행으로 늘어납니다. 이 6행을 집계하면 항목 수는 2가 아닌 6, 결제 합계는 2500이 아닌 5000이 됩니다. 각 하위 테이블을 주문별로 먼저 집계해 붙이면 항목 수 2와 결제 합계 2500을 얻습니다. 결과가 부풀어나는 이유는 SQL이 조인 결과의 각 행을 집계하기 때문입니다.

## 재현 환경과 입력

2026-12-29에 확인한 npm의 `latest`는 TypeORM 1.1.4입니다. 예제는 macOS arm64, Node.js 24.13.0, TypeORM 1.1.4, sql.js 1.17.0에서 실행했습니다. `SELECT sqlite_version()`의 결과는 3.54.1입니다. 별도 DB 서버나 디스크의 DB 파일 없이 메모리에서 실행할 수 있어 SQLite와 `sqljs` 드라이버를 골랐습니다. `synchronize: true`는 이 예제의 새 메모리 DB에 테이블을 만듭니다. [TypeORM 릴리스 1.1.4](https://github.com/typeorm/typeorm/releases/tag/1.1.4) · [npm 배포 태그](https://registry.npmjs.org/-/package/typeorm/dist-tags) · [TypeORM SQLite 드라이버](https://typeorm.io/docs/drivers/sqlite/)

두 하위 테이블은 각각 `order_id`로 주문을 참조합니다. 항목과 결제를 서로 짝짓는 키는 없습니다. 결제 금액은 정수 단위로 저장하며, 결제 21과 22는 금액이 같은 서로 다른 행입니다.

| 주문 ID | 항목 ID | 결제 ID (금액) |
| --- | --- | --- |
| 1 | 11, 12 | 21 (1000), 22 (1000), 23 (500) |
| 2 | — | — |
| 3 | 31 | — |
| 4 | — | 41 (700) |

![주문 1의 항목 2행과 결제 3행을 먼저 조인하면 6행에서 6과 5000을 집계한다. 먼저 주문별로 집계해 조인하면 1행에 2와 2500이 남는다.](/assets/img/architecture/2026-12-29-typeorm-join-aggregates-ko.svg)

그림은 두 하위 집합이 모두 있는 주문 1의 처리 순서를 보여 줍니다. 양쪽이 비어 있거나 한쪽만 비어 있는 경우는 아래 실행 결과에서 확인할 수 있습니다.

## QueryBuilder로 실행하기

빈 디렉터리에서 의존성을 설치하고 JavaScript 블록을 `demo.mjs`로 저장한 뒤 `node demo.mjs`를 실행합니다. `getRawMany()`는 SELECT의 별칭을 키로 하는 행을 반환합니다. `getQueryAndParameters()`로 집계 쿼리의 실제 SQL과 바인딩 값도 출력합니다. [공식 Select QueryBuilder 문서](https://typeorm.io/docs/query-builder/select-query-builder/)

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

## 두 하위 테이블을 조인한 뒤 집계

주문 1의 조인 결과를 집계 전에 출력했습니다. 항목 ID 하나가 결제 3건과 각각 조합되고, 결제 ID 하나도 항목 2개와 각각 조합됩니다. 두 하위 집합에 각각 N행과 M행이 있고 둘 다 비어 있지 않으면 주문 하나가 N×M행을 만듭니다.

```jsonl
{"line_id":11,"payment_id":21,"amount":1000}
{"line_id":11,"payment_id":22,"amount":1000}
{"line_id":11,"payment_id":23,"amount":500}
{"line_id":12,"payment_id":21,"amount":1000}
{"line_id":12,"payment_id":22,"amount":1000}
{"line_id":12,"payment_id":23,"amount":500}
```

첫 집계의 생성 SQL입니다. 가독성을 위해 줄을 나눴으며 바인딩 값은 `[]`입니다. 이어지는 행은 실제 `getRawMany()` 출력입니다.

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

`COUNT(DISTINCT l.id)`는 같은 항목의 기본 키를 한 번만 세므로 2를 반환합니다. `SUM(DISTINCT p.amount)`는 결제 ID와 상관없이 같은 금액을 한 번만 더합니다. 그래서 주문 1의 결제 21과 22에서 1000이 한 번만 더해져 `1000 + 500 = 1500`이 됩니다. 원래 결제 합계는 `1000 + 1000 + 500 = 2500`입니다. [SQLite 집계 함수](https://www.sqlite.org/lang_aggfunc.html)

`LEFT JOIN`은 매칭되는 하위 행이 없어도 주문을 남기고 그 하위 쪽 열을 `NULL`로 채웁니다. 그래서 주문 2와 4의 `COUNT(l.id)`는 0이고, 주문 2와 3의 `SUM(p.amount)`는 합할 값이 없어 `NULL`입니다.

## 주문별 집계 결과를 조인

항목 서브쿼리에서는 `order_id`별로 `COUNT(*)`를 구합니다. 이 시점에는 실제 항목 행만 있으므로 앞의 `LEFT JOIN`에서 생긴 `NULL` 행을 세는 일이 없습니다. 결제 서브쿼리에서는 `order_id`별로 `SUM(amount)`을 구합니다. 각각 주문당 최대 1행이므로 두 결과를 붙여도 바깥 쿼리는 주문당 1행을 유지합니다.

두 번째 집계의 생성 SQL입니다. 여기서도 줄을 나눴으며 바인딩 값은 `[]`입니다. 이어지는 행은 실제 `getRawMany()` 출력입니다.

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

비어 있는 하위 집합에서는 해당 주문의 그룹 자체가 생기지 않습니다. 바깥 `LEFT JOIN`이 그 집계값을 `NULL`로 채우면 `COALESCE(..., 0)`으로 0을 반환합니다. 이 예제에서는 결제 금액이 `NOT NULL`이고, 결제가 없으면 합계를 0으로 표시하기로 했습니다. 주문 2는 `0 / 0`, 항목만 있는 주문 3은 `1 / 0`, 결제만 있는 주문 4는 `0 / 700`을 반환합니다.

이 실험은 두 하위 집합을 서로 독립적으로 집계하고 주문별 결과를 내는 경우를 다룹니다. 결제와 항목을 직접 대응시켜야 하는 집계는 관계와 집계 단위를 별도로 정의해야 합니다. 확인 범위는 위 SQLite 환경에서의 결과 정확성입니다. 실행 계획과 성능은 측정하지 않았으며 다른 DB나 운영 데이터는 검증 범위에 포함되지 않습니다.
