---
updatedAt: "2026-12-13T04:42:42Z"
description: "Decide when GitHub AI Scan runs on a pull request, how its findings affect merges, and which account pays."
---

A Dockerfile change can qualify for GitHub AI Scan in a same-repository PR and be skipped when it comes from a fork. The July 14, 2026 public preview required enterprise permission, organization enablement, CodeQL default setup, and a Copilot license, and used organization AI credits. GitHub announced general availability on October 15 without the Copilot license requirement. The current documentation also allows AI Scan to run independently of CodeQL default setup. Code scanning and the applicable AI Scan setting still have to be enabled. [July 14 preview](https://github.blog/changelog/2026-07-14-code-scanning-shows-ai-security-detections-on-pull-requests) · [October 15 general availability](https://github.blog/changelog/2026-10-15-ai-scan-for-pull-requests-generally-available) · [Current AI Scan requirements](https://docs.github.com/en/enterprise-cloud@latest/code-security/concepts/code-scanning/ai-powered-security-detections)

## Check eligibility for the same change

Assume the PR changes a supported language or framework that CodeQL does not cover. The rules below apply even when the changed files are identical.

| Repository and PR | Does the PR qualify? |
| --- | --- |
| Personal public repository, same-repository PR to the default branch | Yes, with code scanning and AI Scan enabled. |
| Organization public repository, same-repository PR to the default branch | Yes, with AI Scan enabled for the repository and any applicable enterprise policy allowing it. |
| Organization private or internal repository, same-repository PR to a protected branch | Yes, with the required settings and GitHub Code Security or GitHub Advanced Security. |
| Personal private repository or a managed user's personal namespace | No. |
| Fork PR or PR opened by Dependabot | No. |
| PR to a branch that is neither the default nor protected | No. |

Findings marked **AI** in the PR conversation and diff are advisory. They leave the code scanning check's result unchanged and cannot block merges through rulesets. Keep the required checks and review the advisory findings on their own merits. [How AI Scan works](https://docs.github.com/en/enterprise-cloud@latest/code-security/concepts/code-scanning/ai-powered-security-detections#how-ai-scan-works)

A qualifying scan uses **Code Security AI Credits**, even in a public repository. If the account has included credits, AI Scan uses them first. It cannot produce findings while a hard budget leaves no credits available. A personally owned public repository bills its owner or the organization or enterprise that supplies the owner's Copilot license. Enterprise usage appears under **AI usage → Advanced Security**. These are examples derived from the published rules. No PR was submitted or billing account tested. [AI Scan billing](https://docs.github.com/en/enterprise-cloud@latest/code-security/concepts/code-scanning/ai-powered-security-detections#billing) · [View metered usage](https://docs.github.com/en/billing/how-tos/products/view-productlicense-use)

[July 15 digest and the preview announcement (Korean)](/ko/digest/2026-07-15/#1-code-scanning-shows-ai-security-detections-on-pull-requests)
