---
updatedAt: "2026-12-13T07:53:09Z"
description: "Match account coverage across two synthetic billing periods and calculate the gap between estimated savings and the observed cost drop."
---

Start a savings review by matching accounts and cost metrics in the billing data. In the synthetic example, the recommendation estimates $100 per month and the two months' billed costs differ by $70. If one target account is missing, hold the overall comparison.

The [June 29 digest in Korean](/ko/digest/2026-06-29/#1-aws-previews-finops-agent-for-cost-analysis-and-optimization) covers InfoQ's June 28 report. AWS's June 9 notice places the preview in US East (N. Virginia) and excludes GovCloud and China Regions from its cost and usage data. AWS's December 2 update introduces the name AWS Ops Agent for FinOps and describes read access to member-account costs when set up from a management or delegated administrator account. Check which accounts the report under review actually covers. [InfoQ report](https://www.infoq.com/news/2026/06/aws-finops-agent/) · [June AWS announcement](https://aws.amazon.com/about-aws/whats-new/2026/06/aws-finops-agent-preview/) · [December AWS announcement](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-ops-agent-finops/)

## Check for missing accounts first

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Target accounts and monthly costs → Missing → hold / complete → sum → Cost drop and gap to estimate." style="max-width:100%;height:auto;color:inherit"><title>Target accounts and monthly costs → Missing → hold / complete → sum → Cost drop and gap to estimate.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Target accounts and monthly costs</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Missing → hold / complete → sum</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Cost drop and gap to estimate</text></svg></figure>

The comparison covers the `app` and `data` accounts. Assume both months are closed and use the same currency, Region and service scope, cost metric, and treatment of credits and refunds. The inputs are synthetic monthly costs in USD and a single recommendation estimating $100 per month. Intersect the account names to check which accounts have data for both months.

```python
target = {"app", "data"}
before = {"app": 800, "data": 400}
after = {"app": 730, "data": 400}
estimated_monthly_savings = 100

def compare(current):
    missing = target - (before.keys() & current.keys())
    if missing:
        return f"hold: missing {', '.join(sorted(missing))}"

    cost_before = sum(before[account] for account in target)
    cost_after = sum(current[account] for account in target)
    cost_drop = cost_before - cost_after
    shortfall = estimated_monthly_savings - cost_drop
    return (f"before={cost_before} after={cost_after} "
            f"estimate={estimated_monthly_savings} drop={cost_drop} "
            f"shortfall={shortfall}")

print(compare(after))
print(compare({"app": 730}))
```

Python 3.13 produced the output below. Total costs fell from $1,200 to $1,130, leaving a $30 gap to the estimate. The second input lacks costs for `data`, so the overall comparison is held.

```text
before=1200 after=1130 estimate=100 drop=70 shortfall=30
hold: missing data
```

AWS Cost Optimization Hub documentation describes monthly estimates for resource recommendations using a 730-hour period. The $70 in this example is the difference between the two months' billed costs. Attributing savings to the recommendation requires checking the date of the change along with usage, unit prices, and discounts. The example checks the arithmetic locally without AWS accounts or product calls. [AWS monthly savings estimates](https://docs.aws.amazon.com/cost-management/latest/userguide/coh-estimated-monthly-savings.html)
