---
updatedAt: "2026-12-13T07:53:09Z"
description: "가상의 보안 제보로 접수 건, 확정 사안, 공개 CVE 식별자를 서로 다른 단위로 집계합니다."
---

보안 제보 대시보드에는 접수 건수, 고유 확정 사안 수, 공개 CVE 수를 따로 표시하세요. 가상의 접수 6건에서 확정 사안은 2건, 공개 ID는 1개입니다. 중복 판정이 끝난 제보는 기존 사안에 연결하고, 근거를 더 확인해야 하는 건은 미확정으로 남겨 둡니다.

[6월 2일 날짜판](/ko/digest/2026-06-02/#5-spring-and-security-in-the-times-of-ai)의 원출처는 6월 1일 Spring 공지입니다. Spring이 제시한 37%는 내부 스캔 결과 중 중복 또는 무효로 분류한 비율입니다. 전체 접수에 적용할 비율은 공지에서 확인할 수 없습니다. 당시 Spring은 6월 패치 적용을 권고했고, 6월 9일 Spring Security 릴리스 공지는 개별 권고와 수정 릴리스를 연결했습니다. [6월 1일 Spring 공지](https://spring.io/blog/2026/06/01/spring_and_security_in_the_times_of_ai) · [6월 9일 Spring Security 릴리스](https://spring.io/blog/2026/06/09/spring-security-releases-2026-06/)

## 접수 기록에서 무엇을 셀까

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="접수 기록 6건 → 확정 중복 · 무효 · 미확정 분류 → 확정 사안과 공개 ID 각각 집계." style="max-width:100%;height:auto;color:inherit"><title>접수 기록 6건 → 확정 중복 · 무효 · 미확정 분류 → 확정 사안과 공개 ID 각각 집계.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">접수 기록 6건</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">확정 중복 · 무효 · 미확정 분류</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">확정 사안과 공개 ID 각각 집계</text></svg></figure>

가상 기록에서 R2는 검토자가 R1과 같은 `case-A`로 확정한 중복입니다. R4는 `case-A`와 유사하지만 같은 사안인지 판단할 정보가 부족하고, R5는 영향 범위를 확인 중입니다. 두 접수 모두 `pending`입니다. R6은 검토를 마친 무효 제보입니다. 확정 사안 두 개 중 `case-A`에만 예시용 공개 ID를 붙였습니다.

```python
reports = {
    "R1": ("confirmed", "case-A"),
    "R2": ("duplicate", "case-A"),
    "R3": ("confirmed", "case-B"),
    "R4": ("pending", None),
    "R5": ("pending", None),
    "R6": ("invalid", None),
}
published_ids = {"case-A": "CVE-example-1"}

confirmed = {case for status, case in reports.values()
             if status == "confirmed"}
duplicates = sum(status == "duplicate" for status, _ in reports.values())
pending = sum(status == "pending" for status, _ in reports.values())
invalid = sum(status == "invalid" for status, _ in reports.values())
published = {published_ids[case] for case in confirmed if case in published_ids}

print(f"reports={len(reports)} duplicates={duplicates} invalid={invalid}")
print(f"pending_reports={pending} confirmed_cases={len(confirmed)}")
print(f"published_ids={len(published)}")
```

Python 3.13에서 입력을 검산했습니다. 접수 6건은 확정 원접수 2건, 확정 중복 1건, 미확정 2건, 무효 1건입니다. 고유 사안 2건과 공개 ID 1개는 각각 별도 집계입니다.

```text
reports=6 duplicates=1 invalid=1
pending_reports=2 confirmed_cases=2
published_ids=1
```

제보의 유사성만으로 중복 처리하면 미확정 건수가 일찍 줄고 검토가 누락될 수 있습니다. 검토자가 구성요소와 영향 범위, 근거를 대조해 연결을 확정하면 그때 집계를 갱신하세요. 배포 패치의 우선순위는 접수 규모와 별개로, 공식 권고와 배포 버전 및 사용 조건을 대조해 정합니다.
