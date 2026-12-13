---
updatedAt: "2026-12-13T09:36:40Z"
description: "AI 제품 위험 평가 보고서에서 “민감정보를 삭제한다”는 결론을 검토할 때, 어느 데이터 흐름을 어떤 통제가 막고 있는지와 그 통제를 확인한 기록을 찾습니다."
---

AI 제품 위험 평가 보고서에서 “민감정보를 삭제한다”는 결론을 검토할 때, 어느 데이터 흐름을 어떤 통제가 막고 있는지와 그 통제를 확인한 기록을 찾습니다. 이번 사례는 지원 문의를 요약하는 가상 제품의 과제 결과물을 어떻게 판정할지 보여 줍니다.

7월 InfoQ 공지가 예고한 결과물은 AI 제품 아키텍처의 위험 평가·완화 보고서였습니다. 날짜판에 당시 과정과 일정이 있습니다. 아래 기준은 과제 검토를 위해 정한 예시이며, 공지에는 수료자가 작성한 보고서의 독립 검증이나 운영 성과 측정이 제시되지 않습니다. [7월 InfoQ 제공자 공지](https://www.infoq.com/news/2026/07/online-cohort-ai-security/) · [7월 7일 날짜판의 해당 항목](/ko/digest/2026-07-07/#2-infoq-opens-ai-security--privacy-engineering-cohort-for-regulated-industries)

## 배포 결정을 뒷받침하는 보고서인가

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="데이터 흐름별 통제 기록 → 대상과 일치하는 증거·담당 확인 → 누락 반환 또는 승인 검토" style="max-width:100%;height:auto;color:inherit"><title>데이터 흐름별 통제 기록 → 대상과 일치하는 증거·담당 확인 → 누락 반환 또는 승인 검토</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">데이터 흐름별 통제 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">대상과 일치하는 증거·담당 확인</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">누락 반환 또는 승인 검토</text></svg><figcaption>각 통제에 검증 근거와 잔여 위험 담당자가 필요합니다.</figcaption></figure>

제품팀은 모델 입력 전의 개인정보 가림을 통제 A로, 운영 로그에서 민감정보를 제외하는 작업을 통제 B로 적었습니다. 입력에서 가림이 확인돼도 예외 처리 로그에서 원문이 남을 수 있으므로 B는 별도 증거가 필요합니다. 표본의 증거 ID는 검토자가 해당 통제와 기록의 범위가 일치한다고 확인한 뒤 붙인 값입니다.

~~~python
controls = [
    ("A", "model input", "fixture-07", "Privacy"),
    ("B", "exception log", None, "Operations"),
    ("C", "support export", "fixture-09", None),
]
for name, flow, evidence_id, risk_owner in controls:
    missing = []
    if evidence_id is None:
        missing.append("evidence")
    if risk_owner is None:
        missing.append("risk owner")
    result = ", ".join(missing) if missing else "ready for rollout review"
    print(f"{name} ({flow}): {result}")
~~~

`python3 ai-security-course-announcement-scope.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
A (model input): ready for rollout review
B (exception log): evidence
C (support export): risk owner
~~~

팀에 돌려줄 때는 빈 칸만 가리키세요. B에는 가상 입력으로 생성한 로그의 자체 점검 근거를 요청하고, C처럼 잔여 위험 담당자가 없으면 판단을 맡을 사람을 정해야 합니다. 모든 칸이 있는 A도 이 표본에서는 배포 승인 검토에 넘길 수 있을 뿐입니다.
