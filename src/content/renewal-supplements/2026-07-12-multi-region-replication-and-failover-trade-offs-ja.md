---
{"updatedAt": "2026-12-15T05:43:00Z"}
---

## 読み取りと書き込みを別々に再開する訓練

架空の訓練で、読み取りには 30 秒までの古さを許し、書き込みの損失許容時間を 5 秒、復旧目標を 60 秒とします。切り替え開始から 20 秒後、複製の遅れが 12 秒なら、参照用の一覧は開けても注文受付は待ちます。

75 秒後に遅れが 3 秒に縮まり、旧系への書き込みも遮断できたら、訓練の再開条件を満たします。ただし復旧目標は 15 秒超過したため、再開時刻と超過時間を両方記録します。

まず読み取りデータの鮮度を確認します。書き込みの再開には、最後に応答済みの更新から復旧地点までの差が5秒以内で、旧プライマリへの書き込みが遮断されていることが必要です。40秒の時点では差は3秒ですが、旧プライマリはまだ書き込みを受け付けます。新しい書き込みは保留します。 [RPO、RTO、書き込みの遮断に関するAWSの資料](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="復旧記録 → 読み取りデータの鮮度を確認 → 書き込み条件と経過時間を確認 → 再開を判定">
<title>復旧記録 → 読み取りデータの鮮度を確認 → 書き込み条件と経過時間を確認 → 再開を判定</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">復旧記録</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">読み取りデータの鮮度を確認</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">書き込み条件と経過時間を確認</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">再開を判定</text>
</svg>
<figcaption>判定手順を上から順に読みます。</figcaption>
</figure>

コードを `recovery.py` に保存し、`python3 recovery.py` で実行します。出力は経過秒数、読み取りと書き込みの再開可否、時間目標の達成状況です。入力は仮想データです。このローカル実行ではデータベースの切り替え時間を計測していません。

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

[韓国語版の該当記事 · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
