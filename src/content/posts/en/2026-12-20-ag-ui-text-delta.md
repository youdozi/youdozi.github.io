---
{
  "language": "en",
  "translationKey": "2026-12-20-ag-ui-text-delta",
  "routeSlug": "2026-12-20-ag-ui-text-delta",
  "title": "Why only the last character survives in an AI chat — replaying AG-UI deltas",
  "description": "Reproduce three results from one stream in Node.js and separate AG-UI event shape checks from message lifecycle checks.",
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
  "reviewScope": "Checked the AG-UI event documentation and replayed synthetic messages and invalid sequences on Node.js 22.17.0.",
  "reviewSources": [
    "https://docs.ag-ui.com/concepts/events",
    "https://github.com/ag-ui-protocol/ag-ui",
    "https://www.npmjs.com/package/@ag-ui/core/v/1.0.5"
  ]
}
---

A laughing reply appears as a lone exclamation mark. Suppose the server sent `ha`, `ha`, then `!`. Replacing the bubble on every update leaves `!`. Removing repeated strings produces `ha!`. The intended reply is `haha!`.

## Does repeated text mean a duplicate?

In the [AG-UI event guide](https://docs.ag-ui.com/concepts/events), `delta` in `TEXT_MESSAGE_CONTENT` is the text to append. The `messageId` tells you which bubble to update. Both copies of `ha` belong to the same message. That alone gives no evidence of a retransmission.

![Open m1, append ha, ha and ! in order, then close it with haha!](/assets/img/architecture/2026-12-20-ag-ui-text-delta-en.svg)

## Assemble one message three ways

In an empty folder, install the [official SDK](https://github.com/ag-ui-protocol/ag-ui) and Zod for schema validation. Save the code below as `replay.mjs`. After installation the example needs no API key or model server.

```sh
npm install --ignore-scripts --save-exact @ag-ui/core@1.0.5 zod@3.25.76
```

`last` overwrites the previous value, `unique` removes repeated strings and `text` appends each delta. The first two variables demonstrate common display bugs.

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

### Output observed on Node.js 22.17.0

```text
replace | dedup | append
! | ha! | haha!
shape: true
no open message
wrong message
incomplete
```

![Three assembly results and errors for a missing start, mismatched ID and missing end](/assets/img/architecture/2026-12-20-ag-ui-text-delta-terminal.png)

## Why can a valid event fail?

The same content produces both `shape: true` and `no open message`. The SDK checks the shape of one event. Our replay function refuses to append it because no message has started.

The second failure sends a chunk for m2 after opening m1. The last test omits only the end event after the exclamation mark arrives. The bubble already says `haha!`, but saving a completed reply would be premature. Keep the partial text and completion status separate so the UI can offer a retry.

This lab handles START, CONTENT and END for one message. The error strings come from the example. We did not test reconnects or live model responses. For replay detection, check the server’s event identifiers or resume contract first.

[Related · Get your first model response with Spring AI ChatClient](/en/posts/2026-12-06-spring-ai-chatclient/)
