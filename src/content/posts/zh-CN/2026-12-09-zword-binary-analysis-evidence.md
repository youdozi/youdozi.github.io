---
{
  "title": "从 GitHub 看 Zword — AI 对二进制文件的解释有什么依据？",
  "description": "了解如何用原始字节核对 Zword 的类 C 伪代码和 MCP 响应，以及分析与基准测试的覆盖范围。",
  "language": "zh-CN",
  "translationKey": "2026-12-09-zword-binary-analysis-evidence",
  "routeSlug": "2026-12-09-zword-binary-analysis-evidence",
  "kind": "post",
  "publishedAt": "2026-12-09T14:39:07+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "zword",
    "binary-analysis",
    "mcp",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "以 sai2fast/zword 的提交 13399e6 为准，核对了官方文档、MCP 服务器源码和测试，以及基准测试方法。未安装工具、运行二进制分析或重新测量性能。",
  "reviewSources": [
    "https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md"
  ]
}
---

如果手头只有可执行文件，AI 可能会说：“这个函数比较两个值。”要核查这句话，需要知道是从哪条指令看出比较的，以及函数名来自文件还是工具的推断。**Zword** 是一个用 Rust 编写的开源二进制分析引擎，旨在回答这类问题。它提供终端 CLI 和供 AI 智能体调用的 MCP 服务器，可用原始字节和文件偏移量核对分析结果。 [Zword 官方仓库](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## 从可执行文件到类 C 伪代码

Zword 读取 ELF、PE、Mach-O 等可执行文件格式，确定文件字节与内存地址的对应关系。随后它寻找函数和分支，并将不同 CPU 的指令转换成统一的中间表示。反编译器据此恢复变量、类型和控制流，再生成类 C 伪代码。项目文档中的全二进制分析覆盖的是 **所选分析配置下发现的函数**。按设计，工具会单独报告尚未探索的可执行区域和不确定的函数边界。 [Zword 架构文档](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

假设要审查团队构建的一个小工具的发布文件。伪代码里的 `if` 可以帮助快速理解分支结构。如果要找到这个分支在文件中的位置，就要查看指令和原始字节。变量名和类型可能在编译时丢失，即使伪代码读起来很顺畅，也不能据此断定这些名称和类型曾出现在源码中。Zword 的伪代码规范说明了如何用 `unknown`、`partial` 等标记表达无法恢复的值或行为。 [伪代码输出规范](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## 在 MCP 响应中区分观察和推断

MCP 服务器源码显示，从文件的符号或导出表读取的名称带有 `named_by`，工具推断出的名称带有 `name_inferred_from`。相关测试检查精简响应是否仍保留原始字节证据。响应被截断时，相应工具可用 `next_offset` 或 `next_call` 指明从哪里继续。这样，审查 AI 的解释时，就能区分 **文件中记录的事实、分析引擎恢复的结果和 AI 的解读**。尤其是某个条目没有出现在 `partial` 响应里，这不足以断定文件中也没有该条目。 [MCP 服务器实现](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

下图和伪代码概括了只读核查团队自行构建文件时的判断过程。把响应中的证据与原始文件里的对应字节核对。字符串仅用于说明核查结论，与实际 MCP 输出分开。

![如果原始字节支持该说法，支持范围限于已核对的字节。如果无法支持，partial 响应暂不下结论，其他情况标为尚未验证。](/assets/img/architecture/zword-evidence-review-zh-CN.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## 基准测试能说明什么

仓库记录了一次伪代码比较，以 Ghidra 12.2 的固定输出为基准，样本为 **从五个二进制文件中选出的 105 个函数**。其中一个函数因 Ghidra 超时而未评分。比较统计代码行数、嵌套深度和类型转换次数等与可读性有关的指标，行为验证则单列。输入与固定参考输出需在仓库外准备，智能体路径部分则在不运行模型的情况下重放已记录的工具调用。这些数字反映的是该样本的输出和验证范围。若要判断实际 AI 智能体的回答准确率，或在其他二进制文件上的性能，需要另行测量。 [基准测试结果](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [比较方法与输入条件](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

Zword 值得关注的是它的响应结构能显示 **AI 的解释可以核实到什么程度**。即使审查的是团队自己构建的小工具，只要能把解释中的说法追溯到原始字节，并看清哪些部分仍待确认，就有了作出判断的依据。

*核查范围 · 以 `sai2fast/zword` 的提交 `13399e6` 为准，核对了官方文档、MCP 服务器源码和测试，以及基准测试方法。未安装工具、运行二进制分析或重新测量性能。*
