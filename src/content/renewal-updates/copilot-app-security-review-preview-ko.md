---
updatedAt: "2026-12-13T08:29:17Z"
description: "앱에서 인계받은 검토 의견을 변경본, 담당자, 재확인 결과에 따라 처리합니다."
---

Copilot 앱의 검토 의견을 인수할 때는 의견이 가리킨 변경본, 담당 팀, 재확인 결과를 기록하세요. 심각도와 신뢰도는 검토 순서를 정하는 데 참고합니다. 현재 변경본에서 담당자가 수정 결과를 확인하고 근거를 남겼을 때 해당 의견을 완료 처리합니다.

7월 14일 GitHub 발표는 현재 작업 흐름의 변경을 검토하는 앱의 `/security-review`를 공개 미리보기로 소개했습니다. 발표 당시 Copilot Free·Pro·Business·Enterprise 사용자가 대상이었습니다. 현재 앱 문서도 공개 미리보기로 표시하며, 진행 중인 변경이 있는 활성 에이전트 세션을 요구합니다. [6월 10일 CLI 발표를 다룬 개별판](/ko/digest/2026-06-11-copilot-cli-security-review-preview/)에서는 당시 실험 모드를 켜고 커밋 전에 검토한 묶음을 최종 후보와 대조합니다. 앱 편의 예제는 다른 팀이 의견을 넘겨받은 이후의 처리입니다. [7월 14일 앱 발표](https://github.blog/changelog/2026-07-14-security-reviews-now-available-in-the-github-copilot-app) · [현재 앱 세션 문서](https://docs.github.com/en/copilot/how-tos/github-copilot-app/agent-sessions#using-security-review-in-app-sessions) · [7월 15일 날짜판의 해당 항목](/ko/digest/2026-07-15/#2-security-reviews-now-available-in-the-github-copilot-app)

## 수정 제안을 받은 팀의 처리 기록

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="인계받은 의견과 대상 변경본 → 변경본 · 담당자 · 확인 결과 대조 → 담당 배정 · 재확인 · 완료 기록" style="max-width:100%;height:auto;color:inherit"><title>인계받은 의견과 대상 변경본 → 변경본 · 담당자 · 확인 결과 대조 → 담당 배정 · 재확인 · 완료 기록</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">인계받은 의견과 대상 변경본</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">변경본 · 담당자 · 확인 결과 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">담당 배정 · 재확인 · 완료 기록</text></svg><figcaption>통과 기록이 있어도 다른 변경본에서 얻은 결과는 현재 의견의 완료 근거로 쓰지 않습니다.</figcaption></figure>

가상의 결제 설정 변경에서 C1은 결제 팀이 맡았지만 확인 기록이 없습니다. C2의 통과 증거는 이전 변경본에서 나온 기록입니다. C3에는 담당자가 없고, C4는 현재 변경본의 적용 결과를 확인했습니다. C5의 확인 결과는 실패입니다. 예제는 팀이 정리한 의견 기록을 판정하며 검토를 실행하거나 앱이 이 필드들을 제공한다고 가정하지 않습니다.

~~~python
current_snapshot = "change-8"
comments = [
    ("C1", "change-8", "Payments", "pending", None),
    ("C2", "change-7", "Accounts", "passed", "check-14"),
    ("C3", "change-8", None, "pending", None),
    ("C4", "change-8", "Payments", "passed", "check-26"),
    ("C5", "change-8", "Accounts", "failed", "check-29"),
]

for comment, snapshot, owner, check, evidence in comments:
    if snapshot != current_snapshot:
        decision = "recheck on change-8"
    elif not owner:
        decision = "identify owner"
    elif check == "passed" and evidence:
        decision = f"{owner}: verified ({evidence})"
    elif check == "failed" and evidence:
        decision = f"{owner}: keep open ({evidence})"
    else:
        decision = f"{owner}: verify and record evidence"
    print(f"{comment}: {decision}")
~~~

`python3 copilot-app-security-review-preview.py`로 Python 3.13에서 실행한 결과입니다.

~~~text
C1: Payments: verify and record evidence
C2: recheck on change-8
C3: identify owner
C4: Payments: verified (check-26)
C5: Accounts: keep open (check-29)
~~~

인계 티켓에 이전 변경본 근거만 있으면 현재 변경본에서 해당 의견이 여전히 적용되는지 먼저 확인하세요. 담당 팀이 불명확하면 해당 구성요소의 관리 주체를 확인해 배정합니다. 실패 기록은 의견과 함께 남기고 다음 확인 시점을 정합니다.
