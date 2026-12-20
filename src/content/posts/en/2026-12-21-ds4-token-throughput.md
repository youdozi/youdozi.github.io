---
{
  "language": "en",
  "translationKey": "2026-12-21-ds4-token-throughput",
  "routeSlug": "2026-12-21-ds4-token-throughput",
  "title": "Why two estimates for 65,536 tokens in ds4 differ by 37 seconds",
  "description": "Reconstruct prefill time from 32 intervals in the M5 Max CSV with Python. See where the final throughput applies and what the generation column measures.",
  "categories": [
    "ai"
  ],
  "tags": [
    "ds4",
    "python",
    "llm",
    "benchmark"
  ],
  "kind": "post",
  "publishedAt": "2026-12-21T00:11:45+09:00",
  "reviewedAt": "2026-12-21",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the ds4 performance guide against its CSV and tested interval calculations and missing rows in Python 3.13.0.",
  "reviewSources": [
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md",
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv"
  ]
}
---

How long would a local model take to read a long document? Dividing 65,536 tokens by the final M5 Max rate of 398.50 tokens per second gives 164.46 seconds. **Divide each interval’s new tokens by its own rate and sum the durations to get 127.19 seconds.** The two estimates differ by over 37 seconds on the same data.

## How many tokens did the last row process?

Prefill is the work a model does to process input before generating a reply. The [ds4 benchmark guide](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md) explains that the Flash Q2 baseline extends the context by 2,048 tokens at a time and measures the newly added interval. In the [M5 Max 128 GB CSV](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv), ctx_tokens is cumulative while prefill_tokens counts just the new tokens.

The first interval takes about 2.59 seconds at 2,048 ÷ 790.18. The last row extends the context from 63,488 to 65,536, so its duration is 2,048 ÷ 398.50, about 5.14 seconds. Using the final rate throughout assumes that every earlier interval ran at that speed too.

![The last rate alone gives 164.46 seconds. Summing intervals from 2.59 seconds for the first to 5.14 for the last gives 127.19 seconds.](/assets/img/architecture/2026-12-21-ds4-token-throughput-en.svg)

## Recalculate the public CSV in Python

Download the pinned CSV in an empty directory. Save the Python block beside it as audit.py and run `python3 audit.py`. The standard library is sufficient. No model weights are needed.

```bash
curl -fsSLO https://raw.githubusercontent.com/antirez/ds4/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv
```

```python
import csv
from math import fsum

with open("m5_max.csv", encoding="utf-8", newline="") as f:
    rows = list(csv.DictReader(f))

total = 0
seconds = []
for r in rows:
    n = int(r["prefill_tokens"])
    rate = float(r["prefill_tps"])
    total += n
    if n <= 0 or rate <= 0 or total != int(r["ctx_tokens"]):
        raise ValueError("check intervals")
    seconds.append(n / rate)

if total != 65536:
    raise ValueError("incomplete sweep")
elapsed = fsum(seconds)
last = rows[-1]
generation = int(last["gen_tokens"]) / float(last["gen_tps"])
print("intervals", len(rows))
print(f"last rate only  {total / rate:.2f} s")
print(f"sum of times    {elapsed:.2f} s")
print(f"effective rate  {total / elapsed:.2f} t/s")
print(f"last generation {generation:.2f} s")
```

![Python prints 127.19 seconds of prefill across 32 intervals, 515.28 tokens per second overall and 4.63 seconds for the final generation probe.](/assets/img/architecture/2026-12-21-ds4-token-throughput-terminal.png)

In Python 3.13.0, dividing the total tokens by the unrounded sum gave 515.28 tokens per second. A simple average of the rates would give equal weight to intervals of unequal duration. On a copy, removing a middle row triggered check intervals and truncating the end triggered incomplete sweep.

## Will the first token arrive after 127.19 seconds?

This estimate reconstructs prefill time from published rates. At the final generation rate of 27.64 tokens per second, a separate 128-token probe takes about 4.63 seconds. That duration covers the probe. It cannot tell you the time to first token. Adding the output probes from every interval would also misrepresent a single reply.

If the first 63,488 tokens are already processed, 5.14 seconds is a closer reference for the remaining input. For real latency, hold the checkpoint and quantization fixed, record cache state and time the first and last tokens from request submission. I did not run the model or measure weight loading, cache restoration or network overhead.

[Related exercise · Check the denominator in a Harness² report](/en/posts/2026-12-20-harness2-score-audit/)
