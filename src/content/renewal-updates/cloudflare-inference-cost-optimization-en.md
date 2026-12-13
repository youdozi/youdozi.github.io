---
updatedAt: "2026-12-13T09:37:53Z"
description: "Forecast AI code-review spend by multiplying cost per run by the number of change requests and runs per request."
---

Forecast AI code-review spend by multiplying cost per run by the number of change requests and runs per request. A 68% drop per run can yield a much smaller drop in the bill when reviews run more often.

On October 19, Cloudflare reported that its average review run cost fell from $2.43 during its two most expensive weeks to $0.77 with code-quality review at high effort. It attributed about 40% of the savings to changes and optimizations in the reviewer code. Quality results differed by review type. An author editing flagged lines is evidence of action and does not establish whether the finding was correct. [Cloudflare’s cost baseline and quality review](https://blog.cloudflare.com/obsessive-inference-optimization/)

The hypothetical budget fixes volume at 100 change requests and one initial review each. Both candidates cut the illustrative per-run cost from $2.50 to $0.80, a 68% reduction. Candidate A requires no repeat reviews and totals $80. B reruns twice per request and totals $240. Relative to the $250 baseline, the savings are 68% and 4% respectively. Keep retry counts and human review effort distinct in your records, and compare both costs and outcomes for similar change sizes and review tiers.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="Change volume → Apply run cost and reruns → Total cost and savings">
<title>Change volume → Apply run cost and reruns → Total cost and savings</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Change volume</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Apply run cost and reruns</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Total cost and savings</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
changes = 100
baseline_cents = changes * 250
new_run_cents = 80

for reruns in (0, 2):
    total_cents = changes * (1 + reruns) * new_run_cents
    savings = (baseline_cents - total_cents) * 100 / baseline_cents
    print(reruns, f"${total_cents / 100:.2f}", f"{savings:.0f}%")
~~~

~~~text
0 $80.00 68%
2 $240.00 4%
~~~

[Item in the 2026-10-20 date edition (in Korean)](/ko/digest/2026-10-20/#2-cutting-our-inference-bill-by-68-by-being-obsessive-about-optimization)
