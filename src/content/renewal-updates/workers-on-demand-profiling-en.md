---
updatedAt: "2026-12-13T06:37:37Z"
description: "Choose a CPU or allocation profile based on the symptom and compare matched request windows with and without capture."
---

If CPU time rises or CPU-limit errors increase, start with a CPU profile to find expensive functions. If you suspect the request path creates many objects or buffers, use a Heap profile to find allocation sites. If memory stays high over time, gather separate evidence about live objects or references. [Cloudflare profile types](https://developers.cloudflare.com/workers/observability/profiling-in-production/#choose-a-profile-type)

## Compare matched windows before and during capture

The [October 12 digest in Korean](/ko/digest/2026-10-12/#2-introducing-on-demand-cpu-and-memory-profiling-with-flamegraphs-for-workers-and-durable-objects) reported Cloudflare's October 9 announcement of on-demand profiling for Workers and Durable Objects. Cloudflare's documentation explains that capture targets a recently active isolate, so you need to send traffic that exercises the path you want to inspect. Select a version that is actually deployed in the dashboard and target the same instance for a Durable Object. [October 9 announcement](https://blog.cloudflare.com/workers-on-demand-profiling/) · [Capture preparation](https://developers.cloudflare.com/workers/observability/profiling-in-production/#prepare-traffic)

For an illustrative comparison, use the same request bodies, ordering, request rate, concurrency, and window length immediately before and during capture. Match the deployed version and location, warm-up and cache state, and the response conditions of bindings and dependencies. For a Worker, you cannot assume the same isolate handled both windows. Repeat the traffic and compare the window-level distributions of response latency, CPU time, and error rate. Measuring again once capture stops can help identify drift over time.

## What the samples can show

The announcement describes starting the CPU profiler at a 1 ms sampling interval. Work that starts and ends between ticks can be missed, and a sample cannot establish the call count or exact execution time. The Heap profile documentation describes sampling allocation stacks every 512 kB allocated during capture. Startup allocations before capture and objects that remain live afterward require other evidence. [CPU implementation and capture limits](https://blog.cloudflare.com/workers-on-demand-profiling/#profiling-an-isolate-without-stopping-the-worker) · [Heap profile documentation](https://developers.cloudflare.com/workers/observability/profiling-in-production/#choose-a-profile-type)

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Compare medians for hypothetical latency windows and count where hypothetical execution intervals overlap sample ticks." style="max-width:100%;height:auto;color:inherit"><title>Compare medians for hypothetical latency windows and count where hypothetical execution intervals overlap sample ticks.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Synthetic latencies / intervals</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Compare medians / check sample ticks</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Latency delta / sample hits</text></svg></figure>

The Python 3 check uses two synthetic inputs. First, subtract the median response latency before capture from the median during capture. Then count hits for two 300 μs tasks on a fixed grid at 0, 1000, and 2000 μs, including the start and excluding the end. The grid illustrates sampling limits and does not model actual V8 timestamps.

```python
from statistics import median

before_ms = [20, 22, 21]
during_ms = [24, 25, 23]
print(f"median delta: {median(during_ms) - median(before_ms)} ms")

ticks_us = range(0, 3000, 1000)
for start, end in [(1200, 1500), (1900, 2200)]:
    hits = sum(start <= tick < end for tick in ticks_us)
    print(f"[{start}, {end}) us: {hits} sample(s)")
```

Running the example on Python 3.13 produced the output below. The synthetic medians are 21 ms and 24 ms, a difference of 3 ms. The execution intervals have equal length, but only the one crossing 2000 μs is sampled. These figures are synthetic and cannot estimate Cloudflare profiler overhead.

```text
median delta: 3 ms
[1200, 1500) us: 0 sample(s)
[1900, 2200) us: 1 sample(s)
```
