---
updatedAt: "2026-12-13T06:37:37Z"
description: "같은 시계열 표본에서 차원을 바꿔 시리즈 수와 첫 관측 이후 반복 샘플 수를 각각 계산합니다."
---

같은 샘플 여섯 개에서 지역만 키로 쓰면 두 시리즈에 샘플이 모입니다. 매번 다른 요청 ID까지 키에 넣으면 여섯 시리즈가 생깁니다. 시리즈 메타데이터를 공유할 기회는 이 차이에서 나오므로, 어떤 차원을 키에 넣을지 먼저 확인하는 편이 좋습니다.

## 같은 표본에서 키만 바꾸기

[5월 13일 날짜판](/ko/digest/2026-05-13/#4-article-time-series-storage-design-choices-that-shape-cost-and-performance)은 Nirmesh Khandelwal이 5월 12일 InfoQ에서 제안한 시리즈 메타데이터 분리와 카디널리티 조건을 정리했습니다. 아래는 그 조건을 살펴보는 편집 예제입니다. Prometheus 데이터 모델처럼 측정 이름과 선택한 라벨이 시리즈 키가 된다고 놓고, 고유 키와 각 키의 첫 관측 이후 샘플을 셉니다. [InfoQ 원문](https://www.infoq.com/articles/time-series-storage-design/) · [Prometheus 데이터 모델](https://prometheus.io/docs/concepts/data_model/)

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="같은 샘플 여섯 개에서 지역 키와 지역·요청 ID 키를 각각 만들고 고유 키와 첫 관측 이후 샘플을 셉니다." style="max-width:100%;height:auto;color:inherit"><title>같은 샘플 여섯 개에서 지역 키와 지역·요청 ID 키를 각각 만들고 고유 키와 첫 관측 이후 샘플을 셉니다.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">같은 입력 샘플 6개</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">지역 키 / 지역·요청 ID 키</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">고유 키와 반복 샘플 집계</text></svg></figure>

각 행은 측정 이름, 지역, 요청 ID, 시간(초), 큐 깊이 순입니다. 첫 집계의 키는 측정 이름과 지역이며, 두 번째 집계에는 요청 ID도 포함합니다. 시간과 측정값은 두 키에서 모두 빠집니다. 반복 샘플은 같은 키에서 첫 샘플을 뺀 개수로, 값이 같은 샘플을 뜻하지 않습니다. Python 3으로 실행할 수 있습니다.

```python
from collections import Counter

samples = [
    ("queue_depth", "east", "r1", 0, 3),
    ("queue_depth", "west", "r2", 0, 7),
    ("queue_depth", "east", "r3", 1, 4),
    ("queue_depth", "west", "r4", 1, 6),
    ("queue_depth", "east", "r5", 2, 5),
    ("queue_depth", "west", "r6", 2, 8),
]

for label, width in [("region", 2), ("region + request_id", 3)]:
    counts = Counter(sample[:width] for sample in samples)
    repeated = sum(count - 1 for count in counts.values())
    print(f"{label}: series={len(counts)}, repeats={repeated}")
```

Python 3.13에서 가상 표본을 실행한 결과입니다. 지역만 쓰면 east와 west 각각 3개씩이므로 고유 시리즈는 2개, 반복은 `(3 − 1) + (3 − 1) = 4`입니다. 요청 ID를 추가하면 여섯 키에 한 개씩 들어가므로 반복은 0입니다.

```text
region: series=2, repeats=4
region + request_id: series=6, repeats=0
```

이 계산은 관측한 키의 분포까지 보여줍니다. 저장량을 비교하려면 실제 엔진에서 같은 유입량·보존 기간을 유지하고 인덱스와 압축 후 디스크 사용량, 필요한 질의의 비용까지 측정해야 합니다. 요청 단위 추적이 필요하면 요청 ID를 로그나 트레이스에서 검색할 수 있는지도 함께 검토하세요.
