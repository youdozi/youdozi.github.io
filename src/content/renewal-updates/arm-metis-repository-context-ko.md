---
updatedAt: "2026-12-13T09:37:53Z"
description: "같은 도구를 검토한 두 팀의 결론이 다르면 먼저 어떤 버전의 문서를 읽었고 어떤 설정을 승인했는지 대조합니다."
---

같은 도구를 검토한 두 팀의 결론이 다르면 먼저 어떤 버전의 문서를 읽었고 어떤 설정을 승인했는지 대조합니다. Arm Metis의 5월 28일 발표는 프로젝트별 맥락을 활용한다는 설계 설명입니다. 11월 30일의 `metis-v2.1.0` 릴리스와 해당 커밋의 README는 후속 자료입니다. 11월에 읽은 기본 브랜치 내용을 5월 출시 당시의 기능으로 소급할 수 없습니다. 이 자료로는 탐지 성능을 비교할 수 없습니다. [Arm 발표](https://newsroom.arm.com/blog/arm-metis-agentic-ai-security) · [2.1.0 릴리스](https://github.com/arm/metis/releases/tag/metis-v2.1.0) · [커밋에 고정한 README](https://github.com/arm/metis/blob/217297b5a6dcd9a7445ecda93b0a1cf038dcadb3/README.md)

도입 기록에는 문서를 읽은 날짜와 커밋 SHA, 검토에 사용할 코드의 범위, 모델로 보낼 수 있는 데이터의 범위와 승인자를 남깁니다. 예를 들어 A는 바뀔 수 있는 기본 브랜치 링크만 저장했습니다. B는 문서 버전을 고정했지만 저장소 내용의 외부 전송 승인 기록이 없습니다. C는 두 기록을 모두 확보했습니다. C에 부여하는 판정은 문서 검토를 계속할 수 있다는 뜻입니다. 예제는 가상 기록만 검사하며 소스 코드를 스캔하거나 모델을 호출하지 않습니다.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="검토 기록 → 문서 버전과 승인 확인 → 검토 상태">
<title>검토 기록 → 문서 버전과 승인 확인 → 검토 상태</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">검토 기록</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">문서 버전과 승인 확인</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">검토 상태</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
records = [
    ("A", False, True),
    ("B", True, False),
    ("C", True, True),
]

for team, pinned_readme, approved_data_scope in records:
    if not pinned_readme:
        status = "pin source"
    elif not approved_data_scope:
        status = "confirm data scope"
    else:
        status = "continue document review"
    print(team, status)
~~~

~~~text
A pin source
B confirm data scope
C continue document review
~~~

[2026-05-31 한국어 날짜판의 해당 항목](/ko/digest/2026-05-31/#1-arm-open-sources-metis-an-ai-security-framework-outperforming-traditional-sast-tools)
