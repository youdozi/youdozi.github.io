---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "ローカルLLM 第2回 · MagnitudeがMoEをGPUメモリ・RAM・SSDに分ける仕組み",
  "description": "小さな例でエキスパートの配置とプリフェッチをたどり、Magnitudeでローカル推論を確認します。Ollamaと比較できる条件とSSDストリーミングの限界を説明します。",
  "categories": [
    "util"
  ],
  "tags": [
    "llm",
    "local-ai",
    "magnitude",
    "moe",
    "ollama"
  ],
  "sourcePath": "src/content/posts/en/2026-12-15-magnitude-moe-inference.md",
  "sourceSha256": "7724bc43823f3f602ad10b1b5304f9417df70e6a7a2d88c09f5cd362b29f4050",
  "draftSha256": "3a7685990311b31d858758c2383478a617100de6f07431a43318c53c6ffefd14",
  "manifestPath": ".pipeline/technical-translations/batch-382/manifest.json",
  "manifestSha256": "1cd4669694c52074d64f9222693265ce9e06c63e89928365ab19df9df06afbe1",
  "publishedAt": "2026-12-15T21:40:29.409Z",
  "updatedAt": "2026-12-15T21:40:29.409Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 383,
    "approvedAt": "2026-12-15T21:40:29.409Z",
    "basis": "The owner requested all missing language editions of the published llmfit model selection and Magnitude MoE inference articles from PR #382. The delegated publication instruction covers only these two articles in Japanese, Simplified Chinese, German, French, Spanish, Russian and Hindi and their localized diagrams, pinned in PR #383."
  }
}
---

