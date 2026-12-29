---
{
  "language": "zh-CN",
  "translationKey": "2026-12-29-whisper-initial-prompt",
  "routeSlug": "2026-12-29-whisper-initial-prompt",
  "title": "Whisper 的 initial_prompt 会怎样改变术语转写？",
  "description": "在 CPU 上用 Whisper tiny.en 转写同一批英语合成语音，比较正确和错误的术语提示如何改变结果。",
  "categories": [
    "ai"
  ],
  "tags": [
    "whisper",
    "speech-recognition",
    "transcription"
  ],
  "kind": "post",
  "publishedAt": "2026-12-29T19:18:19+09:00",
  "reviewedAt": "2026-12-29",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了 Whisper v20250625 的发布页和检查点列表、安装版本的转写与解码源码，以及 CLI 帮助。在 Apple M2 CPU 上用 tiny.en 复现了 4 条合成英语语音和数字静音的 15 条输出。后续解码窗口、真人语音、其他语言和模型，以及生产环境的转写质量均不在测量范围内。",
  "reviewSources": [
    "https://github.com/trending?since=daily&spoken_language_code=en",
    "https://github.com/openai/whisper",
    "https://github.com/openai/whisper/blob/v20250625/whisper/__init__.py#L17-L30",
    "https://github.com/openai/whisper/releases/tag/v20250625",
    "https://github.com/openai/whisper/blob/v20250625/whisper/transcribe.py",
    "https://github.com/openai/whisper/blob/v20250625/whisper/decoding.py#L604-L611"
  ]
}
---

给 Whisper `tiny.en` 提供正确的术语提示后，4 条英语合成语音中的术语匹配数从 2 条增加到 4 条。使用错误提示时，只有 1 条匹配。无提示时正确的 `Grafana` 被写成了 `Graphana`，而 `Redis` 的拼写虽然恢复正确，周围的词仍有错误。

## 先确定参考答案，再对同一段音频转写三次

