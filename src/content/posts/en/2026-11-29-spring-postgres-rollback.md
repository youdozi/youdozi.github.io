---
kind: "post"
publishedAt: "2026-11-29T01:15:54Z"
updatedAt: "2026-12-13T04:41:28+00:00"
language: "en"
translationKey: "2026-11-29-spring-postgres-rollback"
routeSlug: "2026-11-29-spring-postgres-rollback"
title: "How to verify Spring Boot rollback after a PostgreSQL schema change"
description: "Test the exact rollback build against the migrated PostgreSQL database. Check that the old app can read and update a row from the new app, and verify its derived value."
categories: ["springboot"]
tags: ["postgresql", "database-migrations", "rollback"]
reviewedAt: "2026-12-01"
reviewStatus: "source-audited"
reviewScope: "Checked PostgreSQL DDL and Spring Boot database initialization against official documentation. HTTP results come from a synthetic local lab."
reviewSources:
  - "https://www.postgresql.org/docs/17/sql-commit.html"
  - "https://www.postgresql.org/docs/17/sql-altertable.html"
  - "https://www.postgresql.org/docs/17/ddl-generated-columns.html"
  - "https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html"
---

Rolling back the Spring Boot image leaves PostgreSQL’s committed schema and data in place. Approve the rollback only after the exact old build can read and update a row written by the new app against that migrated database, and the update produces the expected stored and derived values. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## Two migrations, two outcomes

Two HTTP integration tests passed in a synthetic local lab on macOS arm64 with Java 21, Docker, Spring Boot 3.5.16, and PostgreSQL 17.12. Each scenario started with a fresh copy of an `items` table with a `name` column and committed one of these migrations.

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

The rename preserved stored values. The old app still used `name` in its SQL, so GET and PUT both returned HTTP 500. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

With the generated column, old reads and writes returned HTTP 200. Both versions wrote to `name`, and PostgreSQL computed and stored `display_name`. After the new app wrote a row, the restarted old app could read and update it. During the rollback window, both app versions must keep writing to `name` in the generated-column example. PostgreSQL computes `display_name` and rejects an explicit value for it. If the new app needs to write `display_name` directly, this migration cannot support that requirement. [PostgreSQL 17 generated columns](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![A direct rename caused old GET and PUT requests to return HTTP 500. Keeping name and adding a generated column let the old app read and update a row written by the new app.](/assets/img/architecture/spring-postgres-rollback-en.svg)

Both branches start from the original schema. The generated-column branch follows the same row through a write by the new app and a read and update by the restarted old app.

## What to verify before release

1. Apply and commit the planned migration in a test database. Check which schema initialization settings or migration tools will run when the rollback artifact starts. [Spring Boot 3.5 database initialization](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Have the new app write a row. Start the exact rollback artifact against the same migrated database.
3. Read and update that row through the old API. Check the HTTP responses, then read the row back to verify both the stored value and its derived value.

To reproduce the failed read without Spring, send these statements in order from one `psql` session connected to a disposable PostgreSQL 17 database. Use the default interactive error behavior so you can enter `ROLLBACK` after the expected failure.

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
INSERT INTO items (id, name) VALUES (42, 'before');
ALTER TABLE items RENAME COLUMN name TO display_name;
SELECT name FROM items WHERE id = 42;
ROLLBACK;
```

Expected result from the `SELECT` is PostgreSQL SQLSTATE `42703` (`undefined_column`). PGlite with PostgreSQL 17.5 returned this code. After the error, enter the final `ROLLBACK` to end the failed transaction and discard the temporary table. If the exact old artifact fails this way against a committed migration, stop the image rollback. Keep the current version serving if it is healthy, then rehearse a compatible forward migration on a copy and re-run the old API checks. These temporary-table exercises leave the real schema untouched.

For the generated-column branch, run the SQL below in an empty test database. The expected row after the update is `42 | after | after`. The SQL checks PostgreSQL’s behavior in isolation. The earlier HTTP results came from the Spring Boot lab. The SQL check returned that row on PostgreSQL 17.5 in PGlite.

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

The lab establishes local compatibility for these operations. Production lock and rewrite impact, large tables, backup restores, and zero downtime were outside the test scope. [Rehearse switching the app image by digest](../2026-12-02-spring-docker-rehearsal/)

For the request boundary, [check that invalid input returns 400 before the service runs](/en/posts/2026-11-28-spring-boot-request-validation/). A valid request that fails on the migrated schema still needs server-side diagnosis.

I sell the rollback kit for US$15. It includes the full local lab, two HTTP integration tests, and an editable release checklist. [View the rollback kit](https://dozi3.gumroad.com/l/cldhfl?utm_source=youdozi-blog&utm_medium=article&utm_campaign=rollback-readiness-kit&utm_content=spring-postgres-rollback-en)
