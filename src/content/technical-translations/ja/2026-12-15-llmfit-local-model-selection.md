---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "ローカルLLM 第1回 · llmfitで手元のコンピューターに合うモデルを選ぶ",
  "description": "llmfitでCPU・GPU・メモリを調べ、量子化とコンテキストを変えてメモリ使用量と速度の推定値を比較します。導入済みのモデルで生成速度を測る手順も紹介します。",
  "categories": [
    "util"
  ],
  "tags": [
    "llm",
    "local-ai",
    "llmfit",
    "ollama"
  ],
  "sourcePath": "src/content/posts/en/2026-12-15-llmfit-local-model-selection.md",
  "sourceSha256": "e1213fc1707e6b67c211f47e798b8ddbc35016dce2a9b8b3253d74a8a8ec44a0",
  "draftSha256": "8ef5208f14ef2071508c2a65732ab2038a07eb1f371ac8bdc084e2bf3af27481",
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

llmfitを使うと、モデルをダウンロードする前に、手元のコンピューターに合う量子化とコンテキスト長を選べます。[Ollama入門](/en/posts/2026-11-05-local-llm-at-home/)では、単一のモデルでメモを要約しました。今回は同じモデルが二つの条件で必要とするメモリを比べ、そのモデルがOllamaに導入済みなら実際の生成速度も確認できます。次回は[MagnitudeがモデルをGPUメモリ・RAM・SSDに分けて配置する仕組み](/en/posts/2026-12-15-magnitude-moe-inference/)を説明します。

## ハードウェアを検出し、推奨候補の計算条件を変える

