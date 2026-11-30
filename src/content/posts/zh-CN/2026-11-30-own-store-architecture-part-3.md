---
{
  "title": "自营网店架构（三）：衡量瓶颈，按流量逐步扩容",
  "description": "从商品目录的游标查询入手，逐步切换读路径，并保留唯一写入方。",
  "language": "zh-CN",
  "translationKey": "2026-11-30-own-store-architecture-part-3",
  "routeSlug": "2026-11-30-own-store-architecture-part-3",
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
    "https://www.postgresql.org/docs/17/indexes-ordering.html",
    "https://www.postgresql.org/docs/17/sql-explain.html",
    "https://www.postgresql.org/docs/17/warm-standby.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了 PostgreSQL 排序索引、EXPLAIN 和复制文档，并运行了本地商品目录查询。"
}
---

流量增长时，先找出**变慢的操作及其等待的资源**。若商品目录和订单查询积压，先减轻读负载。最后一件 `TOTE-NVY` 的库存竞争仍由主 PostgreSQL 处理。订单 9001 仍是 1 件 SKU 101，共 18,000 KRW。

## 按瓶颈选择改动

在同一时间窗口按业务操作统计样本量、用户错误率和成功请求的 p95 延迟，与数据库锁等待、连接池等待与饱和程度、最老排队任务的等待时间一起分析。下表是诊断示例。

| 操作与信号 | 可选改动 | 剩余约束 |
|---|---|---|
| 商品目录 p95 和读 I/O 上升 | 检查查询字段、索引和游标，为图片和公开响应使用 CDN 和缓存。 | 价格和可售状态可能滞后，下单要从源库重新确认。 |
| 下单错误、SKU 锁和连接等待增加 | 缩短事务，检查连接池预算与并发接入上限。 | 单一写入方串行处理同一 SKU 的最后一件。 |
| 对账和通知积压 | 拆分 outbox 工作进程，调整并发和重试上限。 | 服务商限流和去重约定仍然有效，扩大队列可能只会增加等待。 |

## 先优化商品目录查询

![首次请求商品目录 → 按时间和 ID 倒序读取 → 记录末行时间和 ID → 取小于游标的记录](/assets/img/architecture/2026-11-30-own-store-architecture-part-3-zh-CN.svg)

在 PostgreSQL 17 中使用第一篇的两条 SKU 种子数据。公开列表筛选 `listed` 行，并按 `published_at DESC, id DESC` 排序。第一次请求不带游标，后续请求以当前页末行的两个值为输入。示例每页 1 行。

```sql
CREATE INDEX sku_list_cursor ON sku (published_at DESC, id DESC)
WHERE listed;

SELECT id, code, price_minor, published_at
FROM sku WHERE listed
ORDER BY published_at DESC, id DESC LIMIT 1;

PREPARE list_after(timestamptz, bigint) AS
SELECT id, code, price_minor, published_at
FROM sku
WHERE listed AND (published_at, id) < ($1, $2)
ORDER BY published_at DESC, id DESC LIMIT 1;

EXECUTE list_after('2026-11-01 00:00:00+00', 102);
EXPLAIN (COSTS OFF) EXECUTE list_after('2026-11-01 00:00:00+00', 102);
```

首页返回 SKU 102 `TOTE-NAT`，下一页返回同一时刻的 SKU 101 `TOTE-NVY`。末尾游标之后返回空结果。时间相同时以 ID 决定顺序，避免跨页跳行。游标须与相同的排序和筛选条件绑定。若要求发布时刻或列表变化时仍保持固定视图，需要约定独立的快照机制。

本地 17.12 验证了索引 DDL、首页、下一页、空页和 `EXPLAIN`。两行数据无法证明生产性能。先观察估算计划。`EXPLAIN (ANALYZE, BUFFERS)` 会实际执行语句，要在有代表数据的隔离环境中为只读查询设定超时再比较。也要评估建索引和额外写入的代价。

## 先切换读路径

通过 CDN 分发图片和公开列表，下单从主库核对价格和库存。优化后读负载仍高时，可从明确容许延迟的查询开始使用只读副本。下单后立即查询主库，避免复制延迟让新订单暂时看不见。搜索需求或读负载有证据时再引入搜索或读模型。需要独立部署或资源隔离时，可先拆出读模块。

| 切换阶段 | 完成条件 |
|---|---|
| 扩展 → 回填 | 保留原有路径，先增加新读结构和变更捕获。按有序主键范围保存进度，使用版本条件控制 upsert，支持重跑。保留版本和删除标记，防止旧扫描覆盖较新的变更或删除。批次写入后再更新检查点，在两步之间模拟崩溃并重放同一批次，验证结果一致。 |
| 核对 → 小流量切换 | 追到同一变更水位后，核对键、金额、数量和删除记录。从少量流量开始，与同业务的基线比较错误率、p95、锁和连接池等待、排队时间和副本延迟。 |
| 中止或扩大 → 缩减 | 数据不一致、重复和超卖立即中止。延迟或错误超预算时把读流量切回主库并核实容量。持续达标且完成恢复演练后扩大流量，确认消费者和依赖消失后再移除旧字段和路径。 |

切换读路径时，订单和库存仍由一个来源写入。如需转移写入权，让重试、webhook 和工作进程都遵循当前归属，屏蔽旧路径写入并排空执行中的工作。新的写入方提交记录或启动外部操作后，仅改回路由可能丢失记录或造成重复。限制接入并核对新提交和外部影响。只有验证了逆向迁移和兼容性才交回写入权，其余情况在新的权威数据源上恢复。

## 相关文章

- [旧系统改造中的写入归属交接](../2026-11-30-legacy-order-modernization-part-5/)

## 官方文档

- [Indexes Ordering](https://www.postgresql.org/docs/17/indexes-ordering.html)
- [Sql Explain](https://www.postgresql.org/docs/17/sql-explain.html)
- [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html)

上一篇 — [自营网店架构（二）：首次上线的库存预留与支付](../2026-11-30-own-store-architecture-part-2/)
