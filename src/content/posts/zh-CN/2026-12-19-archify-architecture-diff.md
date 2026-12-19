---
{
  "title": "用 Archify 对比代码变更前后的架构",
  "description": "运行加入内存队列前后的 JavaScript 预览任务，用 Archify v3.4.0 比较架构图，找出遗留的直接调用箭头。",
  "language": "zh-CN",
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
  "reviewScope": "在本地运行了 JavaScript 断言和 Archify v3.4.0 的渲染及比较命令，在 Chrome 中检查了生成的 HTML，并测试了故意保留的旧箭头。"
}
---
加入队列后，`submit()` 还会直接生成预览吗？这个练习中，直接调用版返回 `preview:photo-1`。队列版返回 `queued:photo-1`，随后调用的 `runWorker()` 才会生成预览。Archify v3.4.0 可以显示两个架构快照的差异。箭头是否符合实际执行路径，需要用源码和断言来核对。[Archify v3.4.0 发布页](https://github.com/tt-a1i/archify/releases/tag/v3.4.0)

[以订单 API 为例的 Archify 指南](/zh-CN/posts/2026-12-06-archify-guide/)介绍了如何选择图表并引用源码。这里会运行预览任务的两个版本，再在变更后的图中保留一条旧箭头，看看它如何产生误导。

## 运行预览任务的两个版本

准备一个空目录和 Node.js。示例在 Node.js 24.13.0 上运行，只使用内置模块。将第一段代码保存为 `before.mjs`，第二段保存为 `after.mjs`。

![两个版本的预览流程。变更前，submit 调用渲染器并返回预览。变更后，submit 将 ID 放入队列并返回入队结果。工作函数渲染取出的 ID，队列为空时返回 undefined。](/assets/img/architecture/2026-12-19-archify-architecture-diff-zh-CN.svg)

队列是同一进程内的数组。脚本显式调用工作函数，以控制执行时机。示例未模拟后台调度或持久化投递。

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

以下是所有断言通过时的实际输出。

```text
submit -> preview:photo-1
submit -> queued:photo-1
worker -> preview:photo-1
worker (empty) -> undefined
```

`rendered` 是测试用来记录渲染调用的数组。`submit()` 返回时它仍为空。工作函数处理任务后，再检查一次空队列，数组中也只有一个 ID。即使 `submit()` 仍返回 `queued:photo-1`，提前渲染也会导致这些断言失败。

## 生成并比较架构快照

将下面的代码保存为 `snapshots.mjs`。脚本显式定义组件、箭头和标签。两个版本都保留 `submit` 和 `render` 的组件 ID，方便 Archify 配对。每条连接也有固定 ID。`dequeue` 箭头沿任务的传递方向，从数组指向工作函数。调用 `shift()` 的是工作函数。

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

在同一目录运行以下命令。这个示例直接使用检出的发行版 CLI。打开 `before.html` 和 `after.html` 可以分别查看两张图。打开 `preview-delta.html`，可以在同一页切换 **Before**、**Delta** 和 **After**。[官方命令和示例](https://github.com/tt-a1i/archify/blob/v3.4.0/README_EN.md#choose-the-right-diagram) · [架构快照比较](https://github.com/tt-a1i/archify/blob/v3.4.0/archify/references/pr-review.md)

```bash
git clone --depth 1 --branch v3.4.0 https://github.com/tt-a1i/archify.git
node snapshots.mjs
node archify/archify/bin/archify.mjs render architecture before.json before.html
node archify/archify/bin/archify.mjs render architecture after.json after.html
node archify/archify/bin/archify.mjs compare architecture before.json after.json preview-delta.html --json
```

实际比较结果为 `ok: true`，`proofLevel: "authored"`。新增了两个组件和三条连接，移除了 ID 为 `direct` 的一条连接。下面的 PNG 是在 Chrome 中截取的 Delta 视图。界面把组件和连接合计，显示新增 **5 项**、移除 **1 项**。

![Archify Delta 视图突出显示新增的队列、工作函数和三条箭头。计数器显示新增五项、移除一项。](/assets/img/architecture/2026-12-19-archify-architecture-diff-delta.png)

## 用代码核对变更的箭头

| 图中的连接 | 在代码和测试中核对的内容 |
| --- | --- |
| 移除 `direct` | `before.mjs` 中的 `submit()` 返回 `renderPreview(id)`。`after.mjs` 对同一个测试输入返回 `queued:photo-1`，此时 `rendered` 为空。 |
| 新增 `enqueue` | `submit()` 调用 `jobs.push(id)`。测试在调用工作函数前检查数组。 |
| 新增 `dequeue` 和 `worker-render` | `runWorker()` 用 `jobs.shift()` 取出 ID，只在取得 ID 时调用 `renderPreview(id)`。第二次调用工作函数返回 `undefined`。 |

要复现错误的图，将 `after.json` 复制为 `wrong.json`，并把 `before.json` 的 `direct` 条目追加到副本的 `connections` 数组。将比较命令的第二个输入和输出分别改为 `wrong.json` 和 `wrong-delta.html`。实际运行时，Archify 仍返回 `ok: true`，但移除的连接数降为零。**After** 视图里的直接调用箭头指向一次在 `after.mjs` 中从未发生的调用。查看 `submit()` 的函数体和检查 `rendered` 为空的断言，就能找出这条错误连线。

Archify 校验并比较编写好的 JSON。源码与箭头的对应关系由人工核对，行为断言由 Node.js 执行。在代码评审中使用架构图时，可以同时做这两项检查。
