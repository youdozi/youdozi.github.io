---
kind: "post"
publishedAt: "2026-11-27T05:21:36+00:00"
language: "ko"
updatedAt: "2026-12-01T02:22:17+00:00"
translationKey: "2026-11-27-postgres-queue-partial-index"
routeSlug: "2026-11-27-postgres-queue-partial-index"
title: "PostgreSQL 작업 큐에 완료된 행이 쌓이면, 부분 인덱스가 얼마나 도움이 될까?"
description: "대기 작업만 담은 인덱스를 만들기 전후로 가장 오래된 작업을 찾는 실행 계획과 버퍼 사용량을 비교합니다."
categories: ["architecture"]
tags: ["postgresql", "sql", "job-queue"]
reviewScope: "본문의 PGlite 실행기로 부분 인덱스 생성 전후의 읽기 계획과 버퍼 통계를 재현하고 PostgreSQL 19 문서와 대조했습니다."
reviewSources: ["https://www.postgresql.org/docs/19/indexes-partial.html", "https://www.postgresql.org/docs/19/sql-explain.html", "https://pglite.dev/docs/about", "https://www.postgresql.org/docs/19/indexes-index-only-scans.html"]
---

위 실행기는 SQL을 한 묶음으로 실행했고, 인덱스를 쓴 계획에서 힙 접근 20회를 관측했습니다. 인덱스 전용 스캔도 가시성 맵에서 페이지 전체가 보인다고 표시되지 않으면 테이블을 확인할 수 있습니다. [PostgreSQL의 인덱스 전용 스캔 문서](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

완료된 작업이 대부분이라면 대기 행만 담은 부분 인덱스로 가장 오래된 20건을 정렬 없이 읽을 수 있습니다. 큐 조회가 늘 대기 상태를 조건으로 쓴다면 정렬 열에 부분 인덱스를 검토하세요. 이 예제는 300,000건 중 3,000건이 대기 상태입니다.

## 같은 조회를 두 번 실행하기

빈 데이터베이스에서 아래 SQL을 순서대로 실행합니다. `ANALYZE`가 테이블 통계를 갱신합니다. 두 조회 사이에 추가하는 인덱스는 `status = 'pending'`을 만족하는 행만 담습니다. [부분 인덱스](https://www.postgresql.org/docs/19/indexes-partial.html)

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

[재현 SQL과 실행 계획 JSON](https://github.com/youdozi/postgres-partial-index-explain-example/tree/981d3403aa41e0a57e1a0048dd030145c56abf1f)은 별도 PostgreSQL 17.9 서버에서 첫 실행 계획을 수집하기 전에 `VACUUM (ANALYZE)`를 한 번 실행한 예제입니다.

인메모리 실험을 재현하려면 빈 디렉터리에 SQL을 `demo.sql`로 저장하세요. 같은 디렉터리에서 Node.js 24 환경으로 지정된 버전의 PGlite를 설치합니다. JavaScript를 `demo.mjs`로 저장하고 그 자리에서 실행합니다.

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

## 두 실행 계획에서 달라진 점

![인덱스 생성 전: Seq Scan → Sort → Limit. 부분 인덱스 생성 후: Index Only Scan → Limit.](/assets/img/architecture/postgres-queue-partial-index-ko.svg)

전체 테이블을 훑어 완료 행을 걸러낸 뒤 남은 후보를 정렬합니다. 인덱스를 만들면 `(created_at, id)` 순서로 대기 작업을 읽을 수 있어 `LIMIT 20`에 도달하는 순간 멈춥니다.

| 실행 계획 | 인덱스 생성 전 | 부분 인덱스 생성 후 |
| --- | --- | --- |
| 최상위 노드의 공유 버퍼 | `shared hit=1911` | `shared hit=13 read=2` |
| 스캔 노드에서 관측한 값 | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| 반환 행 수 | 20 | 20 |

격리된 인메모리 PGlite에서 각 조회를 한 번씩 실행한 결과입니다. 패키지는 `@electric-sql/pglite 0.6.0`이었고 `SHOW server_version`은 `19.0`을 반환했습니다. 여기서 `read`는 PostgreSQL이 공유 버퍼로 읽어 들인 블록 수입니다. 이 값만으로 물리 디스크 I/O를 계산할 수 없습니다. [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

두 계획 모두 최상위 노드에서 실제 반환 행이 20개여야 합니다. 인덱스 생성 후 계획에 `jobs_pending_created_idx`가 있고 별도 정렬 단계가 사라졌는지 확인하세요. 앱에서 계획이 다르면 쿼리 조건과 현재 통계를 확인한 뒤 실제 준비된 쿼리의 계획을 살펴봅니다. `status = $1`인 일반 계획은 매개변수가 항상 `status = 'pending'`을 만족한다고 판단할 수 없습니다. 대기 행 비율과 비용 추정치에 따라서도 선택되는 계획이 달라집니다.

이 실험은 읽기 쿼리만 측정했습니다. `FOR UPDATE SKIP LOCKED`로 작업을 선점하거나 상태를 갱신하는 비용, 워커가 동시에 실행될 때의 동작은 별도로 측정해야 합니다. [두 세션에서 SKIP LOCKED로 작업 가져오기](../2026-11-26-postgres-skip-locked-queue/)
