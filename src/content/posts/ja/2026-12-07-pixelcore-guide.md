---
{
  "title": "PixelCoreの使い方 — AIエージェントで光の表現が映えるピクセルアートを作る",
  "description": "PixelCoreのWebGL2エンジンがレイヤーと照明を合成する流れを解説し、雨上がりのバス停を6秒のループにするプロンプト例を紹介します。",
  "language": "ja",
  "translationKey": "2026-12-07-pixelcore-guide",
  "routeSlug": "2026-12-07-pixelcore-guide",
  "kind": "post",
  "publishedAt": "2026-12-07T18:36:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "pixelcore",
    "pixel-art",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-07",
  "reviewStatus": "source-audited",
  "reviewScope": "検証範囲。コミットを固定した xikhar/pixelcore のREADME、エンジンのエントリーポイント、録画と環境チェックのスクリプトを照合しました。バス停のプロンプトは使用例です。スキルのインストールや新しいシーンのレンダリングは行っていません。",
  "reviewSources": [
    "https://github.com/xikhar/pixelcore",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs",
    "https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/gfx/renderer.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/selftest.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/harness.mjs"
  ]
}
---

雨の夜、バス停のランプがつくと、水たまりにも光が広がります。カメラを動かすと、手前の標識と遠くの建物が異なる速さで流れていきます。**PixelCoreは、こうしたピクセルアートのシーンをAIコーディングエージェントと一緒に作るためのオープンソースのスキルです。** 作業手順にWebGL2レンダリングエンジンとキャプチャーツールが付属しており、静止画、ループアニメーション、小さなブラウザーゲームを作れます。 [PixelCore公式リポジトリ](https://github.com/xikhar/pixelcore)

## シーンをレイヤー・表面・光・動きに分ける

バス停のシーンを作るなら、まず手前の標識、中景のバス停、遠景の建物に異なる奥行きを設定します。同じカメラ移動でも、手前の標識が画面上で大きく動くと、遠近感が生まれます。次に屋根と地面の形を決め、濡れた地面のように光が当たると見え方が変わる表面には、それに合ったマテリアルを設定します。

エンジンは表面の色、向き、奥行き、発光の情報を使って照明と影を合成し、最終的な色を指定したパレットに合わせます。そのため、ランプの位置を変えたときにシーン全体の照明を再計算できます。公式ギャラリーのレンダリングパスの例では、ベースカラー、表面の向き、奥行き、発光、照明、最終フレームが1枚にまとまっており、この流れを確認できます。 [エンジンのエントリーポイント](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [レンダリングパスの例](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![レイヤー・表面・光・動き → 色・表面の向き・奥行き・発光 → 照明と影を合成 → パレットに合わせた最終フレーム.](/assets/img/architecture/pixelcore-guide-ja.svg)

## 最初の実習 · 夜のバス停を6秒のループにする

公式READMEでは、次のコマンドで現在のプロジェクトにスキルをインストールする方法を案内しています。成果物を開くにはWebGL2に対応したブラウザーが必要です。キャプチャーと録画のスクリプトにはNode.js 22以降と、ChromeまたはChromiumを使います。`ffmpeg` があればMP4やGIFを作れます。なければ録画ツールがPNGの連番画像を保存します。 [インストールと実行環境](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [録画スクリプト](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

最初からゲームを丸ごと作るより、**光源が1つ、繰り返す動きが1つのシーン**のほうが扱いやすくなります。プロンプトには解像度、構図、動かす対象、成果物の形式を含めます。

```text
PixelCoreで320×180のピクセルアートのシーンと、6秒のループアニメーションを作ってください。

場面は雨上がりの夜の小さなバス停です。
手前に標識、中景にバス停と水たまり、遠景に建物を置いてください。
背景は濃紺を基調にし、バス停のオレンジ色のランプが
濡れた地面に映るようにしてください。

カメラは固定し、水面に穏やかな波紋をつけてください。
6秒で先頭に戻るとき、光や波紋が急に変わらないようにしてください。

ブラウザーで開けるHTMLと、代表的なPNG画像を1枚渡してください。
ffmpegがあればMP4も作ってください。
```

まず静止フレームで、**ランプが照らす地面と反射の位置が合っているか**を確認します。続いて、動画の終わりから冒頭につながる区間を繰り返し再生します。つなぎ目で波紋や明るさが急に変わるなら、まずそのアニメーションの周期を調整します。PixelCoreの `shot.mjs` はフレームや照明パスごとの画像をキャプチャーでき、`record.mjs` は一定の時間間隔でフレームを記録します。 [キャプチャースクリプト](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [録画スクリプト](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

ゲーム制作に使うなら、**1画面で照明と動きの方向性を決めるプロトタイプ**から始められます。雰囲気が決まれば、同じシーンでランプの色、影、波紋だけを変えて比較しやすくなります。キャラクター操作を追加したら、フレームの見た目に加え、キー入力、移動、当たり判定も実際にプレイして確認します。

*検証範囲。コミットを固定した `xikhar/pixelcore` のREADME、エンジンのエントリーポイント、録画と環境チェックのスクリプトを照合しました。バス停のプロンプトは使用例です。スキルのインストールや新しいシーンのレンダリングは行っていません。* [確認したコミット](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
