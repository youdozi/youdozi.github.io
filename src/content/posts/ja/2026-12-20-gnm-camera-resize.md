---
{
  "language": "ja",
  "translationKey": "2026-12-20-gnm-camera-resize",
  "routeSlug": "2026-12-20-gnm-camera-resize",
  "title": "Google GNM で画像の幅と高さを逆に渡しても焦点距離が変わらない理由",
  "description": "800×600 の画像では幅と高さを入れ替えても焦点距離は 866.03 ピクセルです。切り出し後の主点のずれを Python で調べます。",
  "categories": [
    "ai"
  ],
  "tags": [
    "gnm",
    "python",
    "computer-vision",
    "camera"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:31:39+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Python 3.13.0 で GNM Prediction の計算式を再現し、引数の順序を変えて比較しました。",
  "reviewSources": [
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md",
    "https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py"
  ]
}
---

顔の画像を切り出して縮小したときに目印が左下にずれたら、**カメラの関数に幅と高さを渡す順番**を確認しましょう。800×600 の例で順番を逆にすると、焦点距離は同じでも縮小後の主点が左に 50 ピクセル、下に 50 ピクセル移動しました。

## 配列から読み取る順番と関数に渡す順番

Google が [12 月 17 日に公開した GNM Prediction](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/README.md) は、画像や単眼動画から頭部の 3D メッシュを推定します。[公式の GMR の例](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/README.md) では `height, width = image.shape[:2]` で画像サイズを読み、`PinholeIntrinsics.from_image_sizes([(width, height)])` で幅を先に渡します。続いて実際に切り出す関心領域（ROI）の座標系にカメラ行列を変換します。

[カメラの実装](https://github.com/google/GNM/blob/90ba15b0d4ab97c32414a363463f66e8e9215b18/gnm/prediction/predictors/core/camera.py) は対角画角を 60° と仮定し、対角線の長さを 2 × tan(30°) で割って焦点距離 f を求めます。どちらの順番でも対角線は 1,000 ピクセルです。一方、光軸と画像面が交わる主点はここでは (幅/2, 高さ/2) とするため、座標が入れ替わります。

![幅が先なら (400, 300) から (100, 100) に、高さが先なら (300, 400) から (50, 150) に移ります。](/assets/img/architecture/2026-12-20-gnm-camera-resize-ja.svg)

## probe.py に保存して python3 probe.py を実行

```python
from math import hypot, radians, tan

def intrinsics(w, h):
    f = hypot(w, h) / (2 * tan(radians(30)))
    return f, w / 2, h / 2

def crop(f, x, y):
    return f / 2, (x - 200) / 2, (y - 100) / 2

h, w = 600, 800
good = intrinsics(w, h)
bad = intrinsics(h, w)
assert good[0] == bad[0]
for label, values in [("WH", good), ("HW", bad)]:
    for stage, row in [("full", values), ("crop", crop(*values))]:
        print(label, stage, *(round(v, 2) for v in row))
assert crop(*good)[1:] == (100, 100)
assert crop(*bad)[1:] == (50, 150)
```

![WH と HW の焦点距離は同じで、縮小後の主点はそれぞれ (100, 100) と (50, 150) です。](/assets/img/architecture/2026-12-20-gnm-camera-resize-terminal.png)

Python 3.13.0 で実行しました。末尾の 3 列は順に f、x、y です。元画像の左上を原点とし、(200, 100) から 400×400 の正方形を切り出して 200×200 に縮小します。WH では元画像の主点がこの領域の中央に来ます。HW では x が小さくなり、y が大きくなります。画像では下に行くほど y が増えます。

## 正方形のテストで見落とす理由

正方形は幅と高さを交換しても値が同じです。回帰テストでは長方形の入力を用意し、主点の両座標を確認しましょう。GNM は領域の拡張と縦横比の調整を済ませた ROI の変換行列をカメラ行列の左から掛けます。最初の検出枠と異なる場合は最終 ROI を使います。今回計算したのは平行移動と縮小だけです。モデルの推論や顔検出の精度は検証していません。

[関連実習 · Cinetic の字幕時刻をフレーム番号に変換する](/ja/posts/2026-12-20-cinetic-caption-frame-check/)
