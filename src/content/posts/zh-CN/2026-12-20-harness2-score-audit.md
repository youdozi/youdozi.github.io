---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-harness2-score-audit",
  "routeSlug": "2026-12-20-harness2-score-audit",
  "title": "AI 评测从 50% 升到 66.67%，为什么排名却反转了？用 Harness² 的计分方式做实验",
  "description": "两次实验都给四道题中的三道打了分。用 Python 核对题目 ID，看看为什么要区分零分和缺失的评分。",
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
  "reviewScope": "核对 Harness² 的计分源码，并在 Python 3.13.0 中比较两组模拟数据。",
  "reviewSources": [
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume"
  ]
}
---

更换智能体配置后，平均分从 50.00% 提高到了 66.67%。可以直接采用新配置吗？**即使已评分的题数相同，也要核对题目 ID。** 在下面的模拟实验中，只看两次都有评分的题目，原配置 A 得到 75.00%，新配置 B 得到 50.00%。

## 哪些题进入了平均分？

[Google Research 的 Harness²](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md) 研究如何改进提示词、工具、记忆等组件，让模型更好地作为智能体执行任务。这里仅分析报告中部分得分的平均值。

[官方汇总函数](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111) 按运行模式和 k 分组，对已评分记录的 frac 求平均再乘以 100，单独统计未评分的记录。因此，已经评为零分的题目也要计入平均值。这里假设每题一条记录，用 None 表示未评分。取共同 ID 再计算一次是本例额外加入的诊断步骤。

![A 在 t1、t2、t3 上得 50%，B 在 t1、t2、t4 上得 66.67%。只看 t1、t2 时，A 得 75%，B 得 50%。](/assets/img/architecture/2026-12-20-harness2-score-audit-zh-CN.svg)

## 用 Python 复现排名反转

将代码保存为 audit.py，运行 `python3 audit.py`。只需标准库。0 到 1 之间的分数均为模拟数据。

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

![Python 输出每组的三个已评分 ID、两个共同 ID 和两种计算方式下的平均分。](/assets/img/architecture/2026-12-20-harness2-score-audit-terminal.png)

在 Python 3.13.0 中，A 的 t3 得了零分，因此计算式为 1.5 ÷ 3。B 计入了满分的 t4，缺少 t3，计算式为 2 ÷ 3。逐题看 t1 和 t2，B 每题都比 A 低 0.25，总平均分却更高。

## 共同题目上领先就够了吗？

两组只有两道共同题目，占总数的一半。如果评分失败集中在难题上，只看剩下的题目就可能误判。使用 `if v` 过滤也会丢掉 A 在 t3 上的零分，把均分抬高到 75%。实测 `is not None` 能保留零分，交集为空时函数返回 N/A。

建议在平均分旁记录已评分题数、未评分 ID 和共同题数。这里先排查 A 的 t4 和 B 的 t3。[官方续跑指南](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume) 建议重复同一命令以继续运行，更换模型或题目集合时使用新的 HARNESS2_RUNS_DIR。本例未启动智能体，也未测试续跑功能。

[延伸练习 · 在 jcode 日志中区分零值和缺失值](/zh-CN/posts/2026-12-20-jcode-ndjson-stream/)
