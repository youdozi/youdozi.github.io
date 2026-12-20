---
{
  "language": "ja",
  "translationKey": "2026-12-21-ds4-token-throughput",
  "routeSlug": "2026-12-21-ds4-token-throughput",
  "title": "ds4 で 65,536 トークンの処理時間を見積もると 37 秒の差が出る理由",
  "description": "M5 Max の公開 CSV を Python で読み、32 区間のプリフィル時間を計算します。最終行の速度が適用できる範囲と生成時間の違いを確認します。",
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
  "reviewScope": "ds4 の性能資料と CSV を照合し、Python 3.13.0 で区間ごとの計算と欠損行の検出を確認しました。",
  "reviewSources": [
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md",
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv"
  ]
}
---

ローカルモデルが長い文書を読み込むには何秒かかるでしょうか。65,536 トークンを M5 Max の最終行の速度である毎秒 398.50 トークンで割ると 164.46 秒です。**各区間で追加したトークン数をその区間の速度で割り、時間を合計すると 127.19 秒**です。同じデータでも 37 秒以上の差が出ます。

## 最終行で実際に処理したトークン数

モデルが回答を生成する前に入力を処理する段階をプリフィル（prefill）と呼びます。[ds4 のベンチマーク資料](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md) によると、Flash Q2 の基準測定では文脈を 2,048 トークンずつ伸ばし、追加した区間の速度を記録します。[M5 Max 128 GB の CSV](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv) では ctx_tokens が累計で、prefill_tokens が今回の追加分です。

最初の区間は 2,048 ÷ 790.18 で約 2.59 秒です。最後は 63,488 から 65,536 まで伸ばしたので、2,048 ÷ 398.50 で約 5.14 秒です。最後の速度を全体に使うと、それ以前の区間もすべて同じ速度で処理したと仮定することになります。

![最後の速度だけなら 164.46 秒。最初の 2.59 秒から最後の 5.14 秒まで各区間を合計すると 127.19 秒です。](/assets/img/architecture/2026-12-21-ds4-token-throughput-ja.svg)

## 公開 CSV を Python で再計算する

空のディレクトリで次のコマンドを実行し、バージョンを固定した CSV を取得します。同じ場所に Python コードを audit.py として保存し、`python3 audit.py` を実行します。標準ライブラリだけで動くのでモデルの重みは不要です。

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

![Python の出力は 32 区間のプリフィルが計 127.19 秒、全体で毎秒 515.28 トークン、最後の生成テストが 4.63 秒です。](/assets/img/architecture/2026-12-21-ds4-token-throughput-terminal.png)

Python 3.13.0 で合計トークン数を丸める前の総時間で割ると、毎秒 515.28 トークンになりました。速度の単純平均では所要時間の異なる区間を同じ重みで扱ってしまいます。コピーの途中の行を削除すると check intervals、末尾を切り詰めると incomplete sweep で停止しました。

## 127.19 秒で最初のトークンが届くのか

この値は公開された速度から逆算したプリフィル時間の合計です。最終行の生成速度は毎秒 27.64 トークンで、別に 128 トークンを生成するテストには約 4.63 秒かかる計算です。この時間から最初のトークンまでの待ち時間は分かりません。1 回の回答を見積もるときに各区間の生成テストをすべて足すのも避けましょう。

すでに 63,488 トークンを処理して最後の区間だけを追加するなら、5.14 秒のほうが参考になります。実際に測るときはモデルと量子化設定を固定し、キャッシュの状態を記録して、リクエスト送信から最初と最後のトークンまでを別々に計測します。今回はモデルを実行しておらず、重みの読み込み、キャッシュの復元、通信時間は未測定です。

[関連実習 · Harness² の評価表で平均の分母を確認する](/ja/posts/2026-12-20-harness2-score-audit/)
