---
{
  "language": "ja",
  "translationKey": "2026-12-20-cinetic-caption-frame-check",
  "routeSlug": "2026-12-20-cinetic-caption-frame-check",
  "title": "3.467秒で始まる字幕は何フレーム目から？ Cinetic の字幕を Python で検証する",
  "description": "60 fps で字幕が1フレーム早く出る原因を再現し、WebVTT の24件のキューを3,600時点と照合します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "cinetic",
    "python",
    "webvtt",
    "video"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:24:18+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "公式 WebVTT ファイルを Python 3.13.0 で2通りに計算し、フレーム集合を照合しました。",
  "reviewSources": [
    "https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md",
    "https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt",
    "https://www.w3.org/TR/webvtt1/"
  ]
}
---

Cinetic の2番目の字幕は3.467秒に始まります。60を掛けると208.02です。小数点以下を切り捨ててフレーム208に描画すると、約0.33ミリ秒早く表示されます。**番号を0から振り、各フレームの開始時点で判定する場合、最初に表示するフレームは209です。**

[Cinetic](https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md) はコーディングエージェントを使ったモーションデザインのプロジェクトです。公式デモは60秒、1080p60と紹介されています。今回は[英語字幕](https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt)の時刻だけを読み、毎秒ちょうど60フレームの固定フレームレートを仮定します。

## 開始と終了を両方とも切り上げる理由

フレーム208と209の開始時刻はそれぞれ3,466.67ミリ秒と3,483.33ミリ秒です。終了時刻の6,017ミリ秒を換算すると361.02です。終了時刻に達する最初のフレームは362なので、ここからは表示しません。Python では `range(209, 362)` となり、最後に表示するのは361です。

![2番目の字幕は208では開始前、209から361まで表示し、362では終了](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-ja.svg)

整数のミリ秒を使うと浮動小数点の丸め誤差を避けられます。非負整数 n に対する `(n + 999) // 1000` は、n を1,000で割って切り上げた値です。終了時刻に使うと、最初に除外する番号が求まります。

## 字幕ファイル1つで再現する

空のディレクトリで curl を使い、UTC で2026年12月16日のメディア用コミットに固定したファイルを取得します。動画やプラグインは不要です。次のコードを frames.py に保存して `python3 frames.py` を実行します。

```sh
rev=1a3b25601cc390525eee35bdb5052751f8d0197f
curl -fsSL "https://raw.githubusercontent.com/Leonxlnx/cinetic/$rev/cinetic-v3-launch.en.vtt" -o demo.vtt
```

[WebVTT 仕様](https://www.w3.org/TR/webvtt1/)では終了時刻の後に位置などの設定を記述できます。このファイルにも `line:6%` があるため、右辺の最初の項目だけを読みます。時、分、秒、ミリ秒がそろった今回の書式を想定しています。

```python
from pathlib import Path

def ms(stamp):
    h, m, s = stamp.split(":")
    sec, frac = s.split(".")
    return ((int(h) * 60 + int(m)) * 60 + int(sec)) * 1000 + int(frac)

def first(t):
    return (t * 60 + 999) // 1000

spans = []
for line in Path("demo.vtt").read_text(encoding="utf-8-sig").splitlines():
    if " --> " not in line:
        continue
    left, right = line.split(" --> ", 1)
    a, b = ms(left), ms(right.split()[0])
    if not 0 <= a < b <= 60000:
        raise ValueError(line)
    spans.append((a, b))

frames = set()
for a, b in spans:
    frames.update(range(first(a), first(b)))
reference = {i for i in range(3600)
             if any(a * 60 <= i * 1000 < b * 60 for a, b in spans)}
assert frames == reference
print("cues", len(spans))
print("covered", len(frames), "uncovered", 3600 - len(frames))
a, b = spans[1]
print("cue 2", a, b, "ms")
print("floor", a * 60 // 1000, "first", first(a))
print("last", first(b) - 1, "exclusive", first(b))
```

### Python 3.13.0 での実行結果

```text
cues 24
covered 3247 uncovered 353
cue 2 3467 6017 ms
floor 208 first 209
last 361 exclusive 362
```

![字幕24件、表示3,247時点、非表示353時点、2番目の字幕の開始はフレーム209](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-terminal.png)

## 計算結果の確かめ方

最初の計算では各字幕のフレーム範囲の和集合を取ります。字幕が重なっても同じ時点を一度だけ数えるためです。次に0から3,599までの各時点が開始時刻以上かつ終了時刻未満かを直接調べました。2つの集合は要素まで一致しました。

字幕のない353時点がすべて字幕の欠落とは限りません。無音区間や意図した間かどうかは映像と音声を確認する必要があります。実際のプレーヤーでの表示時刻や音声との同期は測定していません。

レンダラーを作る場合は終了時刻がフレームの境界に一致する例も試してください。1秒で終わる字幕は59まで表示し、60は除外します。59.94 fps や可変フレームレートの動画では実際の表示タイムスタンプを使って計算してください。

[関連実習 · AG-UI のストリーミングメッセージを組み立てる](/ja/posts/2026-12-20-ag-ui-text-delta/)