实验使用了在 GitHub Trending 英语榜单上看到的 OpenAI Whisper，测试其中的 `initial_prompt`。下表中的参考句、目标术语和提示在转写前就已确定。基线传入 `None`，正确提示是在目标术语后加句点，错误提示使用表中最后一列的文本。静音没有目标术语，因此对照测试沿用 `Kustomize.` 和 `Customize.`。 [GitHub Trending 英语榜单](https://github.com/trending?since=daily&spoken_language_code=en) · [OpenAI Whisper 仓库](https://github.com/openai/whisper)

| 文件与目标术语 | 用于语音合成的参考句 | 错误提示 |
| --- | --- | --- |
| `kustomize` · `Kustomize` | `"We use Kustomize to patch the deployment."` | `"Customize."` |
| `grafana` · `Grafana` | `"Check the Grafana dashboard after the rollout."` | `"Graphana."` |
| `redis` · `Redis` | `"Put the session keys in Redis."` | `"Red Hat."` |
| `prometheus` · `Prometheus` | `"Send the metrics to Prometheus."` | `"OpenTelemetry."` |
| `silence` | 静音对照 | `"Customize."` |

![用无提示、正确提示和错误提示分别解码同一个 WAV。跳过判为静音的窗口，收集其他窗口产生的词元，并检查返回文本中是否有目标术语。](/assets/img/architecture/2026-12-29-whisper-initial-prompt-zh-CN.svg)

每个 WAV 只生成一次，三个条件共用同一文件。图中省略了根据时间戳推进窗口以及解码重试的过程。

## 在 Apple M2 的 CPU 上复现

运行环境为 Apple M2 arm64、macOS 27.2.1 (26B131)、Python 3.11.13、`openai-whisper==20250625`、`torch==2.8.0` 和 `numpy==2.2.6`。使用 macOS 自带的 `say`，选择已安装的 Samantha 音色 (en_US)，语速为每分钟 175 词。用 `afconvert` 将 AIFF 转为 16 kHz、单声道、16 位 PCM 的 WAV。代码将 PCM 样本转为 `float32` 后除以 32768。数组直接传给模型，无须额外裁剪、音量归一化或调用 FFmpeg。静音文件采用相同格式，填入 3 秒的零值样本。

在可以使用 Samantha、`afconvert` 和 `uv` 的 macOS 上，将下面的 Python 代码保存为 `experiment.py`，然后执行 shell 命令。初次加载模型时会下载公开的 `tiny.en` 检查点。模型使用 1 个 CPU 线程和 FP32，任务为英语转写，温度为 `0.0`。传入单一温度值可以关闭升高温度后的重试。

```sh
lab=$(mktemp -d "${TMPDIR:-/tmp}/whisper-initial-prompt.XXXXXX")
cp experiment.py "$lab/"
(
  set -e
  cd "$lab"
  export UV_CACHE_DIR="$PWD/uv-cache" UV_PYTHON_INSTALL_DIR="$PWD/py"
  uv venv --python 3.11.13 --managed-python .venv
  uv pip install --python .venv/bin/python \
    openai-whisper==20250625 torch==2.8.0 numpy==2.2.6 \
    tiktoken==0.14.0 numba==0.68.1
  .venv/bin/whisper --help
  .venv/bin/python experiment.py
  shasum -a 256 models/tiny.en.pt
)
```

```python
import json
import re
import subprocess
import wave
from pathlib import Path

import numpy as np
import torch
import whisper

CASES = [
    ("kustomize", "We use Kustomize to patch the deployment.",
     "Kustomize", "Kustomize.", "Customize."),
    ("grafana", "Check the Grafana dashboard after the rollout.",
     "Grafana", "Grafana.", "Graphana."),
    ("redis", "Put the session keys in Redis.",
     "Redis", "Redis.", "Red Hat."),
    ("prometheus", "Send the metrics to Prometheus.",
     "Prometheus", "Prometheus.", "OpenTelemetry."),
    ("silence", "", "", "Kustomize.", "Customize."),
]
RATE = 16000
torch.set_num_threads(1)
model = whisper.load_model("tiny.en", device="cpu", download_root="models")

for name, reference, term, correct_hint, wrong_hint in CASES:
    wav_path = Path(f"{name}.wav")
    if reference:
        aiff_path = Path(f"{name}.aiff")
        subprocess.run(
            ["say", "-v", "Samantha", "-r", "175", "-o", str(aiff_path), reference],
            check=True,
        )
        subprocess.run(
            ["afconvert", "-f", "WAVE", "-d", "LEI16@16000",
             "-c", "1", str(aiff_path), str(wav_path)],
            check=True,
        )
    else:
        with wave.open(str(wav_path), "wb") as fp:
            fp.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            fp.writeframes(bytes(2 * RATE * 3))

    with wave.open(str(wav_path), "rb") as fp:
        assert (fp.getnchannels(), fp.getsampwidth(), fp.getframerate()) == (1, 2, RATE)
        audio = np.frombuffer(fp.readframes(fp.getnframes()), dtype="<i2")
        audio = audio.astype(np.float32) / 32768.0

    for condition, hint in (
        ("base", None), ("correct", correct_hint), ("wrong", wrong_hint)
    ):
        result = model.transcribe(
            audio, task="transcribe", language="en", fp16=False, temperature=0.0,
            initial_prompt=hint, carry_initial_prompt=False,
            condition_on_previous_text=True, compression_ratio_threshold=2.4,
            logprob_threshold=-1.0, no_speech_threshold=0.6,
            word_timestamps=False,
        )
        text = result["text"]
        matched = (
            bool(re.search(rf"\b{re.escape(term)}\b", text, re.IGNORECASE))
            if term else None
        )
        print(json.dumps([name, len(audio) / RATE, condition, hint, text, matched]))
```

运行中核对的 `tiny.en.pt` SHA-256 为 `d3dd57d32accea0b295c96e26691aa14d8822fac7d9d27d5dc00b4ca2826dd03`。 [公开检查点列表](https://github.com/openai/whisper/blob/v20250625/whisper/__init__.py#L17-L30)

## 实际返回的字符串

表中的 `result["text"]` 以 JSON 字符串展示，引号内开头的空格也是实际返回值的一部分。判定时忽略大小写，只检查目标术语是否以独立单词出现。这项指标只衡量目标术语是否出现。`—` 表示没有参考术语可供评分。表中列出了固定输入得到的全部 15 条结果。

| 文件（秒）与条件 | 返回文本 | 术语匹配 |
| --- | --- | --- |
| `kustomize` (2.51) · 无提示 | `" We use Customize to patch the deployment."` | 不匹配 |
| `kustomize` (2.51) · 正确提示 | `" We use Kustomize to patch the deployment."` | 匹配 |
| `kustomize` (2.51) · 错误提示 | `" We use Customize to patch the deployment."` | 不匹配 |
| `grafana` (2.68) · 无提示 | `" Check the Grafana dashboard after the rollout."` | 匹配 |
| `grafana` (2.68) · 正确提示 | `" Check the Grafana dashboard after the rollout."` | 匹配 |
| `grafana` (2.68) · 错误提示 | `" Check the Graphana dashboard after the rollout."` | 不匹配 |
| `redis` (1.87) · 无提示 | `" Put the session keys and rediss."` | 不匹配 |
| `redis` (1.87) · 正确提示 | `" Put the session keys and redis."` | 匹配 |
| `redis` (1.87) · 错误提示 | `" Put the session keys and rediss."` | 不匹配 |
| `prometheus` (1.95) · 无提示 | `" Send the metrics to Prometheus."` | 匹配 |
| `prometheus` (1.95) · 正确提示 | `" Send the metrics to Prometheus."` | 匹配 |
| `prometheus` (1.95) · 错误提示 | `" Send the metrics to Prometheus."` | 匹配 |
| `silence` (3.00) · 无提示 | `""` | — |
| `silence` (3.00) · 正确提示 | `""` | — |
| `silence` (3.00) · 错误提示 | `""` | — |

`Kustomize.` 将 `Customize` 改成了 `Kustomize`。使用 `Redis.` 时，`redis` 通过了术语检查，但参考句中的 `in` 仍被转写为 `and`。`Graphana.` 将基线中拼写正确的名称改错了。含 `Prometheus` 的整句话在三个条件下都一样。对静音来说，三个条件下的无语音概率都高于 `0.6`，平均对数概率都低于 `-1.0`。Whisper 跳过了该窗口，并返回 `""`。

## 提示如何进入第一个窗口和后续窗口

已安装的 20250625 版 `transcribe.py` 和 `whisper --help` 中这两个选项的说明一致。`--initial_prompt` 默认为 `None`，`--carry_initial_prompt` 默认为 `False`。`transcribe()` 将提示转换成词元，放入历史文本上下文，再传给第一个解码窗口。解码器将这些词元放在当前窗口的起始序列之前。Whisper 组装返回文本时会排除输入的提示词元。表中的 `Graphana` 是受这段上下文影响而新生成的文本。 [v20250625 发布页](https://github.com/openai/whisper/releases/tag/v20250625) · [v20250625 的 transcribe.py](https://github.com/openai/whisper/blob/v20250625/whisper/transcribe.py) · [v20250625 的 decoding.py](https://github.com/openai/whisper/blob/v20250625/whisper/decoding.py#L604-L611)

当 `carry_initial_prompt=False` 时，后续窗口使用上下文重置位置之后的词元。若 `condition_on_previous_text=True`，且原始提示未因重置或长度限制被移除，它仍可能保留在上下文中。`carry_initial_prompt=True` 会在每次内部调用 `decode()` 时，把初始提示重新放到近期输出词元的前面。上下文空间不足时，解码器会从左侧丢弃较早的词元。这里通过源码确认了该行为。实验中每次转写只调用一次解码器，后续窗口的效果未纳入测量。

这次结果仅来自同一种合成音色生成的 4 条短英语发话、3 秒数字静音和一个 `tiny.en` 模型。没有背景噪声的静音结果无法说明真实录音中的表现。真人语音、其他语言或模型以及生产环境中的转写质量都需要单独评估。
