---
{
  "language": "zh-CN",
  "translationKey": "2026-12-21-ds4-token-throughput",
  "routeSlug": "2026-12-21-ds4-token-throughput",
  "title": "用 ds4 的数据估算 65,536 个令牌的处理时间，为什么会相差 37 秒？",
  "description": "用 Python 读取 M5 Max 的公开 CSV，计算 32 个区间的预填充耗时，区分最后一行的输入速度与生成速度。",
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
  "reviewScope": "核对 ds4 的性能文档和 CSV，用 Python 3.13.0 验证分段计算和缺行检测。",
  "reviewSources": [
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md",
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv"
  ]
}
---

本地模型读完一篇长文需要多久？用 65,536 除以 M5 Max 最后一行的每秒 398.50 个令牌，结果是 164.46 秒。**把各段新增的令牌数除以各自的速度，再把时间相加，结果是 127.19 秒。** 同一份数据，两种算法相差 37 秒以上。

## 最后一行实际处理了多少个令牌？

模型在生成回复前处理输入的阶段称为预填充（prefill）。根据 [ds4 基准测试说明](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md)，Flash Q2 基准实验每次将上下文增加 2,048 个令牌，记录新增区间的速度。在 [M5 Max 128 GB 的原始 CSV](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv) 中，ctx_tokens 是累计长度，prefill_tokens 是本次新增的数量。

第一段用时约为 2,048 ÷ 790.18，即 2.59 秒。最后一段从 63,488 增至 65,536，用时约为 2,048 ÷ 398.50，即 5.14 秒。用最后一行的速度估算全部输入，就等于假定前面每一段也以这个速度运行。

![只用最后一段的速度得到 164.46 秒。从首段的 2.59 秒到末段的 5.14 秒，各段相加得到 127.19 秒。](/assets/img/architecture/2026-12-21-ds4-token-throughput-zh-CN.svg)

## 用 Python 重新计算公开 CSV

在空目录中执行以下命令，下载固定版本的 CSV。把 Python 代码保存为同一目录下的 audit.py，再运行 `python3 audit.py`。只需标准库，无需下载模型权重。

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

![Python 输出 32 段预填充合计 127.19 秒，整体每秒 515.28 个令牌，最后一次生成测试约 4.63 秒。](/assets/img/architecture/2026-12-21-ds4-token-throughput-terminal.png)

在 Python 3.13.0 中，用令牌总数除以未经四舍五入的总耗时，得到每秒 515.28 个令牌。各段耗时不同，直接对速度列求算术平均会给每一段相同的权重。在副本中删除中间一行会触发 check intervals，截掉末尾则触发 incomplete sweep。

## 127.19 秒后就能看到第一个令牌吗？

这个数值是根据公开速度还原的预填充总耗时。最后一行的生成速度为每秒 27.64 个令牌，单独生成 128 个令牌约需 4.63 秒。这段时间覆盖整次生成测试，无法据此推断首个令牌的等待时间。估算一次回复时也不要把每个区间的测试输出全部加进去。

如果已经处理了前 63,488 个令牌，只需继续读取最后一段，那么 5.14 秒更有参考价值。测量真实请求时，应固定模型版本和量化方式，记录缓存状态，分别测量从提交请求到收到首个和最后一个令牌的时间。本次没有运行模型，也没有测量权重加载、缓存恢复和网络耗时。

[相关练习 · 核对 Harness² 评测报告中平均值的分母](/zh-CN/posts/2026-12-20-harness2-score-audit/)
