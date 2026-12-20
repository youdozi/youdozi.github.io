---
{
  "language": "ja",
  "translationKey": "2026-12-20-harness2-score-audit",
  "routeSlug": "2026-12-20-harness2-score-audit",
  "title": "AI 評価が 50% から 66.67% に上がったのに順位が逆転するのはなぜ？ Harness² の集計を試す",
  "description": "どちらの実験も 4 問中 3 問を採点しました。Python で問題 ID を照合し、0 点と未採点の違いを確かめます。",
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
  "reviewScope": "Harness² の集計処理をソースで確認し、Python 3.13.0 で架空の実験データを比較しました。",
  "reviewSources": [
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume"
  ]
}
---

エージェントの設定を変えると平均点が 50.00% から 66.67% に上がりました。新しい設定を採用してよいでしょうか。**採点済みの件数が同じでも、問題 ID を照合しましょう。** 以下の架空の実験で両方が採点された問題に絞ると、従来の設定 A は 75.00%、新しい設定 B は 50.00% です。

## 平均に含まれる問題を確認する

[Google Research の Harness²](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md) は、モデルがエージェントとして働くためのプロンプト、ツール、メモリなどを改善する手法を研究しています。今回はレポートの部分点の平均に注目します。

[公式の集計関数](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111) は実行モードと k で行を分け、採点済みの行の frac を平均して 100 を掛けます。未採点の行は別に数えます。採点結果が 0 点なら平均に含めます。ここでは 1 問につき 1 行とし、未採点を None で表します。共通 ID で再計算する部分は比較のために追加しました。

![A は t1、t2、t3 で 50%、B は t1、t2、t4 で 66.67%。共通の t1、t2 では A が 75%、B が 50% です。](/assets/img/architecture/2026-12-20-harness2-score-audit-ja.svg)

## Python で順位の逆転を再現する

次のコードを audit.py に保存して `python3 audit.py` を実行します。標準ライブラリだけで動きます。0 から 1 の値は説明用に作った部分点です。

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

![Python が各実験の採点済み ID を 3 件ずつ、共通 ID を 2 件、両方の平均を出力します。](/assets/img/architecture/2026-12-20-harness2-score-audit-terminal.png)

Python 3.13.0 で計算すると、A は t3 の 0 点を含めて 1.5 ÷ 3 です。B は t3 の代わりに満点の t4 が入り、2 ÷ 3 になります。t1 と t2 を個別に見ると、どちらも B のほうが 0.25 低いのに、全体の平均は上がっています。

## 共通の問題で勝てば採用できるか

共通の問題は 4 問のうち 2 問だけです。難しい問題に採点失敗が偏ると、この 2 問だけでは全体の性能を判断しにくくなります。また `if v` で絞ると A の t3 の 0 点まで消えて平均が 75% に上がります。`is not None` なら 0 点が残り、共通の問題がない場合は N/A になることも確認しました。

平均と一緒に採点済みの件数、未採点の ID、共通の問題数を記録しましょう。今回は A の t4 と B の t3 から調べます。[公式の再開手順](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume) によると同じコマンドで再開でき、モデルや問題の選択を変えるときは新しい HARNESS2_RUNS_DIR を使います。実際のエージェントの起動や再開は試していません。

[関連実習 · jcode のログで 0 と欠損を見分ける](/ja/posts/2026-12-20-jcode-ndjson-stream/)
