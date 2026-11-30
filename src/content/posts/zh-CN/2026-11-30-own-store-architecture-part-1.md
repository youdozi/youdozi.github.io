---
{
  "title": "自营网店架构（一）：用一个应用和 PostgreSQL 搭建原型",
  "description": "划分商品与销售 SKU，重新核对购物车价格，并保存订单快照。",
  "language": "zh-CN",
  "translationKey": "2026-11-30-own-store-architecture-part-1",
  "routeSlug": "2026-11-30-own-store-architecture-part-1",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/ddl-constraints.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了 PostgreSQL 17 约束文档，在隔离数据库里验证了种子数据、订单快照和错误路径。"
}
---

原型首先要验证**买家能下单、查看订单，运营人员也能找到并处理同一笔订单**。虚构店铺由单个卖家经营，销售实物，只有一个仓库和一种货币。一个应用同时提供买家端和管理端，数据写入一个托管 PostgreSQL 实例。使用与生产隔离的测试库，并在应用内模拟支付成功、拒绝和超时。

## 数据模型与实现顺序

10 号商品 **Canvas Tote** 有两个销售规格：SKU 101 `TOTE-NVY` 和 SKU 102 `TOTE-NAT`。每个规格库存各 1 件，单价 18,000 KRW。购物车 301 有 1 件 SKU 101。金额以 KRW 的最小单位韩元存为整数。每个 SKU 可购买 1–99 件，单价范围为 0–100000000 韩元。总价为各行快照单价乘以数量之和，示例省略运费、税费和折扣。

| 顺序 | 实现与检查 |
|---|---|
| 商品目录 → 购物车 | 运营人员录入商品及各 SKU 的价格和库存，买家选择规格和数量。拒绝不存在的 SKU 和超出范围的数量。 |
| 确认报价 → 下单 | 服务端重新读取上架状态、价格和库存，再将 SKU 编码、单价和数量复制到订单。价格发生变化时展示新报价，请买家重新确认。 |
| 模拟支付 → 查询 | 演练支付成功、拒绝和超时。买家可以看到结果，运营人员能找到订单 9001 并核实成交金额。 |

在空的 PostgreSQL 17 测试库中依次运行两个 SQL 代码块。主键标识记录，外键确保商品、SKU、购物车和订单确实存在。复合主键防止同一个 SKU 出现重复明细。每个购物车可生成一笔订单，生成后由应用关闭购物车。

```sql
CREATE TABLE product (
  id bigint PRIMARY KEY,
  title text NOT NULL
);
CREATE TABLE sku (
  id bigint PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES product(id),
  code text NOT NULL UNIQUE,
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  listed boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL
);
CREATE TABLE inventory (
  sku_id bigint PRIMARY KEY REFERENCES sku(id),
  on_hand integer NOT NULL CHECK (on_hand >= 0)
);
CREATE TABLE cart (
  id bigint PRIMARY KEY
);
CREATE TABLE cart_item (
  cart_id bigint REFERENCES cart(id),
  sku_id bigint REFERENCES sku(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku_id)
);
CREATE TABLE shop_order (
  id bigint PRIMARY KEY,
  cart_id bigint NOT NULL UNIQUE REFERENCES cart(id),
  currency text NOT NULL CHECK (currency = 'KRW'),
  status text NOT NULL CHECK (status IN ('pending', 'reserved', 'confirmed', 'cancelled'))
);
CREATE TABLE order_item (
  order_id bigint REFERENCES shop_order(id),
  sku_id bigint REFERENCES sku(id),
  sku_code text NOT NULL,
  unit_minor bigint NOT NULL CHECK (unit_minor BETWEEN 0 AND 100000000),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (order_id, sku_id)
);

INSERT INTO product VALUES (10, 'Canvas Tote');
INSERT INTO sku VALUES
  (101, 10, 'TOTE-NVY', 18000, true, '2026-11-01 00:00:00+00'),
  (102, 10, 'TOTE-NAT', 18000, true, '2026-11-01 00:00:00+00');
INSERT INTO inventory VALUES (101, 1), (102, 1);
INSERT INTO cart VALUES (301);
INSERT INTO cart_item VALUES (301, 101, 1);
```

### 把购物车保存为订单

![购物车 301 · SKU 101 × 1 → 核对上架状态、价格和库存 → 保存订单 9001 / 刷新报价](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-zh-CN.svg)

图中购物车 301 的订单只有一个 SKU。`301`、`101`、`9001` 和 `18000` 是 SQL 的示例输入。实际应用在服务端验证购物车所有者并生成订单 ID。买家确认的价格只用于比较，订单保存锁定的 SKU 行中的价格。这里的 `pending` 表示待支付，库存仍未预留或扣减。

```sql
BEGIN;
DO $$
DECLARE
  line record;
  expected_price constant bigint := 18000;
BEGIN
  SELECT s.id, s.code, s.price_minor, c.quantity, i.on_hand
    INTO line
    FROM cart_item c
    JOIN sku s ON s.id = c.sku_id
    JOIN inventory i ON i.sku_id = s.id
   WHERE c.cart_id = 301 AND s.id = 101 AND s.listed
     FOR UPDATE OF c, s, i;

  IF NOT FOUND OR line.price_minor <> expected_price
               OR line.on_hand < line.quantity THEN
    RAISE EXCEPTION 'refresh_quote';
  END IF;

  INSERT INTO shop_order VALUES (9001, 301, 'KRW', 'pending');
  INSERT INTO order_item VALUES
    (9001, line.id, line.code, line.price_minor, line.quantity);
END $$;
COMMIT;

SELECT o.id, o.currency, sum(i.unit_minor * i.quantity) AS total_minor
FROM shop_order o JOIN order_item i ON i.order_id = o.id
WHERE o.id = 9001
GROUP BY o.id, o.currency;
```

预期结果为 `9001 | KRW | 18000`。SKU 下架、价格变化或库存不足会引发 `refresh_quote`，订单和明细随事务回滚。唯一约束禁止重复用同一购物车下单。本地 PostgreSQL 17.12 验证了正常输出、改价、缺货、重复购物车、外键、唯一性、范围和货币约束，以及改价后订单快照保持不变。

## 进入首次生产的条件

买家和运营人员应能区分支付成功、拒绝和处理中，并找到同一笔订单。测试订单、客户、支付密钥和 webhook 地址保留在独立环境中，生产导入排除这些数据。收取真实款项前，验证库存竞争、重试、支付对账、运营权限和备份恢复。下一篇从测试库中的订单 9001 开始预留库存。

## 相关文章

- [电商数据库设计](../2026-11-22-commerce-database-design/)
- [买家端页面设计](../2026-11-23-commerce-storefront-design/)

## 官方文档

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

下一篇 — [自营网店架构（二）：首次上线的库存预留与支付](../2026-11-30-own-store-architecture-part-2/)
