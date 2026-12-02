---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "如何验证 PostgreSQL 架构变更后的 Spring Boot 回滚",
  "description": "将实际的回滚构建连接到迁移后的 PostgreSQL，确认旧版应用能读取和更新新版写入的记录，并检查派生值。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "851077bd4a15521cf7e7916d139df0164e2f71f416b952f3f349d8f779d989d9",
  "draftSha256": "d423be097003e89e079698ad0c5e02f06654c9e324c021c9e710f3c7e3973fa8",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "59de271265a6f906f1c2b562083f0526491b57b3cd98aa49567791adc3f48a01",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-12-02T00:51:50Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic. The original publication approval remains on record. The owner-requested editorial revision and its revised hashes are subject to a separate PR review."
  }
}
---

回滚 Spring Boot 镜像后，PostgreSQL 中已提交的模式和数据仍然保留。用实际要回滚到的旧版构建连接迁移后的数据库，读取并更新新版应用写入的一行。只有读写成功，且更新后的存储值与派生值都符合预期，才应批准回滚。 [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## 两种迁移，两种结果

在 macOS arm64 上，使用 Java 21、Docker、Spring Boot 3.5.16 和 PostgreSQL 17.12 搭建了采用合成示例的本地实验环境，两项 HTTP 集成测试均通过。两种情形都从带有 `name` 列的 `items` 表开始，各自使用一份全新的初始架构副本，应用并提交以下一项迁移。

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

重命名列后，已存储的值保持不变。旧版应用的 SQL 仍引用 `name`，所以 GET 和 PUT 都返回 HTTP 500。 [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

添加生成列后，旧版应用的读写请求都返回 HTTP 200。两个版本都向 `name` 写入，PostgreSQL 负责计算并存储 `display_name`。新版应用写入一行后，重启的旧版应用可以读取并更新这一行。在生成列示例中，回滚窗口内两个应用版本都必须继续向 `name` 写入数据。PostgreSQL 会计算 `display_name`，并拒绝直接为该列指定值。如果新版需要直接写入 `display_name`，这种迁移无法满足该要求。 [PostgreSQL 17 生成列](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![直接重命名会使旧版应用的 GET 和 PUT 返回 HTTP 500。保留 name 并添加生成列后，旧版应用可以读取和更新新版应用写入的行。](/assets/diagrams/technical/zh-CN-2026-11-29-spring-postgres-rollback.svg)

两条分支都从原始架构开始。添加生成列的分支追踪同一行数据，展示新版应用写入后，旧版应用重启并读取、更新该行的过程。

## 发布前要验证什么

1. 在测试数据库中应用并提交计划中的迁移。确认回滚构建产物启动时会应用哪些架构初始化设置，以及会运行哪些迁移工具。 [Spring Boot 3.5 数据库初始化](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. 让新版应用写入一行。将实际要用于回滚的构建产物连接到同一个已迁移的数据库并启动。
3. 通过旧版 API 读取并更新该行。核对 HTTP 响应，再读回该行，验证存储值和派生值。

要检查生成列分支，请在空的测试数据库中运行下面的 SQL。更新后的预期行是 `42 | after | after`。这段 SQL 单独检查 PostgreSQL 的行为。前面的 HTTP 结果来自 Spring Boot 实验。这条 SQL 在 PGlite 的 PostgreSQL 17.5 上返回了预期记录。

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
INSERT INTO items (id, name) VALUES (42, 'before');
UPDATE items SET name = 'after' WHERE id = 42;
SELECT id, name, display_name FROM items WHERE id = 42;
ROLLBACK;
```

这次实验只验证了这些操作在本地环境中的兼容性。生产环境中的锁和表重写影响、大表、备份恢复以及零停机均不在测试范围内。 [演练按摘要切换应用镜像](../2026-12-02-spring-docker-rehearsal/)
