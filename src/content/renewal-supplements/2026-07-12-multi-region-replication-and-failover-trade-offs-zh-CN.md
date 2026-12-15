---
{"updatedAt": "2026-12-15T05:43:00Z"}
---

## 在演练中分别恢复读写

假设商品列表允许数据最多滞后 30 秒，订单允许丢失的写入窗口为 5 秒，写入恢复目标为 60 秒。切换开始 20 秒后，副本滞后 12 秒。此时可以开放列表查询，继续暂停下单。

到第 75 秒，副本只滞后 3 秒，旧主库也已禁止写入。按演练规则可以恢复下单，但比目标晚了 15 秒。记录恢复时间时也要记下超时量。

先检查读取数据的时效性。恢复写入需要满足两个条件：最后一次已确认的变更与恢复点相差不超过五秒，且旧主库已禁止写入。第40秒时，差距已缩小到三秒，但旧主库仍能接受写入，因此继续暂停写入。 [AWS 关于 RPO、RTO 和阻止旧主库写入的文档](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="恢复记录 → 检查读取数据的时效性 → 检查写入条件和用时 → 判断能否恢复">
<title>恢复记录 → 检查读取数据的时效性 → 检查写入条件和用时 → 判断能否恢复</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">恢复记录</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">检查读取数据的时效性</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">检查写入条件和用时</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">判断能否恢复</text>
</svg>
<figcaption>从上到下阅读判断流程。</figcaption>
</figure>

将代码保存为 `recovery.py`，并运行 `python3 recovery.py`。输出依次为经过的秒数、能否恢复读取、能否恢复写入、是否达到时间目标。输入是假设数据，本地执行并未测量数据库故障转移。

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

[韩语版对应条目 · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
