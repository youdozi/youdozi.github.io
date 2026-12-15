---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "本地 LLM 第 1 篇 · 用 llmfit 选择适合自己电脑的模型",
  "description": "用 llmfit 查看 CPU、GPU 和内存，调整量化方式和上下文长度以比较内存与速度的估算值，再用已安装的模型检查生成速度。",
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
  "draftSha256": "754db9f0a39ac058f63aba11fa3269d82b9051715960bc498da3d0f38a6833a6",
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

llmfit 可以在下载模型前帮你选择适合当前电脑的量化方式和上下文长度。[Ollama 入门](/en/posts/2026-11-05-local-llm-at-home/)用一个模型总结了笔记。这里可以比较同一模型在两组条件下需要的内存。如果已经在 Ollama 中安装了该模型，还可以检查实际生成速度。下一篇介绍 [Magnitude 如何在 GPU 显存、RAM 和 SSD 之间分配模型](/en/posts/2026-12-15-magnitude-moe-inference/)。

## 检测硬件并调整推荐的输入条件

使用 2026 年 12 月 14 日（UTC）发布的 llmfit `v1.1.26`。下载与操作系统和架构匹配的二进制文件及校验和，验证归档文件，再将用户目录中的可执行文件加入 PATH。练习需要 POSIX shell 和 jq。官方文档介绍了 Linux 上对 NVIDIA、AMD、Intel 等硬件的检测，Apple Silicon 上的 Metal 和统一内存，以及 Windows 上对 CPU、RAM 和通过 `nvidia-smi` 对 NVIDIA 的检测。能检测到 GPU 与运行时支持是两回事，应分别确认。[官方发布](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26)、[平台支持](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

在 CPU 上推理或将部分计算交给 CPU 时，CPU 核心很重要。GPU 显存带宽影响生成每个词元时读取权重的速度。独立 GPU 有自己的 VRAM，与系统 RAM 分开。部分计算能否移到 CPU 上取决于模型和运行时。在 Apple Silicon 上，CPU 和 GPU 共享物理内存。检测报告中的 16 GB RAM 和 16 GB GPU 内存指的是同一内存池，操作系统和其他应用也会占用它。[评分和估算](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![先检测 CPU、GPU 和内存，再调整预算与上下文、规划模型量化，最后在已安装模型的情况下测量解码速度](/assets/diagrams/technical/zh-CN-2026-12-15-llmfit-local-model-selection.svg)

第一条命令输出检测到的硬件。接着分别在当前设置、RAM 预算为 62.5%、同一预算但上下文上限增至 16,384 三种条件下生成推荐。在统一内存系统上，`--ram-percent` 也会限制 GPU 内存。对于独立 GPU，`--memory-percent` 按检测到的 VRAM 容量的百分比设定上限。还可以通过 `--memory`、`--ram` 和 `--cpu-cores` 传入假设值。这些选项改变估算所用的输入。如果硬件读数与预期不符，先核实再使用推荐结果。[CLI 选项](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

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

最后两条命令分别在基准条件上改变 CPU 核心数和检测到的 GPU 内存预算。如果仍由同一块 GPU 执行计算，改变 CPU 核心数后速度估算可能保持不变。对于独立 GPU，应单独查看 VRAM 上限。要在统一内存系统上限制共享内存池，则使用前面的 `--ram-percent`。

在一台采用 Apple M2、具备 16 GB 统一内存并运行 macOS arm64 的电脑上，排名首位的量化由 `mlx-8bit` 变为 `mlx-4bit`。提高上下文上限后，进入候选名单的模型也变了。这次运行检验的是**推荐计算**。`effective_context_length` 是该行用来估算内存的上下文长度，`estimated_tps` 是每秒生成词元数的估算值。如果 `measured_tps` 有值，请确认它来自你自己的运行，还是来自社区在相同硬件上的结果。综合得分包含适配程度、速度和质量，所以模型的排序可能与仅按生成速度排序不同。[评分和速度数据来源](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## 分别调整量化方式和上下文

`fit` 会自动选择量化方式。要固定模型并查看每项设置的影响，请使用 `plan`。权重量化会改变模型需要的空间。上下文更长时，用来保存先前词元的键和值的 KV 缓存可能增大。本练习把 KV 缓存的格式固定为 FP16。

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

| 上下文长度 | 权重量化 | 权重存储空间估算（GB） | GPU 路径最低内存估算（GB） | 解码速度估算（tok/s） |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

表中是同一台 M2 上**llmfit 输出**的舍入值。在较长的上下文下，权重占用的存储空间不变，GPU 路径的内存估算值增大。对这些输入，解码速度的估算不变，但实际的解码速度和长提示词的处理时间可能不同。表中的 GPU 路径使用统一内存。模型文件的格式、运行时缓冲区和并发请求都会影响实际文件大小和内存分配。[规划输出字段](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## 用已安装的模型测量生成速度

如果 Ollama 服务已按入门文章的仅本地配置启动，且已经安装 Q4_K_M 标签对应的模型，就可以运行以下命令。如果找不到完全一致的标签和量化级别，示例会在发送推理请求前停止。它使用固定提示词，只调整上下文设置。前面的推荐和规划步骤无需预先安装模型。[列出本地模型](https://docs.ollama.com/api/tags)、[生成 API 和计时字段](https://docs.ollama.com/api/generate)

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

`eval_duration` 的单位是纳秒。算出的词元速率只覆盖解码阶段。模型加载和提示词处理单独计时。`keep_alive: 0` 会在每次请求后卸载模型，但操作系统可能仍缓存文件。记录每组条件下的三次运行和生成词元数，并在请求执行期间用 `ollama ps` 核查实际的模型放置和上下文。这样短的提示词用于检验设置的上下文上限。要观察长输入的成本，请在两组条件下发送相同的长提示词，并核对引擎实际处理的词元数。API 请求和计算已用临时的环回模拟服务验证。这里没有测量 Ollama 的实际推理速度。
