---
updatedAt: "2026-12-13T09:36:40Z"
description: "인터뷰에서 VM 격리 설계를 들은 뒤 GPU를 두 팀에 공유할지 결정하려면, 먼저 어느 경계에 대한 근거인지 확인해야 합니다."
---

인터뷰에서 VM 격리 설계를 들은 뒤 GPU를 두 팀에 공유할지 결정하려면, 먼저 어느 경계에 대한 근거인지 확인해야 합니다. CPU에서 실행되는 작업이 분리됐다는 기록과 물리 장치의 장애가 다른 팀 작업에 번지지 않는다는 기록은 서로 다른 질문에 답합니다.

InfoQ 7월 인터뷰 대본에서 Edera 공동 창업자 Alex Zenla는 zone을 소개하고 GPU 공유에 관한 견해를 제시했습니다. 이 발언의 맥락과 명세 학습에 관한 발언은 날짜판에 있습니다. Edera의 GPU 문서는 zone 안에서 GPU 드라이버를 실행하는 방식을 설명합니다. 두 자료는 공급자의 설명이며 특정 장치 구성에서 다른 작업의 장애 여부나 처리량을 독립 측정한 결과를 제시하지 않습니다. [7월 InfoQ 인터뷰 대본](https://www.infoq.com/podcasts/new-blueprint-cloud-security/) · [Edera GPU 문서](https://docs.edera.dev/technical-overview/gpu-support/) · [7월 7일 날짜판의 해당 항목](/ko/digest/2026-07-07/#5-podcast-spite-driven-engineering-a-new-blueprint-for-cloud-security-in-the-ai-native-era)

## 장애 범위에 관한 발언을 검토하는 예

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="확인할 구성과 결과 → 기록의 환경·지표 대조 → 근거 범위 또는 미확인" style="max-width:100%;height:auto;color:inherit"><title>확인할 구성과 결과 → 기록의 환경·지표 대조 → 근거 범위 또는 미확인</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">확인할 구성과 결과</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">기록의 환경·지표 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">근거 범위 또는 미확인</text></svg><figcaption>같은 장치 구성을 써도 관찰 지표가 다르면 주장에 대한 근거가 부족합니다.</figcaption></figure>

가상의 두 팀이 각각 zone을 쓰지만 물리 GPU 하나를 공유한다고 가정합니다. 문서에는 드라이버 위치가 나옵니다. 이 정보는 어느 곳에서 드라이버가 실행되는지 판단하는 데 쓸 수 있지만, 공유 장치의 장애 영향 범위는 미확인입니다. 문서와 같은 버전·장치 구성으로 기록한 관찰이라도 처리 시간만 측정했다면 장애 영향은 여전히 미확인입니다.

~~~python
target = ("shared GPU / driver A", "neighbor workload status")
records = [
    ("design notes", "description", target[0], "driver location"),
    ("other driver", "observation", "shared GPU / driver B", target[1]),
    ("timing only", "observation", target[0], "job latency"),
    ("same scope", "observation", *target),
]
for title, kind, setup, outcome in records:
    if kind != "observation":
        result = "design context"
    elif (setup, outcome) != target:
        result = "claim remains open"
    else:
        result = "observation in scope"
    print(title, result)
~~~

`python3 cloud-security-podcast-isolation-and-learning.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
design notes design context
other driver claim remains open
timing only claim remains open
same scope observation in scope
~~~

검토 회의에서는 장치 모델, 드라이버 버전, 공유 방식과 보려는 결과를 적습니다. 아래 코드의 일치 사례도 가상 기록입니다. 실제 장치 장애를 유발하거나 격리·처리량을 측정하지 않았습니다.
