---
updatedAt: "2026-12-13T04:42:42Z"
description: "Interpret the conflicting Sonnet 4 retirement dates in GitHub's records and identify which integration a failure affected."
---

GitHub's May 7, 2026 changelog says Claude Sonnet 4 retired across Copilot on May 6. Its supported models page lists May 1. Keep both dates if you are investigating a May 4 incident. To link a failure to retirement, look for the affected product, request time, and evidence of what the client or API returned. The two public records leave the exact transition time unresolved. [May 7 changelog](https://github.blog/changelog/2026-05-07-claude-sonnet-4-deprecated) · [Copilot retirement history](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history)

Suppose a team uses Copilot Chat in its IDE and calls Anthropic's API directly for document generation. An incident report that gives only the model name leaves the failing path ambiguous. For Copilot, check the user's client, seat, and allowed models. For the direct call, check the endpoint and response against the provider's support information. If the IDE lacks the candidate while the API job still succeeds, keep the investigation focused on the Copilot configuration.

In May, GitHub suggested Claude Sonnet 4.6 and said Enterprise administrators might need to enable it. The current model reference records its September 1 retirement with an exception for individual subscribers on annual Copilot Pro and Pro+ plans. Check the plan and client before using that historical suggestion. The incident is hypothetical. No outage or provider API request was observed for this article. [Current Copilot model support](https://docs.github.com/en/copilot/reference/ai-models/supported-models)
