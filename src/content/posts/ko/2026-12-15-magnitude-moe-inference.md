---
kind: "post"
publishedAt: "2026-12-15T00:05:00Z"
reviewedAt: "2026-12-15"
reviewStatus: "source-audited"
reviewScope: "Magnitude 릴리스와 버전 고정 문서 대조, Python 라우팅 예제 실행, Apple Silicon에서 229MB 밀집 모델로 로컬 생성 API 실행. SSD 스트리밍 실측과 Ollama 대조 실험은 수행하지 않음."
reviewSources: ["https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx", "https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx", "https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf", "https://docs.ollama.com/import", "https://docs.ollama.com/api/generate"]
language: "ko"
translationKey: "2026-12-15-magnitude-moe-inference"
routeSlug: "2026-12-15-magnitude-moe-inference"
title: "로컬 LLM 2편 · Magnitude는 MoE를 GPU·RAM·SSD에 어떻게 나눌까?"
description: "Magnitude의 MoE 가중치 배치와 프리페치를 작은 예제로 따라가고, 로컬 추론을 확인합니다. Ollama와 비교할 수 있는 조건과 SSD 스트리밍의 한계를 설명합니다."
categories: ["util"]
tags: ["llm", "local-ai", "magnitude", "moe", "ollama"]
---

