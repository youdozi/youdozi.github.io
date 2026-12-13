---
updatedAt: "2026-12-13T04:42:42Z"
description: "Check GitHub's GPT-4.1 retirement timeline and use separate acceptance criteria for Copilot Chat and inline edits."
---

GitHub's May 7, 2026 notice scheduled GPT-4.1 for retirement from Copilot on June 1. Its June 2 confirmation gave June 1 as the effective date and covered Chat, inline edits, Ask and Agent modes, and code completions. For a workflow using the OpenAI API directly, consult that product's support documentation. [May 7 notice](https://github.blog/changelog/2026-05-07-upcoming-deprecation-of-gpt-4-1) · [June 2 confirmation](https://github.blog/changelog/2026-06-02-gpt-4-1-deprecated)

Suppose a team uses VS Code Chat to generate a regression test and inline editing to make a one-line fix. For Chat, require the test to fail on the old implementation and pass after the fix. For the inline edit, review the diff if the proposed change goes beyond the requested line. A visible candidate in the Chat picker establishes Chat access. Check inline editing and completions in the surfaces where the team actually uses them.

GitHub recommended GPT-5.5 at the time and now lists its retirement on October 19. Choose a candidate supported by the intended Copilot feature, client, and seat, then check availability for the user under the applicable Enterprise model policy. This scenario gives acceptance criteria for a hypothetical team. It includes no actual replacement or comparative model runs. [Copilot support and retirement history](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history)
