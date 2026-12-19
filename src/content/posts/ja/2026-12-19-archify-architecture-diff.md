---
{
  "title": "Archifyでコード変更前後のアーキテクチャを比較する",
  "description": "メモリ内キューを追加する前後のJavaScriptプレビュー処理を実行し、Archify v3.4.0で比較図を作って残存する直接呼び出しの矢印を見つけます。",
  "language": "ja",
  "translationKey": "2026-12-19-archify-architecture-diff",
  "routeSlug": "2026-12-19-archify-architecture-diff",
  "kind": "post",
  "publishedAt": "2026-12-19T22:27:00+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "architecture-delta",
    "testing"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewSources": [
    "https://github.com/tt-a1i/archify/releases/tag/v3.4.0",
    "https://github.com/tt-a1i/archify/blob/v3.4.0/README_EN.md#choose-the-right-diagram",
    "https://github.com/tt-a1i/archify/blob/v3.4.0/archify/references/pr-review.md"
  ],
  "reviewScope": "JavaScriptのアサーションとArchify v3.4.0の描画・比較コマンドをローカルで実行しました。Chromeで生成したHTMLを確認し、古い矢印を意図的に残して比較しました。"
}
---
キューを追加したあとも、`submit()` が直接プレビューを作るのでしょうか。この例では、直接呼び出し版が `preview:photo-1` を返します。キュー版では `queued:photo-1` を返し、あとから呼び出す `runWorker()` がプレビューを作ります。Archify v3.4.0は2つのアーキテクチャスナップショットの差分を表示します。矢印が実行時の呼び出しに合っているかは、ソースとアサーションで確かめます。[Archify v3.4.0リリース](https://github.com/tt-a1i/archify/releases/tag/v3.4.0)

[注文APIを題材にしたArchifyガイド](/ja/posts/2026-12-06-archify-guide/)では、図の種類を選び、ソースの根拠を示す方法を紹介しました。今回はプレビュー処理を2つのバージョンで実行し、変更後の図に古い矢印を残すとどう見えるかも確認します。

## プレビュー処理を2つのバージョンで実行する

空のディレクトリとNode.jsを用意します。例はNode.js 24.13.0で実行し、組み込みモジュールだけを使いました。最初のコードを `before.mjs`、次のコードを `after.mjs` として保存します。

![2つのバージョンのプレビュー処理。変更前のsubmitはレンダラーを呼び出してプレビューを返します。変更後はIDをキューに入れて受け付け結果を返します。ワーカーは取得したIDを描画し、キューが空ならundefinedを返します。](/assets/img/architecture/2026-12-19-archify-architecture-diff-ja.svg)

キューは単一プロセス内の配列です。スクリプトがワーカーを明示的に呼び出すため、実行するタイミングを制御できます。バックグラウンドでのスケジューリングや、ジョブを永続化した配信はこの例の範囲外です。

```js
import assert from "node:assert/strict";

function renderPreview(id) {
  return `preview:${id}`;
}

function submit(id) {
  return renderPreview(id);
}

const result = submit("photo-1");
assert.equal(result, "preview:photo-1");
console.log(`submit -> ${result}`);
```

```js
import assert from "node:assert/strict";

const jobs = [];
const rendered = [];

function renderPreview(id) {
  rendered.push(id);
  return `preview:${id}`;
}

function submit(id) {
  jobs.push(id);
  return `queued:${id}`;
}

function runWorker() {
  const id = jobs.shift();
  return id === undefined ? undefined : renderPreview(id);
}

const result = submit("photo-1");
assert.equal(result, "queued:photo-1");
assert.deepEqual(jobs, ["photo-1"]);
assert.deepEqual(rendered, []);
console.log(`submit -> ${result}`);

const preview = runWorker();
assert.equal(preview, "preview:photo-1");
console.log(`worker -> ${preview}`);

const empty = runWorker();
assert.equal(empty, undefined);
assert.deepEqual(rendered, ["photo-1"]);
console.log(`worker (empty) -> ${empty}`);
```

```bash
node before.mjs
node after.mjs
```

すべてのアサーションが通ったときの実際の出力です。

```text
submit -> preview:photo-1
submit -> queued:photo-1
worker -> preview:photo-1
worker (empty) -> undefined
```

`rendered` は描画呼び出しを記録するテスト用の配列です。`submit()` が返った時点では空で、ワーカーがジョブを処理し、空のキューをもう一度確認したあともIDは1件だけです。`submit()` が `queued:photo-1` を返していても、先に描画を実行してしまえばアサーションが失敗します。

## アーキテクチャスナップショットを作成して比較する

次のコードを `snapshots.mjs` として保存します。コンポーネント、矢印、ラベルはスクリプトで明示的に指定します。両方のバージョンで `submit` と `render` のコンポーネントIDを維持すると、Archifyが対応付けできます。接続にもそれぞれ固定IDを付けます。`dequeue` の矢印は、ジョブが配列からワーカーに渡る方向です。`shift()` を呼び出すのはワーカーです。

```js
import { writeFileSync } from "node:fs";

const submit = { id: "submit", type: "backend", label: "Submit", sublabel: "submit()" };
const renderer = { id: "render", type: "backend", label: "Preview renderer", sublabel: "renderPreview()" };

function save(name, components, connections) {
  const diagram = {
    schema_version: 1,
    diagram_type: "architecture",
    meta: { title: "Preview rendering", locale: "en", output: `${name}.html` },
    layout: { mode: "auto" },
    components,
    connections,
  };
  writeFileSync(`${name}.json`, JSON.stringify(diagram, null, 2));
}

save("before", [submit, renderer], [
  { id: "direct", from: "submit", to: "render", label: "Render now" },
]);

save("after", [
  submit,
  { id: "queue", type: "messagebus", label: "In-memory queue", sublabel: "jobs array" },
  { id: "worker", type: "backend", label: "Worker", sublabel: "runWorker()" },
  renderer,
], [
  { id: "enqueue", from: "submit", to: "queue", label: "Push job" },
  { id: "dequeue", from: "queue", to: "worker", label: "Job on shift" },
  { id: "worker-render", from: "worker", to: "render", label: "Render job" },
]);
```

同じディレクトリで以下のコマンドを実行します。この例ではチェックアウトしたリリースのCLIを直接使います。`before.html` と `after.html` で各図を確認できます。`preview-delta.html` を開くと、同じページで **Before**、**Delta**、**After** に切り替えられます。[公式のコマンドと例](https://github.com/tt-a1i/archify/blob/v3.4.0/README_EN.md#choose-the-right-diagram) · [アーキテクチャスナップショットの比較](https://github.com/tt-a1i/archify/blob/v3.4.0/archify/references/pr-review.md)

```bash
git clone --depth 1 --branch v3.4.0 https://github.com/tt-a1i/archify.git
node snapshots.mjs
node archify/archify/bin/archify.mjs render architecture before.json before.html
node archify/archify/bin/archify.mjs render architecture after.json after.html
node archify/archify/bin/archify.mjs compare architecture before.json after.json preview-delta.html --json
```

実行結果は `ok: true`、`proofLevel: "authored"` でした。コンポーネントが2個、接続が3本追加され、IDが `direct` の接続が1本削除されました。以下のPNGはChromeでキャプチャした実際のDelta画面です。コンポーネントと接続を合算した数として、**追加5件**、**削除1件**と表示しています。

![ArchifyのDelta画面。追加されたキュー、ワーカー、3本の矢印が強調され、カウンターには追加5件、削除1件と表示されています。](/assets/img/architecture/2026-12-19-archify-architecture-diff-delta.png)

## 変更された矢印をコードと照合する

| 図の接続 | コードとテストで確認すること |
| --- | --- |
| `direct` の削除 | `before.mjs` の `submit()` は `renderPreview(id)` を返します。`after.mjs` はテスト入力に対して `queued:photo-1` を返し、この時点で `rendered` は空です。 |
| `enqueue` の追加 | `submit()` が `jobs.push(id)` を呼び出します。テストはワーカーの呼び出し前に配列を確認します。 |
| `dequeue` と `worker-render` の追加 | `runWorker()` は `jobs.shift()` でIDを取り出し、IDを取得したときだけ `renderPreview(id)` を呼び出します。ワーカーの2回目の呼び出しでは `undefined` が返ります。 |

古い矢印が残った図を再現するには、`after.json` を `wrong.json` にコピーし、`before.json` の `direct` の項目をコピー先の `connections` 配列に追加します。比較コマンドの2番目の入力を `wrong.json`、出力を `wrong-delta.html` に変えます。実際に試すと、Archifyは引き続き `ok: true` を返しましたが、削除された接続は0本になりました。**After** の直接呼び出しの矢印は、`after.mjs` では起きない呼び出しを示しています。`submit()` の関数本体と、`rendered` が空であることを確認するアサーションを照合すると見つけられます。

Archifyは作成したJSONを検証して比較します。コードと矢印の対応は人が確認し、動作のアサーションはNode.jsで実行しました。コードレビューで図を使うときは、両方を確認します。
