---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "PostgreSQL 任务队列积累了大量已完成任务，部分索引能帮多大忙？",
  "description": "只为待处理任务建立索引，比较建索引前后查找最早一批任务时的执行计划和缓冲区计数。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "postgresql",
    "sql",
    "job-queue"
  ],
  "sourcePath": "src/content/posts/en/2026-11-27-postgres-queue-partial-index.md",
  "sourceSha256": "c8489007dd05ff04874b37e7a39254f6119877f88ba627917171f8f3822a8496",
  "draftSha256": "a52328066962723416172c988a041b9fd643782ea3551bdb04025b48a621576f",
  "manifestPath": ".pipeline/technical-translations/batch-2122/manifest.json",
  "manifestSha256": "a069e66fb523bff443110e9589a0826e4839cf54a038ebb3b3cd48941013d3ef",
  "publishedAt": "2026-11-27T05:22:32.895Z",
  "updatedAt": "2026-12-01T02:24:56.445+00:00",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 206,
    "approvedAt": "2026-11-27T05:22:32.895Z",
    "basis": "Explicit publication request for all nine editions of the PostgreSQL pending queue partial index experiment."
  }
}
---

如果大多数任务已完成，仅包含待处理行的索引可以让 PostgreSQL 无需排序就返回最早的 20 个任务。如果队列查询总是筛选待处理任务，可以在排序列上建部分索引。示例的 300,000 行中有 3,000 行待处理。

## 执行两次相同的查询

在空数据库中依次执行下面的 SQL。`ANALYZE` 会更新表的统计信息。两次查询之间创建的索引只收录满足 `status = 'pending'` 的行。 [部分索引](https://www.postgresql.org/docs/19/indexes-partial.html)

```sql
CREATE TABLE jobs (id bigserial PRIMARY KEY, status text NOT NULL, created_at timestamptz NOT NULL);
INSERT INTO jobs (status, created_at)
SELECT CASE WHEN n % 100 = 0 THEN 'pending' ELSE 'done' END,
       timestamptz '2026-01-01 00:00:00+00' + n * interval '1 second'
FROM generate_series(1, 300000) AS g(n);
ANALYZE jobs;

EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at, id LIMIT 20;

CREATE INDEX jobs_pending_created_idx ON jobs (created_at, id) WHERE status = 'pending';

EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at, id LIMIT 20;
```

要复现内存实验，请在空目录中将 SQL 保存为 `demo.sql`。在同一目录中使用 Node.js 24 安装指定版本的 PGlite，将 JavaScript 保存为 `demo.mjs` 后在该目录运行。

```sh
npm install @electric-sql/pglite@0.6.0
```

```javascript
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  const version = await db.query('SHOW server_version');
  console.log(version.rows[0].server_version);

  const results = await db.exec(readFileSync('demo.sql', 'utf8'));
  for (const result of results) {
    for (const row of result.rows) {
      console.log(row['QUERY PLAN']);
    }
  }
} finally {
  await db.close();
}
```

```sh
node demo.mjs
```

## 执行计划发生了什么变化？

![建索引前: Seq Scan → Sort → Limit. 使用部分索引后: Index Only Scan → Limit.](/assets/diagrams/technical/zh-CN-2026-11-27-postgres-queue-partial-index.svg)

第一个计划扫描全表，滤除已完成的任务，再对剩余候选行排序。索引按 `(created_at, id)` 顺序提供待处理任务，因此第二个计划一旦满足 `LIMIT 20` 就能停止。

| 执行计划 | 建索引前 | 使用部分索引后 |
| --- | --- | --- |
| 顶层节点的共享缓冲区 | `shared hit=1911` | `shared hit=13 read=2` |
| 扫描节点的统计 | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| 返回行数 | 20 | 20 |

两次查询分别在隔离的内存 PGlite 实例中执行了一次，使用的软件包为 `@electric-sql/pglite 0.6.0`。`SHOW server_version` 返回 `19.0`。这里的 `read` 统计读入 PostgreSQL 共享缓冲区的块数。此次内存实验无法据此确定物理磁盘 I/O。 [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

上面的脚本将 SQL 作为一个批次执行，在索引计划中观察到 20 次堆访问。即使使用仅索引扫描，如果可见性映射未标记该页全部可见，PostgreSQL 仍会查询表。 [PostgreSQL 的仅索引扫描](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

两个计划的顶层节点都应实际返回 20 行。检查加索引后的计划是否使用 `jobs_pending_created_idx`，并且没有单独的排序步骤。如果应用中的计划不同，请检查查询谓词和当前统计信息，再查看预备语句实际使用的计划。包含 `status = $1` 的通用计划无法证明参数始终满足 `status = 'pending'`。待处理行的比例和成本估算也会影响计划选择。

本实验只测量读取操作。使用 `FOR UPDATE SKIP LOCKED` 领取任务、更新任务状态以及多个工作进程并发执行，都需要另外测量。 [在两个会话中使用 SKIP LOCKED 领取任务](../2026-11-26-postgres-skip-locked-queue/)
