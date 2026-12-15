---
kind: "post"
publishedAt: "2026-12-15T00:00:00Z"
reviewedAt: "2026-12-15"
reviewStatus: "source-audited"
reviewScope: "Checked version-pinned official documentation against the CLI and ran fit and plan on Apple Silicon. Exercised the Ollama measurement example against a loopback HTTP fixture. No actual Ollama inference throughput was measured."
reviewSources: ["https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26", "https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md", "https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md", "https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md", "https://docs.ollama.com/api/tags", "https://docs.ollama.com/api/generate"]
language: "en"
translationKey: "2026-12-15-llmfit-local-model-selection"
routeSlug: "2026-12-15-llmfit-local-model-selection"
title: "Local LLMs, part 1 · Find a model that fits your computer with llmfit"
description: "Use llmfit to inspect your CPU, GPU, and memory, then change quantization and context to compare memory and speed estimates. Check generation speed with a model you already have."
categories: ["util"]
tags: ["llm", "local-ai", "llmfit", "ollama"]
---

llmfit helps you choose a quantization and context size for your computer before downloading a model. The [Ollama introduction](/en/posts/2026-11-05-local-llm-at-home/) used a single model to summarize a note. Here you can compare the memory that same model needs under two sets of conditions and check its actual generation speed if you already have it in Ollama. The next article explains [how Magnitude distributes a model across GPU memory, RAM, and SSD storage](/en/posts/2026-12-15-magnitude-moe-inference/).

## Detect your hardware and change the recommendation inputs

Use llmfit `v1.1.26`, released on December 14, 2026 UTC. Download the binary and checksum for your operating system and architecture, verify the archive, and add the executable to your PATH from a user directory. The exercise uses a POSIX shell and jq. The official documentation describes NVIDIA, AMD, Intel, and other detection on Linux, Metal and unified memory on Apple Silicon, and CPU, RAM, and NVIDIA detection via `nvidia-smi` on Windows. Check runtime support separately from GPU detection. [Official release](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [Platform support](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

CPU cores matter for CPU inference or partial offload. GPU memory bandwidth affects how quickly generation can read the weights for each token. A discrete GPU has its own VRAM, separate from system RAM. Whether you can move some computation to the CPU depends on the model and runtime. On Apple Silicon, the CPU and GPU share physical memory. A report showing 16 GB of RAM and 16 GB of GPU memory describes one pool that the OS and other apps also use. [Scoring and estimation](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![Flow from detecting CPU, GPU, and memory to changing the budget and context, planning model quantization, and measuring decode when the model is installed](/assets/img/architecture/llmfit-selection-en.svg)

The first command prints the detected hardware. Then run recommendations with the current settings, with a 62.5% RAM budget, and with the same budget and a higher context cap of 16,384. On unified-memory systems, `--ram-percent` also caps GPU memory. On a discrete GPU, `--memory-percent` caps a percentage of detected VRAM. You can give hypothetical values with `--memory`, `--ram`, and `--cpu-cores`. These flags change the inputs to the estimate. Check any unexpected hardware readings before using the recommendations. [CLI options](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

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

The last two commands vary the CPU core count and the detected GPU memory budget independently from the baseline. A different CPU core count can leave the speed estimate unchanged when the same GPU does the work. On a discrete GPU, read the VRAM cap separately from system RAM. Use the earlier `--ram-percent` setting to cap the shared pool on a unified-memory system.

On an Apple M2 with 16 GB of unified memory running macOS arm64, the top row switched from `mlx-8bit` to `mlx-4bit`. Increasing the context cap also changed which candidates made the shortlist. This run exercised the **recommendation calculation**. `effective_context_length` is the context used for that row's memory estimate, and `estimated_tps` is the estimated number of generated tokens per second. If `measured_tps` has a value, check whether it came from your run or a community result for matching hardware. The composite score includes fit, speed, and quality, so it can rank models differently from generation speed alone. [Scoring and speed sources](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## Change quantization and context independently

`fit` chooses a quantization automatically. Use `plan` to keep the model fixed and see the effect of changing each setting. Weight quantization changes the space the model needs. Longer context can grow the KV cache, which stores keys and values for previous tokens. This exercise holds the KV cache format at FP16.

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

| Context | Weight quantization | Estimated weight storage (GB) | Estimated GPU path minimum (GB) | Estimated decode (tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

The table rounds the **llmfit output** from the same M2. At the larger context, the weights took the same storage and the GPU path's memory estimate grew. The decode estimate stayed constant for these inputs, while actual decode speed and time to process a long prompt can vary. The GPU path in this table uses unified memory. Artifact formats, runtime buffers, and concurrent requests can affect actual file sizes and allocations. [Plan output fields](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## Measure generation speed with an installed model

Run these commands if an Ollama server is running with the local-only setup from the introduction and the Q4_K_M tag is already installed. The example stops before submitting an inference request if it cannot find the exact tag and quantization. It uses a fixed prompt and changes only the context setting. The recommendation and planning steps above work without an installed model. [List local models](https://docs.ollama.com/api/tags), [Generate API and timing fields](https://docs.ollama.com/api/generate)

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

`eval_duration` is in nanoseconds. The computed token rate covers decode only. Model loading and prompt evaluation are separate. The model unloads after each request with `keep_alive: 0`, though the OS can still cache the file. Record the three runs and number of generated tokens under each condition, and check the actual placement and context with `ollama ps` while a request runs. A short prompt like this exercises the configured context cap. To look at long-input costs, send the same long prompt under both conditions and check how many tokens the engine actually processed. The API request and calculation were exercised against a temporary loopback fixture. Actual Ollama inference speed was not measured.
