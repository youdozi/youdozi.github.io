---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "PostgreSQL 架构变更后，还能回滚 Spring Boot 应用吗？",
  "description": "在已完成迁移的 PostgreSQL 数据库中演练 Spring Boot 回滚，验证旧版应用能否读取和更新新版应用写入的行。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "07bbab3de5c44fd2f2c9f7d5b2fb37fd1f83b154306e2ebb1e465561721d93ea",
  "draftSha256": "54aa2c941535526c73356428fc010e05b740f0a5ff19e30ed22f77328e0f32b0",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "bd71f12d582f16b42590b0bdf8f11481a79d3f1edb4d4d28ae2ede42426f8c81",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-11-29T13:12:20.818Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic."
  }
}
---

PostgreSQL 提交架构变更后，即使回滚 Spring Boot 应用，迁移后的数据库架构也会保留。发布前，请用实际要部署的回滚构建产物在迁移后的数据库中演练读写。先让新版应用写入一行，再验证旧版能否读取和更新这一行。 [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

添加生成列后，旧版应用的读写请求都返回 HTTP 200。两个版本都向 `name` 写入，PostgreSQL 负责计算并存储 `display_name`。新版应用写入一行后，重启的旧版应用可以读取并更新这一行。 [PostgreSQL 17 生成列](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![直接重命名会使旧版应用的 GET 和 PUT 返回 HTTP 500。保留 name 并添加生成列后，旧版应用可以读取和更新新版应用写入的行。](/assets/diagrams/technical/zh-CN-2026-11-29-spring-postgres-rollback.svg)

两条分支都从原始架构开始。添加生成列的分支追踪同一行数据，展示新版应用写入后，旧版应用重启并读取、更新该行的过程。

## 发布前要验证什么

1. 在测试数据库中应用并提交计划中的迁移。确认回滚构建产物启动时会应用哪些架构初始化设置，以及会运行哪些迁移工具。 [Spring Boot 3.5 数据库初始化](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. 让新版应用写入一行。将实际要用于回滚的构建产物连接到同一个已迁移的数据库并启动。
3. 通过旧版 API 读取并更新该行。检查 HTTP 响应是否符合预期，再读回该值，确认更新已经持久化。

这次实验只验证了这些操作在本地环境中的兼容性。生产环境中的锁和表重写影响、大表、备份恢复以及零停机均不在测试范围内。
