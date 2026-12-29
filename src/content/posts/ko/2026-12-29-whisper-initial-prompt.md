---
{
  "language": "ko",
  "translationKey": "2026-12-29-whisper-initial-prompt",
  "routeSlug": "2026-12-29-whisper-initial-prompt",
  "title": "Whisper initial_prompt는 기술 용어 전사를 얼마나 바꿀까?",
  "description": "CPU에서 Whisper tiny.en으로 같은 합성 영어를 전사해 올바른 힌트와 틀린 힌트가 용어와 문장을 어떻게 바꾸는지 비교합니다.",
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
  "reviewScope": "Whisper v20250625의 릴리스와 체크포인트 목록, 설치본의 전사·디코딩 소스와 CLI 도움말을 확인했습니다. Apple M2 CPU에서 tiny.en으로 합성 영어 발화 4개와 디지털 무음의 15개 출력을 재현했습니다. 후속 디코딩 창, 사람 발화, 다른 언어·모델과 운영 전사 품질은 측정 범위 밖입니다.",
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

Whisper `tiny.en`에 맞는 용어를 힌트로 주자 합성 영어 발화 4개에서 용어 일치가 2건에서 4건으로 늘었습니다. 틀린 힌트 조건에서는 1건만 일치했습니다. 기본 조건에서 정확했던 `Grafana`가 `Graphana`로 바뀌었고, `Redis`는 맞는 철자를 얻고도 주변 단어에 오류가 남았습니다.

## 정답부터 고정하고 같은 오디오를 세 번 전사하기

GitHub Trending 영어 목록에서 본 OpenAI Whisper의 `initial_prompt`를 시험했습니다. 전사 전에 아래 문장과 표적 용어, 힌트를 고정했습니다. 기본 조건에는 `None`을, 맞는 힌트는 표적 용어에 마침표를 붙였고, 틀린 힌트는 표의 마지막 열에 적힌 문자열을 사용했습니다. 무음에는 정답 용어가 없어 같은 `Kustomize.`와 `Customize.`를 대조용으로 넣었습니다. [GitHub Trending 영어 목록](https://github.com/trending?since=daily&spoken_language_code=en) · [OpenAI Whisper 저장소](https://github.com/openai/whisper)

| 파일과 표적 용어 | 합성에 사용한 정답 문장 | 틀린 힌트 |
| --- | --- | --- |
| `kustomize` · `Kustomize` | `"We use Kustomize to patch the deployment."` | `"Customize."` |
| `grafana` · `Grafana` | `"Check the Grafana dashboard after the rollout."` | `"Graphana."` |
| `redis` · `Redis` | `"Put the session keys in Redis."` | `"Red Hat."` |
| `prometheus` · `Prometheus` | `"Send the metrics to Prometheus."` | `"OpenTelemetry."` |
| `silence` | 무음 대조군 | `"Customize."` |

![같은 WAV를 힌트 없음, 맞는 힌트, 틀린 힌트로 각각 디코딩한다. 무음으로 판정한 창은 건너뛰고, 그 밖의 창은 생성 토큰을 모아 반환 문자열의 용어를 대조한다.](/assets/img/architecture/2026-12-29-whisper-initial-prompt-ko.svg)

파일마다 한 번 만든 WAV를 세 조건에서 그대로 사용했습니다. 그림은 타임스탬프로 다음 창을 정하는 과정과 디코딩 재시도를 생략합니다.

## Apple M2 CPU에서 재현하기

실행 환경은 Apple M2 arm64의 macOS 27.2.1 (26B131), Python 3.11.13, `openai-whisper==20250625`, `torch==2.8.0`, `numpy==2.2.6`입니다. 음성은 macOS에 설치된 `say`의 Samantha (en_US)를 분당 175단어로 생성했습니다. `afconvert`로 AIFF를 16 kHz 모노 16비트 PCM WAV로 바꿨습니다. 코드는 PCM 샘플을 `float32`로 바꾸고 32768로 나눕니다. 추가 트리밍이나 음량 정규화 없이 배열을 전달하므로 FFmpeg 호출은 필요 없습니다. 무음은 같은 형식으로 3초간 0을 채웠습니다.

macOS에 Samantha, `afconvert`, `uv`가 있는 환경에서 아래 Python 코드를 `experiment.py`로 저장한 뒤 셸 명령을 실행합니다. 첫 모델 로드에서 공개 `tiny.en` 체크포인트를 내려받습니다. 모델은 CPU 스레드 1개, FP32, 영어 전사, 온도 `0.0`으로 실행합니다. 온도를 단일 값으로 전달해 더 높은 온도로 재시도하는 경로를 끕니다.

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

실행에서 확인한 `tiny.en.pt`의 SHA-256은 `d3dd57d32accea0b295c96e26691aa14d8822fac7d9d27d5dc00b4ca2826dd03`입니다. [공개 체크포인트 목록](https://github.com/openai/whisper/blob/v20250625/whisper/__init__.py#L17-L30)

## 실제 반환 문자열

표는 `result["text"]`를 JSON 문자열로 표시합니다. 따옴표 안의 첫 공백까지 실제 반환값입니다. 판정은 대소문자를 무시하고 정답 용어가 독립된 단어로 있는지만 확인합니다. 문장 전체의 일치율을 재는 지표는 아닙니다. `—`는 판정할 정답 용어가 없다는 뜻입니다. 고정한 입력에서 얻은 15개 결과를 모두 실었습니다.

| 파일 (초) 및 조건 | 반환 문자열 | 용어 일치 |
| --- | --- | --- |
| `kustomize` (2.51) · 기본 | `" We use Customize to patch the deployment."` | 불일치 |
| `kustomize` (2.51) · 맞는 힌트 | `" We use Kustomize to patch the deployment."` | 일치 |
| `kustomize` (2.51) · 틀린 힌트 | `" We use Customize to patch the deployment."` | 불일치 |
| `grafana` (2.68) · 기본 | `" Check the Grafana dashboard after the rollout."` | 일치 |
| `grafana` (2.68) · 맞는 힌트 | `" Check the Grafana dashboard after the rollout."` | 일치 |
| `grafana` (2.68) · 틀린 힌트 | `" Check the Graphana dashboard after the rollout."` | 불일치 |
| `redis` (1.87) · 기본 | `" Put the session keys and rediss."` | 불일치 |
| `redis` (1.87) · 맞는 힌트 | `" Put the session keys and redis."` | 일치 |
| `redis` (1.87) · 틀린 힌트 | `" Put the session keys and rediss."` | 불일치 |
| `prometheus` (1.95) · 기본 | `" Send the metrics to Prometheus."` | 일치 |
| `prometheus` (1.95) · 맞는 힌트 | `" Send the metrics to Prometheus."` | 일치 |
| `prometheus` (1.95) · 틀린 힌트 | `" Send the metrics to Prometheus."` | 일치 |
| `silence` (3.00) · 기본 | `""` | — |
| `silence` (3.00) · 맞는 힌트 | `""` | — |
| `silence` (3.00) · 틀린 힌트 | `""` | — |

`Kustomize.`는 `Customize`를 `Kustomize`로 바꿨습니다. `Redis.` 조건의 `redis`는 용어 판정을 통과했지만 정답의 `in`이 `and`로 남았습니다. `Graphana.`는 기본 조건에서 맞았던 이름을 틀린 철자로 바꿨습니다. `Prometheus`는 세 조건에서 문장 전체가 같았습니다. 무음에서는 세 조건 모두 무음 확률이 `0.6`을 넘고 평균 로그 확률이 `-1.0`보다 낮아 창을 건너뛰었고, `""`를 반환했습니다.

## 첫 창과 후속 창에 힌트가 들어가는 방식

설치한 20250625의 `transcribe.py`는 `whisper --help`의 두 옵션과 일치합니다. `--initial_prompt`는 기본값이 `None`이고 `--carry_initial_prompt`는 `False`입니다. `transcribe()`는 힌트를 토큰으로 바꿔 이전 텍스트 문맥에 넣고 첫 디코딩 창에 전달합니다. 디코더는 이 토큰을 현재 창의 시작 시퀀스 앞에 붙입니다. 결과를 조립할 때 입력 힌트 토큰은 제외합니다. 표의 `Graphana`는 문맥에 영향을 받아 새로 생성된 텍스트입니다. [v20250625 릴리스](https://github.com/openai/whisper/releases/tag/v20250625) · [v20250625 transcribe.py](https://github.com/openai/whisper/blob/v20250625/whisper/transcribe.py) · [v20250625 decoding.py](https://github.com/openai/whisper/blob/v20250625/whisper/decoding.py#L604-L611)

`carry_initial_prompt=False`에서는 후속 창이 리셋 지점 이후의 토큰을 문맥으로 사용합니다. `condition_on_previous_text=True`이고 문맥 리셋이나 길이 제한에 걸리지 않으면 처음 힌트도 남을 수 있습니다. `carry_initial_prompt=True`는 내부 `decode()` 호출마다 초기 힌트를 최근 출력 토큰 앞에 다시 붙입니다. 문맥 공간이 부족하면 디코더가 왼쪽의 오래된 토큰을 잘라냅니다. 이 동작은 소스에서 확인했고, 실험에서는 전사 한 번에 디코더를 한 번만 호출했으므로 후속 창의 효과는 측정 범위 밖입니다.

이 결과의 범위는 단일 음성으로 합성한 짧은 영어 발화 4개와 3초 디지털 무음, `tiny.en` 한 모델입니다. 무음 결과로 잡음이 섞인 실제 녹음의 동작을 판단하기 어렵습니다. 사람 발화, 다른 언어·모델, 운영 환경에서의 전사 품질은 별도 평가가 필요합니다.
