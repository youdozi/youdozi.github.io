---
updatedAt: "2026-12-13T09:37:53Z"
description: "Read and write traffic can resume at different points during failover."
---

Read and write traffic can resume at different points during failover. If a read endpoint tolerates stale data, evaluate the replica’s data age before reopening it. For writes, also verify how much acknowledged data is recoverable and whether the old writer is fenced off. The July 10 InfoQ design article describes local reads with writes forwarded to a global writer. AWS defines recovery objectives for acceptable downtime (RTO) and acceptable data loss (RPO). [InfoQ design article](https://www.infoq.com/articles/multi-region-latency-cost-tradeoffs/) · [AWS recovery objectives](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_objective_defined_recovery.html)

In a hypothetical drill, reads tolerate data up to 30 seconds old, the write RPO is 5 seconds, and the write RTO is 60 seconds. A 12-second gap from the last acknowledged write to the recovered point allows reads in this example, while writes remain on hold. At 3 seconds, writes still wait if the former primary can accept them. If fencing finishes 75 seconds into the incident, writes can resume and the RTO is missed. Missing the time objective leaves the safety conditions in force. The example assumes a synchronized clock and a continuous recoverable log. In a drill, measure read freshness and the possible gap in acknowledged writes separately. Time lag alone gives no count of lost transactions.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Recovery record → Check read freshness → Check write gates and time → Resume decision">
<title>Recovery record → Check read freshness → Check write gates and time → Resume decision</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Recovery record</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check read freshness</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Check write gates and time</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Resume decision</text>
</svg>
<figcaption>Read the hypothetical sample flow from top to bottom.</figcaption>
</figure>

The output below comes from running this hypothetical input with Python 3. The run checks the input data and decisions in the example.

~~~python
states = [
    (20, 12, 12, True),
    (40, 3, 3, False),
    (75, 3, 3, True),
]

for elapsed, read_age, write_gap, old_writer_fenced in states:
    reads = read_age <= 30
    writes = write_gap <= 5 and old_writer_fenced
    print(elapsed, reads, writes, "RTO missed" if elapsed > 60 else "within window")
~~~

~~~text
20 True False within window
40 True False within window
75 True True RTO missed
~~~

[Item in the 2026-07-12 date edition (in Korean)](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
