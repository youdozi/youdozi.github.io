---
{
  "language": "ja",
  "translationKey": "2026-12-29-openui-lang-streaming",
  "routeSlug": "2026-12-29-openui-lang-streaming",
  "title": "OpenUI Langのストリーミングで画面の一部をいつ表示できるか",
  "description": "固定のOpenUI Langの断片を使い、表示に使えるツリーが得られる時点、ストリームの終了、構文とスキーマの診断を比較します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "openui",
    "streaming",
    "generative-ui"
  ],
  "kind": "post",
  "publishedAt": "2026-12-29T21:29:16+09:00",
  "reviewedAt": "2026-12-29",
  "reviewStatus": "source-audited",
  "reviewScope": "OpenUI Langの仕様とlang-coreのREADMEを、インストールした1.4.3のREADMEおよび型宣言と照合しました。macOSでNode.js 24.13.0とZod 4.6.7を使い、合成した断片ごとのパーサー状態、正常終了時のツリーの一致、終了後の型エラーと未完の構文を確認しました。ブラウザーでのウィジェット表示とモデルの品質は測定範囲外です。",
  "reviewSources": [
    "https://github.com/thesysdev/openui",
    "https://www.openui.com/docs/openui-lang/specification",
    "https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md"
  ]
}
---

`@openuidev/lang-core` `1.4.3`では、ストリームの途中で`root`ツリーが得られれば、その時点のデータで画面の一部を表示できます。育苗トレーのダッシュボードでは、二つ目の断片で北側の区画がツリーに入ります。この時点で`partial`と`incomplete`はどちらも`false`ですが、南側の区画への参照は未解決です。転送後も、途中で切れた構文やスキーマエラーが残る場合があります。

