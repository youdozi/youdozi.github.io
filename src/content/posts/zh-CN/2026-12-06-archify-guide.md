---
{
  "title": "Archify 使用指南：绘制可追溯到代码依据的架构图",
  "description": "了解 Archify v3.3.5 如何依据代码绘图，以及订单创建 API 的示例提示词和评审要点。",
  "language": "zh-CN",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "验证范围。对照了 2026 年 12 月 6 日发布的 v3.3.5 的文档、示例 JSON 和生成的 HTML 源码。上面的提示词是使用示例。本次核对未安装 Archify、未生成新的图表，也未在浏览器中验证图表交互。",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

给团队成员画图解释订单 API 的结构时，往往会先在控制器和数据库之间画一条箭头。评审时，真正重要的问题才会浮现：订单究竟在哪里保存？支付失败后会走哪个分支？**Archify 是一项开源技能。它根据 AI 编程智能体读取的代码和配置生成交互式 HTML，方便查看组件及其连接。** 对于依据代码绘制的图，还可以记录作为依据的提交和文件。[Archify 仓库](https://github.com/tt-a1i/archify) · [仓库依据编写指南](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## 智能体读取结构，渲染器生成图表

Archify 可以搭配 Claude Code、Codex CLI、Cursor、OpenCode 等工具。智能体读取需求或代码仓库，将组件与连接写成 **JSON 中间表示（IR）**。渲染器根据这份 JSON 生成 HTML。`finalize` 会依次完成模式校验、HTML 生成、产物检查和浏览器检查，再交付结果。[Archify 技能定义](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [产物验证约定](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![通过各项检查后完成交付的流程. 需求或代码仓库 → 智能体编写 JSON IR → 校验模式 → 生成 HTML → 检查产物 → 在浏览器中检查 → 交付交互式 HTML.](/assets/img/architecture/archify-guide-zh-CN.svg)

官方示例包含描述 Archify 本身的 JSON，也提供了对应的渲染版 HTML。查看 `v3.3.5` 的示例 JSON，可以看到 11 个 `components` 和 10 个 `connections`。对应 HTML 的脚本内嵌在文件里，没有使用外部 `src` 的脚本标签。根据官方文档，读者无需安装 Archify 就能在浏览器中打开 HTML。访问外部文档链接需要联网。[示例 JSON](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [对应的 HTML](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [官方演示](https://archify.si/)

## 先确定图要回答的问题

Archify 支持十种图表。同样是订单功能，选哪种图取决于读者想了解什么。[图表类型与模式](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| 想了解的问题 | 适合的图表 | 图中应包含的内容 |
|---|---|---|
| 订单功能位于哪个服务，依赖哪些组件？ | 架构图 | 订单 API、服务、数据存储层、外部集成与边界 |
| 收到一笔订单后，按什么顺序调用？ | 时序图 | 调用顺序、成功响应、失败分支 |
| 订单在什么条件下转为已取消状态？ | 状态转换图 | 转换条件、重试、终止状态 |
| 订单与订单明细如何关联？ | ERD | 主键、外键以及关系的基数 |

如果需要一起回答多个问题，可以用 **Explainer** 把结论、表格、代码和图放进同一份 HTML。要查看仓库里的循环依赖或耦合情况，可以用 **Architecture Diagnosis**。在 PR 评审中解释发生变化的调用路径，可以用 **PR walkthrough**。[Archify 官方 README](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## 练习示例 · 绘制订单创建 API 的一条路径

按照官方安装指南，把 Archify 添加到正在使用的智能体。如果想先在一个项目中试用，可以将安装范围限定为该项目。安装后，可以先挑选一个便于评审的入口，例如订单创建，再考虑绘制整个仓库。下面是可用于 Spring Boot 仓库的示例提示词。[官方安装指南](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
请用 Archify 为这个仓库的订单创建 API 绘制时序图。

以当前提交为准，从订单创建端点开始，追踪订单的保存位置，再追踪到
HTTP 响应。请包含正常流程以及一个能在代码中核实的失败分支。

为每个主要调用和分支链接对应的依据文件与行号范围。
如果有外部支付调用，请找到实际发起调用的代码。
如果只有配置，或者无法确认实现，请在图中标明。

只读取应用代码，不要修改。请交付图表的 JSON 和 HTML。
```

拿到图后，**先把两条箭头与源代码对照**。第一条是保存订单的箭头，确认它指向实际执行写入的方法或 SQL。第二条是失败路径，确认触发条件和返回结果都与代码一致。Archify 的指南要求将依据关联到具体提交。如果还需要解释未提交的改动，要另外核对哪些部分对应当前工作树里的代码。[仓库依据编写指南](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## 图表通过了哪些检查，评审时还要核实什么

检查通过，说明产物满足模式与渲染要求。如果团队要把这张图作为设计依据，还需要核实引用的代码在实际配置下是否会被调用，以及图中是否完整展示了保存和失败分支。例如，配置中可能注册了支付客户端。要确认订单创建流程是否实际调用它，需要打开对应的调用位置查看。[产物验证约定](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [调用路径依据编写指南](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*验证范围。对照了 2026 年 12 月 6 日发布的 `v3.3.5` 的文档、示例 JSON 和生成的 HTML 源码。上面的提示词是使用示例。本次核对未安装 Archify、未生成新的图表，也未在浏览器中验证图表交互。* [v3.3.5 发布页](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
