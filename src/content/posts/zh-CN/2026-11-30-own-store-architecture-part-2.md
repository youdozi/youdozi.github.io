---
{
  "title": "自营网店架构（二）：首次上线的库存预留与支付",
  "description": "在模块化单体中分别管理库存预留、外部支付尝试、发货和退款。",
  "language": "zh-CN",
  "translationKey": "2026-11-30-own-store-architecture-part-2",
  "routeSlug": "2026-11-30-own-store-architecture-part-2",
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
    "https://www.postgresql.org/docs/17/explicit-locking.html",
    "https://docs.stripe.com/api/idempotent_requests",
    "https://docs.stripe.com/webhooks"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了 PostgreSQL 行锁和 Stripe 的幂等及 webhook 约定，在本地执行了库存竞争、重试和多 SKU 回滚。"
}
---

首次上线采用模块化单体，将商品、订单、库存、支付和履约放在一个应用中，由 PostgreSQL 保存权威数据。后台工作进程调用支付服务商、处理预留到期、对账并发送通知。虚构订单 9001 含 1 件 `TOTE-NVY`，金额为 18,000 KRW。库存以数据库为准，支付结果向支付服务商确认。

## 先扩展数据库结构

| 新增数据 | 约束与职责 |
|---|---|
| 库存预留 | `inventory.reserved` 介于 0 和 `on_hand` 之间。这里的销售库存余额排除已收款并承诺给订单的数量，即使尚未发货。`stock_hold` 按订单和 SKU 唯一，记录数量与到期时间。 |
| 下单请求和支付尝试 | `checkout_request` 以客户与请求键的组合为唯一键，保存请求哈希和订单 ID。`payment_attempt` 包含订单外键、唯一操作键、金额、货币，服务商账户与支付 ID 的组合唯一。 |
| Webhook、发货与退款 | `webhook_inbox` 按服务商账户和事件 ID 去重。`shipment` 有订单外键和独立状态。`refund` 含支付外键、正数金额、唯一退款操作键和唯一的服务商账户与退款 ID 组合。 |
| Outbox 与审计 | 此处 `outbox` 按订单和事件类型唯一。运营审计记录操作人、对象、时间和原因。 |

订单分别记录待处理、已预留、已确认和已取消。支付尝试记录已请求、结果未知、成功和失败。发货记录备货和已发货，退款记录已受理、处理中、结果未知、完成和失败。生产中先确定价格和明细，再将订单和请求键一并提交。同一客户和请求键的哈希相同则返回原订单，哈希不同则报冲突。已提交预留的订单行保持不变。

## 在短事务内预留库存

![订单 9001 · pending → 锁订单 → 按 SKU ID 预留 → 预留 + outbox / 出错时回滚](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-zh-CN.svg)

在已执行第一篇 SQL 的 PostgreSQL 17 测试库中运行下方预留 DDL 和调用。输入订单 ID `9001`。先锁订单，再按不可变的数字 ID 升序逐个锁定 SKU。到期、消耗和取消也遵循同一顺序。图中是 `pending` 订单的首次预留路径。

