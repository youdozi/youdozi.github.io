---
updatedAt: "2026-12-13T09:36:40Z"
description: "외부 코딩 에이전트가 수정했다는 의존성이 저장소 CI에서 검사됐는지 확인하려면 PR의 현재 커밋과 필수 검사 기록을 맞춰야 합니다."
---

외부 코딩 에이전트가 수정했다는 의존성이 저장소 CI에서 검사됐는지 확인하려면 PR의 현재 커밋과 필수 검사 기록을 맞춰야 합니다. 에이전트 세션 기록은 에이전트가 무엇을 확인했는지 설명하는 데 씁니다.

6월 9일 GitHub는 저장소에서 작업하는 지원 대상 외부 에이전트에 보안 검증을 정식 제공한다고 발표했습니다. CodeQL, 신규 의존성의 GitHub Advisory Database 대조, 비밀정보 검사는 저장소의 Copilot 검증 도구 설정을 따르며 발표에 따르면 기본 활성화이고 이 검증에 GitHub Advanced Security 라이선스를 요구하지 않습니다. 발견 항목은 PR을 마무리하기 전에 에이전트가 해결을 시도합니다. GitHub의 현재 Copilot 클라우드 에이전트 문서도 사람이 작업을 검토하는 절차를 설명합니다. 아래 필수 검사 이름과 승인 기준은 가상의 저장소 규칙입니다. [6월 9일 GitHub 발표](https://github.blog/changelog/2026-06-09-security-validation-for-third-party-coding-agents) · [Copilot 클라우드 에이전트 문서](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/risks-and-mitigations) · [CLI 검토 편](/ko/digest/2026-06-11-copilot-cli-security-review-preview/) · [앱 검토 편](/ko/digest/2026-07-15-copilot-app-security-review-preview/) · [6월 10일 날짜판의 해당 항목](/ko/digest/2026-06-10/#3-security-validation-for-third-party-coding-agents)

## PR의 필수 검사 결과 대조

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="현재 커밋과 CI 기록 → 필수 검사·커밋·결과 대조 → 검사 요청·실패 확인·리뷰" style="max-width:100%;height:auto;color:inherit"><title>현재 커밋과 CI 기록 → 필수 검사·커밋·결과 대조 → 검사 요청·실패 확인·리뷰</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">현재 커밋과 CI 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">필수 검사·커밋·결과 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">검사 요청·실패 확인·리뷰</text></svg><figcaption>의존성 검사가 현재 커밋에서 성공하면 사람의 리뷰로 넘깁니다.</figcaption></figure>

에이전트 보고서에는 모두 “수정 시도”가 남아 있다고 가정합니다. 첫 PR은 의존성 검사 기록이 없고, 두 번째는 이전 커밋의 성공 기록만 있습니다. 마지막 PR은 현재 커밋의 검사에 성공했으므로 이 규칙에서는 사람의 리뷰로 넘어갑니다.

~~~python
pull_requests = [
    ("A", "r2", None),
    ("B", "r2", ("r1", "success")),
    ("C", "r2", ("r2", "failure")),
    ("D", "r2", ("r2", "success")),
]
for label, head, dependency_check in pull_requests:
    if dependency_check is None or dependency_check[0] != head:
        result = "need current check"
    elif dependency_check[1] != "success":
        result = "investigate failure"
    else:
        result = "ready for human review"
    print(label, result)
~~~

`python3 third-party-coding-agent-security-validation.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
A need current check
B need current check
C investigate failure
D ready for human review
~~~

누락과 실패를 구분하면 누락에는 현재 커밋에서 검사 기록을 요청하고, 실패에는 원인과 후속 변경을 확인할 수 있습니다. CLI 검토 편은 커밋 전후 변경 묶음을, 앱 검토 편은 다른 팀으로의 결과 인계를 다룹니다. 이 표본은 PR 기록만 분류하며 소스 코드나 의존성을 검사하지 않습니다.
