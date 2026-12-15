---
kind: "post"
publishedAt: "2026-12-15T00:00:00Z"
reviewedAt: "2026-12-15"
reviewStatus: "source-audited"
reviewScope: "버전 고정 공식 문서와 CLI 대조, Apple Silicon에서 fit·plan 실행, Ollama 측정 예제는 로컬 HTTP 모의 응답으로 검증. 실제 Ollama 추론 속도는 미측정."
reviewSources: ["https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26", "https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md", "https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md", "https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md", "https://docs.ollama.com/api/tags", "https://docs.ollama.com/api/generate"]
language: "ko"
translationKey: "2026-12-15-llmfit-local-model-selection"
routeSlug: "2026-12-15-llmfit-local-model-selection"
title: "로컬 LLM 1편 · llmfit으로 내 컴퓨터에 맞는 모델 고르기"
description: "llmfit으로 CPU·GPU와 메모리를 확인하고, 양자화와 컨텍스트를 바꿔 필요한 메모리와 예상 속도를 비교합니다. 이미 설치한 모델로 생성 속도를 확인하는 방법도 다룹니다."
categories: ["util"]
tags: ["llm", "local-ai", "llmfit", "ollama"]
---

llmfit은 모델을 받기 전에 내 컴퓨터에서 어떤 양자화와 컨텍스트로 실행할 만한지 추려 줍니다. 이전 [Ollama 입문 글](/ko/posts/2026-11-05-local-llm-at-home/)에서는 모델 하나를 골라 메모를 요약했습니다. 이번에는 같은 모델의 메모리 요구량을 두 조건으로 비교하고, 이미 설치했다면 Ollama에서 실제 생성 속도도 확인합니다. 다음 글은 [Magnitude가 모델을 GPU·RAM·SSD에 나눠 두는 방법](/ko/posts/2026-12-15-magnitude-moe-inference/)을 다룹니다.

## 컴퓨터를 읽고 추천 조건 바꾸기

