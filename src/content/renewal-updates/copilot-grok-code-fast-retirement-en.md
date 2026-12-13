---
updatedAt: "2026-12-13T04:42:42Z"
description: "Trace the Grok Code Fast 1 retirement from notice to confirmation and inventory the Copilot workflows that select it."
---

Changing the model in Copilot Chat leaves any model pinned by a Copilot integration in place. If your team uses both an IDE and an integration, inventory where each workflow selects its model before planning the switch.

GitHub's May 8, 2026 notice scheduled Grok Code Fast 1 for retirement on May 15 and attributed the accelerated schedule to the model provider's deprecation. On May 15, GitHub reported that the retirement had taken effect across Copilot, including Chat, inline edits, Ask and Agent modes, and code completions. For integrations that call a provider API directly, check that provider's support schedule. [May 8 notice](https://github.blog/changelog/2026-05-08-upcoming-deprecation-of-grok-code-fast-1) · [May 15 confirmation](https://github.blog/changelog/2026-05-15-grok-code-fast-1-deprecated)

## Check model access in each workflow

1. Find the model selection in the IDE and any explicit model configuration in the integration. GitHub suggested GPT-5 mini and Claude Haiku 4.5 at the time. GPT-5 mini later retired on October 19. Check current availability for the client and plan you use.
2. For Business or Enterprise seats, check whether the organization or enterprise model policy allows the candidate. Confirm that the intended user can select it and that the integration accepts it.
3. Pick a representative task and check whether it uses the intended candidate and whether the output still passes existing tests and format checks. This is a migration example. No model was called and no before-and-after performance was measured. [Copilot model support and retirement history](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history) · [Model access policies](https://docs.github.com/en/copilot/how-tos/copilot-on-github/set-up-copilot/configure-access-to-ai-models)

[May 16 individual edition and a sample acceptance check](/en/digest/2026-05-16-copilot-grok-code-fast-retirement-confirmation/)