OpenUI Langは、モデルが出力したテキスト内のコンポーネント呼び出しを、ライブラリのスキーマに沿ってツリーに変換します。仕様では`root`がエントリーポイントで、後に定義される名前も参照できます。この例の`root`は先に定義した`north`と、後で定義する`south`を参照します。パーサーAPIはGitHubのREADMEと、インストールした`1.4.3`のREADMEおよび型宣言を照合して確認しました。 [OpenUI Langの仕様](https://www.openui.com/docs/openui-lang/specification) · [lang-core README](https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md)

## 断片から最終ツリーまで

![正常入力では、rootなし、北側の行のみ、途中の文字列と閉じていない括弧、両方の行がそろった状態へと進み、終了後に一括パースと比較します。別々に終了した入力には、型エラーまたは未完の構文が残ります。](/assets/img/architecture/2026-12-29-openui-lang-streaming-ja.svg)

図は、各断片の後にダッシュボードに使えるデータをまとめたものです。文字列が途中の断片と、括弧が閉じていない断片は別に送ります。二つの失敗例は、それぞれ新しいパーサーインスタンスで確認します。

## ローカルで再現する

空のディレクトリでNode.js `24.13.0`とnpm `11.6.2`を使います。インストールスクリプトを省略して、パッケージのインストール時のテレメトリーを回避します。パッケージ取得後はモデル、認証情報、ユーザーデータ、外部サービスなしで実行できます。

```sh
node --version
npm --version
npm init -y
npm install --save-exact --ignore-scripts --omit=optional --no-audit --no-fund \
  @openuidev/lang-core@1.4.3 zod@4.6.7
```

以下を`dashboard.mjs`として保存します。`Bench`は`Reading`の配列を受け取ります。コンポーネント関数は`null`を返し、スクリプトはレンダラーを呼びません。`push(chunk)`は次の断片を追加し、`getResult(true)`は転送の終了をパーサーに伝えます。`show`は`root`のタイトルと行、各ノードの`partial`に加えて、`meta.errors`の`code`と`path`を抜き出して表示します。ツリーの比較には加工前の`root`を使います。

```js
import assert from 'node:assert/strict';
import {
  createLibrary, createParser, createStreamingParser, defineComponent,
} from '@openuidev/lang-core';
import { z } from 'zod';

const Reading = defineComponent({
  name: 'Reading',
  description: 'A read-only count for a greenhouse zone',
  props: z.object({ zone: z.string(), trays: z.number() }),
  component: () => null,
});
const Bench = defineComponent({
  name: 'Bench',
  description: 'A read-only dashboard for seedling trays',
  props: z.object({ title: z.string(), readings: z.array(Reading.ref) }),
  component: () => null,
});
const library = createLibrary({ root: 'Bench', components: [Bench, Reading] });
const schema = library.toJSONSchema();

const chunks = [
  'north = Reading("North", 4)\n',
  'root = Bench("Seedling trays", [north, south])\n',
  'south = Reading("Sou',
  'th", 7',
  ')\n',
];

function show(label, result) {
  const { root, meta: { incomplete, unresolved, errors } } = result;
  const tree = root && {
    title: root.props.title,
    partial: root.partial,
    readings: root.props.readings.map(({ props, partial }) => ({ ...props, partial })),
  };
  console.log(label, JSON.stringify({
    root: tree, incomplete, unresolved,
    errors: errors.map(({ code, path }) => ({ code, path })),
  }));
}

const stream = createStreamingParser(schema, library.root);
for (const [index, chunk] of chunks.entries()) {
  show(`chunk ${index + 1}`, stream.push(chunk));
}
const done = stream.getResult(true);
show('complete', done);
const batch = createParser(schema, library.root).parse(chunks.join(''));
show('batch', batch);
assert.deepStrictEqual(done.root, batch.root);
assert.ok(done.root && !done.meta.incomplete);
assert.deepStrictEqual(done.meta.unresolved, []);
assert.deepStrictEqual(done.meta.errors, []);
console.log('trees match');

const invalid = createStreamingParser(schema, library.root);
const badSource = 'root = Bench("Seedling trays", [Reading("South", "seven")])\n';
const bad = invalid.push(badSource, true);
show('bad complete', bad);
assert.equal(bad.meta.incomplete, false);
assert.deepStrictEqual(bad.meta.errors.map(({ code }) => code), ['type-mismatch']);

const cut = createStreamingParser(schema, library.root);
const truncated = cut.push(chunks.slice(0, 4).join(''), true);
show('cut complete', truncated);
assert.equal(truncated.meta.incomplete, true);
```

```sh
OPENUI_TELEMETRY_DISABLED=1 OPENUI_RUNTIME_TELEMETRY_ENABLED=0 node dashboard.mjs
```

## 実際の出力

```text
chunk 1 {"root":null,"incomplete":false,"unresolved":[],"errors":[{"code":"no-root","path":""}]}
chunk 2 {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false}]},"incomplete":false,"unresolved":["south"],"errors":[]}
chunk 3 {"root":{"title":"Seedling trays","partial":true,"readings":[{"zone":"North","trays":4,"partial":true}]},"incomplete":true,"unresolved":[],"errors":[{"code":"missing-required","path":"/trays"}]}
chunk 4 {"root":{"title":"Seedling trays","partial":true,"readings":[{"zone":"North","trays":4,"partial":true},{"zone":"South","trays":7,"partial":true}]},"incomplete":true,"unresolved":[],"errors":[]}
chunk 5 {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false},{"zone":"South","trays":7,"partial":false}]},"incomplete":false,"unresolved":[],"errors":[]}
complete {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false},{"zone":"South","trays":7,"partial":false}]},"incomplete":false,"unresolved":[],"errors":[]}
batch {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false},{"zone":"South","trays":7,"partial":false}]},"incomplete":false,"unresolved":[],"errors":[]}
trees match
bad complete {"root":{"title":"Seedling trays","partial":false,"readings":[]},"incomplete":false,"unresolved":[],"errors":[{"code":"type-mismatch","path":"/trays"}]}
cut complete {"root":{"title":"Seedling trays","partial":true,"readings":[{"zone":"North","trays":4,"partial":true},{"zone":"South","trays":7,"partial":true}]},"incomplete":true,"unresolved":[],"errors":[]}
```

## 各段階で何を表示できるか

`chunk 1`では`north`が定義されていますが、エントリーポイントがないため`root`は`null`となり、`no-root`が記録されます。`chunk 2`では`root`が得られ、北側の行を表示できるデータが入ります。呼び出しは閉じているので`partial`と`incomplete`は`false`で、未定義の`south`は`unresolved`に残ります。

`chunk 3`で`south`の定義が始まると、`unresolved`は空になります。文字列は`"Sou`で途切れ、必須の`trays`がないため`missing-required`が記録されます。`chunk 4`では南側の行も得られ、エラー配列は空になります。閉じ括弧の`)`がまだ届いていないため、`incomplete`と出力されたノードの`partial`は`true`です。

`chunk 5`で閉じ括弧が届き、`incomplete`と`partial`は`false`になります。ここではまだ終了シグナルを渡していません。その後、`complete`の`root`全体を同じテキストから得た`batch`のツリーと`assert.deepStrictEqual`で比較し、この入力では一致することを確認しました。

`bad complete`では括弧が閉じていますが、`trays`に`"seven"`を渡しているため`type-mismatch`が残ります。パーサーは無効な行を除き、`Bench`を残します。`cut complete`は閉じ括弧がないまま終了を伝えた別の入力です。`errors`は空で両方の行が得られても、`incomplete`は`true`のままです。

この読み取り専用ダッシュボードでは、`root`が得られた時点で暫定表示を始め、終了時の`incomplete`、`unresolved`、`errors`を使って最終状態を判断できます。今回の確認範囲は、固定した合成断片から得られるパーサーのツリーと診断です。ブラウザーでのウィジェット表示、モデルがスキーマに従う確度、値が業務ルールを満たすかどうかは対象外です。