2026年12月14日（UTC）に公開されたllmfit `v1.1.26`を使います。OSとアーキテクチャに合うバイナリとチェックサムをダウンロードしてアーカイブを検証し、ユーザーディレクトリに置いた実行ファイルをPATHに追加します。実習にはPOSIXシェルとjqが必要です。公式ドキュメントには、LinuxでのNVIDIA・AMD・Intelなどの検出、Apple SiliconでのMetalとユニファイドメモリ、WindowsでのCPU・RAMおよび `nvidia-smi` によるNVIDIAの検出が記載されています。ランタイムの対応状況はGPUの検出とは別に確認します。[公式リリース](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26)、[対応プラットフォーム](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

CPUで推論する場合や計算の一部をCPUに任せる場合は、CPUコアが重要です。GPUのメモリ帯域幅は、トークンごとの生成に必要な重みを読み出す速さに影響します。ディスクリートGPUにはシステムRAMとは別のVRAMがあります。計算の一部をCPUに移せるかどうかは、モデルとランタイムによります。Apple SiliconではCPUとGPUが物理メモリを共有します。RAMが16 GB、GPUメモリも16 GBと表示される場合、どちらもOSやほかのアプリが使う同じメモリを指しています。[スコアと推定の仕組み](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![CPU・GPU・メモリを検出し、予算とコンテキストを変え、モデルの量子化を計画して、導入済みならデコード速度を測る流れ](/assets/diagrams/technical/ja-2026-12-15-llmfit-local-model-selection.svg)

最初のコマンドは検出したハードウェアを表示します。次に、現在の設定、RAM予算を62.5%にした設定、同じ予算でコンテキスト上限を16,384に上げた設定で推奨候補を求めます。ユニファイドメモリ環境では `--ram-percent` がGPUメモリも制限します。ディスクリートGPUの場合、`--memory-percent` で検出されたVRAMに対する上限の割合を指定します。`--memory`、`--ram`、`--cpu-cores` で仮の値も渡せます。これらのオプションは推定の入力を変えます。検出値が予想と違う場合は、推奨候補を使う前に確認してください。[CLIオプション](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

```sh
llmfit --version
llmfit system --no-dashboard --no-cluster

fit() {
  llmfit fit --no-dashboard --no-cluster --json --codes --limit 3 "$@" |
    jq -e '.models[] | {name, best_quant, runtime, run_mode, fit_level,
      effective_context_length, utilization_pct, estimated_tps, measured_tps,
      estimate_confidence}'
}
fit --max-context 4096
fit --ram-percent 62.5 --max-context 4096
fit --ram-percent 62.5 --max-context 16384
fit --cpu-cores 4 --max-context 4096
fit --memory-percent 75 --max-context 4096
```

最後の二つのコマンドは、基準の設定からCPUコア数と検出済みGPUメモリの予算を別々に変えます。同じGPUが計算する場合、CPUコア数を変えても速度の推定値が変わらないことがあります。ディスクリートGPUのVRAM上限はシステムRAMとは別に読み取ります。ユニファイドメモリの共有領域を制限するには、前述の `--ram-percent` を使います。

Apple M2とユニファイドメモリ16 GBを備えたmacOS arm64環境では、最上位の行が `mlx-8bit` から `mlx-4bit` に変わりました。コンテキスト上限を上げると、上位に残る候補も変わりました。この実行で確認したのは**推奨候補の計算**です。`effective_context_length` はその行のメモリ推定に使うコンテキスト、`estimated_tps` は一秒あたりに生成するトークン数の推定値です。`measured_tps` に値があれば、自分の実行結果か、同じハードウェアに対するコミュニティの測定結果かを確認します。総合スコアには適合度・速度・品質が含まれるため、生成速度だけで並べた順位とは異なる場合があります。[スコアと速度のデータ元](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## 量子化とコンテキストを別々に変える

`fit` は量子化を自動で選びます。モデルを固定して個々の設定の影響を見るには `plan` を使います。重みの量子化によってモデルに必要な容量が変わります。コンテキストを長くすると、過去のトークンのキーと値を保持するKVキャッシュが大きくなることがあります。この実習ではKVキャッシュの形式をFP16に固定します。

```sh
model='Qwen/Qwen3-4B-Instruct-2507'
for ctx in 4096 16384; do
  for quant in Q4_K_M Q8_0; do
    llmfit plan "$model" --context "$ctx" --quant "$quant" --kv-quant fp16 \
      --no-dashboard --no-cluster --json |
      jq -e '{context, quantization, disk_size_gb,
        gpu_min_gb: (.run_paths[] | select(.path == "gpu").minimum.vram_gb),
        estimated_tps: .current.estimated_tps}'
  done
done
```

| コンテキスト | 重みの量子化 | 重みの保存容量の推定（GB） | GPU実行に必要な最小容量の推定（GB） | デコード速度の推定（tok/s） |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

表は同じM2での**llmfitの出力**を丸めたものです。コンテキストを長くしても重みの保存容量は変わらず、GPU実行に必要なメモリの推定値は増えました。この入力ではデコード速度の推定値は同じでしたが、実際のデコード速度や長いプロンプトの処理時間は変わることがあります。表のGPU実行経路はユニファイドメモリを使います。実際のファイルサイズやメモリ割り当ては、成果物の形式、ランタイムのバッファ、同時リクエストなどに左右されます。[計画出力の項目](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## 導入済みのモデルで生成速度を測る

入門記事のローカル専用設定でOllamaサーバーが動作し、Q4_K_Mのタグが導入済みなら、次のコマンドを実行します。正確なタグと量子化が見つからなければ、推論リクエストを送る前に停止します。固定のプロンプトを使い、コンテキスト設定だけを変えます。それまでの推奨候補の計算と計画の手順にはモデルの導入は必要ありません。[ローカルモデルの一覧](https://docs.ollama.com/api/tags)、[生成APIと時間の項目](https://docs.ollama.com/api/generate)

```sh
(
  set -eu
  base='http://127.0.0.1:11434'
  model='qwen3:4b-instruct-2507-q4_K_M'
  curl --noproxy '*' -fsS "$base/api/tags" |
    jq -e --arg model "$model" '.models[] | select(.name == $model and
      .details.quantization_level == "Q4_K_M") | {name, digest}' || exit 1

  for ctx in 4096 16384; do
    for run in 1 2 3; do
      payload=$(jq -n --arg model "$model" --argjson ctx "$ctx" '{
        model: $model, prompt: "List five steps for organizing a bookshelf.",
        stream: false, keep_alive: 0,
        options: {num_ctx: $ctx, num_predict: 128, temperature: 0}
      }')
      curl --noproxy '*' -fsS --max-time 180 "$base/api/generate" \
        -H 'Content-Type: application/json' -d "$payload" |
        jq -e --argjson ctx "$ctx" --argjson run "$run" '
          select(.done == true and .eval_count > 0 and .eval_duration > 0) |
          {ctx: $ctx, run: $run, prompt_eval_count, eval_count, load_duration,
            decode_tps: (.eval_count * 1000000000 / .eval_duration)}'
    done
  done
)
```

`eval_duration` の単位はナノ秒です。計算したトークン速度はデコード区間だけを対象とし、モデルの読み込みとプロンプトの評価は別です。`keep_alive: 0` によりリクエストごとにモデルをアンロードしますが、OSはファイルをキャッシュしたままの場合があります。各条件で三回分の結果と生成トークン数を記録し、リクエスト中に `ollama ps` で実際の配置とコンテキストを確認します。このような短いプロンプトで試すのは設定したコンテキスト上限です。長い入力の負荷を見るには、両条件で同じ長いプロンプトを送り、エンジンが実際に処理したトークン数を確認します。APIリクエストと計算は一時的なループバックの模擬サーバーで確認しました。実際のOllama推論速度は測定していません。
