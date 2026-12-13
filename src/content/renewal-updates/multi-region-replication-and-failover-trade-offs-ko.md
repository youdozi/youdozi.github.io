---
updatedAt: "2026-12-13T09:37:53Z"
description: "장애 전환에서 읽기와 쓰기를 한 번에 열 필요는 없습니다."
---

장애 전환에서 읽기와 쓰기를 한 번에 열 필요는 없습니다. 오래된 데이터가 허용되는 조회는 복제본의 데이터 나이를 보고 먼저 열 수 있습니다. 쓰기는 마지막으로 승인한 변경을 얼마나 복구할 수 있는지와 이전 쓰기 리전이 차단됐는지도 확인해야 합니다. 7월 10일 InfoQ의 설계 글은 로컬 읽기와 전역 쓰기 리전으로 전달하는 구성을 설명합니다. AWS는 복구 목표를 서비스 중단 허용 시간(RTO)과 데이터 손실 허용 구간(RPO)으로 나눕니다. [InfoQ 설계 글](https://www.infoq.com/articles/multi-region-latency-cost-tradeoffs/) · [AWS 복구 목표 정의](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_objective_defined_recovery.html)

가상 장애 훈련에서 읽기는 30초 지난 데이터까지 허용하고 쓰기 RPO는 5초, RTO는 60초로 둡니다. 마지막 승인 시각과 복구 지점의 차이가 12초라면 조회는 열 수 있어도 쓰기 목표는 충족하지 못합니다. 차이가 3초로 줄더라도 기존 쓰기 리전이 쓰기를 받을 수 있다면 새 리전의 쓰기를 보류합니다. 기존 리전을 차단한 시점이 장애 후 75초라면 쓰기를 열 수 있지만 RTO는 초과했습니다. RTO를 넘겨도 안전 조건을 완화하지 않습니다. 예제는 같은 시계와 연속 복구가 가능한 로그를 가정합니다. 실제 훈련에서는 조회 데이터의 나이와 유실 가능한 승인 구간을 각각 확인하고 시간 차만으로 누락된 거래 수를 추정하지 않습니다.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="복구 기록 → 읽기 신선도 확인 → 쓰기 조건·경과 시간 확인 → 재개 판정">
<title>복구 기록 → 읽기 신선도 확인 → 쓰기 조건·경과 시간 확인 → 재개 판정</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">복구 기록</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">읽기 신선도 확인</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">쓰기 조건·경과 시간 확인</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">재개 판정</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
states = [
    (20, 12, 12, True),
    (40, 3, 3, False),
    (75, 3, 3, True),
]

for elapsed, read_age, write_gap, old_writer_fenced in states:
    reads = read_age <= 30
    writes = write_gap <= 5 and old_writer_fenced
    print(elapsed, reads, writes, "RTO missed" if elapsed > 60 else "within window")
~~~

~~~text
20 True False within window
40 True False within window
75 True True RTO missed
~~~

[2026-07-12 한국어 날짜판의 해당 항목](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
