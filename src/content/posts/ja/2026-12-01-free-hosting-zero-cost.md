---
{
  "title": "月額0円でウェブサイトを始める — GitHub Pages、Cloudflare、無料データベース",
  "description": "ブログには静的ホスティング、データを保存するアプリには Workers と D1 または Neon。無料枠とバックアップの目安を確認します。",
  "language": "ja",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "公式ドキュメントと料金表で無料枠を確認し、保存レスポンスのサンプルをローカルで実行しました。",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

個人ブログやドキュメント、ポートフォリオは **GitHub Pages または Cloudflare Pages** だけで始められます。メモやブックマークを保存するなら **Cloudflare Pages + Workers Free + D1 Free**、すでに PostgreSQL を使っているアプリなら **Cloudflare Pages + Workers Free + Neon Free** が候補です。

サービスが用意するアドレスを使えば、ドメインの購入費を抑えられます。無料枠のビルド回数を使い切ると、次のデプロイが遅れる場合があります。API や DB の上限に達すると、公開済みのアプリでも利用者がデータを保存できなくなる場合があります。

| 構成 | 最初に見る指標 |
| --- | --- |
| GitHub Pages または Cloudflare Pages | ビルド回数と利用条件 |
| Cloudflare Pages + Workers Free + D1 Free | 1 日の API リクエスト数と読み書きした行数 |
| Cloudflare Pages + Workers Free + Neon Free | 1 日の API リクエスト数と月間の DB コンピュート使用量・転送量 |

**プランの確認日は 2026 年 12 月 1 日です。** 以下の使用量は計算例です。新しいクラウドデプロイや負荷試験は実施していません。

## 1. ブログやドキュメントは静的ホスティングで

Astro や Hugo のビルドで生成した HTML、CSS、JavaScript を公開します。新しい記事は Git にコミットして再デプロイします。この構成に独自の DB は不要です。提供されるアドレスの例は `username.github.io` や `project.pages.dev` です。Cloudflare Pages Free のビルドサービスは月 500 回まで利用できます。 [GitHub Pages の概要](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Cloudflare Pages の上限](https://developers.cloudflare.com/pages/platform/limits/) · [Git 連携でのデプロイ](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages は、オンライン事業の運営や EC サイトのホスティングには使えません。商取引の支援や商用 SaaS の提供を主目的とするサイトも制限の対象です。 [GitHub Pages の利用制限](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. メモの保存には Workers と D1

Pages が静的な画面を配信します。Worker は `GET /api/notes` で一覧を読み込み、`POST /api/notes` で SQLite ベースの D1 に保存します。API に障害があっても画面を開けるようにし、一覧を取得できない場合と保存を確認できない場合とで表示を分けます。 [D1 の概要](https://developers.cloudflare.com/d1/)

Workers Free ではアカウントごとに 1 日 100,000 リクエストまで利用できます。Pages Functions のリクエストも同じ枠に含まれ、UTC の午前 0 時（韓国時間の午前 9 時）にリセットされます。上限を超えた Worker はエラー `1027` を返します。 [Workers の上限](https://developers.cloudflare.com/workers/platform/limits/) · [Pages Functions の料金](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free の上限は、アカウントごとに 1 日あたり読み取り 500 万行、書き込み 10 万行です。ストレージは DB ごとに 500 MB、アカウント全体で 5 GB です。読み取りまたは書き込みの日次上限に達すると D1 のクエリがエラーになります。ストレージの上限に達したら、データを挿入する前に空き容量を確保します。 [D1 の料金](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 の上限](https://developers.cloudflare.com/d1/platform/limits/)

一覧を 1 日に 1,000 回リクエストし、クエリ 1 回で平均 5,000 行を読むなら、1 日で 500 万行になります。返却するのが 20 行でも、クエリはそれより多くの行を走査することがあります。絞り込みに使う列にインデックスを追加する前後で、同じクエリの `meta.rows_read` を比較します。インデックスの維持に伴う追加の書き込みは `meta.rows_written` で確認します。 [D1 の使用量指標](https://developers.cloudflare.com/d1/platform/pricing/)

![保存リクエストが HTTP 201 を受け取れば保存済みと表示し、その他の応答やネットワークエラーなら保存未確認とする流れ](/assets/img/architecture/free-hosting-zero-cost-ja.svg)

この例は、保存時に画面が応答を処理する部分を示します。API は DB への保存をコミットした場合に限り HTTP 201 を返す前提です。コードを `save-note.mjs` に保存し、Node.js 24 で `node save-note.mjs` を実行します。実際の API の代わりに HTTP 201、503 とネットワークエラーを渡します。

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

ローカルで確認した出力は順に `saved`、`unconfirmed`、`unconfirmed` です。

## 3. 既存の PostgreSQL を使うなら Workers と Neon

PostgreSQL の既存のマイグレーションやクエリ、固有の機能を維持するなら、DB を Neon に置いて Workers から接続します。接続文字列は Worker のシークレットに保存します。 [Workers のシークレット](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free の上限はプロジェクトごとに月 100 CU-hours、PostgreSQL のストレージ 1 GB、パブリックネットワーク転送量は月 5 GB です。PostgreSQL のストレージにはアカウント全体で 20 GB の上限もあります。転送枠はプロジェクト内の Postgres、Object Storage、Neon Functions で共有します。0.25 CU で 4 時間動かすと 1 CU-hour を消費します。5 分間アクセスがないとコンピュートが停止するので、再開時の最初のリクエストの応答時間を確認します。コンピュート使用量や転送量の上限で停止した場合は、`pg_dump` も接続できないことがあります。 [Neon のプランと上限](https://neon.com/docs/introduction/plans) · [Neon の料金表](https://neon.com/pricing)

## デプロイ前の確認

- 提供されるアドレスと選んだ無料プランを確認します。別途使うドメイン、メール、ストレージの料金条件も調べます。
- Workers のリクエスト数と、D1 の読み書き行数または Neon のコンピュート使用量・転送量を計測します。保存を確認できた場合だけ成功と表示します。
- 上限に達する前に、D1 は `wrangler d1 export`、PostgreSQL は `pg_dump` でエクスポートします。別環境に復元してテーブルと代表的なクエリを確認します。実際の使用量と許容できる停止時間を基に、移行や有料プランへの切り替え時期を決めます。 [D1 のエクスポートとインポート](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Neon のエクスポート条件](https://neon.com/docs/introduction/plans)

まず静的ホスティングで始め、利用者がデータを保存する必要が生じた時点で API と DB を追加します。

## 関連記事

- [無料で使えるデプロイ先の比較](/ja/posts/2026-11-28-free-deployment-guide/)
- [Cloudflare Workers と Neon でメモアプリを作る](/ja/posts/2026-11-28-cloudflare-workers-neon-notes/)
