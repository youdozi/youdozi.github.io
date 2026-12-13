---
updatedAt: "2026-12-13T04:42:42Z"
description: "See which GitHub Copilot budget applies after a team move and how to verify where AI credit usage is charged."
---

When someone moves between enterprise teams, their GitHub Copilot budget can change with their cost center. Before forecasting the new limit, check for a direct cost center assignment and an individual budget. The July 7, 2026 announcement added cost center per-user budgets to the Enterprise Cloud billing UI. Administrators already had this control through the REST API. [July 7 changelog](https://github.blog/changelog/2026-07-07-per-user-budgets-for-cost-centers-in-the-billing-ui) · [Usage-based budgets](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets)

## Work out which budget applies after a move

Suppose an engineer moves from Platform to Product. The teams belong to different cost centers, with monthly per-user limits of $30 and $15, respectively. The amounts below are configured limits. The remaining allowance and charges depend on actual usage.

| Assignment after the move | Per-user budget that applies |
| --- | --- |
| Product team only | Product's $15 limit |
| Still assigned directly to the Platform cost center | Platform's $30 limit, since direct assignment takes precedence over team membership |
| Assigned to Product with a $25 individual budget | The $25 individual budget, which overrides both the cost center and universal defaults |
| Belongs to neither team and has no individual budget | Check for another assignment, such as through an organization. The universal per-user budget applies if configured and no cost center per-user budget applies. |

If the engineer stays on both teams and has no direct assignment, Copilot charges go to the cost center of the team created first. Usage already attributed to Platform remains there for that billing cycle. Someone with past usage can still appear in the old budget's user list. Check current membership separately, then use `cost_center_name` in a detailed usage report to verify where later usage landed. [Cost center allocation](https://docs.github.com/en/enterprise-cloud@latest/billing/reference/cost-center-allocation) · [Who appears in a cost center budget](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets#when-users-appear-in-a-cost-center-user-level-budget)

## Cap the engineer's usage and the team's paid overage

Per-user budgets stop a user's AI credit consumption at the limit, counting both included and metered usage. To cap Product's paid overage at $100, set a separate cost center AI credit budget and enable **Stop usage when budget limit is reached**. If the engineer hits their personal limit first, spare capacity in the center's budget cannot extend it. If the center or a higher-level metered budget with a hard stop runs out first, the engineer can lose access to paid overage even with room in their own budget. These are documented outcomes for a hypothetical move. No enterprise billing settings or charges were tested. [Budget enforcement](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets) · [Controlling additional spending](https://docs.github.com/en/enterprise-cloud@latest/billing/tutorials/control-costs-at-scale#3-set-budgets-to-control-additional-spending)

[July 8 digest and the billing UI announcement (Korean)](/ko/digest/2026-07-08/#3-per-user-budgets-for-cost-centers-in-the-billing-ui)
