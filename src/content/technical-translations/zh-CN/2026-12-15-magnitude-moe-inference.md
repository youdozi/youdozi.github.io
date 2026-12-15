---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "zh-CN",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "本地 LLM 第 2 篇 · Magnitude 如何将 MoE 分布到 GPU 显存、RAM 和 SSD",
  "description": "用小例子了解专家放置和预取，再检查 Magnitude 的本地推理。了解怎样才能与 Ollama 比较，以及 SSD 流式读取的局限。",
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
  "draftSha256": "d81704d1e2ecb1b1d27e8fdce344f88b04da27f9c5a4b4c71adcf89eef2e589c",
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

运行受支持的稀疏 MoE 模型时，Magnitude 把常用权重留在快速内存中，并从 RAM 或 SSD 取回所需的专家权重。当整个模型放不进 GPU 时，这提供了一种选择，前提是运行时能及时为每个词元提供正确的权重。继 [Ollama 入门](/en/posts/2026-11-05-local-llm-at-home/)和[用 llmfit 选择模型](/en/posts/2026-12-15-llmfit-local-model-selection/)之后，本篇讨论模型大小和实际放置之间的区别。[Magnitude 仓库](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## 路由器选中的专家从哪里获取？

混合专家（Mixture of Experts，MoE）层包含多个承担相同作用的专家网络。路由器查看进入该层的词元表示，并选出其中一部分专家运行。参数总量涵盖所有专家，处理一个词元时则使用被激活的专家和模型的共享计算。下一个词元需要哪些专家取决于输入和所在的层。

以独立 GPU 为例。按照 Magnitude 对分层放置的说明，共享层和最常用的专家留在 VRAM 中，第二层常用专家放在系统 RAM 中，其余权重留在 SSD 上。预取会提前准备可能需要的数据，让传输和计算可以重叠。已经位于 VRAM 的权重可以直接使用，位于 RAM 的权重可以传给 GPU。两层均未命中时可能需要读取存储设备。Apple Silicon 的 CPU 与 GPU 共享同一个统一内存池，因而无法直接套用独立 GPU 系统的两个物理内存池。[分层放置](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![对每个选中的专家依次检查 GPU 显存、RAM 和 SSD，按需更新 GPU 缓存并输出各来源的次数](/assets/diagrams/technical/zh-CN-2026-12-15-magnitude-moe-inference.svg)

### 不加载模型，复现缓存命中和 SSD 访问

这个 Python 3 示例的 GPU 缓存可容纳两个专家块，每个词元处理一个预先选好的专家。RAM 中有 B，SSD 上有 A、B、C，GPU 起初持有 A。如果 GPU 中没有所需专家，示例会记录来源并将其放入 GPU 缓存，必要时淘汰最久未使用的条目。练习省略了路由器、RAM 缓存更新、传输重叠和预取。不需要从 SSD 读取实际权重即可执行这些分支。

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

这是 Python 3.13.0 的运行输出。

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

第一次请求时 A 还在 GPU 上，加载 C 时它被淘汰了。推理时如果反复出现缓存未命中，而预取又来不及覆盖，GPU 可能需要等待。SSD 的延迟与带宽、GPU 互连带宽以及内存余量都会影响结果。运行时还要为活跃专家、共享权重、运行缓冲区和上下文状态留出工作空间。这里的计数是特定输入的模拟输出，未测量引擎实际的 SSD 读取或吞吐量。

## 查看支持环境并试用小模型

Magnitude CLI `0.3.33` 于 2026 年 12 月 15 日（UTC）发布。兼容性文档介绍了 Apple Silicon 上在 macOS 15 或更新版本使用 Metal、Linux 和 Windows 上在 NVIDIA Ampere（计算能力 8.0）或更新架构配合相应驱动时使用 CUDA，以及满足额外设备要求时使用 Vulkan 1.3。Intel Mac 使用 CPU 路径。GPU 不满足要求的机器可能有 CPU 路径。模型系列和格式的支持需另行确认。[官方发布](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33)、[后端兼容性](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

安装 CLI 并启动本地服务后，用以下命令检查检测到的后端、设备、支持的模型系列和已安装模型。如果服务未运行，在另一个终端用已安装的 CLI 执行 `magnitude serve`。`models show` 显示放置和速度评估，有时在下载模型前就能查看。与实际生成的测量结果一起记录时，要标明这些是估算。[CLI 参考](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

要确认引擎能否实际生成词元，可使用一个小型稠密模型。这些命令将模型作者提供的约 229 MB 的 LFM2.5-350M Q4_K_M 文件下载到临时目录。需要 POSIX shell、curl、shasum 和 jq。[官方 GGUF 和 SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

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

校验和验证通过后，添加临时目录并在列表中查找该 GGUF 的模型 ID。如果扫描仍在进行，完成后再查看列表。

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

把占位符替换为该 ID，将上下文设为 4,096，再加载模型。如果 Magnitude 仍在优化，请等模型就绪。

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

在默认端口发送本地请求。如果服务使用其他端口，请替换 URL 中的端口。[Magnitude API 端点](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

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

发布版 CLI 和引擎在 Apple M2、16 GB 统一内存和 macOS arm64 环境下从临时目录运行。Magnitude 检测到 Metal。请求报告了 13 个提示词元和 32 个生成词元，并在 `length` 上限处结束。该请求使用的是稠密模型，因此无法验证 MoE 专家是否从 SSD 流式读取。完成后可以用 `magnitude models stop "$model_id"` 和 `magnitude models folders remove "$model_dir"` 卸载模型并取消目录注册。

## 什么时候可以与 Ollama 比较？

只有当两个引擎能运行**同一个 GGUF 文件**时才比较速度。相同的模型名称并不能排除量化文件的 SHA-256、分词器或引擎所用聊天模板的差异。要把相同文件导入 Ollama，请在 Modelfile 的 `FROM` 中使用本地路径。在 Magnitude 中则添加包含该文件的目录。在引擎能提供数据的范围内，记录实际上下文长度、输入词元数、生成上限、采样设置、草稿生成器状态和 GPU 上的放置。若要比较放置策略本身，应对齐其余条件，并把两边的实际放置纳入结果。[在 Ollama 中导入 GGUF](https://docs.ollama.com/import)、[Magnitude CLI 参考](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

保持预热状态、提示词缓存复用和并发数一致，并用同样的方法重复测量。测量请求总耗时时应采用相同的起点和终点。测量首词元延迟时，使用流式输出并记录第一个生成词元到达的时间。Ollama 的 `eval_duration` 覆盖解码阶段，因此不能直接与 Magnitude 的预测值或 HTTP 请求总耗时比较。只有两边都能单独测量同一阶段时，才比较该阶段的吞吐量。本文没有在匹配条件下做 Ollama 对照，也没有测量 SSD 流式读取。[Ollama 生成 API](https://docs.ollama.com/api/generate)、[Magnitude API](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
