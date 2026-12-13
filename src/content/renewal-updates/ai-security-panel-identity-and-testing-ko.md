---
updatedAt: "2026-12-13T07:53:09Z"
description: "가상 티켓의 읽기와 승인 권한을 하나씩 바꾸고, 정책 버전별 기대 결과와 감사 기록을 대조합니다."
---

에이전트 권한을 바꿀 때는 같은 신원과 같은 대상에 읽기와 승인을 각각 요청한다고 가정하고 결과를 적어 보세요. 아래 가상 정책에서는 승인 권한을 추가해도 읽기는 계속 허용됩니다. 이어 읽기 권한을 회수하면 읽기만 거절되고 승인 권한은 유지됩니다.

[6월 30일 날짜판](/ko/digest/2026-06-30/#2-article-virtual-panel-security-in-the-machine-age-expert-insights-on-ai-threat-evolution)은 6월 29일 InfoQ 패널에서 Elham Arshad가 제안한 신원별 최소 권한과 민감 작업의 정책 검사, Vijay Dilwale가 제안한 맥락과 권한 변화에 따른 검증을 정리했습니다. 아래 정책과 감사 기록은 그 제안을 구체화한 편집 예제입니다. [InfoQ 패널 원문](https://www.infoq.com/articles/security-ai-threat-evolution/)

## 권한 하나를 바꿔 두 요청을 비교하기

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="같은 신원으로 읽기 · 승인 요청 → 정책 버전별 권한 대조 → 허용 · 거절 기록과 기대값 비교." style="max-width:100%;height:auto;color:inherit"><title>같은 신원으로 읽기 · 승인 요청 → 정책 버전별 권한 대조 → 허용 · 거절 기록과 기대값 비교.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">같은 신원으로 읽기 · 승인 요청</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">정책 버전별 권한 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">허용 · 거절 기록과 기대값 비교</text></svg></figure>

가상 티켓 `ticket-42`에 대해 요청 주체를 `agent-demo`로 고정합니다. 이 예제에서 읽기와 승인은 독립 권한입니다. `v1`은 읽기만 허용하고, `v2`는 승인 권한을 추가하며, `v3`은 읽기 권한을 회수합니다. 승인을 허용한다는 결과는 정책 판정만 뜻합니다. 티켓 상태를 바꾸거나 모델·도구를 호출하지 않습니다.

```python
policies = {
    "v1": {"read"},
    "v2": {"read", "approve"},
    "v3": {"approve"},
}
expected = [
    ("allowed", "denied"),
    ("allowed", "allowed"),
    ("denied", "allowed"),
]

for run, (policy, grants) in enumerate(policies.items()):
    outcomes = []
    for step, action in enumerate(("read", "approve")):
        outcome = "allowed" if action in grants else "denied"
        outcomes.append(outcome)
        print(f"q{run * 2 + step + 1} agent-demo ticket-42 "
              f"{policy} {action} {outcome}")
    assert tuple(outcomes) == expected[run]
```

Python 3.13에서 여섯 판정을 생성해 기대값과 대조했습니다. 각 행은 요청 ID, 주체, 대상, 정책 버전, 작업, 판정 순입니다.

```text
q1 agent-demo ticket-42 v1 read allowed
q2 agent-demo ticket-42 v1 approve denied
q3 agent-demo ticket-42 v2 read allowed
q4 agent-demo ticket-42 v2 approve allowed
q5 agent-demo ticket-42 v3 read denied
q6 agent-demo ticket-42 v3 approve allowed
```

제안하는 감사 기록에서는 예를 들어 `q2`와 `q4`를 대조해 같은 주체와 대상의 승인 판정이 `v1`의 거절에서 `v2`의 허용으로 바뀌었음을 확인합니다. 실제 시스템을 설계할 때는 발생 시각과 판정 출처를 남기고, 상태 변경이 있다면 같은 요청 ID로 실행 결과까지 연결하세요. NIST의 AU-3은 감사 기록의 사건 유형·시각·발생 위치와 출처·결과·관련 신원을 다룹니다. [NIST SP 800-53 AU-3](https://csrc.nist.gov/CSRC/media/Projects/risk-management/800-53%20Downloads/800-53r5/SP_800-53_v5_1-derived-OSCAL.pdf#page=71)
