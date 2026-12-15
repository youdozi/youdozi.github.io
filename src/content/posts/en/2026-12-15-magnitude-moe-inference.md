---
kind: "post"
publishedAt: "2026-12-15T00:05:00Z"
reviewedAt: "2026-12-15"
reviewStatus: "source-audited"
reviewScope: "Checked the Magnitude release and version-pinned documentation, ran the Python routing example, and ran local API generation with a 229 MB dense model on Apple Silicon. No SSD streaming measurement or controlled Ollama comparison."
reviewSources: ["https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx", "https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf", "https://docs.ollama.com/import", "https://docs.ollama.com/api/generate"]
language: "en"
translationKey: "2026-12-15-magnitude-moe-inference"
routeSlug: "2026-12-15-magnitude-moe-inference"
title: "Local LLMs, part 2 · How Magnitude spreads MoE across GPU memory, RAM, and SSD"
description: "Trace expert placement and prefetching with a small example, then check local inference in Magnitude. See when an Ollama comparison is valid and where SSD streaming has limits."
categories: ["util"]
tags: ["llm", "local-ai", "magnitude", "moe", "ollama"]
---

When running a supported sparse MoE model, Magnitude keeps frequently used weights in fast memory and fetches the expert weights it needs from RAM or SSD. That gives you an option when the whole model is too big for the GPU, provided the runtime can supply the right weights in time for each token. Following the [Ollama introduction](/en/posts/2026-11-05-local-llm-at-home/) and [model selection with llmfit](/en/posts/2026-12-15-llmfit-local-model-selection/), this article looks at how model size and actual placement differ. [Magnitude repository](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## Where do the router's selected experts come from?

A Mixture of Experts (MoE) layer contains several expert networks that serve the same role. The router looks at the token representation entering the layer and selects a subset of experts to run. The total parameter count covers all experts, while processing a token uses the active experts and the model's shared computation. Which experts the next token needs depends on the input and the layer.

Consider a discrete GPU. In Magnitude's description of tiered placement, shared layers and the most frequently used experts stay in VRAM. System RAM holds the next tier of frequently used experts. The remaining weights stay on SSD. Prefetching anticipates demand so transfers can overlap computation. Weights already in VRAM can be used immediately, and weights in RAM can be supplied to the GPU. A miss in both tiers may require a storage read. Apple Silicon shares a unified memory pool between CPU and GPU, so the two physical pools of a discrete GPU system do not map directly onto it. [Tiered placement](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![For each selected expert, check GPU memory, RAM, then SSD, update the GPU cache as needed, and print the count for each source](/assets/img/architecture/magnitude-moe-tiers-en.svg)

### Reproduce cache hits and SSD access without a model

This Python 3 example has room for two expert blocks in the GPU cache. It processes one preselected expert per token. RAM holds B, SSD holds A, B, and C, and the GPU starts with A. If the GPU lacks an expert, the example records its source and adds it to the GPU cache, evicting the least recently used entry when necessary. This exercise leaves out the router, updates to the RAM cache, overlapping transfers, and prefetching. It exercises the branches without reading any actual weights from SSD.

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

This is the output from Python 3.13.0.

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

The final A was on the GPU for the first request. Loading C evicted it. During inference, repeated cache misses can leave the GPU waiting if prefetching fails to cover them. SSD latency and bandwidth, GPU interconnect bandwidth, and memory headroom all matter. The runtime also needs working space for active experts, shared weights, runtime buffers, and context state. These counts are simulation output for a particular input. They are not measurements of engine SSD reads or throughput.

## Check the supported environment and try a small model

Magnitude CLI `0.3.33` was released on December 15, 2026 UTC. Its compatibility document describes Metal with macOS 15 or newer on Apple Silicon, CUDA with NVIDIA Ampere (compute capability 8.0) or newer and the applicable driver on Linux and Windows, and Vulkan 1.3 with additional device requirements. Intel Macs use the CPU path. A machine whose GPU falls below the requirements may have a CPU path. Check model family and format support separately. [Official release](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [Backend compatibility](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

With the CLI installed and the local service running, use these commands to inspect the detected backend, devices, supported families, and installed models. If the service is stopped, run `magnitude serve` in a separate terminal using the installed CLI. `models show` displays placement and speed assessments that can be available before you download a model. Label these as estimates if you record them alongside measurements from actual generation. [CLI reference](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

Use a small dense model to check whether the engine can actually generate tokens. These commands fetch the model author’s roughly 229 MB LFM2.5-350M Q4_K_M artifact into a temporary directory. You need a POSIX shell, curl, shasum, and jq. [Official GGUF and SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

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

After the checksum passes, add the temporary directory and find the model ID for that GGUF in the list. If scanning is still underway, check the list again after it finishes.

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

Replace the placeholder with that ID, set the context to 4,096, and load the model. If Magnitude is still optimizing it, wait until the model is ready.

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

Send a local request on the default port. If you started the service on a different port, substitute that port in the URL. [Magnitude API endpoints](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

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

The release CLI and engine ran from a temporary directory on an Apple M2 with 16 GB of unified memory and macOS arm64. Magnitude detected Metal, and the request reported 13 prompt tokens and 32 generated tokens before stopping at the `length` limit. Because this is a dense model, the request cannot verify MoE expert streaming from SSD. When you finish, you can unload the model and unregister the folder with `magnitude models stop "$model_id"` and `magnitude models folders remove "$model_dir"`.

## When an Ollama comparison is valid

Compare speeds only when both engines can run the **same GGUF file**. A matching model name leaves room for differences in the quantized file's SHA-256, tokenizer, or chat template the engine applies. To import the same file into Ollama, use its local path in `FROM` in a Modelfile. In Magnitude, add the folder containing that same file. Record the actual context, input token count, generation cap, sampling settings, drafter state, and GPU placement where the engines expose them. If placement strategy is the variable under test, match the other conditions and report both placements as part of the result. [Importing GGUF into Ollama](https://docs.ollama.com/import), [Magnitude CLI reference](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

Keep warm-up state, prompt-cache reuse, and concurrency consistent, and repeat each measurement the same way. When measuring total request time, use the same start and end points. For time to first token, stream and time the first generated token. Ollama's `eval_duration` covers decode, so it cannot be compared directly with a Magnitude prediction or total HTTP time. Compare phase throughput only if you can isolate the same phase on both engines. This article did not run an Ollama comparison under matched conditions or measure SSD streaming. [Ollama Generate API](https://docs.ollama.com/api/generate), [Magnitude API](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
