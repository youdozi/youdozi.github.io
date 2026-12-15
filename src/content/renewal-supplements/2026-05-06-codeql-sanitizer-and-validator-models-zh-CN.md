---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

## 根据数据流选择模型

假设一个 Python Web 应用使用两个辅助函数。第一个函数对要显示在 HTML 中的文本做转义，用 `barrierModel` 描述返回值在目标查询中的行为。第二个函数按允许列表检查重定向路径，用 `barrierGuardModel` 指定在哪条分支中可以把原始参数视为已验证。

| 示例 | 预期行为与模型范围 |
| --- | --- |
| 显示文本 `A & B` | 函数返回 `A &amp; B`，页面显示原文本。目标 HTML 查询停止跟踪转义后返回值的数据流，仍跟踪原始参数及其他查询类型的数据流。 |
| 允许的路径 `/help` | 应用可以在 `true` 分支把原始路径用于重定向。重定向查询只在这条分支中把参数视为已验证。 |
| 不允许的路径 `/other` | 应用必须在 `false` 分支中先拒绝请求。这条分支上的参数在分析中仍不可信。 |

GitHub 在 2026 年 4 月 21 日的公告中将 4 月 15 日发布的 CodeQL 2.25.2 列为当时的最低版本。公告涵盖 C/C++、C#、Go、Java/Kotlin、JavaScript/TypeScript、Python、Ruby 和 Rust。自 10 月 20 日发布的 2.27.3 起，数据扩展除 YAML 外也支持 JSON。先在语言指南中确认参数与返回值的位置，以及模型适用的查询类型，再查看分析日志，核对任务实际使用的 CLI 版本和加载的模型包。上表是根据官方文档推导的预期流程。本文未运行示例应用，也未执行 CodeQL 分析。

[Python 建模指南](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/) · [4 月 21 日公告](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [CodeQL 2.25.2](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [CodeQL 2.27.3](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[5 月 6 日文摘中的 CodeQL 条目（韩语）](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
