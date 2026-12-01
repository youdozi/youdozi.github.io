---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-11-26-postgres-skip-locked-queue",
  "routeSlug": "2026-11-26-postgres-skip-locked-queue",
  "kind": "post",
  "title": "PostgreSQL の SKIP LOCKED で作るジョブキュー：ワーカーが途中で停止したら？",
  "description": "二つのセッションでジョブを取得し、ロールバックした場合とコミット後に接続を閉じた場合に、どちらのジョブが再取得できるかを確かめます。",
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
  "draftSha256": "3908f9a4cbe1fa2522f8fa7995affd969d095527fbd251b07e0ee661a4d3f576",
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

`FOR UPDATE SKIP LOCKED` を短いトランザクションで使うと、複数のワーカーが別々の待機ジョブを取得できます。ジョブが二件あれば、A が最初の行をロックしている間に、B はその行の解放を待たずに次のジョブを取得します。B がコミットしてから処理前に接続を閉じると、ジョブは `running` のままです。別のワーカーが引き継げるよう、取得の期限を記録します。

## 各セッションでジョブを一件ずつ取得する

空の実習用データベースにセッション A を接続し、自動コミットで次の準備を行います。B も同じデータベースに接続します。両方とも既定の分離レベル `READ COMMITTED` を使います。

```sql
CREATE TABLE queue_demo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending'
);
INSERT INTO queue_demo (status) VALUES ('pending'), ('pending');
```

まず A で次のブロックを実行し、トランザクションを開いたままにします。続いて B でも同じブロックを実行します。両方の戻り値を確認するまでコミットしないでください。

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

![A がジョブ 1 をロックすると、B はそれを飛ばしてジョブ 2 を取得します。B がコミットし、A がロールバックすると、前者のジョブは待機に戻り、後者は実行中のままです。](/assets/diagrams/technical/ja-2026-11-26-postgres-skip-locked-queue.svg)

`ORDER BY id` が決めるのは候補を調べる順序です。B は先にコミットできるので、完了順は前後します。PostgreSQL のマニュアルでも、複数のコンシューマーがキューテーブルの行ロックを取り合う場面での利用を挙げています。 [PostgreSQL の SELECT のロック句](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE)

B に行が返らなければ、待機ジョブ二件をコミットしたか、両セッションが同じデータベースに接続しているかを確認します。B が待機する場合は、クエリに `SKIP LOCKED` があるか、競合するテーブルロックがあるかを調べます。PostgreSQL がスキップするのは競合する行ロックで、文の実行に必要なテーブルロックは取得します。

## 取得をコミットしてから接続を閉じる

B で `COMMIT;`、次に A で `ROLLBACK;` を実行します。B の接続を閉じ、A から状態を確認します。

```sql
SELECT id, status FROM queue_demo ORDER BY id;
```

ローカルに隔離した PostgreSQL 17.12 に二つの接続を開いて実行しました。取得時に A は `(1, running)`、B は `(2, running)` を返しました。最後の問い合わせの結果は次のとおりです。

```text
id | status
1  | pending
2  | running
```

A のロールバックは状態変更も取り消します。B のコミットはロックを解放し、変更を確定します。次のワーカーの検索条件は `pending` なので、ジョブ 2 は引き続き対象外です。

## 期限を過ぎたジョブを引き継ぐ

運用時は、取得用の短いトランザクションで期限と新しい試行 ID を記録し、試行回数を増やします。実作業はコミット後に行います。復旧用ワーカーは期限切れの実行中ジョブをロックして状態を再確認し、試行回数に余裕があれば、新しい試行 ID と期限で引き継ぎます。上限に達したら失敗として記録し、調査対象にします。

遅れて戻ったワーカーが完了を記録する条件は、ジョブ ID、実行中の状態、自分の試行 ID がすべて一致することです。引き継ぎ後に更新される行はありません。ただし、メール送信後、完了を記録する前に停止することもあります。同じメールの再試行には共通の冪等性キーを使い、メールサービス側で重複送信を防ぎます。引き継ぎで試行 ID が変わっても、送信キーは維持します。

[部分インデックスで待機ジョブの読み取り計画を確認する](../2026-11-27-postgres-queue-partial-index/)
