---
updatedAt: "2026-12-13T09:42:46Z"
description: "Compare Copilot cloud agent models over all runs needed to complete the same task."
---

Compare Copilot cloud agent models over all runs needed to complete the same task. GitHub’s May 18, 2026 notice listed both Claude Haiku 4.5 and GPT-5.4-mini at 0.33x. The June 11 reporting update says AI credits became the native billing unit on June 1. The July 2 cost-center pool notice covers allocation of included credits for Business and Enterprise on Enterprise Cloud. Keep those dates and units visible when comparing records. [May 18 model announcement](https://github.blog/changelog/2026-05-18-copilot-cloud-agent-fast-cost-efficient-models-for-simple-tasks) · [June 11 reporting update](https://github.blog/changelog/2026-06-11-ai-usage-report-updates/) · [July 2 pool announcement](https://github.blog/changelog/2026-07-02-cost-centers-now-support-included-usage-caps/) · [Included credits and additional spending](/en/digest/2026-07-03-copilot-credit-pools-and-additional-spending/)

[Original daily digest item (in Korean)](/ko/digest/2026-05-19/#2-copilot-cloud-agent-fast-cost-efficient-models-for-simple-tasks)

## A sample comparison with reruns

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Sample runs for the same task → Weight the run count → Weighted total per accepted task" style="max-width:100%;height:auto;color:inherit"><title>Sample runs for the same task → Weight the run count → Weighted total per accepted task</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Sample runs for the same task</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Weight the run count</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Weighted total per accepted task</text></svg><figcaption>Assume one illustrative unit per run and count every run up to acceptance.</figcaption></figure>

~~~python
from decimal import Decimal

runs = [("baseline", 1, "1.00"), ("smaller model", 4, "0.33")]
for model, attempts, multiplier in runs:
    weighted = attempts * Decimal(multiplier)
    print(f"{model}: {weighted:.2f} illustrative units")
~~~

Save the sample as `copilot-cloud-agent-model-multipliers.py` and run `python3 copilot-cloud-agent-model-multipliers.py`. This is the output from Python 3.13.

~~~text
baseline: 1.00 illustrative units
smaller model: 1.32 illustrative units
~~~

The baseline run was accepted on its first attempt. The smaller model needed three reruns and was accepted on its fourth attempt. Its multiplier stays at 0.33, but the extra runs reverse the comparison. The illustration is separate from invoices, credits and actual model performance. For a real comparison, record the task ID, run IDs and models, acceptance criteria, review time and the billing unit in force.
