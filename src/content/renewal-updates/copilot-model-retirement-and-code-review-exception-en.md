---
updatedAt: "2026-12-13T04:42:42Z"
description: "Interpret the June GPT-5.2 Code Review exception and verify Copilot Chat and automatic PR review separately."
---

On June 5, 2026, GitHub reported that GPT-5.2 and GPT-5.2-Codex had retired from most Copilot experiences, including Chat, inline edits, Ask and Agent modes, and completions. The announcement retained GPT-5.2 for Copilot Code Review. That exception describes GitHub's review service at the time of the announcement. Check the provider separately for a direct API integration. [June 5 confirmation](https://github.blog/changelog/2026-06-05-gpt-5-2-and-gpt-5-2-codex-deprecated) · [May 2 individual edition and the two notice corrections](/en/digest/2026-05-02-copilot-gpt-retirement-date-corrections/)

Suppose a developer drafts a fix in VS Code Chat and gets an automatic review on the GitHub PR. When GPT-5.2 disappears from Chat, check whether the replacement is available to the relevant seat and the proposed fix passes existing tests. Then verify the repository's automatic review setting and whether a review appears on the PR. GitHub documents that the organization Models setting governs Chat and that Code Review can use models unavailable through that setting. A posted comment establishes that the review ran. To identify the model, you would need separate evidence. [Copilot Code Review documentation](https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review)

The announcement suggested GPT-5.5 for GPT-5.2 and GPT-5.3-Codex for GPT-5.2-Codex. Enterprise policy could affect access. GitHub later retired GPT-5.5, so use the current list when planning a Chat replacement. The Chat and PR checks are illustrative. No tests were run against a Copilot account. [Current Copilot support and retirement history](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history)
