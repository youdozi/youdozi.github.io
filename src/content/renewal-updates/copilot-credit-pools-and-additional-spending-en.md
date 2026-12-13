---
updatedAt: "2026-12-13T09:37:53Z"
description: "To predict what happens when included credits run out, check the cost center pool, paid overage policy, and metered budget together."
---

To predict what happens when included credits run out, check the cost center pool, paid overage policy, and metered budget together. GitHub’s July 2 announcement offered pool configuration via REST API and described settings UI management as forthcoming. On August 4 GitHub retired the Billing Preview app and pointed customers to billing settings for usage information. Documentation checked in December shows where cost center admins can view the pool cap and consumption. The July 7 billing UI rollout covered the separate user-level budget setting. [July 2 pool announcement](https://github.blog/changelog/2026-07-02-cost-centers-now-support-included-usage-caps) · [July 7 user-level budget update](https://github.blog/changelog/2026-07-07-per-user-budgets-for-cost-centers-in-the-billing-ui/) · [August 4 app retirement](https://github.blog/changelog/2026-08-04-retiring-the-copilot-billing-preview-app/) · [Current budget docs](https://docs.github.com/en/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets)

A hypothetical cost center with one Business and one Enterprise license has an included cap of 1,900 + 3,900 = 5,800 credits at the documented rates. Try monthly demand of 5,600 or 6,200 credits. When overage is allowed, assume an enforced $3 metered budget. At one cent per credit, 6,200 credits of demand yield 5,800 included, 300 paid, and 100 blocked by the budget. With overage disabled, all 400 excess credits are blocked. Actual billing also depends on request boundaries and user- and enterprise-level policies. The example models consumption in single-credit increments. [Pool calculation](https://docs.github.com/en/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets) · [Additional usage price](https://docs.github.com/en/copilot/how-tos/manage-and-track-spending/manage-company-spending)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Credit demand → Allocate included credits → Apply budget if allowed → Usage and blocked credits">
<title>Credit demand → Allocate included credits → Apply budget if allowed → Usage and blocked credits</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Credit demand</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Allocate included credits</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Apply budget if allowed</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Usage and blocked credits</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
pool = 1_900 + 3_900
budget_cents = 300
cents_per_credit = 1

for demand in (5_600, 6_200):
    for allow_overage in (False, True):
        included = min(demand, pool)
        excess = demand - included
        paid = min(excess, budget_cents // cents_per_credit) if allow_overage else 0
        print(demand, allow_overage, included, paid, excess - paid)
~~~

~~~text
5600 False 5600 0 0
5600 True 5600 0 0
6200 False 5800 0 400
6200 True 5800 300 100
~~~

[Item in the 2026-07-03 date edition (in Korean)](/ko/digest/2026-07-03/#5-cost-centers-now-support-ai-credit-pools)