2026년 12월 14일 UTC에 공개된 llmfit `v1.1.26`을 사용합니다. 릴리스에서 운영체제·아키텍처에 맞는 바이너리와 체크섬을 받아 검증하고, 사용자 폴더에서 실행 파일을 PATH에 추가합니다. 아래 실습은 POSIX 셸과 jq가 필요합니다. 공식 문서는 Linux에서 NVIDIA·AMD·Intel 등을 감지하고, Apple Silicon에서는 Metal과 통합 메모리를 읽으며, Windows에서는 CPU·RAM과 `nvidia-smi`를 통한 NVIDIA 감지를 문서화합니다. GPU 감지와 실제 런타임의 지원 범위는 따로 확인합니다. [공식 릴리스](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [플랫폼 지원](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

CPU 코어는 CPU에서 실행하거나 일부 계산을 맡길 때 중요하고, GPU의 메모리 대역폭은 토큰마다 가중치를 읽는 생성 속도에 영향을 줍니다. 외장 GPU의 VRAM과 시스템 RAM은 별도 자원입니다. GPU에서 못 담은 일부 계산을 CPU로 옮길 수 있는지는 모델과 런타임에 달려 있습니다. Apple Silicon에서는 CPU와 GPU가 물리 메모리를 공유합니다. RAM 16GB와 GPU 메모리 16GB로 표시돼도 예산은 한 풀이고, 운영체제와 다른 앱이 그중 일부를 사용합니다. [점수와 추정 방식](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![CPU·GPU와 메모리 감지에서 시작해 예산과 컨텍스트를 바꾸고, 모델과 양자화를 계획한 뒤 설치된 모델이 있으면 생성 속도를 측정하는 흐름](/assets/img/architecture/llmfit-selection-ko.svg)

첫 명령은 감지 결과를 보여줍니다. 그다음 현재 설정, RAM 예산을 62.5%로 제한한 조건, 같은 예산에서 컨텍스트 상한을 16,384로 늘린 조건을 실행합니다. 통합 메모리에서는 `--ram-percent`가 GPU 메모리도 제한합니다. 외장 GPU에서는 `--memory-percent`로 감지된 VRAM 비율을 제한할 수 있고, `--memory`, `--ram`, `--cpu-cores`로 가정값을 줄 수 있습니다. 이 옵션은 추정 입력만 바꿉니다. 감지 정보가 예상과 다르면 추천을 읽기 전에 확인합니다. [CLI 옵션](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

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

마지막 두 명령은 기본 조건에서 CPU 코어 수와 감지된 GPU 메모리 예산을 각각 바꿉니다. 동일 GPU가 계산을 맡는 경로에서는 CPU 코어 가정만 조정해도 속도 추정치가 그대로일 수 있습니다. 외장 GPU에서 VRAM 비율을 낮출 때는 시스템 RAM과 별도로 보고, 통합 메모리 전체 예산을 제한할 때는 앞의 `--ram-percent`를 사용합니다.

Apple M2·통합 메모리 16GB·macOS arm64에서 실행했을 때 상위 행의 권장 양자화가 `mlx-8bit`에서 `mlx-4bit`로 바뀌었고, 컨텍스트 상한까지 늘리자 상위 후보 목록도 바뀌었습니다. 여기서 실행한 것은 **추천 계산**입니다. `effective_context_length`는 그 행의 메모리 추정에 쓰인 컨텍스트이고, `estimated_tps`는 초당 생성 토큰의 추정치입니다. `measured_tps`에 값이 있다면 직접 실행한 기록인지 동일 하드웨어의 커뮤니티 기록인지 도구의 출처를 확인합니다. 점수는 적합도·속도·품질 등을 조합하므로 생성 속도 순위와 다를 수 있습니다. [점수와 속도 출처](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## 같은 모델에서 양자화와 컨텍스트를 따로 바꾸기

`fit`은 양자화까지 자동으로 고릅니다. 모델을 고정하고 조건의 영향을 보려면 `plan`을 사용합니다. 가중치 양자화는 모델을 담는 데 필요한 공간을 바꾸고, 컨텍스트가 길어지면 이전 토큰의 키·값을 보관하는 KV 캐시가 커질 수 있습니다. 아래에서는 KV 캐시 형식을 FP16으로 고정합니다.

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

| 컨텍스트 | 가중치 양자화 | 가중치 저장 추정(GB) | GPU 경로 최소 추정(GB) | 생성 추정(tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

표는 같은 M2에서 실행한 **llmfit의 출력**을 반올림한 것입니다. 컨텍스트가 커져도 저장할 가중치는 그대로이고, GPU 경로의 메모리 추정은 늘었습니다. 생성 추정치는 이 입력에서 그대로였지만 긴 프롬프트를 처리하는 시간이나 실제 생성 속도는 달라질 수 있습니다. 이 표의 GPU 경로는 통합 메모리를 사용합니다. 실제 파일 크기와 실행 시 할당량에는 형식·런타임 버퍼·동시 요청 등이 영향을 줍니다. [계획 출력의 정의](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## 이미 받은 모델로 생성 속도 확인하기

이전 글의 로컬 전용 설정을 적용한 Ollama 서버가 실행 중이고 해당 Q4_K_M 태그가 이미 있다면 다음 명령을 사용합니다. 목록에서 정확한 태그와 양자화를 확인하지 못하면 요청 전에 멈춥니다. 이 예제는 고정 프롬프트를 넣어 컨텍스트만 바꿔 실행합니다. 모델을 설치하지 않은 컴퓨터에서도 앞의 추천과 계획까지는 실행할 수 있습니다. [로컬 모델 목록](https://docs.ollama.com/api/tags), [생성 API와 시간 필드](https://docs.ollama.com/api/generate)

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

`eval_duration`은 나노초입니다. 계산한 초당 토큰 수는 생성 구간만 나타냅니다. 모델 로딩과 프롬프트 처리는 별도이며, `keep_alive: 0`으로 매 요청 뒤 모델을 내리더라도 OS 파일 캐시는 남을 수 있습니다. 같은 조건의 3회 값과 생성 토큰 수를 함께 기록하고, 요청 중 `ollama ps`에서 배치와 컨텍스트를 확인합니다. 위처럼 짧은 프롬프트는 설정한 컨텍스트 상한의 차이를 시험합니다. 긴 입력의 비용까지 확인하려면 같은 긴 프롬프트를 두 조건에 넣고 실제 처리 토큰 수를 확인합니다. 이 예제의 API 요청과 계산은 임시 루프백 모의 서버에서 확인했습니다. 실제 Ollama 추론 속도는 측정하지 않았습니다.
