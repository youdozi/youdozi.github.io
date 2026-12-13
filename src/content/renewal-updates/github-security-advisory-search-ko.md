---
updatedAt: "2026-12-13T08:29:17Z"
description: "가상 저장소 권고에서 필터가 고른 집합과 정렬이 바꾼 순서를 각각 검산합니다."
---

저장소의 권고 목록을 검산할 때는 필터가 남긴 ID 집합과 정렬 후의 표시 순서를 각각 확인하세요. 가상의 권고 다섯 건에서 RubyGems를 선택하면 네 건이 남고, 심각도를 high로 좁히면 세 건이 남습니다. 같은 세 건을 최근순으로 표시하면 두 번째 행이 바뀝니다.

5월 6일 GitHub 공지는 저장소 Security 탭에서 권고를 검색하며 `sort`, `package`, `ecosystems`, `severity`를 사용할 수 있다고 소개했습니다. 공지 본문의 `ecosystems` 표기와 예시 화면의 `ecosystem:rubygems` 표기는 각각 그 자료의 표기입니다. 현재 GitHub 문서는 저장소 권고에서 초안과 공개 권고를 다루는 절차를 설명합니다. 아래는 오프라인 SQL로 선택과 정렬의 차이를 보여주는 예이며 GitHub의 쿼리 해석이나 기본 정렬을 재현하지 않습니다. [5월 6일 발표](https://github.blog/changelog/2026-05-06-search-and-filter-bar-for-repository-security-advisories) · [저장소 보안 권고 문서](https://docs.github.com/en/code-security/concepts/vulnerability-reporting-and-management/repository-security-advisories) · [5월 7일 날짜판의 해당 항목](/ko/digest/2026-05-07/#3-search-and-filter-bar-for-repository-security-advisories)

## 필터와 정렬 결과를 따로 확인하기

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="가상 권고 다섯 건 → 생태계 · 심각도로 행 선택 → ID 또는 날짜 순서로 표시" style="max-width:100%;height:auto;color:inherit"><title>가상 권고 다섯 건 → 생태계 · 심각도로 행 선택 → ID 또는 날짜 순서로 표시</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">가상 권고 다섯 건</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">생태계 · 심각도로 행 선택</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">ID 또는 날짜 순서로 표시</text></svg><figcaption>심각도를 추가하면 집합이 줄어듭니다. 정렬 조건만 바꾸면 행의 순서가 달라집니다.</figcaption></figure>

가상 목록의 A2는 high지만 npm에 속합니다. A3는 RubyGems에 속하지만 moderate입니다. 예제에서 최근순은 날짜 번호가 큰 행이 먼저이며, A1과 A5처럼 날짜가 같으면 ID로 순서를 정합니다.

~~~python
import sqlite3

with sqlite3.connect(":memory:") as db:
    db.execute("CREATE TABLE advisory (id TEXT, ecosystem TEXT, severity TEXT, day INTEGER)")
    db.executemany("INSERT INTO advisory VALUES (?, ?, ?, ?)", [
        ("A1", "rubygems", "high", 2),
        ("A2", "npm", "high", 4),
        ("A3", "rubygems", "moderate", 3),
        ("A4", "rubygems", "high", 1),
        ("A5", "rubygems", "high", 2),
    ])
    filtered = "SELECT id FROM advisory WHERE ecosystem = ? AND severity = ?"
    checks = [
        ("ecosystem only", "SELECT id FROM advisory WHERE ecosystem = ? ORDER BY id",
         ("rubygems",)),
        ("high by ID", filtered + " ORDER BY id", ("rubygems", "high")),
        ("high newest first", filtered + " ORDER BY day DESC, id", ("rubygems", "high")),
        ("critical", filtered + " ORDER BY id", ("rubygems", "critical")),
    ]
    for label, query, values in checks:
        print(f"{label}: {[row[0] for row in db.execute(query, values)]}")
~~~

`python3 github-security-advisory-search.py`로 Python 3.13에서 실행한 결과입니다. SQLite는 메모리에만 데이터를 저장합니다.

~~~text
ecosystem only: ['A1', 'A3', 'A4', 'A5']
high by ID: ['A1', 'A4', 'A5']
high newest first: ['A1', 'A5', 'A4']
critical: []
~~~

실제 목록이라면 같은 저장소에서 원래 필터와 정렬을 기록하고 필터 하나만 바꿔 ID를 대조하세요. 빈 결과가 나오면 선택한 패키지나 생태계, 심각도와 조회 권한부터 확인합니다. 이 예제에서 critical 결과가 비어 있다는 사실은 다섯 행에 대한 판정입니다.
