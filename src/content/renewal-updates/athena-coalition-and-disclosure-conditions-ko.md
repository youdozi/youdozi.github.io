---
updatedAt: "2026-12-13T09:37:53Z"
description: "공개 전 수정본을 받을 수 있는지는 연합 회원 명단보다 계약과 배포 경로에서 확인합니다."
---

공개 전 수정본을 받을 수 있는지는 연합 회원 명단보다 계약과 배포 경로에서 확인합니다. Docker는 6월 15일 참여를 발표했습니다. Chainguard의 Athena 설명은 제출 회원에게 공유하는 익명 집계 정보, 비공개 OSV 피드, 공개 전 30일간 회원에게 제공하는 강화 빌드를 소개합니다. 공개 단계에는 OSV 레코드 게시와 업스트림 공개가 포함됩니다. 공개 자료만으로 특정 고객의 접근 권한이나 개별 사안의 제공 일정을 확인할 수 없습니다. [Docker 참여 발표](https://www.docker.com/blog/docker-joins-the-athena-coalition-a-cross-industry-collaboration-for-supply-chain-security/) · [Chainguard의 절차와 참여자 역할](https://www.chainguard.dev/athena)

9월 28일 Chainguard가 소개한 첫 공개 묶음은 이미 업스트림 수정 버전이 있었던 사례들입니다. 고객 팀이라면 공개 전에는 승인된 수신 채널과 실제로 받은 수정 빌드의 식별자를 기록하고, 공개 후에는 권고가 지정한 수정 버전과 배포된 아티팩트를 대조합니다. 예를 들어 회원 명단에서 거래처를 찾았지만 받은 빌드가 없다면 A와 같이 수신 기록이 비어 있습니다. B에는 승인된 경로에서 받은 빌드가 있고, C에는 공개 권고와 대조할 빌드가 있습니다. 두 경우 모두 배포 확인이 남습니다. [9월 28일 첫 공개 기록](https://www.chainguard.dev/unchained/athenas-disclosures-begin)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="수신 기록 → 공개 여부와 빌드 확인 → 확인할 다음 기록">
<title>수신 기록 → 공개 여부와 빌드 확인 → 확인할 다음 기록</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">수신 기록</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">공개 여부와 빌드 확인</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">확인할 다음 기록</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
records = [
    ("A", False, False, False),
    ("B", False, True, True),
    ("C", True, False, True),
]

for team, public, approved_channel, build_recorded in records:
    if public:
        action = "compare public advisory with deployment"
    elif approved_channel and build_recorded:
        action = "verify private build deployment"
    else:
        action = "confirm private delivery"
    print(team, action)
~~~

~~~text
A confirm private delivery
B verify private build deployment
C compare public advisory with deployment
~~~

[2026-06-19 한국어 날짜판의 해당 항목](/ko/digest/2026-06-19/#3-athena-coalition-brings-coordinated-defence-to-open-source-security)
