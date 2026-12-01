---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-11-26-postgres-skip-locked-queue",
  "routeSlug": "2026-11-26-postgres-skip-locked-queue",
  "kind": "post",
  "title": "用 PostgreSQL SKIP LOCKED 构建任务队列：工作进程中途退出会怎样？",
  "description": "用两个会话领取任务，观察回滚和提交后断开连接分别会让任务停在哪个状态。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "postgresql",
    "sql",
    "job-queue"
  ],
  "sourcePath": "src/content/posts/en/2026-11-26-postgres-skip-locked-queue.md",
  "sourceSha256": "38257c7e72b0467c999df9b9ad48d912649c820bd3c3fcec071c5b344dc045a2",
  "draftSha256": "a9d59fc973749f554c135d7f5df0b8a5775f11cd0825ddebea2039bac75c4a82",
  "manifestPath": ".pipeline/technical-translations/batch-2099/manifest.json",
  "manifestSha256": "9a82ab8de029454ac6a6f777c376a7d56a2157bed67e751998acec9602b4f599",
  "publishedAt": "2026-11-26T08:25:16.518Z",
  "updatedAt": "2026-12-01T02:24:56.445+00:00",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 202,
    "approvedAt": "2026-11-26T08:25:16.518Z",
    "basis": "In item 99 the owner authorized publication of the PostgreSQL SKIP LOCKED job queue article in the eight existing blog languages."
  }
}
---

多个工作进程需要分别领取待处理任务时，可以在短事务中使用 `FOR UPDATE SKIP LOCKED`。有两个任务时，A 锁定第一行，B 无需等待该行解锁就能领取第二个任务。B 提交后若在执行任务前断开连接，任务会保持 `running`。应记录领取期限，以便其他工作进程接手。

## 让两个会话各领一个任务

将会话 A 连接到空的练习数据库，在自动提交模式下执行以下初始化语句。让 B 连接到同一个数据库。两个会话都使用默认隔离级别 `READ COMMITTED`。

```sql
CREATE TABLE queue_demo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending'
);
INSERT INTO queue_demo (status) VALUES ('pending'), ('pending');
```

先在 A 中执行下面整段 SQL，保持事务打开。再在 B 中执行相同的语句。看到两个会话各自返回的行后再提交。

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH next_job AS (
  SELECT id FROM queue_demo
  WHERE status = 'pending'
  ORDER BY id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE queue_demo AS job
SET status = 'running'
FROM next_job
WHERE job.id = next_job.id
RETURNING job.id, job.status;
```

![A 锁住任务 1，B 跳过它并领取任务 2。B 提交、A 回滚后，前一个任务重新等待领取，后一个仍在运行。](/assets/diagrams/technical/zh-CN-2026-11-26-postgres-skip-locked-queue.svg)

`ORDER BY id` 决定检查候选行的顺序。B 可以先提交，所以任务的完成顺序可能不同。PostgreSQL 文档指出，多个消费者争用队列表中的行锁时可以采用这种方式。 [PostgreSQL SELECT 锁定子句](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE)

如果 B 没有返回行，请确认已提交两个待处理任务，且两个会话连接的是同一个数据库。如果 B 一直等待，请检查查询是否包含 `SKIP LOCKED`，以及是否存在冲突的表锁。PostgreSQL 会跳过冲突的行锁，语句仍会获取所需的表锁。

## 提交后断开连接

先在 B 中执行 `COMMIT;`，再在 A 中执行 `ROLLBACK;`。关闭 B 的连接，然后从 A 查询任务状态。

```sql
SELECT id, status FROM queue_demo ORDER BY id;
```

我在隔离的本地 PostgreSQL 17.12 实例上用两个连接运行了示例。领取时，A 返回 `(1, running)`，B 返回 `(2, running)`。最后一次查询返回以下两行。

```text
id | status
1  | pending
2  | running
```

A 的回滚撤销了状态变更。B 的提交释放了锁，也保存了状态变更。下一个工作进程只查找 `pending` 行，因此仍会跳过任务 2。

## 让其他工作进程接手过期任务

在生产队列中，用一个短事务领取任务，同时记录截止时间和新的尝试 ID，并增加尝试次数。提交后再处理任务。恢复进程锁住已过期且仍在运行的任务，重新检查其状态。如果还有尝试次数，就分配新的尝试 ID 和截止时间。达到上限则标记为失败，留待排查。

迟到的进程只有在任务 ID、运行状态和自己的尝试 ID 都匹配时才能写入完成状态。交接后，这个更新影响的行数为零。不过，进程也可能刚发完邮件就退出，来不及记录完成状态。每次重试发送同一封邮件时，都要复用同一个幂等键，由邮件服务据此去重。交接时尝试 ID 会变，发送邮件的键保持不变。

[用部分索引检查待处理任务的查询计划](../2026-11-27-postgres-queue-partial-index/)
