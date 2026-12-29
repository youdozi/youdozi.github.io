---
{
  "language": "ja",
  "translationKey": "2026-12-29-whisper-initial-prompt",
  "routeSlug": "2026-12-29-whisper-initial-prompt",
  "title": "Whisper の initial_prompt で専門用語の文字起こしはどれだけ変わる？",
  "description": "Whisper tiny.en を CPU で動かし、同じ英語の合成音声に正しいヒントと誤ったヒントを与えたときの出力を比較します。",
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
  "reviewScope": "Whisper v20250625 のリリースとチェックポイント一覧、インストール済みの文字起こし・デコード処理のソース、CLI のヘルプを確認しました。Apple M2 の CPU 上で tiny.en を使い、英語の合成音声 4 件とデジタル無音の計 15 件の出力を再現しました。後続のデコードウィンドウ、人の発話、他言語・他モデル、運用時の文字起こし品質は測定範囲外です。",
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

Whisper `tiny.en` に正しい用語をヒントとして与えると、英語の合成音声 4 件で用語の一致が 2 件から 4 件に増えました。誤ったヒントでは 1 件だけでした。ヒントなしで正しかった `Grafana` が `Graphana` に変わり、`Redis` は正しいつづりになっても周囲の語に誤りが残りました。

## 正解を先に決め、同じ音声を 3 回文字起こしする

GitHub Trending の英語リストで見かけた OpenAI Whisper の `initial_prompt` を試しました。文字起こしの前に、下表の文、対象用語、ヒントを固定しました。ヒントなしでは `None` を渡し、正しいヒントには対象用語にピリオドを付けた文字列を、誤ったヒントには表の最後の列の文字列を渡しました。無音には正解となる用語がないため、対照用に同じ `Kustomize.` と `Customize.` を使いました。 [GitHub Trending 英語リスト](https://github.com/trending?since=daily&spoken_language_code=en) · [OpenAI Whisper リポジトリ](https://github.com/openai/whisper)

| ファイルと対象用語 | 合成に使った正解文 | 誤ったヒント |
| --- | --- | --- |
| `kustomize` · `Kustomize` | `"We use Kustomize to patch the deployment."` | `"Customize."` |
| `grafana` · `Grafana` | `"Check the Grafana dashboard after the rollout."` | `"Graphana."` |
| `redis` · `Redis` | `"Put the session keys in Redis."` | `"Red Hat."` |
| `prometheus` · `Prometheus` | `"Send the metrics to Prometheus."` | `"OpenTelemetry."` |
| `silence` | 無音の対照 | `"Customize."` |

![同じ WAV を、ヒントなし、正しいヒント、誤ったヒントでそれぞれデコードする。無音と判定したウィンドウはスキップし、ほかのウィンドウでは生成トークンを集め、返された文字列に対象用語があるか確認する。](/assets/img/architecture/2026-12-29-whisper-initial-prompt-ja.svg)

各 WAV は一度だけ生成し、3 条件で使い回しました。図ではタイムスタンプで次のウィンドウへ進む処理と、デコードをやり直す処理を省いています。

## Apple M2 の CPU で再現する

実行環境は Apple M2 arm64、macOS 27.2.1 (26B131)、Python 3.11.13、`openai-whisper==20250625`、`torch==2.8.0`、`numpy==2.2.6` です。macOS 標準の `say` でインストール済みの Samantha (en_US) を使い、毎分 175 語で合成しました。`afconvert` で AIFF を 16 kHz、モノラル、16 ビット PCM の WAV に変換しました。コードはサンプルを `float32` に変換して 32768 で割ります。追加のトリミングや音量正規化をせずに配列を渡すため、FFmpeg の呼び出しは不要です。無音には同じ形式で 3 秒分のゼロを入れました。

Samantha、`afconvert`、`uv` を使える macOS で、下の Python コードを `experiment.py` として保存し、シェルコマンドを実行します。初回のモデル読み込み時に公開 `tiny.en` チェックポイントをダウンロードします。CPU スレッド 1 本、FP32、英語の文字起こし、温度 `0.0` で実行します。温度を単一の値にすると、高い温度での再試行を無効にできます。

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

実行時に確認した `tiny.en.pt` の SHA-256 は `d3dd57d32accea0b295c96e26691aa14d8822fac7d9d27d5dc00b4ca2826dd03` です。 [公開チェックポイント一覧](https://github.com/openai/whisper/blob/v20250625/whisper/__init__.py#L17-L30)

## 実際に返された文字列

表では `result["text"]` を JSON 文字列で示します。引用符内の先頭の空白も実際の戻り値です。大文字と小文字を区別せず、対象用語が独立した単語として含まれるかを判定します。評価対象は用語の有無です。`—` は判定する正解用語がないことを表します。固定した入力から得た 15 件の結果をすべて載せています。

| ファイル（秒）と条件 | 戻り値 | 用語の一致 |
| --- | --- | --- |
| `kustomize` (2.51) · ヒントなし | `" We use Customize to patch the deployment."` | 不一致 |
| `kustomize` (2.51) · 正しいヒント | `" We use Kustomize to patch the deployment."` | 一致 |
| `kustomize` (2.51) · 誤ったヒント | `" We use Customize to patch the deployment."` | 不一致 |
| `grafana` (2.68) · ヒントなし | `" Check the Grafana dashboard after the rollout."` | 一致 |
| `grafana` (2.68) · 正しいヒント | `" Check the Grafana dashboard after the rollout."` | 一致 |
| `grafana` (2.68) · 誤ったヒント | `" Check the Graphana dashboard after the rollout."` | 不一致 |
| `redis` (1.87) · ヒントなし | `" Put the session keys and rediss."` | 不一致 |
| `redis` (1.87) · 正しいヒント | `" Put the session keys and redis."` | 一致 |
| `redis` (1.87) · 誤ったヒント | `" Put the session keys and rediss."` | 不一致 |
| `prometheus` (1.95) · ヒントなし | `" Send the metrics to Prometheus."` | 一致 |
| `prometheus` (1.95) · 正しいヒント | `" Send the metrics to Prometheus."` | 一致 |
| `prometheus` (1.95) · 誤ったヒント | `" Send the metrics to Prometheus."` | 一致 |
| `silence` (3.00) · ヒントなし | `""` | — |
| `silence` (3.00) · 正しいヒント | `""` | — |
| `silence` (3.00) · 誤ったヒント | `""` | — |

`Kustomize.` で `Customize` が `Kustomize` に変わりました。`Redis.` では `redis` が判定に合格しましたが、正解文の `in` に当たる部分は `and` のままでした。`Graphana.` はヒントなしで正しかった名前を誤ったつづりに変えました。`Prometheus` の文は 3 条件で同一でした。無音では、いずれも無音確率が `0.6` を超え、平均対数確率が `-1.0` を下回りました。Whisper はウィンドウをスキップし、`""` を返しました。

## 最初と後続のウィンドウにヒントが渡る仕組み

インストールした 20250625 の `transcribe.py` は、`whisper --help` の 2 つのオプションと一致します。`--initial_prompt` の既定値は `None`、`--carry_initial_prompt` は `False` です。`transcribe()` はヒントをトークンに変換し、過去のテキストの文脈に入れて最初のデコードウィンドウへ渡します。デコーダーはそのトークンを現在のウィンドウの開始シーケンスより前に置きます。返り値を組み立てるときは入力ヒントのトークンを除きます。表の `Graphana` はその文脈の影響を受けて新たに生成された文字列です。 [v20250625 リリース](https://github.com/openai/whisper/releases/tag/v20250625) · [v20250625 の transcribe.py](https://github.com/openai/whisper/blob/v20250625/whisper/transcribe.py) · [v20250625 の decoding.py](https://github.com/openai/whisper/blob/v20250625/whisper/decoding.py#L604-L611)

`carry_initial_prompt=False` の場合、後続のウィンドウは文脈のリセット位置より後ろのトークンを使います。`condition_on_previous_text=True` で、リセットや長さの制限で削られなければ、最初のヒントも残り得ます。`carry_initial_prompt=True` は、内部で `decode()` を呼ぶたびに、直近の出力トークンの前に最初のヒントを付け直します。文脈の容量が足りなくなると、デコーダーは左端から古いトークンを削ります。この動作はソースで確認しました。実験では各回の文字起こしでデコーダーを 1 回だけ呼び出したため、後続のウィンドウへの影響は測定範囲外です。

結果の範囲は、単一の音声で合成した短い英語の発話 4 件、3 秒のデジタル無音、`tiny.en` 1 モデルです。背景音のない無音での結果から、実際の録音における動作は判断できません。人の発話、他言語や他モデル、運用環境の文字起こし品質には別の評価が必要です。
