---
updatedAt: "2026-12-13T04:42:42Z"
description: "Decide whether a Copilot integration actually switched from Grok Code Fast 1 and whether its output still passes validation."
---

On May 15, 2026, GitHub confirmed that Grok Code Fast 1 had retired across Copilot, including Chat, inline edits, Ask and Agent modes, and code completions. That was the date set in the May 8 notice, which attributed the accelerated schedule to the model provider's deprecation. The confirmation covers GitHub Copilot. [May 15 confirmation](https://github.blog/changelog/2026-05-15-grok-code-fast-1-deprecated) · [May 9 individual edition on the advance notice](/en/digest/2026-05-09-copilot-grok-code-fast-retirement/)

## Check the selected model and its output

Suppose an integration names a model and classifies a code change as JSON. A successful request is only the first check. If the integration provides no evidence that it used the intended candidate, leave the transition unverified and check the policy and configuration. If the candidate is confirmed but the JSON lacks the required `category` field, the model switch worked and the task still failed. Review the prompt and output against the existing consumer's schema.

GitHub suggested GPT-5 mini and Claude Haiku 4.5 in the confirmation. Its retirement history now lists GPT-5 mini as retired on October 19. For a current transition, check which models the integration supports and which choices the user can access under Enterprise policy. The JSON case illustrates two failure modes. No settings were changed and no before-and-after requests were made. [Copilot model support](https://docs.github.com/en/copilot/reference/ai-models/supported-models)
