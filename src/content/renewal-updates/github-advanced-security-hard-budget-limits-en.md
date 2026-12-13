---
updatedAt: "2026-12-13T09:42:46Z"
description: "At a GitHub Advanced Security budget limit, record which repositories retain coverage and which enablement requests must wait."
---

At a GitHub Advanced Security budget limit, record which repositories retain coverage and which enablement requests must wait. The May 28, 2026 announcement introduced blocking new license usage and enablement at the threshold, plus a floor for new budgets based on current billable usage. The billing documentation checked on December 13 says the SKU usage limit keeps existing coverage active, and charges can exceed the budget when an additional committer becomes active there or an enablement exceeds remaining capacity. [May 28 announcement](https://github.blog/changelog/2026-05-28-hard-budget-limits-now-available-for-github-advanced-security) · [Advanced Security billing documentation](https://docs.github.com/en/billing/concepts/product-billing/github-advanced-security)

[Original daily digest item (in Korean)](/ko/digest/2026-05-29/#1-hard-budget-limits-now-available-for-github-advanced-security)

## Two sample records at a limit of ten

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Records at the sample limit → Check current enablement → Continue coverage or hold" style="max-width:100%;height:auto;color:inherit"><title>Records at the sample limit → Check current enablement → Continue coverage or hold</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Records at the sample limit</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Check current enablement</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Continue coverage or hold</text></svg><figcaption>The records are independent and assume the usage-limit option is on for the same SKU.</figcaption></figure>

~~~python
limit = 10
records = [("existing", 10, True, 1), ("new", 10, False, 1)]

for repo, used, enabled, additional in records:
    if enabled:
        print(f"{repo}: coverage continues, billable={used + additional}")
    elif used >= limit:
        print(f"{repo}: enablement held, billable={used}")
~~~

Save the sample as `github-advanced-security-hard-budget-limits.py` and run `python3 github-advanced-security-hard-budget-limits.py`. This is the output from Python 3.13.

~~~text
existing: coverage continues, billable=11
new: enablement held, billable=10
~~~

In the first record, one new active committer joins a covered repository when ten are already counted, so eleven are billable. In the second, the account already counts ten and the new repository must wait. Security owners track the waiting repository and any interim controls. Billing owners verify usage and additional charges for the same SKU. The example does not model enablement attempts that start below the limit or delays in reporting.
