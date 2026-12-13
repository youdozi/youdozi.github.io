---
updatedAt: "2026-12-13T09:36:40Z"
description: "Choose a scan queue’s batch size using both steady-state throughput and the work that must run again after a crash."
---

Choose a scan queue’s batch size using both steady-state throughput and the work that must run again after a crash. When a queue records progress only at batch boundaries, a larger batch can leave more completed work to replay at the same crash point.

On June 12, Cloudflare described parallel Kafka batches, fast and slow processing lanes, and Postgres write improvements. It also recalculated the scheduling rate every 30 minutes using account and zone counts and their target scan intervals. Cloudflare reported that the seven-day moving average throughput per checker rose more than tenfold and that the system sustained over 120 scans per second during peak scheduling. The figures reflect several changes in production, so they don’t isolate the effect of batch size. [June 12 Cloudflare engineering account](https://blog.cloudflare.com/scaling-security-scans/) · [June 13 digest entry in Korean](/ko/digest/2026-06-13/#3-scaling-security-insights-how-we-achieved-a-10x-increase-in-global-scanning-capacity)

## When the queue stops just after job seven

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Read queue, stop point, batch size → Find the last complete batch → Count replays and first runs" style="max-width:100%;height:auto;color:inherit"><title>Read queue, stop point, batch size → Find the last complete batch → Count replays and first runs</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Read queue, stop point, batch size</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Find the last complete batch</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Count replays and first runs</text></svg><figcaption>Count replays from the last completed checkpoint to the stop point.</figcaption></figure>

This fictional queue processes 12 jobs in order and checkpoints only completed batches. When it stops just after job seven, batch sizes of 2, 4, and 8 replay 1, 3, and 7 jobs respectively. The remaining 5 jobs run for the first time in every case. The arithmetic models neither concurrent execution times nor Kafka’s actual commit behavior.

~~~python
total_jobs = 12
finished = 7

for size in (2, 4, 8, 1):
    checkpoint = finished // size * size
    replay = finished - checkpoint
    first_run = total_jobs - finished
    print(f"size={size}: replay={replay}, first-run={first_run}")
~~~

Running the fictional sample with `python3 security-insights-batching-and-adaptive-scheduling.py` on Python 3.13 produced this output.

~~~text
size=2: replay=1, first-run=5
size=4: replay=3, first-run=5
size=8: replay=7, first-run=5
size=1: replay=0, first-run=5
~~~

With a checkpoint after every completed job, as in the last case, this calculation gives zero replays. If a crash can occur between a job’s side effects and its checkpoint, check whether repeating the job is safe. In a real queue, compare the replay count and the time to drain the backlog.
