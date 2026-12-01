---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "PostgreSQL のジョブキューに完了行がたまると、部分インデックスはどれほど効くのか",
  "description": "待機中の行だけにインデックスを作り、古いジョブを取り出す実行計画とバッファの使用状況を比較します。",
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
  "draftSha256": "1a688b1ddc5e3ac2ed0e60a4485f3fdc6b5bdc8361cbc9d42974560692cd14e0",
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

完了済みのジョブが大半を占める場合、待機行だけのインデックスがあれば、PostgreSQL は古い順に 20 件をソートせずに返せることがあります。待機状態で絞り込むクエリには、並べ替えに使う列で部分インデックスを検討します。この例では 300,000 件のうち 3,000 件が待機中です。

## 同じクエリを二度実行する

空のデータベースで以下の SQL を順に実行します。`ANALYZE` でテーブルの統計情報を更新します。二つのクエリの間で作るインデックスには、`status = 'pending'` を満たす行だけが入ります。 [部分インデックス](https://www.postgresql.org/docs/19/indexes-partial.html)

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

インメモリ実験を再現するには、空のディレクトリに SQL を `demo.sql` として保存します。同じディレクトリで Node.js 24 を使い、指定されたバージョンの PGlite をインストールします。JavaScript は `demo.mjs` として保存し、その場で実行します。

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

## 実行計画はどう変わったか

![作成前: Seq Scan → Sort → Limit. 部分インデックス作成後: Index Only Scan → Limit.](/assets/diagrams/technical/ja-2026-11-27-postgres-queue-partial-index.svg)

最初の計画はテーブル全体を走査し、完了したジョブを除いてから候補をソートします。インデックスからは待機ジョブを `(created_at, id)` 順に読めるため、次の計画では `LIMIT 20` に達したところで走査を打ち切れます。

| 実行計画 | 作成前 | 部分インデックス作成後 |
| --- | --- | --- |
| 最上位ノードの共有バッファ | `shared hit=1911` | `shared hit=13 read=2` |
| 走査ノードの内訳 | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| 返却行数 | 20 | 20 |

隔離したインメモリの PGlite で各クエリを一度ずつ実行しました。パッケージは `@electric-sql/pglite 0.6.0` で、`SHOW server_version` の結果は `19.0` でした。ここで `read` は PostgreSQL の共有バッファに読み込んだブロック数です。このメモリ上の測定から物理ディスク I/O は判断できません。 [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

上のスクリプトは SQL を一つのバッチとして実行し、インデックスを使う計画でヒープ参照が 20 回ありました。インデックスオンリースキャンでも、可視性マップでページ全体が可視とされていなければテーブルを確認します。 [PostgreSQL のインデックスオンリースキャン](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

どちらの計画も最上位ノードの実行結果が 20 行になることを確認します。インデックス作成後は `jobs_pending_created_idx` が使われ、独立したソートがなくなっているかを見ます。アプリで計画が異なる場合は、述語と現在の統計情報を確認し、準備済みクエリの実際の計画を調べます。`status = $1` を含む汎用計画では、パラメータが常に `status = 'pending'` を満たすと判断できません。待機行の割合や推定コストによっても選ばれる計画は変わります。

測定対象は読み取りクエリです。`FOR UPDATE SKIP LOCKED` によるジョブの取得、状態の更新、複数ワーカーの同時実行は個別に測定する必要があります。 [二つのセッションで SKIP LOCKED を使ってジョブを取得する](../2026-11-26-postgres-skip-locked-queue/)