Magnitudeは、対応する疎なMoEモデルを実行するとき、よく使う重みを高速なメモリに残し、必要なエキスパートの重みをRAMやSSDから取得します。モデル全体をGPUに載せられないときの選択肢ですが、ランタイムが各トークンに必要な重みを間に合うように供給できることが条件です。[Ollama入門](/en/posts/2026-11-05-local-llm-at-home/)と[llmfitでのモデル選び](/en/posts/2026-12-15-llmfit-local-model-selection/)に続き、今回はモデルの大きさと実際の配置の違いを見ます。[Magnitudeのリポジトリ](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## ルーターが選んだエキスパートをどこから取得するか

MoE（Mixture of Experts）層には、同じ役割を担う複数のエキスパートネットワークがあります。ルーターは層に入るトークンの表現から、実行するエキスパートの一部を選びます。総パラメータ数には全エキスパートが含まれますが、トークンを処理するときに使うのは有効になったエキスパートとモデルの共通計算です。次のトークンにどのエキスパートが必要かは、入力と層によって変わります。

ディスクリートGPUの場合を考えます。Magnitudeが説明する階層配置では、共通層と最も頻繁に使うエキスパートをVRAMに残し、次によく使うものをシステムRAMに置きます。残りの重みはSSDに置きます。プリフェッチは需要を先読みし、転送と計算を重ねて実行できるようにします。VRAMにある重みはすぐに使え、RAMにある重みはGPUに供給できます。どちらにもなければ、ストレージからの読み出しが必要になることがあります。Apple SiliconではCPUとGPUがユニファイドメモリを共有するため、ディスクリートGPU環境の二つの物理メモリをそのまま当てはめることはできません。[階層配置](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![選ばれたエキスパートをGPUメモリ、RAM、SSDの順に探し、必要に応じてGPUキャッシュを更新し、取得元ごとの回数を出力する流れ](/assets/diagrams/technical/ja-2026-12-15-magnitude-moe-inference.svg)

### モデルを使わずにキャッシュヒットとSSDアクセスを再現する

このPython 3の例では、GPUキャッシュにエキスパートのブロックを二つ格納できます。トークンごとに、あらかじめ選んだエキスパートを一つ処理します。RAMにはB、SSDにはA、B、Cがあり、GPUはAを保持した状態で始まります。GPUにないエキスパートは取得元を記録してキャッシュに追加し、必要なら最も長く使われていない項目を追い出します。ルーター、RAMキャッシュの更新、転送の重複実行、プリフェッチは省略しています。実際のSSDから重みを読まずに、分岐を確かめる例です。

```python
from collections import Counter, OrderedDict

gpu = OrderedDict.fromkeys(["A"])
ram = {"B"}
ssd = {"A", "B", "C"}
counts = Counter()

for expert in ("A", "B", "C", "B", "A"):
    if expert in gpu:
        source = "gpu"
    elif expert in ram:
        source = "ram"
    elif expert in ssd:
        source = "ssd"
    else:
        raise KeyError(expert)

    gpu[expert] = None
    gpu.move_to_end(expert)
    if len(gpu) > 2:
        gpu.popitem(last=False)
    counts[source] += 1
    print(expert, source, ",".join(gpu))

print(dict(counts))
```

Python 3.13.0での実行結果です。

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

最後のAは最初のリクエストではGPUにありましたが、Cを読み込んだときに追い出されました。推論中にキャッシュミスが続き、プリフェッチで補えない場合、GPUはデータを待つことがあります。SSDの遅延と帯域幅、GPUの接続帯域幅、メモリの余裕がいずれも影響します。有効なエキスパート、共通の重み、ランタイムのバッファ、コンテキストの状態を置く作業領域も必要です。これらの回数は特定の入力に対するシミュレーションの出力です。エンジンのSSD読み込みやスループットの測定値ではありません。

## 対応環境を確認し、小さなモデルを試す

Magnitude CLI `0.3.33` は2026年12月15日（UTC）に公開されました。この版の互換性ドキュメントには、Apple SiliconでのmacOS 15以降とMetal、LinuxとWindowsでのNVIDIA Ampere（コンピュート機能8.0）以降と対応ドライバーによるCUDA、追加のデバイス要件を満たした場合のVulkan 1.3が記載されています。Intel MacはCPUで実行します。GPU要件を満たさない機器にもCPUで実行する経路がある場合があります。モデルファミリーと形式の対応状況は別途確認してください。[公式リリース](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33)、[バックエンド別の互換性](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

CLIがインストール済みでローカルサービスが動いていれば、次のコマンドで検出されたバックエンド、デバイス、対応ファミリー、導入済みモデルを確認できます。サービスが停止している場合は、別のターミナルで導入済みCLIを使って `magnitude serve` を実行します。`models show` には、モデルのダウンロード前にも確認できる配置と速度の評価が表示されます。実際の生成の測定値と並べて記録する場合は推定値と明記します。[CLIリファレンス](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

実際にトークンを生成できるか確かめるには、小規模な密モデルを使います。以下のコマンドはモデルの作者が公開した約229 MBのLFM2.5-350M Q4_K_Mを一時ディレクトリに取得します。POSIXシェル、curl、shasum、jqが必要です。[公式GGUFとSHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

```sh
model_dir=$(mktemp -d)
gguf='LFM2.5-350M-Q4_K_M.gguf'
revision='657e078c94084481950a2d555a941481f715536b'
sha256='7e6f72643caafc9a68256686638c4d7916f2cec76d1df478d4c3ddcd95a6aed4'
(
  set -eu
  cd "$model_dir"
  curl -fsSL "https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/$revision/$gguf" -o "$gguf"
  printf '%s  %s\n' "$sha256" "$gguf" | shasum -a 256 -c
)
```

チェックサムの検証に成功したら一時ディレクトリを追加し、一覧でそのGGUFのモデルIDを探します。スキャンが進行中なら、完了後に一覧を再確認します。

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

プレースホルダーをそのIDで置き換え、コンテキストを4,096に設定してモデルを読み込みます。Magnitudeが最適化中なら、モデルの準備が整うまで待ちます。

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

デフォルトのポートにローカルリクエストを送ります。別のポートでサービスを起動した場合は、URLのポートを置き換えます。[MagnitudeのAPIエンドポイント](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

```sh
payload=$(jq -n --arg model "$model_id" '{
  model: $model, messages: [{role: "user", content: "Name three colors."}],
  max_tokens: 32, temperature: 0, stream: false
}')
curl --noproxy '*' -fsS --max-time 120 \
  http://127.0.0.1:10100/inference/v1/chat/completions \
  -H 'Content-Type: application/json' -d "$payload" |
  jq -e 'select((.choices[0].message.content // "") | length > 0) |
    {finish_reason: .choices[0].finish_reason, text: .choices[0].message.content, usage}'
```

Apple M2、ユニファイドメモリ16 GB、macOS arm64の環境で、一時ディレクトリからリリース版のCLIとエンジンを起動しました。MagnitudeはMetalを検出し、リクエストはプロンプト13トークンと生成32トークンを報告して、`length` の上限で終了しました。密モデルを使っているため、このリクエストではSSDからのMoEエキスパートのストリーミングは検証できません。終了後は `magnitude models stop "$model_id"` と `magnitude models folders remove "$model_dir"` でモデルをアンロードし、フォルダーの登録を解除できます。

## Ollamaと比較できる条件

速度を比較するのは、両エンジンで**同じGGUFファイル**を実行できる場合です。モデル名が同じでも、量子化ファイルのSHA-256、トークナイザー、エンジンが適用するチャットテンプレートが異なる場合があります。同じファイルをOllamaに取り込むには、Modelfileの `FROM` にローカルパスを指定します。Magnitudeには同じファイルを含むフォルダーを追加します。エンジンが開示する範囲で、実際のコンテキスト、入力トークン数、生成上限、サンプリング設定、ドラフターの状態、GPU上の配置を記録します。配置戦略を比較するなら、ほかの条件をそろえ、両者の配置を結果に含めます。[OllamaへのGGUFの取り込み](https://docs.ollama.com/import)、[Magnitude CLIリファレンス](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

ウォームアップの有無、プロンプトキャッシュの再利用、同時実行数をそろえ、同じ方法で測定を繰り返します。リクエスト全体の時間を測るなら、両方で同じ開始点と終了点を使います。最初のトークンまでの時間は、ストリーミングで最初に生成されたトークンを観測して測ります。Ollamaの `eval_duration` はデコード区間なので、Magnitudeの予測値やHTTP全体の時間と直接比較できません。両エンジンで同じ処理区間を切り出せるときだけ、その区間のスループットを比較します。この記事では条件をそろえたOllamaとの比較やSSDストリーミングの測定は行っていません。[Ollama Generate API](https://docs.ollama.com/api/generate)、[Magnitude API](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