```sql
ALTER TABLE inventory ADD COLUMN reserved integer NOT NULL DEFAULT 0
  CHECK (reserved BETWEEN 0 AND on_hand);

CREATE TABLE stock_hold (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  sku_id bigint NOT NULL REFERENCES inventory(sku_id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'consumed', 'released')),
  PRIMARY KEY (order_id, sku_id)
);
CREATE TABLE outbox (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  event_type text NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (order_id, event_type)
);

CREATE FUNCTION reserve_order(p_order_id bigint) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  current_status text;
  item record;
  deadline timestamptz := statement_timestamp() + interval '15 minutes';
BEGIN
  SELECT status INTO current_status FROM shop_order
    WHERE id = p_order_id FOR UPDATE;
  IF current_status = 'reserved' THEN
    RETURN current_status;
  END IF;
  IF current_status IS DISTINCT FROM 'pending' OR NOT EXISTS (
    SELECT 1 FROM order_item WHERE order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'order_not_reservable';
  END IF;

  FOR item IN
    SELECT sku_id, quantity FROM order_item
      WHERE order_id = p_order_id ORDER BY sku_id
  LOOP
    UPDATE inventory SET reserved = reserved + item.quantity
      WHERE sku_id = item.sku_id AND on_hand - reserved >= item.quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'insufficient_stock for SKU %', item.sku_id;
    END IF;
    INSERT INTO stock_hold VALUES
      (p_order_id, item.sku_id, item.quantity, deadline, 'active');
  END LOOP;

  UPDATE shop_order SET status = 'reserved' WHERE id = p_order_id;
  INSERT INTO outbox (order_id, event_type) VALUES (p_order_id, 'stock_reserved');
  RETURN 'reserved';
END $$;

BEGIN;
SELECT reserve_order(9001);
COMMIT;
```

预期返回 `reserved`，SKU 101 的预留量为 1。预留和 outbox 事件一起提交。重复调用已预留的订单会返回当前状态。订单不存在或无法预留会引发 `order_not_reservable`。库存不足会引发 `insufficient_stock`，包括此前 SKU 在内的改动都会回滚。示例预留期为 15 分钟。生产应限制锁等待和语句时长，由工作进程再次检查到期时间。本地 17.12 验证了正常执行、重复执行、两个会话争抢最后一件库存，以及第二个 SKU 缺货时的整体回滚。

## 接上支付和发货

提交后工作进程读取 outbox，锁住订单以核对预留有效期和支付状态。已成功的支付直接跳过。仍在处理或结果未知时续接原操作或对账。判断和新尝试的持久化都在持有订单锁的同一事务内进行。扣款金额取自订单快照。它在短事务中保存支付尝试和固定的服务商幂等键，在**数据库事务之外**调用服务商，再用独立事务保存结果。发送后崩溃可用同一操作 ID 恢复。消费者核对状态和键，避免重复事件产生重复业务影响。超时归为结果未知，查询原始操作并对账。服务商的幂等键过期后，直接重试可能造成再次扣款。

接收 webhook 时核验原始请求体、签名及允许的账户和环境，持久化事件 ID 后再应答。处理时匹配订单、支付 ID、金额及货币，重复或乱序到达时检查已有状态或查询服务商。浏览器成功页仅用于展示。Stripe 文档提供了服务商幂等键与签名约定的示例。

支付确认和预留到期都锁住同一订单。预留有效时，确认收款后 `reserved` 和 `on_hand` 同时减去该数量，消耗预留，与订单确认一并提交，随后允许发货。到期只释放预留。若释放后才收到支付确认，阻止发货并对账。用固定操作 ID 撤销尚未扣款的授权，或退还已收款。部分退款先锁定支付行，检查**已完成、处理中和结果未知的退款总额加上新增退款 ≤ 已收款金额**，再保存新操作。若响应丢失，先查原退款再创建下一笔。

## 上线顺序

先部署新增表和约束，再在测试环境接入工作进程和验签接收端。把价格与库存修改、发货和退款审批交给不同运营角色，服务端检查订单访问范围。保留订单和退款审计记录，在隔离环境演练备份恢复并记录恢复点和耗时。开放少量真实订单前演练最后一件库存竞争、重复和乱序通知、晚到的支付确认和并发退款。这里实际执行的是预留 SQL，支付、webhook、发货和恢复属于设计与上线前验证范围。

## 相关文章

- [只剩最后一件库存](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [管理端页面设计](../2026-11-23-commerce-admin-screen/)

## 官方文档

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

上一篇 — [自营网店架构（一）：用一个应用和 PostgreSQL 搭建原型](../2026-11-30-own-store-architecture-part-1/)

下一篇 — [自营网店架构（三）：衡量瓶颈，按流量逐步扩容](../2026-11-30-own-store-architecture-part-3/)
