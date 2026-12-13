---
updatedAt: "2026-12-13T06:37:37Z"
description: "Change the dimensions on the same time-series samples and count distinct series and samples after each first observation."
---

With the same six samples, keying by region groups them into two series. Adding a different request ID to every key creates six series. That difference determines how often samples can share series metadata, so start by checking which dimensions belong in the key.

## Change the key on the same samples

The [May 13 digest in Korean](/ko/digest/2026-05-13/#4-article-time-series-storage-design-choices-that-shape-cost-and-performance) covered Nirmesh Khandelwal's May 12 InfoQ proposal to separate series metadata and the cardinality conditions for doing so. The example below explores those conditions. Following the Prometheus data model, the metric name and selected labels form a series key. We count distinct keys and the samples after each key's first observation. [Original InfoQ article](https://www.infoq.com/articles/time-series-storage-design/) · [Prometheus data model](https://prometheus.io/docs/concepts/data_model/)

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="Build region keys and region-plus-request-ID keys from the same six samples, then count unique keys and samples after the first observation." style="max-width:100%;height:auto;color:inherit"><title>Build region keys and region-plus-request-ID keys from the same six samples, then count unique keys and samples after the first observation.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Same six input samples</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Region key / region + request ID key</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">Count unique keys and repeats</text></svg></figure>

Each row contains the metric name, region, request ID, time in seconds, and queue depth. The first pass keys on metric name and region. The second adds request ID. Both leave time and the measured value out of the key. A repeat is a sample after the first for its key, regardless of its value. Run the example with Python 3.

```python
from collections import Counter

samples = [
    ("queue_depth", "east", "r1", 0, 3),
    ("queue_depth", "west", "r2", 0, 7),
    ("queue_depth", "east", "r3", 1, 4),
    ("queue_depth", "west", "r4", 1, 6),
    ("queue_depth", "east", "r5", 2, 5),
    ("queue_depth", "west", "r6", 2, 8),
]

for label, width in [("region", 2), ("region + request_id", 3)]:
    counts = Counter(sample[:width] for sample in samples)
    repeated = sum(count - 1 for count in counts.values())
    print(f"{label}: series={len(counts)}, repeats={repeated}")
```

Running the synthetic data on Python 3.13 produced the output below. With region alone, east and west each have three samples, giving two series and `(3 − 1) + (3 − 1) = 4` repeats. Adding request ID gives six keys with one sample each, leaving zero repeats.

```text
region: series=2, repeats=4
region + request_id: series=6, repeats=0
```

The count describes the observed distribution of keys. To compare storage, hold the ingestion rate and retention period constant on the actual engine, then measure index and compressed disk usage along with the cost of the queries you need. If you need to trace individual requests, check whether logs or traces can make request IDs searchable.
