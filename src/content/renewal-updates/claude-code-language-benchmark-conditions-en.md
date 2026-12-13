---
updatedAt: "2026-12-13T04:42:42Z"
description: "Design a Claude Code comparison that distinguishes a new CLI from a change to an existing service and accounts for failed runs."
---

Yusuke Endoh's March 5, 2026 benchmark asked Claude Code to build a simplified Git in 13 languages. Claude Opus 4.6 at high effort ran each condition 20 times. The work had two stages, implementing basic commands in a fresh project and extending the implementation with more commands. Ruby, Python, and JavaScript had low combined time and cost on that task. Python and Ruby were also tested with separate type-checking conditions. Treat the results as evidence for the mini-Git specification, tests, and model settings used in the benchmark. [Endoh's experiment and results](https://dev.to/mame/which-programming-language-is-best-for-claude-code-508a)

## Run different tasks for new and existing code

- **New CLI.** Start with an empty repository and ask for a CLI that reads CSV and emits daily totals. Specify the correct totals, how to handle empty input, and the exit code for an invalid date.
- **Existing service.** Add a date filter to an API with the same business rule. Restore the same starting commit before each run, then run both the new tests and the regression tests for the existing response format. A service written in one language gives you evidence about work in that codebase. A cross-language comparison requires starting repositories with equivalent behavior and similar scope.

Keep the specification, acceptance tests, model, effort, tool permissions, and runtime limits fixed. Record compiler, build-tool, and checker versions for each language. Count a timeout, a failed required test, or a run that passes by changing the acceptance tests as a failure. Record infrastructure startup failures separately and report how you treated them.

Four passes and one timeout give an 80% pass rate. Even if the median of the four successful runs is lower than that of a candidate with five passes, compare the time and cost of failures and any manual cleanup. This is an illustrative calculation. Neither Endoh's benchmark nor these example tasks were rerun for this article.
