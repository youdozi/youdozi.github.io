---
{
  "language": "ja",
  "translationKey": "2026-12-21-anarlog-transcript-search",
  "routeSlug": "2026-12-21-anarlog-transcript-search",
  "title": "議事録にあるはずの言葉が検索できない原因を Anarlog の文字起こしで調べる",
  "description": "韓国語の文字起こし 925 件を Python で連結し、空白の扱いで検索結果が変わる理由と元の区間を特定する方法を確認します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "anarlog",
    "python",
    "search",
    "transcription"
  ],
  "kind": "post",
  "publishedAt": "2026-12-21T01:32:19+09:00",
  "reviewedAt": "2026-12-21",
  "reviewStatus": "source-audited",
  "reviewScope": "Python 3.13.0 で公開サンプルの連結方法を 3 通り比較し、全ての文字位置を照合しました。",
  "reviewSources": [
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md",
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json",
    "https://docs.python.org/3/library/bisect.html#bisect.bisect_right"
  ]
}
---

議事録で韓国語の「무엇을 도와드」を検索しても見つからないときは、文字起こしの断片をつなぐ処理を確認しましょう。このサンプルでは**元の空白を残し、区切り文字を加えずにつなぐ**と 1 件見つかります。断片の間に空白を加えても、各断片の前後をトリミングしても 0 件です。

## 単語の途中にある断片の境界

会議メモアプリ [Anarlog](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md) の[韓国語の公開サンプル](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json) には、start、end、text を持つレコードが 925 件あります。うち 127 件は text が空白文字だけです。今回はファイルを読み込む自作コードを検証します。アプリ自体の検索機能は試していません。

0 から数えると 8 番は「무」、9 番は「엇을␣」、10 番は「도와드릴」です。図の ␣ は空白 1 文字です。区切りを加えると最初の単語が「무 엇을」に分かれます。各断片に strip を使うと 9 番末尾の空白が消えて「무엇을도와드릴」になります。

![検索語は 8 番から 10 番にまたがります。最後の 릴 は検索語の外にありますが返却範囲に含まれます。](/assets/img/architecture/2026-12-21-anarlog-transcript-search-ja.svg)

## 検索結果から元の区間を特定する

空のディレクトリでバージョンを固定したファイルを取得します。同じ場所に Python コードを find.py として保存し、`python3 find.py` を実行します。標準ライブラリだけを使い、結果の要約だけを表示します。

```bash
curl -fsSLO https://raw.githubusercontent.com/fastrepl/anarlog/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json
```

```python
import json
from bisect import bisect_right
from itertools import accumulate
from pathlib import Path

rows = json.loads(Path("transcription.json").read_text(encoding="utf-8"))
parts = [r["text"] for r in rows]
text = "".join(parts)
ends = list(accumulate(map(len, parts)))

def locate(q):
    if not q:
        raise ValueError("empty query")
    pos = text.find(q)
    if pos < 0:
        return None
    first = bisect_right(ends, pos)
    last = bisect_right(ends, pos + len(q) - 1)
    return first, last, rows[first]["start"], rows[last]["end"]

q = "무엇을 도와드"
print("rows", len(rows))
print("raw", text.count(q))
print("spaces", " ".join(parts).count(q))
print("strip", "".join(p.strip() for p in parts).count(q))
print("match", locate(q))
```

![そのまま連結すると 1 件、空白の追加と削除では各 0 件。最初の一致は (8, 10, 2154, 3200) です。](/assets/img/architecture/2026-12-21-anarlog-transcript-search-terminal.png)

Python 3.13.0 で実行すると raw は 1、spaces と strip は両方とも 0 でした。match の先頭 2 つは断片の番号です。残りの 2154 と 3200 は元データの start と end です。10 番には検索語の後の 릴 も含まれるため、再生位置を決めるおおよその目安として使えます。

## 境界で 1 文字ずれないようにする

ends に保存するのは各断片が終わった直後の位置です。仮に最初の断片が 1 文字なら、位置 0 はその断片に属し、位置 1 は次の断片に属します。[bisect_right](https://docs.python.org/3/library/bisect.html#bisect.bisect_right) は同じ値の境界を通り過ぎます。最後に一致した文字の位置は、開始位置に検索語の長さを足して 1 を引いた値です。

各文字が属する断片の番号を順番に並べて全 1,873 か所を照合し、一致を確認しました。空の検索語はエラーになり、見つからない場合は None を返します。対象は最初の一致だけです。空白をまとめたり Unicode を正規化したりする場合は、元の位置への対応表も残してください。音声との同期は未確認です。

[関連実習 · jcode のログで欠損値を調べる](/ja/posts/2026-12-20-jcode-ndjson-stream/)
