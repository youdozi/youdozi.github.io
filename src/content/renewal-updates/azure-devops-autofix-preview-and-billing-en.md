---
updatedAt: "2026-12-13T04:42:42Z"
description: "Know when a merged Autofix pull request resolves an Azure Repos alert and where the fix generation charge appears."
---

In Azure Repos, merging an Autofix pull request changes the code. The alert follows the results of the next scan of the target branch. Microsoft announced a limited private preview on June 11, 2026, with enrollment in waves. Sprint 275 moved code scanning Autofix into limited public preview, and Sprint 280 said it was closed to additional participants at that point. On November 17, Sprint 282 announced a public preview of agentic Autofix for code scanning and dependency alerts. Microsoft's November 23 follow-up describes how to enable the preview. [June 11 launch](https://devblogs.microsoft.com/devops/copilot-autofix-for-github-advanced-security-for-azure-devops/) · [Sprint 275](https://learn.microsoft.com/en-us/azure/devops/release-notes/2026/sprint-275-update) · [Sprint 280](https://learn.microsoft.com/en-us/azure/devops/release-notes/2026/sprint-280-update) · [Sprint 282](https://learn.microsoft.com/en-us/azure/devops/release-notes/2026/sprint-282-update) · [November 23 preview guide](https://devblogs.microsoft.com/devops/agentic-autofix-for-advanced-security-for-azure-devops-public-preview/)

## Verify the fix on the branch that reported it

Suppose an eligible Azure Repos repository has code scanning and Autofix enabled. A developer with permission to read the alert and available Microsoft-hosted Azure Pipelines parallel job capacity can start with a supported CodeQL alert. [Autofix requirements and workflow](https://learn.microsoft.com/en-us/azure/devops/repos/security/github-advanced-security-autofix?view=azure-devops)

| Step | What to check |
| --- | --- |
| Select **Generate fix** on the alert | Autofix opens the PR when the fix is ready. The alert stays open during generation. If Autofix produces no usable change, fix it manually. |
| Review the PR | Check the entire diff against the alert and run the usual approvals, builds, and regression tests before merging. |
| Rescan the target branch after merge | Make sure the existing pipeline runs the CodeQL analysis that reported the alert and publishes the results to Advanced Security. Autofix does not trigger this rescan. Check the original alert after processing finishes. |

## Find the charge on the linked Azure subscription

Fix generation consumes AI credits billed to the Azure subscription linked to the Azure DevOps organization. In Azure Portal, open **Cost Management → Cost analysis**, filter the meter to **AI Credit for AzDO GAC**, filter by `_organizationname_`, and group by `_projectname_`. GitHub Copilot budgets or per-user limits do not apply to this meter. An Azure budget can send threshold alerts while Autofix continues to run. The scenario follows Microsoft's documentation. No fix, rescan or billing transaction was run. [Autofix billing](https://learn.microsoft.com/en-us/azure/devops/repos/security/github-advanced-security-autofix?view=azure-devops#billing)

[July 1 digest and the Azure DevOps item (Korean)](/ko/digest/2026-07-01/#2-microsoft-brings-ai-powered-vulnerability-remediation-to-azure-devops-with-copilot-autofix)
