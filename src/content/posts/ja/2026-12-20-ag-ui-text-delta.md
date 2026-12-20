---
{
  "language": "ja",
  "translationKey": "2026-12-20-ag-ui-text-delta",
  "routeSlug": "2026-12-20-ag-ui-text-delta",
  "title": "AI の返答が最後の1文字しか残らないのはなぜ？ AG-UI の delta をつなぐ実験",
  "description": "同じ返答が3通りに表示される現象を Node.js で再現し、AG-UI のイベント形式とメッセージの順序を別々に検証します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "ag-ui",
    "javascript",
    "streaming",
    "nodejs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T22:34:59+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "AG-UI のイベント仕様を確認し、Node.js 22.17.0 で模擬メッセージの組み立てと順序エラーを再現しました。",
  "reviewSources": [
    "https://docs.ag-ui.com/concepts/events",
    "https://github.com/ag-ui-protocol/ag-ui",
    "https://www.npmjs.com/package/@ag-ui/core/v/1.0.5"
  ]
}
---

笑い声を含む返答が、画面では感嘆符だけになりました。サーバーから届くと仮定するのは `ha`、`ha`、`!` の順です。吹き出しの中身を毎回上書きすると `!` だけが残り、同じ文字列を取り除くと `ha!` になります。期待する表示は `haha!` です。

## 同じ文字列が届いたら再送なのか

[AG-UI のイベント仕様](https://docs.ag-ui.com/concepts/events)では、`TEXT_MESSAGE_CONTENT` の `delta` は今回追加するテキストです。`messageId` は更新先の吹き出しを示します。2つの `ha` が同じメッセージに属するという情報だけでは、再送かどうかは判定できません。

![m1 を開始し、ha、ha、! の順に連結して haha! で終了する流れ](/assets/img/architecture/2026-12-20-ag-ui-text-delta-ja.svg)

## 1つのメッセージを3通りに組み立てる

空のディレクトリで[公式 SDK](https://github.com/ag-ui-protocol/ag-ui) と検証用の Zod をインストールします。下のコードを `replay.mjs` として保存してください。インストール後の実行には API キーもモデルサーバーも不要です。

```sh
npm install --ignore-scripts --save-exact @ag-ui/core@1.0.5 zod@3.25.76
```

`last` は上書き、`unique` は重複する文字列の除去、`text` は受信順の連結です。最初の2つは表示の不具合を再現するために残しました。

```js
import { EventType as T } from "@ag-ui/core";
import { EventSchema } from "@ag-ui/core/schemas";

const start = { type: T.TEXT_MESSAGE_START, messageId: "m1", role: "assistant" };
const part = delta => ({ type: T.TEXT_MESSAGE_CONTENT, messageId: "m1", delta });
const end = { type: T.TEXT_MESSAGE_END, messageId: "m1" };
const stream = [start, part("ha"), part("ha"), part("!"), end];

function replay(events) {
  let active;
  let started = false;
  let text = "";
  let last = "";
  const unique = new Set();

  for (const raw of events) {
    const e = EventSchema.parse(raw);
    if (e.type === T.TEXT_MESSAGE_START) {
      if (started) throw Error("second start");
      started = true;
      active = e.messageId;
      continue;
    }
    if (active === undefined) throw Error("no open message");
    if (active !== e.messageId) throw Error("wrong message");
    if (e.type === T.TEXT_MESSAGE_CONTENT) {
      last = e.delta;
      unique.add(e.delta);
      text += e.delta;
    } else if (e.type === T.TEXT_MESSAGE_END) {
      if (!text) throw Error("empty message");
      active = undefined;
    } else {
      throw Error("unexpected event");
    }
  }
  if (active !== undefined || !text) throw Error("incomplete");
  return [last, [...unique].join(""), text];
}

console.log("replace | dedup | append");
console.log(replay(stream).join(" | "));
console.log("shape:", EventSchema.safeParse(part("ha")).success);
for (const test of [[part("ha")], [start, { ...part("ha"), messageId: "m2" }],
                    stream.slice(0, -1)]) {
  try { replay(test); }
  catch (error) { console.log(error.message); }
}
```

```sh
node replay.mjs
```

### Node.js 22.17.0 で確認した出力

```text
replace | dedup | append
! | ha! | haha!
shape: true
no open message
wrong message
incomplete
```

![3通りの組み立て結果と、開始イベントの欠落、ID の不一致、終了イベントの欠落を示す実行画面](/assets/img/architecture/2026-12-20-ag-ui-text-delta-terminal.png)

## 形式が正しくても失敗する理由

`shape: true` と直後の `no open message` は同じ内容の断片に対する結果です。SDK はイベント単体の形式を検証します。例の replay 関数は開始イベントを受け取っていないため、テキストの追加を拒みます。

2つ目の失敗は m1 の開始後に m2 の断片を渡した場合です。最後は感嘆符まで受け取った後の終了イベントだけを省きました。吹き出しに `haha!` と表示されても、完了した返答として保存するのは早すぎます。受信済みの文字列と完了状態を分けて管理すると、画面に再試行の案内を出せます。

この実験は1つのメッセージの START、CONTENT、END だけを扱います。エラー文はサンプル独自のものです。再接続や実際のモデル応答は検証していません。再送を判別する場合は、サーバーが提供するイベント識別子や再開の規則を先に確認してください。

[関連記事 · Spring AI ChatClient で最初のモデル応答を受け取る](/ja/posts/2026-12-06-spring-ai-chatclient/)
