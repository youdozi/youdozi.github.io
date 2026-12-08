---
{
  "title": "如何相信 AI 写的 Rust 代码？Google Anneal 的形式化验证",
  "description": "了解 Google Anneal 如何把 Rust 代码与 Lean 4 证明关联起来、为什么需要人工审查规约，以及 Alpha 版的支持范围。",
  "language": "zh-CN",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "依据 Google 官方仓库的提交 874f2bb 核对了 README、Alpha 指南、验证架构、验证原则和威胁模型。zero() 的验证结果来自官方指南，未另行运行示例。",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

假设你让 AI 写一个接收两个数并返回较大值的函数。测试用到的输入全部通过了。要确认函数对所有可能的输入都满足要求，还需要什么？

Google 开源的 Alpha 版工具 **Anneal** 让你可以对 Rust 代码提出这个问题。它用 Lean 4 检查待验证的函数是否避免了未定义行为，并满足开发者明确写出的条件。AI 可以参与编写证明，由 Lean 内核检查证明是否成立。 [Google Anneal 官方仓库](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## 证明不变，改了函数会怎样？

官方指南有一个证明 `zero()` 返回 `0` 的示例。下面是示例提供的 Rust 函数。

```rust
pub fn zero() -> u64 {
    0
}
```

官方指南在 x86-64 Linux 上使用固定版本的工具验证示例，然后将函数返回值改为 `1`，继续检查同一份规约和证明。按指南记录，原版通过函数级验证，修改后会得到 `[FAIL]`（退出码 `1`）。这是因为待证明的命题包含从实际源代码捕获的函数行为。 [官方 Alpha 指南中的示例](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![从 zero() 的 Rust 源代码获取 MIR，再由 Lean 4 检查同一份规约和证明。返回 0 时通过，改为返回 1 时失败。](/assets/img/architecture/google-anneal-verification-zh-CN.svg)

Anneal 获取 Rust 编译器的中间表示 **MIR**，转换成 Lean 可以处理的形式。它依据编译器解释的分支和运算，检查证明确实满足所指定的规约。只有证明能成立于该命题，内核才会接受。AI 的解释再像回事，或是自行宣称验证已通过，也无法让验证通过。 [Anneal 的验证架构](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## 证明通过后，规约仍需要人工审查

回到求最大值的函数。如果规约只写**“结果是两个输入之一”**，始终返回第一个输入的函数也能满足。要表达预期行为，还需规定**“结果大于或等于每一个输入”**。如果实现和规约都由 AI 编写，审查时既要看证明是否通过，也要看规约是否准确表达了最初的要求。 [Anneal 威胁模型中的弱规约](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

证明也依赖验证工具方面的前提。获取 MIR 的代码必须正确，Lean 中使用的 Rust 行为模型必须适用于验证目标。Anneal 把正确性所依赖的组件和假设写入**可信计算基（TCB）**审计日志。查看验证结果时，你可以核对检查了哪些函数、采用了哪些构建设置，以及验证依据了哪些假设。官方文档称，全面自动报告所有需人工审查的项目的功能仍在开发中。 [项目的验证原则](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [Alpha 指南](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## 想试用的话，从小函数开始

截至 2026 年 12 月 9 日查阅的版本，Alpha 的默认配置可验证 **x86-64 Linux 上不含指针的标量 Rust 代码**的一个子集。处理整数或布尔值的小函数适合作为起点。实验性配置支持部分借用切片和裸指针用法，验证会拒绝不受支持的构造。项目尚未完成对其可信计算基的独立安全审计，并建议不要把 Alpha 验证结果当作生产环境的安全保证。 [Alpha 版的支持范围](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

如果日常 CI 已经运行测试和静态分析，可以选一个**能用一句话说清必要条件的函数**来试用 Anneal。把这个条件写入规约，再检查实现改变后证明是否依然通过。这样在审查 AI 改动的代码时，就能明确说出验证了什么。 [相关阅读 · 提升 AI 编写的 Java 代码质量](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*核对范围 · 依据 Google 官方仓库的提交 `874f2bb` 核对了 README、Alpha 指南、验证架构、验证原则和威胁模型。`zero()` 的验证结果来自官方指南，未另行运行示例。*
