---
{
  "language": "en",
  "translationKey": "2026-12-20-harness2-score-audit",
  "routeSlug": "2026-12-20-harness2-score-audit",
  "title": "When 66.67% loses to 50% in an AI evaluation with Harness² scoring",
  "description": "Both runs graded three of four tasks. Compare their task IDs in Python to see how the ranking flips and why a zero belongs in the average.",
  "categories": [
    "ai"
  ],
  "tags": [
    "harness2",
    "python",
    "benchmark",
    "testing"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:49:23+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Reviewed the Harness² scoring function and compared two synthetic runs in Python 3.13.0.",
  "reviewSources": [
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume"
  ]
}
---

Your agent’s score rose from 50.00% to 66.67% after a configuration change. Should you ship it? **Check which task IDs were graded, even when the counts match.** On the tasks graded in both synthetic runs below, the original configuration A scores 75.00% and the new B scores 50.00%.

## Which tasks made it into the average?

[Google Research’s Harness²](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md) explores how to improve the prompts, tools, memory and other components that let a model act as an agent. Here we focus on the mean partial credit in its report.

The [report function](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111) groups rows by mode and k, then multiplies the mean frac of graded rows by 100. It counts ungraded rows separately. A graded zero therefore belongs in the average. We use one row per task and represent missing grades with None. The second calculation on shared IDs is an extra diagnostic for this exercise.

![A scores 50% on t1, t2 and t3. B scores 66.67% on t1, t2 and t4. On t1 and t2 alone A scores 75% and B scores 50%.](/assets/img/architecture/2026-12-20-harness2-score-audit-en.svg)

## Reproduce the reversal in Python

Save this as audit.py and run `python3 audit.py`. Only the standard library is required. The fractions from 0 to 1 are invented for this example.

```python
from statistics import mean

a = {"t1": 1,    "t2": 0.5,  "t3": 0,    "t4": None}
b = {"t1": 0.75, "t2": 0.25, "t3": None, "t4": 1}

def graded(run):
    return {k for k, v in run.items() if v is not None}

def score(run, ids):
    if not ids:
        return "N/A"
    return f"{100 * mean(run[k] for k in sorted(ids)):.2f}%"

common = graded(a) & graded(b)
for name, run in [("A", a), ("B", b)]:
    ids = graded(run)
    print(name, sorted(ids), score(run, ids))
print("shared", sorted(common))
print("A", score(a, common), "B", score(b, common))
```

![Python prints three graded IDs per run, the two shared IDs and both sets of averages.](/assets/img/architecture/2026-12-20-harness2-score-audit-terminal.png)

In Python 3.13.0, A’s zero on t3 stayed in the calculation, giving 1.5 ÷ 3. B included a perfect score on t4 in place of t3, giving 2 ÷ 3. Look at t1 and t2 individually. B scored 0.25 lower on each, even as its overall mean rose.

## Is winning on shared tasks enough?

Only two of four tasks overlap. If grading fails mainly on hard tasks, those two may give a misleading picture. Filtering with `if v` also drops A’s zero on t3 and inflates its mean to 75%. I checked that `is not None` keeps zero and that an empty intersection yields N/A.

Record the graded count, missing IDs and overlap alongside the mean. Investigate t4 for A and t3 for B first. The [resume guide](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume) says to repeat the same command to resume and use a fresh HARNESS2_RUNS_DIR when changing models or task selection. I did not launch an agent or test resumption.

[Related exercise · Distinguish zero from missing data in jcode logs](/en/posts/2026-12-20-jcode-ndjson-stream/)
