---
updatedAt: "2026-12-13T09:37:53Z"
description: "같은 CI에서 설치가 통과해도 게시 작업은 별도 검토가 필요합니다."
---

같은 CI에서 설치가 통과해도 게시 작업은 별도 검토가 필요합니다. 먼저 npm CLI 버전과 의존성 출처·설치 스크립트 승인 기록을 대조하고, 게시 단계에서는 레지스트리 자격 증명과 승인 주체를 확인합니다.

7월 8일 발표와 npm 12.0.0 릴리스는 의존성 설치 스크립트가 기본 차단되고 Git·원격 URL 의존성에 대한 `allow-git`과 `allow-remote`가 기본 `none`이라고 설명합니다. npm 12 문서상 구성된 레지스트리와 호스트 이름이 같은 타르볼은 원격 URL 제한의 예외입니다. 스크립트 허용 목록은 필요한 의존성을 검토한 뒤 정하며 네이티브 산출물을 실제로 로드할 수 있는지도 확인합니다. 설치가 성공해도 스크립트가 차단돼 산출물이 비어 있을 수 있습니다. [7월 8일 발표](https://github.blog/changelog/2026-07-08-npm-install-time-security-and-gat-bypass2fa-deprecation) · [npm 12.0.0 릴리스](https://github.com/npm/cli/releases/tag/v12.0.0) · [npm 12 설치 문서](https://docs.npmjs.com/cli/v12/commands/npm-install/)

7월 31일 후속 공지는 npm의 2FA 우회 GAT가 민감한 관리 작업을 할 수 없다고 밝혔습니다. 이 변경의 범위에서 GitHub PAT·GitHub App 토큰·`GITHUB_TOKEN`은 제외됩니다. 9월 18일 추가된 단계 제출 전용 토큰은 도입을 선택할 수 있으며, 유지보수자의 2FA 승인을 거칩니다. 기존 2FA 우회 토큰의 직접 게시 권한 제거는 두 후속 공지에서 2027년 1월 목표로 제시됐습니다. 신뢰 기반 게시를 선택하면 사용하는 CI와 러너의 지원 조건을 확인합니다. [7월 31일 관리 작업 제한](https://github.blog/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/) · [9월 18일 단계 제출 토큰](https://github.blog/changelog/2026-09-18-stage-only-npm-tokens-for-safer-automation/) · [npm 신뢰 기반 게시](https://docs.npmjs.com/trusted-publishers/)

가상 기록 A는 필요한 설치 스크립트가 승인되지 않았습니다. B는 설치 검토를 통과했지만 기존 직접 게시 토큰에서 전환 계획이 없습니다. C는 설치 검토와 사람의 게시 승인 경로를 모두 기록했습니다. 아래 코드는 작업표만 읽으며 npm을 실행하거나 토큰을 다루지 않습니다. [기존 8월 8일 npm 게시 흐름 해설](/ko/digest/2026-08-08/)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="CI 작업표 → 설치 승인 확인 → 게시 승인 확인 → 보류 또는 진행">
<title>CI 작업표 → 설치 승인 확인 → 게시 승인 확인 → 보류 또는 진행</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">CI 작업표</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">설치 승인 확인</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">게시 승인 확인</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">보류 또는 진행</text>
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

for project, install_reviewed, publish_approval_recorded in records:
    if not install_reviewed:
        action = "hold: review installation"
    elif not publish_approval_recorded:
        action = "hold: confirm publishing path"
    else:
        action = "ready for change review"
    print(project, action)
~~~

~~~text
A hold: review installation
B hold: confirm publishing path
C ready for change review
~~~

[2026-07-09 한국어 날짜판의 해당 항목](/ko/digest/2026-07-09/#3-npm-install-time-security-and-gat-bypass2fa-deprecation)
