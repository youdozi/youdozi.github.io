---
updatedAt: "2026-12-13T08:29:17Z"
description: "Copilot이 설명한 결과를 담당자, 기한, 변경 후 확인 근거가 남는 조치 기록으로 옮깁니다."
---

위험 평가 결과를 설명할 수 있게 됐다면 조치할 사람, 기한, 변경 후 확인 근거를 한 티켓에 남기세요. 운영팀이 설명을 읽고 변경을 요청했더라도, 평가가 지목한 대상에서 변경이 적용됐다는 기록이 없으면 티켓은 열어 둡니다.

GitHub는 4월 9일 조직 관리자와 보안 관리자가 비밀값 또는 Code Security 위험 평가 결과에서 Ask Copilot을 열어 설명과 후속 단계 안내를 받을 수 있다고 발표했습니다. 현재 Code Security 문서도 평가 보고서에 발견 항목, 심각도, Autofix로 수정 가능한 항목 수를 표시한다고 설명합니다. 여기서 다루는 완료 조건은 팀의 업무 규칙입니다. [4월 9일 발표](https://github.blog/changelog/2026-04-09-ask-copilot-in-security-assessments-now-available) · [Code Security 위험 평가](https://docs.github.com/en/code-security/concepts/code-scanning/risk-assessment) · [비밀값 위험 평가](https://docs.github.com/en/code-security/how-tos/secure-at-scale/configure-organization-security/configure-specific-tools/assess-your-secret-risk) · [4월 10일 날짜판의 해당 항목](/ko/digest/2026-04-10/#3-ask-copilot-in-security-assessments-now-available)

## 설명을 읽은 뒤 티켓을 닫는 기준

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="평가 설명에서 조치 기록 작성 → 담당자 · 기한 · 확인 근거 대조 → 완료 또는 미결 상태 기록" style="max-width:100%;height:auto;color:inherit"><title>평가 설명에서 조치 기록 작성 → 담당자 · 기한 · 확인 근거 대조 → 완료 또는 미결 상태 기록</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">평가 설명에서 조치 기록 작성</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">담당자 · 기한 · 확인 근거 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">완료 또는 미결 상태 기록</text></svg><figcaption>기한이 지난 건은 재확인 근거가 없을 때 미결로 남습니다.</figcaption></figure>

가상의 조직에서 R1은 플랫폼 팀에 배정됐고 기한도 지났지만, 교체 작업이 적용됐다는 확인이 없습니다. R2에는 기한만 있고 R4에는 담당자만 있습니다. R3에는 운영 담당자가 같은 대상을 대조해 확인한 변경 기록과 점검 기록의 식별자가 각각 남아 있습니다. 코드의 `verification`에는 담당자가 대상과 변경 후 결과의 일치를 이미 확인한 기록만 넣는다고 가정합니다.

~~~python
from datetime import date

today = date(2026, 4, 15)
tickets = [
    ("R1", "Platform", date(2026, 4, 14), None),
    ("R2", None, date(2026, 4, 16), None),
    ("R3", "Payments", date(2026, 4, 16), "change-27 / check-84"),
    ("R4", "Platform", None, None),
]

for ticket, owner, due, verification in tickets:
    if not owner or due is None:
        status = "needs assignment or due date"
    elif verification:
        status = "verified"
    elif due < today:
        status = "overdue and unverified"
    else:
        status = "awaiting verification"
    print(f"{ticket}: {status}")
~~~

`python3 copilot-risk-assessment-context.py`로 Python 3.13에서 실행한 결과입니다.

~~~text
R1: overdue and unverified
R2: needs assignment or due date
R3: verified
R4: needs assignment or due date
~~~

새 티켓에는 평가 항목과 저장소, 담당자, 기한을 적고 어떤 기록이 완료 증거가 될지 정하세요. R1처럼 확인이 비어 있고 기한이 지났으면 담당자에게 상태와 재확인 일정을 요청합니다. R3을 닫을 때는 변경 기록과 확인 기록을 함께 보관하세요.
