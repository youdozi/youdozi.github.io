---
kind: "post"
publishedAt: "2026-11-27T05:21:36+00:00"
language: "en"
translationKey: "2026-11-27-postgres-queue-partial-index"
routeSlug: "2026-11-27-postgres-queue-partial-index"
title: "How much does a partial index help when completed jobs pile up in PostgreSQL?"
description: "Compare the plans and buffer counts for finding the oldest pending jobs before and after indexing just the pending rows."
categories: ["architecture"]
tags: ["postgresql", "sql", "job-queue"]
---

When most jobs are complete, an index containing only pending rows can let PostgreSQL return the oldest 20 without sorting. Use a partial index on the ordering columns when the queue query consistently filters for pending jobs. Of the 300,000 rows in the fixture, 3,000 were pending.

## Run the same query twice

Run the SQL below in order in an empty database. `ANALYZE` refreshes the table statistics. The index added between the two queries includes only rows matching `status = 'pending'`. [Partial indexes](https://www.postgresql.org/docs/19/indexes-partial.html)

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

To reproduce the in-memory run, save the SQL as `demo.sql` in an empty directory. In the same directory, install the pinned PGlite package with Node.js 24. Save the JavaScript as `demo.mjs` and run it there.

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

## What changed in the plan?

![Before indexing: Seq Scan → Sort → Limit. With the partial index: Index Only Scan → Limit.](/assets/img/architecture/postgres-queue-partial-index-en.svg)

The first plan scans the table, discards completed jobs and sorts the remaining candidates. The index supplies pending jobs in `(created_at, id)` order, so the second plan can stop as soon as it satisfies `LIMIT 20`.

| Execution plan | Before indexing | With the partial index |
| --- | --- | --- |
| Shared buffers at the top node | `shared hit=1911` | `shared hit=13 read=2` |
| Scan node detail | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| Rows returned | 20 | 20 |

Each query ran once in an isolated, in-memory PGlite instance using `@electric-sql/pglite 0.6.0`. `SHOW server_version` returned `19.0`. Here `read` counts blocks read into PostgreSQL’s shared buffers. This in-memory measurement does not establish physical disk I/O. [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

The runner executes the SQL as one batch and observed 20 heap fetches in the indexed plan. An index-only scan can still check the table when the visibility map does not mark a page all-visible. [PostgreSQL on index-only scans](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

Both plans should report 20 actual rows at the top node. Look for `jobs_pending_created_idx` and the absence of a separate sort in the indexed plan. If the plan differs in your application, check the predicate and current statistics, then inspect the actual prepared plan. A generic prepared plan with `status = $1` cannot prove that the parameter always satisfies `status = 'pending'`. The share of pending rows and the cost estimates can also change the chosen plan.

The experiment measured a read query. Claiming jobs with `FOR UPDATE SKIP LOCKED`, updating their status and running workers concurrently need separate measurements. [Claim jobs with SKIP LOCKED in two sessions](../2026-11-26-postgres-skip-locked-queue/)
