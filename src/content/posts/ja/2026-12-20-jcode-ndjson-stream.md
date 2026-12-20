---
{
  "language": "ja",
  "translationKey": "2026-12-20-jcode-ndjson-stream",
  "routeSlug": "2026-12-20-jcode-ndjson-stream",
  "title": "Python で jcode のログを読むと入出力のトークン数が 0 になる理由",
  "description": "jcode の公開 NDJSON ファイルを 2 つ使って集計漏れを再現します。イベントの種類とキーを順に調べ、欠損値と実際の 0 を区別します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "jcode",
    "python",
    "ndjson",
    "testing"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:42:01+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Python 3.13.0 で両サンプルとキーの欠損、値の矛盾、型の誤りを検証しました。",
  "reviewSources": [
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson",
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson",
    "https://github.com/ndjson/ndjson-spec"
  ]
}
---

入出力のトークン数がどちらも 0 なら、まず元のログを 1 行確認しましょう。jcode のサンプルの一方で `get("input", 0)` は入力 10 トークンを取りこぼしました。**イベントの種類を絞ってからキーを確認する**と、両方のファイルから入力 10、出力 3 を読み取れます。

## 同じ output に文字列が入る理由

コーディングツール jcode の [legacy サンプル](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson) と [named サンプル](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson) を開きます。どちらも最初の行は `tool_done` イベントで、`output` にはツールが読み取ったテキストが入ります。トークン数が出てくるのは 2 行目の `token_usage` です。output という名前だけで合計すると文字列が混ざります。

[NDJSON の仕様](https://github.com/ndjson/ndjson-spec) では改行で JSON テキストを区切ります。最初の行の文字列に含まれる `\n` はエスケープされた改行です。ファイルの実際の改行で分割してから、各行を解析します。両方とも `v=1` なので、バージョンだけではキーを判別できません。

![ツールの出力を除外し、使用量イベントでキーの別名を調べると、どちらも入力 10、出力 3 になります。](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-ja.svg)

## 同じファイルで読み方を比較する

空のディレクトリで次のコマンドを実行します。同じ場所に Python コードを probe.py として保存し、`python3 probe.py` を実行してください。標準ライブラリだけで動きます。

```bash
base=https://raw.githubusercontent.com/1jehuang/jcode/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1
curl -fsSLO "$base/legacy.ndjson"
curl -fsSLO "$base/named.ndjson"
```

```python
import json
from pathlib import Path

def count(event, key):
    values = [event[k] for k in (key, key + "_tokens") if k in event]
    if not values or any(type(v) is not int or v < 0 for v in values):
        raise ValueError(key)
    if len(set(values)) != 1:
        raise ValueError("conflict: " + key)
    return values[0]

for name in ("legacy", "named"):
    rows = Path(name + ".ndjson").read_text(encoding="utf-8").split("\n")
    events = [json.loads(line) for line in rows if line.strip()]
    usage = [e for e in events if e["ev"] == "token_usage"]
    assert len(usage) == 1
    e = usage[0]
    print(name, "events", len(events))
    print("old only", e.get("input", 0), e.get("output", 0))
    print("checked", count(e, "input"), count(e, "output"))
```

![従来のキーだけだと named は 0 と 0 になり、確認後は両方とも 10 と 3 になります。](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-terminal.png)

Python 3.13.0 で実行すると、各ファイルからイベントを 2 件読み取れました。old only の行は legacy で 10 と 3、named で 0 と 0 でした。named が使うキーは input_tokens と output_tokens です。checked の行はどちらも 10 と 3 でした。同じ例を別の形式で表したものなので、足し合わせると二重計上になります。

## 実際の 0 を残すには

両方のキーに 0 を入れると、関数は 0 を一度だけ返しました。値が 1 と 2 に分かれた場合や、どちらのキーもない場合は ValueError が発生しました。負数、文字列、真偽値も拒否しました。Python の bool は int のサブクラスなので型の一致を調べています。

このコードは使用量イベントが各ファイルに 1 件だけあることを前提にしています。複数件を集計する場合は、各値が累計か増分かを先に確認してください。キャッシュ入力の値は加算していません。モデルの呼び出しや請求額の検証も行っていません。

[関連実習 · AG-UI のストリーミングメッセージを組み立てる](/ja/posts/2026-12-20-ag-ui-text-delta/)