Magnitude는 지원하는 희소 MoE 모델을 실행할 때 자주 쓰는 가중치는 빠른 메모리에 남기고, 필요한 전문가 가중치를 RAM이나 SSD에서 가져옵니다. GPU에 모델 전체를 올리기 어려울 때 선택지가 생기지만, 매 토큰에 필요한 가중치를 제때 공급할 수 있어야 합니다. [Ollama 입문](/ko/posts/2026-11-05-local-llm-at-home/)과 [llmfit으로 모델 고르기](/ko/posts/2026-12-15-llmfit-local-model-selection/)에 이어, 이번에는 모델의 크기와 실제 배치가 어떻게 달라지는지 살펴봅니다. [Magnitude 저장소](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## 라우터가 고른 전문가를 어디서 가져올까?

MoE(Mixture of Experts) 층에는 역할이 같은 여러 전문가 네트워크가 있습니다. 라우터는 해당 층에 들어온 토큰의 표현을 보고 실행할 전문가 일부를 고릅니다. 모델의 총 파라미터는 모든 전문가를 포함하지만, 한 토큰을 계산할 때 쓰는 파라미터에는 활성 전문가와 공통 계산이 들어갑니다. 어떤 전문가가 다음 토큰에 필요할지는 입력과 층에 따라 달라집니다.

외장 GPU를 사용하는 경우를 생각해 보겠습니다. Magnitude가 설명하는 계층형 배치에서는 공통 층과 자주 쓰는 전문가를 VRAM에 유지하고, 다음으로 자주 쓰는 전문가를 시스템 RAM에 둡니다. 나머지 가중치는 SSD에 두고, 예상되는 요청을 미리 읽는 프리페치로 전송과 계산을 겹칩니다. 요청 시 VRAM에 있으면 그대로 쓰고, RAM에 있으면 GPU 쪽으로 공급합니다. 두 곳 모두에 없으면 저장장치 읽기까지 필요할 수 있습니다. Apple Silicon의 CPU와 GPU는 통합 메모리를 공유하므로 외장 GPU의 두 물리 메모리 풀을 그대로 대응시키면 안 됩니다. [계층형 배치 설명](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![각 토큰에서 선택된 전문가를 GPU 메모리, RAM, SSD 순서로 찾고, 필요할 때 GPU 캐시를 갱신한 다음 출처별 횟수를 출력하는 예제 흐름](/assets/img/architecture/magnitude-moe-tiers-ko.svg)

### 모델 없이 캐시 적중과 SSD 접근 재현하기

아래 Python 3 예제에는 전문가 블록이 GPU 캐시에 두 개까지 들어갑니다. 토큰마다 이미 골라 둔 전문가 한 개를 처리합니다. RAM에는 B만, SSD에는 A·B·C가 있고, GPU는 A를 가진 상태로 시작합니다. GPU에 없는 전문가는 그 출처를 센 뒤 GPU 캐시에 넣고, 공간이 차면 가장 오래 사용하지 않은 항목을 뺍니다. 라우터, RAM 캐시의 갱신, 겹쳐 실행되는 전송, 프리페치는 생략했습니다. 실제 SSD 읽기 대신 이 분기 순서를 실행합니다.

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

Python 3.13.0의 실행 결과입니다.

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

마지막 A는 첫 요청 때 GPU에 있었지만 C가 들어오며 밀려났습니다. 실제 추론에서도 캐시 미스가 반복되고 프리페치가 이를 숨기지 못하면 GPU가 데이터를 기다릴 수 있습니다. SSD 지연과 대역폭, GPU 연결 대역폭, 메모리 여유가 모두 영향을 줍니다. 활성 전문가와 공통 가중치, 실행용 버퍼, 컨텍스트에 필요한 상태를 담을 최소 작업 공간도 필요합니다. 이 예제의 횟수는 특정 입력의 시뮬레이션 출력이며, 엔진의 SSD 읽기나 처리량을 측정한 값이 아닙니다.

## 지원 환경과 작은 모델로 확인할 범위

Magnitude CLI `0.3.33`은 2026년 12월 15일 UTC에 공개됐습니다. 이 버전의 호환성 문서는 Apple Silicon에서 Metal과 macOS 15 이상, Linux·Windows에서 NVIDIA Ampere(컴퓨팅 기능 8.0) 이상과 해당 드라이버를 사용하는 CUDA, 하드웨어 기능 조건을 충족하는 Vulkan 1.3을 설명합니다. Intel Mac은 CPU 경로입니다. GPU가 요구 조건을 충족하지 않으면 CPU 경로가 있을 수 있지만, 모델 계열과 형식의 지원 여부는 별도로 확인해야 합니다. [공식 릴리스](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [백엔드별 호환성](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

이미 설치한 CLI와 로컬 서비스가 있다면 다음 명령으로 감지된 백엔드, 장치, 지원 계열, 설치 모델을 확인합니다. 서비스가 없다면 설치된 CLI에서 `magnitude serve`를 별도 터미널에서 실행합니다. `models show`에 표시되는 배치와 속도는 다운로드 전에도 확인할 수 있는 평가입니다. 실제 토큰 생성 결과와 함께 기록할 때는 평가값으로 표시합니다. [CLI 레퍼런스](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

실제로 토큰을 하나라도 생성하는지 보려면 작은 밀집 모델을 사용합니다. 아래는 모델 제작자가 공개한 약 229MB의 LFM2.5-350M Q4_K_M 파일 하나를 임시 폴더로 받는 명령입니다. POSIX 셸, curl, shasum, jq가 필요합니다. [공식 GGUF와 SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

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

체크섬 검증이 성공하면 임시 폴더를 추가하고 목록에서 해당 GGUF의 모델 ID를 찾습니다. 스캔 중이면 잠시 뒤 목록을 다시 확인합니다.

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

목록의 ID로 값을 바꾸고, 컨텍스트를 4,096으로 설정한 뒤 모델을 로드합니다. 상태가 아직 최적화 중이면 준비될 때까지 기다립니다.

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

기본 포트에서 로컬로 요청합니다. 다른 포트로 서비스를 시작했다면 주소의 포트만 바꿉니다. [Magnitude API 엔드포인트](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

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

Apple M2·통합 메모리 16GB·macOS arm64에서 릴리스 CLI와 엔진을 임시 폴더로 실행했습니다. Metal이 감지됐고, 위 요청은 입력 13토큰과 생성 32토큰을 보고하며 길이 상한(`length`)으로 종료했습니다. 이 모델은 밀집 모델이므로 이 요청으로는 MoE 전문가의 SSD 스트리밍을 검증할 수 없습니다. 실습이 끝나면 `magnitude models stop "$model_id"`과 `magnitude models folders remove "$model_dir"`로 모델을 내리고 폴더 등록을 해제할 수 있습니다.

## Ollama와 비교할 수 있는 경우

두 엔진이 **같은 GGUF 파일**을 읽을 수 있을 때만 속도를 나란히 비교합니다. 모델 이름이 같아도 양자화 파일의 SHA-256, 토크나이저, 엔진이 프롬프트에 적용한 템플릿이 다를 수 있습니다. Ollama에서 같은 파일을 쓰려면 `FROM`에 해당 경로를 지정한 Modelfile로 가져옵니다. Magnitude에서는 같은 파일을 둔 폴더를 추가합니다. 각각에서 확인할 수 있는 실제 컨텍스트, 입력 토큰 수, 생성 상한, 샘플링 설정, 드래프터 사용 여부와 GPU 배치를 기록합니다. 배치 전략 자체를 비교한다면 나머지 조건을 맞추고 양쪽 배치를 결과의 일부로 남깁니다. [Ollama의 GGUF 가져오기](https://docs.ollama.com/import), [Magnitude CLI 레퍼런스](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

예열 여부, 동일 프롬프트의 캐시 재사용, 동시 요청 수를 고정하고 같은 방식으로 여러 차례 측정합니다. 전체 요청 시간을 재면 양쪽 모두 같은 경계에서 재고, 첫 토큰 시간은 스트리밍에서 첫 생성 토큰이 올 때까지를 잽니다. Ollama의 `eval_duration`은 생성 구간이고, Magnitude 예측치나 HTTP 전체 시간과 바로 비교할 수 없습니다. 두 엔진에서 같은 구간을 분리할 수 있을 때만 구간 처리량을 비교합니다. 이 글에서는 같은 조건의 Ollama 대조 실험과 실제 SSD 스트리밍 실측을 수행하지 않았습니다. [Ollama 생성 API](https://docs.ollama.com/api/generate), [Magnitude API](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
