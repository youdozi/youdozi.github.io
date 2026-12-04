---
{
  "title": "Declare 与 AI 生成的界面：编译器能检查到哪一步？",
  "description": "通过点击计数器了解 Declare 如何更新依赖状态的属性，以及编译后 declare-verify 能检查哪些行为和画面。",
  "language": "zh-CN",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "本文以提交 91a0be6 为准，对照了语言指南、编译器和运行时源码、日历示例及验证工具文档。没有运行示例，也没有测量性能或无障碍表现。",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

AI 可以很快生成按钮和页面，但状态变化时哪些元素会一起更新，仍然需要确认。David Temkin 开发的 Declare 是一门面向界面的专用语言，用于描述界面结构、状态和依赖状态的属性。界面写在 `.declare` 文件中，事件处理和计算使用 TypeScript。编译器检查界面中声明的关系，另一个验证工具会操作运行中的应用，检查它的状态和显示效果。 [Declare 仓库](https://github.com/davidtemkin/declarelang)

## 点击按钮后，哪些内容会更新？

下面的计数器改自 Declare 语言指南的示例。`App` 是界面的根元素，`count: number = 0` 声明了一个初始值为 0 的数值状态。方括号 `[...]` 把属性、事件处理函数和子元素组织在一起。`View` 将按钮和文本纵向排列。`onClick() { ... }` 的花括号内是点击时执行的 TypeScript 代码。`text = { ... }` 的花括号内是一个表达式，它读取 `app.count` 来生成显示文案。 [语言指南中的计数器示例](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "再点一次",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `点击次数：${app.count}` }
        ]
    ]
]
```

![点击按钮会触发 onClick，让 count 加一。运行时重新计算 Text.text，界面随即显示新的点击次数。](/assets/img/architecture/declare-counter-zh-CN.svg)

第一次点击后，`count` 从 0 变为 1。运行时重新计算依赖这一数值的 `Text.text`，预期显示“点击次数：1”。`text = { ... }` 内的表达式是由运行时维护的约束（constraint）。如果按钮是否可用或提示文案也读取相同的状态，这些属性也会随之更新。一条路径使用编译器预先连接的依赖关系，另一条路径跟踪表达式运行时实际读取的值。 [编译器源码](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [响应式运行时源码](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

官方日历使用同一种模型。日、周、月、年视图共用同一显示区域，可连续平移和缩放。计数器的状态改变显示文案，日历的拖动状态和缩放值则决定视图的位置和可见范围。 [日历演示](https://davidtemkin.github.io/declarelang/apps/calendar/), [日历源码](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## 编译通过之后，还要检查什么？

`declare-verify` 从开销最小的检查开始，遇到第一次失败就停止。它先检查语法和类型，再启动应用。提供脚本后，还能检查真实输入带来的变化，并对比指定的画面状态。 [declare-verify 文档](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| 阶段 | 检查内容 |
| --- | --- |
| 1–3 结构、名称解析和分析 | 语法错误、无法解析的名称、类型错误等 |
| 4 应用启动 | 初始界面能否打开、可见文本是否溢出或被截断，以及触控模式下操作目标是否过小 |
| 5 行为 | 脚本中的点击或拖动能否让应用进入预期状态 |
| 6 画面对比 | 指定的画面状态是否与基准图像一致 |

应用能顺利启动，并不能说明把日程拖到另一天之后，保存的日期也会更新。这项要求要用行为脚本检查。启动时看不到的界面也要在脚本中主动打开。实时 Inspector 可以追踪某个值来自哪个表达式和哪些输入。把发现的问题写进验证脚本，就能检查它是否再次出现。 [Declare 官方网站](https://davidtemkin.github.io/declarelang/)

## 什么样的项目适合试用 Declare？

如果多个 UI 属性都依赖同一份状态，小型设置页面或交互原型很适合用来试验。可以选一块面板，包含状态切换、键盘操作和窄屏布局，然后看看 AI 修改后能否用同一份脚本检查这三项。用于实际应用前，还要在目标渲染器上检查焦点和屏幕阅读器的表现。项目支持 DOM 和 Canvas 渲染，并将 WebGPU 和原生 macOS 列为实验性方案。仓库采用 MIT 许可证。 [Declare 仓库](https://github.com/davidtemkin/declarelang), [无障碍指南](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [MIT 许可证](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

官方网站展示了用 Declare 和 React 实现同一份购票需求的案例。这是项目公开的一次对比，数字反映的是该项任务的结果。团队评估时，可以关注哪些需求能够写成检查项，以及 AI 修改后哪些行为可以再次验证。 [Declare 官方网站](https://davidtemkin.github.io/declarelang/)

本文以提交 91a0be6 为准，对照了语言指南、编译器和运行时源码、日历示例及验证工具文档。没有运行示例，也没有测量性能或无障碍表现。

相关阅读 — [改进 AI 生成的 Java 代码](/zh-CN/posts/2026-12-04-ai-java-code-quality/)
