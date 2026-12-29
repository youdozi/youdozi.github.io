---
{
  "language": "zh-CN",
  "translationKey": "2026-12-29-openui-lang-streaming",
  "routeSlug": "2026-12-29-openui-lang-streaming",
  "title": "OpenUI Lang 流式传输中，何时可以显示部分界面？",
  "description": "用固定的 OpenUI Lang 片段比较何时能得到可用的树、传输何时结束，以及语法和模式检查会报告什么。",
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
  "reviewScope": "将 OpenUI Lang 规范和 lang-core 的 README 与已安装的 1.4.3 版本的 README 及类型声明对照。在 macOS 上使用 Node.js 24.13.0 和 Zod 4.6.7 回放合成片段，验证逐段解析状态、正常结束时两种解析方式的树是否一致，以及结束后仍然存在的类型错误和未完成语法。浏览器组件渲染和模型质量不在测量范围内。",
  "reviewSources": [
    "https://github.com/thesysdev/openui",
    "https://www.openui.com/docs/openui-lang/specification",
    "https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md"
  ]
}
---

使用 `@openuidev/lang-core` `1.4.3` 时，只要在传输途中拿到 `root` 树，应用就可以用已有数据展示部分界面。在这个育苗托盘仪表板中，第二个片段就让北区数据进入了树。此时 `partial` 和 `incomplete` 都是 `false`，南区的引用仍未解析。传输结束后，仍可能留下截断的语法或模式错误。

OpenUI Lang 根据组件库的模式，将模型文本中的组件调用解析为树。规范将 `root` 定为入口，并允许引用之后才定义的名称。这个例子中的 `root` 同时引用先定义的 `north` 和稍后定义的 `south`。解析器 API 已对照 GitHub 上的 README、实际安装的 `1.4.3` 版本的 README 和类型声明核实。 [OpenUI Lang 规范](https://www.openui.com/docs/openui-lang/specification) · [lang-core README](https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md)

## 从片段到最终的树

![正常输入依次经历没有 root、只有北区读数、字符串截断与括号未闭合、两条读数齐全。传输结束后与一次性解析对照。另有两条已结束的输入，分别留下类型错误和未完成的语法。](/assets/img/architecture/2026-12-29-openui-lang-streaming-zh-CN.svg)

图中概括了每个片段到达后仪表板已有的数据。未闭合的字符串和缺少右括号的调用出现在不同的片段中。两条失败输入分别使用新的解析器实例。

## 在本地复现

在空目录中使用 Node.js `24.13.0` 和 npm `11.6.2`。跳过安装脚本可以避开软件包在安装时发送的遥测。软件包安装后，复现代码无需模型、凭据、用户数据或外部服务即可运行。

```sh
node --version
npm --version
npm init -y
npm install --save-exact --ignore-scripts --omit=optional --no-audit --no-fund \
  @openuidev/lang-core@1.4.3 zod@4.6.7
```

将以下代码保存为 `dashboard.mjs`。`Bench` 接收一个 `Reading` 数组。组件函数只返回 `null`，脚本不会调用渲染器。`push(chunk)` 追加下一个片段，`getResult(true)` 告知解析器传输已结束。`show` 打印 `root` 的标题和各行数据、每个节点的 `partial`，以及 `meta.errors` 中的 `code` 和 `path`。比较两棵树时使用未经处理的 `root`。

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

## 实际运行输出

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

## 每个阶段可以显示什么？

在 `chunk 1`，`north` 已定义，但没有入口，所以 `root` 是 `null`，解析器报告 `no-root`。在 `chunk 2`，`root` 已经包含显示北区读数所需的数据。调用已经闭合，所以 `partial` 和 `incomplete` 都是 `false`，而未定义的 `south` 仍在 `unresolved` 中。

在 `chunk 3`，`south` 的定义开始出现，`unresolved` 随之清空。字符串在 `"Sou` 处截断，必填的 `trays` 缺失，产生 `missing-required`。在 `chunk 4`，南区读数也已出现，错误数组为空。由于缺少右括号 `)`，`incomplete` 和输出节点的 `partial` 都是 `true`。

在 `chunk 5`，右括号到达，`incomplete` 和 `partial` 变为 `false`。此时脚本还未发出结束信号。随后，脚本用 `assert.deepStrictEqual` 比较 `complete` 的完整 `root` 和对同一段文本一次性解析得到的 `batch` 树，确认两者在本例中相同。

`bad complete` 的括号已经闭合，但 `trays` 收到的是 `"seven"`，因此留下 `type-mismatch` 错误。解析器丢掉不合格的一行，保留 `Bench`。`cut complete` 是一条缺少右括号却已标为结束的独立输入。即使两行都在且 `errors` 为空，`incomplete` 仍为 `true`。

对于这个只读仪表板，应用可以在 `root` 出现后开始临时展示，传输结束后再用 `incomplete`、`unresolved` 和 `errors` 决定最终状态。实验验证的是固定合成片段产生的解析树和诊断结果。浏览器中的组件显示效果、模型遵循模式的可靠性，以及数据值是否符合业务规则，都在本实验范围之外。
