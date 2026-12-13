---
updatedAt: "2026-12-13T08:29:17Z"
description: "TeamCity 자산의 배포 형태, 관리 주체, 서버 버전과 패치 기록으로 유지보수 담당을 정합니다."
---

TeamCity 권고를 받으면 자산마다 TeamCity Cloud인지 On-Premises인지 확인한 뒤, 실제 서버 빌드와 패치 기록을 관리 주체에게 요청하세요. 가상의 운영 대행 서버는 외부 팀이 관리하지만 여전히 On-Premises입니다. 버전을 모르면 적용 여부를 열어 둔 채 운영 대행사에 확인을 배정합니다.

JetBrains는 5월 권고에서 CVE-2026-44413이 On-Premises 2025.11.4까지 영향을 주며 5월 11일 출시된 2026.1에서 수정됐다고 밝혔습니다. 당시 업그레이드가 어려운 2017.1 이상에는 보안 패치 플러그인을 안내했고 TeamCity Cloud는 영향 범위에서 제외했습니다. 12월 13일에 대조한 JetBrains 릴리스 목록에는 2026.3이 현행 버전으로 표시됐습니다. 실제 유지보수 목표는 공급사의 최신 보안·업그레이드 지침과 배포 환경을 대조해 정합니다. [JetBrains 당시 권고](https://blog.jetbrains.com/teamcity/2026/05/cve-2026-44413/) · [2026.1 릴리스 노트](https://www.jetbrains.com/help/teamcity/teamcity-2026-1-release-notes.html) · [릴리스 목록](https://www.jetbrains.com/help/teamcity/previous-releases-downloads.html) · [서버 및 에이전트 업그레이드](https://www.jetbrains.com/help/teamcity/upgrading-teamcity-server-and-agents.html) · [5월 12일 날짜판의 해당 항목](/ko/digest/2026-05-12/#5-high-severity-security-issue-affecting-teamcity-on-premises-cve-2026-44413--update-to-20261-now)

## 가상 자산의 유지보수 분기

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="가상 TeamCity 자산표 → 배포 형태 · 관리 주체 · 버전 확인 → 권고 적용 또는 추가 확인 배정" style="max-width:100%;height:auto;color:inherit"><title>가상 TeamCity 자산표 → 배포 형태 · 관리 주체 · 버전 확인 → 권고 적용 또는 추가 확인 배정</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">가상 TeamCity 자산표</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">배포 형태 · 관리 주체 · 버전 확인</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">권고 적용 또는 추가 확인 배정</text></svg><figcaption>TeamCity Cloud로 확인한 자산만 이 표에서 권고 적용 범위 밖으로 판정합니다.</figcaption></figure>

| 자산 | 배포 형태 | 관리 주체 | 기록된 버전 |
| --- | --- | --- | --- |
| build-a | On-Premises | Platform | 2025.11.4 |
| build-b | TeamCity Cloud | JetBrains | 해당 없음 |
| build-c | On-Premises | Hosting Partner | 미상 |
| build-d | 미확인 | Platform | 미상 |

이 표의 2025.11.4 행은 당시 영향 범위에 해당합니다. 예제는 해당 행과 미확인 값의 처리만 검산합니다. 다른 버전에는 공급사 자료 대조를 요구하며, 모든 버전이나 설치된 플러그인의 상태를 판정하는 도구로 쓰지 않습니다.

~~~python
from csv import DictReader
from io import StringIO

inventory = StringIO('''asset,deployment,owner,version
build-a,on-premises,Platform,2025.11.4
build-b,cloud,JetBrains,
build-c,on-premises,Hosting Partner,
build-d,unknown,Platform,
''')

for asset in DictReader(inventory):
    name, deployment = asset["asset"], asset["deployment"]
    if deployment == "cloud":
        action = "outside this advisory"
    elif deployment != "on-premises":
        action = "confirm deployment"
    elif not asset["version"]:
        action = f'ask {asset["owner"]} for build and patch record'
    elif asset["version"] == "2025.11.4":
        action = f'{asset["owner"]} must verify mitigation'
    else:
        action = "compare build and patch with vendor guidance"
    print(f"{name}: {action}")
~~~

`python3 teamcity-on-premises-security-advisory.py`로 Python 3.13에서 실행한 결과입니다.

~~~text
build-a: Platform must verify mitigation
build-b: outside this advisory
build-c: ask Hosting Partner for build and patch record
build-d: confirm deployment
~~~

Platform 팀은 build-a의 적용 여부를 변경 기록에서 확인합니다. build-c는 대행사로부터 서버 빌드와 패치 기록을 받고, build-d는 계약이나 자산 등록부터 대조해 배포 형태를 확인합니다. 이 과정에서 버전 미상과 권고 대상 제외를 서로 다른 상태로 남기세요.
