---
{
  "language": "en",
  "translationKey": "2026-12-29-whisper-initial-prompt",
  "routeSlug": "2026-12-29-whisper-initial-prompt",
  "title": "How much does Whisper’s initial_prompt change technical terms?",
  "description": "Compare how correct and incorrect hints change the same synthetic English clips with Whisper tiny.en on a CPU.",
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
  "reviewScope": "Checked the Whisper v20250625 release and checkpoint list, the installed transcription and decoding source, and CLI help. Reproduced 15 outputs for four synthetic English utterances and digital silence with tiny.en on an Apple M2 CPU. Later decoding windows, human speech, other languages and models, and production transcription quality were outside the measurement.",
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

With Whisper `tiny.en`, giving the correct term as a hint raised target matches from 2 to 4 across 4 synthetic English clips. The wrong-hint condition matched just 1. The baseline got `Grafana` right, but the wrong hint turned it into `Graphana`. The correct hint recovered the spelling of `Redis` while leaving an error in the surrounding words.

## Fix the references and transcribe the same audio three times

The experiment uses OpenAI Whisper’s `initial_prompt`, a feature of a repository found on GitHub Trending’s English-language list. The sentences, target terms and hints below were fixed before transcription. The baseline used `None`. The correct hint used the target term followed by a period. The wrong hint used the text in the last column. The silence clip has no target, so it uses the same `Kustomize.` and `Customize.` prompts as a control. [GitHub Trending in English](https://github.com/trending?since=daily&spoken_language_code=en) · [OpenAI Whisper repository](https://github.com/openai/whisper)

| File and target | Reference sentence for synthesis | Wrong hint |
| --- | --- | --- |
| `kustomize` · `Kustomize` | `"We use Kustomize to patch the deployment."` | `"Customize."` |
| `grafana` · `Grafana` | `"Check the Grafana dashboard after the rollout."` | `"Graphana."` |
| `redis` · `Redis` | `"Put the session keys in Redis."` | `"Red Hat."` |
| `prometheus` · `Prometheus` | `"Send the metrics to Prometheus."` | `"OpenTelemetry."` |
| `silence` | Silence control | `"Customize."` |

![Decode the same WAV with no hint, a correct hint and a wrong hint. Skip a window classified as silence. For other windows, collect the generated tokens and check the returned text for the target term.](/assets/img/architecture/2026-12-29-whisper-initial-prompt-en.svg)

Each WAV is generated once and reused in all three conditions. The diagram omits how timestamps advance the window and how decoding retries work.

## Reproduce the run on an Apple M2 CPU

The run used macOS 27.2.1 (26B131) on an Apple M2 arm64, Python 3.11.13, `openai-whisper==20250625`, `torch==2.8.0`, and `numpy==2.2.6`. The built-in macOS `say` tool used the installed Samantha voice (en_US) at 175 words per minute. `afconvert` converted AIFF to 16 kHz mono 16-bit PCM WAV. The code casts the PCM samples to `float32` and divides them by 32768. It passes the array directly, with no additional trimming or loudness normalization, so it requires no FFmpeg call. The silence file contains 3 seconds of zeros in the same format.

On macOS with Samantha, `afconvert`, and `uv` available, save the Python example below as `experiment.py` and run the shell commands. The first model load downloads the public `tiny.en` checkpoint. The model uses 1 CPU thread, FP32, English transcription, and temperature `0.0`. Passing a single temperature disables retries at higher temperatures.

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

The run verified the SHA-256 of `tiny.en.pt` as `d3dd57d32accea0b295c96e26691aa14d8822fac7d9d27d5dc00b4ca2826dd03`. [Public checkpoint list](https://github.com/openai/whisper/blob/v20250625/whisper/__init__.py#L17-L30)

## Actual returned strings

The table shows `result["text"]` as a JSON string, including any leading space inside the quotes. A match means the target appears as a whole word, ignoring case. This metric measures term presence alone. `—` marks the absence of a reference term to score. All 15 results from the fixed inputs are included.

| File (seconds) and condition | Returned text | Term match |
| --- | --- | --- |
| `kustomize` (2.51) · Baseline | `" We use Customize to patch the deployment."` | No |
| `kustomize` (2.51) · Correct hint | `" We use Kustomize to patch the deployment."` | Yes |
| `kustomize` (2.51) · Wrong hint | `" We use Customize to patch the deployment."` | No |
| `grafana` (2.68) · Baseline | `" Check the Grafana dashboard after the rollout."` | Yes |
| `grafana` (2.68) · Correct hint | `" Check the Grafana dashboard after the rollout."` | Yes |
| `grafana` (2.68) · Wrong hint | `" Check the Graphana dashboard after the rollout."` | No |
| `redis` (1.87) · Baseline | `" Put the session keys and rediss."` | No |
| `redis` (1.87) · Correct hint | `" Put the session keys and redis."` | Yes |
| `redis` (1.87) · Wrong hint | `" Put the session keys and rediss."` | No |
| `prometheus` (1.95) · Baseline | `" Send the metrics to Prometheus."` | Yes |
| `prometheus` (1.95) · Correct hint | `" Send the metrics to Prometheus."` | Yes |
| `prometheus` (1.95) · Wrong hint | `" Send the metrics to Prometheus."` | Yes |
| `silence` (3.00) · Baseline | `""` | — |
| `silence` (3.00) · Correct hint | `""` | — |
| `silence` (3.00) · Wrong hint | `""` | — |

`Kustomize.` changed `Customize` to `Kustomize`. With `Redis.`, the word `redis` matched, but the transcript still had `and` where the reference says `in`. `Graphana.` changed a correctly transcribed name to the wrong spelling. The entire `Prometheus` sentence stayed the same in all three conditions. For the silence clip, all three runs had a no-speech probability above `0.6` and an average log probability below `-1.0`, so Whisper skipped the window and returned `""`.

## How the hint reaches the first and later windows

The installed 20250625 `transcribe.py` matches the two options in `whisper --help`. `--initial_prompt` defaults to `None` and `--carry_initial_prompt` to `False`. `transcribe()` tokenizes the hint, puts it in the previous-text context, and passes it to the first decoding window. The decoder places those tokens before the current window’s start sequence. Whisper excludes the supplied hint tokens when assembling the result. The `Graphana` in the table is newly generated text influenced by that context. [v20250625 release](https://github.com/openai/whisper/releases/tag/v20250625) · [v20250625 transcribe.py](https://github.com/openai/whisper/blob/v20250625/whisper/transcribe.py) · [v20250625 decoding.py](https://github.com/openai/whisper/blob/v20250625/whisper/decoding.py#L604-L611)

With `carry_initial_prompt=False`, later windows use tokens after the context reset point. With `condition_on_previous_text=True`, the original hint can persist if a reset or length limit has not removed it. `carry_initial_prompt=True` prepends the initial hint to recent output tokens on each internal `decode()` call. When context space runs short, the decoder drops older tokens from the left. The source confirms this behavior. Each transcription run called the decoder once, so the effect on later windows remains unmeasured.

The evidence covers 4 short English utterances from one synthetic voice, 3 seconds of digital silence, and one `tiny.en` model. Silence with no background noise does not establish what happens in real recordings. Human speech, other languages or models, and production transcription quality require separate evaluation.
