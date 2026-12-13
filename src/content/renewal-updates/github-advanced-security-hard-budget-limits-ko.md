---
updatedAt: "2026-12-13T09:42:46Z"
description: "GitHub Advanced Security 예산 한도에 도달하면 어떤 저장소가 계속 보호되고 어떤 요청이 보류되는지 나눠 기록하세요."
---

GitHub Advanced Security 예산 한도에 도달하면 어떤 저장소가 계속 보호되고 어떤 요청이 보류되는지 나눠 기록하세요. 2026년 5월 28일 공지는 신규 라이선스·활성화의 차단과 기존 사용량을 고려한 새 예산의 하한을 소개했습니다. 12월 13일에 대조한 청구 문서는 SKU 단위의 사용 제한 옵션이 기존 활성화를 끄지 않으며, 해당 저장소의 새 활성 커미터와 남은 수량을 초과하는 활성화 요청에서 초과 요금이 발생할 수 있다고 설명합니다. [5월 28일 공지](https://github.blog/changelog/2026-05-28-hard-budget-limits-now-available-for-github-advanced-security) · [Advanced Security 청구 문서](https://docs.github.com/en/billing/concepts/product-billing/github-advanced-security)

[날짜판 해당 항목](/ko/digest/2026-05-29/#1-hard-budget-limits-now-available-for-github-advanced-security)

## 한도 10의 가상 예산 기록 두 건

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="한도에 도달한 가상 기록 → 기존 활성과 신규 요청 구분 → 계속 적용 또는 활성화 보류" style="max-width:100%;height:auto;color:inherit"><title>한도에 도달한 가상 기록 → 기존 활성과 신규 요청 구분 → 계속 적용 또는 활성화 보류</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">한도에 도달한 가상 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">기존 활성과 신규 요청 구분</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">계속 적용 또는 활성화 보류</text></svg><figcaption>두 기록은 서로 독립이며, 같은 SKU의 사용 제한 옵션이 켜져 있습니다.</figcaption></figure>

~~~python
limit = 10
records = [("existing", 10, True, 1), ("new", 10, False, 1)]

for repo, used, enabled, additional in records:
    if enabled:
        print(f"{repo}: coverage continues, billable={used + additional}")
    elif used >= limit:
        print(f"{repo}: enablement held, billable={used}")
~~~

표본을 `github-advanced-security-hard-budget-limits.py`로 저장하고 `python3 github-advanced-security-hard-budget-limits.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
existing: coverage continues, billable=11
new: enablement held, billable=10
~~~

첫 기록에서는 10명이 쓰는 상태에서 이미 적용된 저장소에 새 활성 커미터 1명이 생겨 11명이 청구 대상입니다. 둘째 기록에서 신규 저장소는 이미 10명을 사용 중이므로 활성화를 보류합니다. 보안팀은 보류된 저장소와 대체 통제를 기록하고, 청구 담당자는 같은 SKU의 실제 사용량과 추가 비용을 확인합니다. 한도 미만에서 시작한 요청과 청구 데이터 반영 지연은 이 두 기록에서 계산하지 않습니다.
