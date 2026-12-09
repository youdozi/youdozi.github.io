---
{
  "title": "Zword on GitHub — What backs up an AI explanation of a binary?",
  "description": "How to trace Zword’s C-like pseudocode and MCP replies back to original bytes, and what its analysis and benchmarks cover.",
  "language": "en",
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
  "reviewScope": "I checked the official documentation, MCP server source and tests, and benchmark methodology at commit 13399e6 of sai2fast/zword. I did not install Zword, run binary analysis, or rerun the benchmarks.",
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

Given only an executable, an AI might say, “This function compares two values.” To check that answer, you need to know which instruction shows the comparison and whether the function name came from the file or was inferred. **Zword** is an open-source binary analysis engine written in Rust and designed to answer questions like these. It provides a command-line interface and an MCP server for AI agents, with analysis results that can be checked against original bytes and file offsets. [Official Zword repository](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## From an executable to C-like pseudocode

Zword reads executable formats such as ELF, PE, and Mach-O and maps file bytes to memory addresses. It then identifies functions and branches and lifts CPU-specific instructions into a common intermediate representation. The decompiler uses that representation to recover variables, types, and control flow and render C-like pseudocode. In the project documentation, whole-binary analysis covers **the functions discovered under the selected analysis profile**. The design calls for reporting unexplored executable ranges and uncertain function boundaries separately. [Zword architecture](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

Say you are reviewing a release build of a small utility your team wrote. An `if` in the pseudocode makes the branch easy to read. To locate it in the actual file, look at the instruction and the original bytes. Compilation can discard variable names and types, so readable pseudocode alone cannot establish that those names and types appeared in the source. Zword’s pseudocode specification describes markers such as `unknown` and `partial` for values or behavior it could not recover. [Pseudocode semantics](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## Separate observation from inference in MCP replies

The MCP server source shows `named_by` on names read from the file’s symbols or export tables and `name_inferred_from` on names the tool inferred. Tests check that original-byte evidence survives in compact replies. Depending on the tool, a cut-off reply can provide `next_offset` or `next_call` to indicate where to continue. That gives reviewers a way to distinguish **what the file records, what the engine recovers, and what the AI interprets**. In particular, a missing item in a `partial` reply leaves too little evidence to conclude that the file lacks it. [MCP server implementation](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

The diagram and pseudocode summarize a read-only review of a claim about a file your team built. Check the reply’s evidence against the corresponding bytes in the original file. The strings illustrate review judgments and are separate from MCP output.

![When the original bytes in a Zword reply support a claim, the claim is supported for the bytes checked. Otherwise, leave it unresolved for a partial reply and unverified for other replies.](/assets/img/architecture/zword-evidence-review-en.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## What the benchmark covers

The repository reports a pseudocode comparison using a frozen Ghidra 12.2 reference and **105 functions selected from five binaries**. One function went unscored after Ghidra timed out. The comparison counts readability metrics such as line count, nesting depth, and casts, and checks behavior separately. The inputs and frozen reference outputs are prepared outside the repository. The agent-route portion replays recorded tool calls without a model. The figures describe this sample’s output and the scope of the checks. Measuring the accuracy of a live AI agent’s answers or performance on other binaries would require separate tests. [Benchmark results](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [Method and input requirements](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

What stands out in Zword is the reply structure that shows **how much of an AI explanation can be checked**. Even for a small utility your team built, being able to trace a claim to the original bytes and see what remains unresolved gives a reviewer something concrete to base a judgment on.

*Scope of review · I checked the official documentation, MCP server source and tests, and benchmark methodology at commit `13399e6` of `sai2fast/zword`. I did not install Zword, run binary analysis, or rerun the benchmarks.*
