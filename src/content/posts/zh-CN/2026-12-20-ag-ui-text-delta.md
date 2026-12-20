---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-ag-ui-text-delta",
  "routeSlug": "2026-12-20-ag-ui-text-delta",
  "title": "为什么 AI 回复只剩最后一个字符？用 AG-UI 的 delta 拼接流式消息",
  "description": "用 Node.js 重现同一段回复的三种显示结果，区分 AG-UI 事件格式校验和消息顺序检查。",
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
  "reviewScope": "核对 AG-UI 事件文档，在 Node.js 22.17.0 中重放模拟消息并验证顺序错误。",
  "reviewSources": [
    "https://docs.ag-ui.com/concepts/events",
    "https://github.com/ag-ui-protocol/ag-ui",
    "https://www.npmjs.com/package/@ag-ui/core/v/1.0.5"
  ]
}
---

一条带笑声的回复，屏幕上却只剩一个感叹号。假设服务器依次发来了 `ha`、`ha` 和 `!`。每次覆盖气泡里的文字只会留下 `!`，对字符串去重则变成 `ha!`。这里应该显示的是 `haha!`。

## 相同的文字一定是重复发送吗？

根据 [AG-UI 事件文档](https://docs.ag-ui.com/concepts/events)，`TEXT_MESSAGE_CONTENT` 中的 `delta` 是本次要追加的文字。`messageId` 指明要更新哪个气泡。两段 `ha` 属于同一条消息，仅凭这一点无法判断第二段是重传。

![打开消息 m1，依次追加 ha、ha 和 !，结束时显示 haha!](/assets/img/architecture/2026-12-20-ag-ui-text-delta-zh-CN.svg)

## 用三种方式拼接同一条消息

在空目录中安装[官方 SDK](https://github.com/ag-ui-protocol/ag-ui) 和校验所需的 Zod。将下面的代码保存为 `replay.mjs`。安装完成后，无需 API 密钥或模型服务器即可运行。

```sh
npm install --ignore-scripts --save-exact @ag-ui/core@1.0.5 zod@3.25.76
```

`last` 覆盖旧值，`unique` 对字符串去重，`text` 依次追加每个片段。保留前两种写法是为了重现常见的显示错误。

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

### Node.js 22.17.0 实测输出

```text
replace | dedup | append
! | ha! | haha!
shape: true
no open message
wrong message
incomplete
```

![三种拼接结果以及缺少开始事件、ID 不匹配、缺少结束事件时的输出](/assets/img/architecture/2026-12-20-ag-ui-text-delta-terminal.png)

## 格式正确为什么还会失败？

`shape: true` 和紧接着的 `no open message` 针对内容相同的片段。SDK 校验的是单个事件的格式。示例中的 replay 函数发现消息尚未开始，因此拒绝追加文字。

第二次失败是在打开 m1 后收到 m2 的片段。最后一次只去掉了感叹号之后的结束事件。即使气泡里已经显示 `haha!`，也不应将它保存为已完成的回复。界面可以分别记录已收到的文字和完成状态，以便提示用户重试。

本实验只处理一条消息的 START、CONTENT 和 END。错误提示由示例代码定义。未测试网络重连或真实模型响应。如果需要识别重传，请先确认服务器提供的事件标识或恢复规则。

[相关阅读 · 用 Spring AI ChatClient 获取第一条模型回复](/zh-CN/posts/2026-12-06-spring-ai-chatclient/)
