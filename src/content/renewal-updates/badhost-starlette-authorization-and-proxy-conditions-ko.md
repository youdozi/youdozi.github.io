---
updatedAt: "2026-12-13T09:47:43Z"
description: "Starlette 권고를 배포 자산에 적용할 때는 잠금 파일과 실행 중 이미지에서 확인한 버전을 구분하세요."
---

Starlette 권고를 배포 자산에 적용할 때는 잠금 파일과 실행 중 이미지에서 확인한 버전을 구분하세요. 2026년 5월 21일 유지보수자 권고는 영향 버전을 1.0.0 이하, 수정 버전을 1.0.1로 적었습니다. 연구진이 확인한 범위는 0.8.3 이상 1.0.1 미만입니다. 배포 버전이 미상이거나 두 자료의 표기가 다른 경계에서는 영향 제외를 확정하지 말고 유지보수자 자료와 실행 아티팩트를 대조하세요. [5월 21일 Starlette 권고](https://github.com/Kludex/starlette/security/advisories/GHSA-86qp-5c8j-p5mr) · [1.0.1 릴리스](https://github.com/Kludex/starlette/releases/tag/1.0.1) · [연구진 확인 범위](https://www.x41-dsec.de/lab/advisories/x41-2026-002-starlette/)

[날짜판 해당 항목](/ko/digest/2026-06-02/#3-badhost-vulnerability-exposes-ai-agents-evaluators-and-llm-gateways)

## 가상 배포 목록의 조치 배정

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="실행 중 버전의 가상 인벤토리 → 확인 기록과 권고 대조 → 업그레이드 또는 증거 요청" style="max-width:100%;height:auto;color:inherit"><title>실행 중 버전의 가상 인벤토리 → 확인 기록과 권고 대조 → 업그레이드 또는 증거 요청</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">실행 중 버전의 가상 인벤토리</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">확인 기록과 권고 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">업그레이드 또는 증거 요청</text></svg><figcaption>프록시 유무에 관계없이 실행 중 버전의 증거가 있으면 그 값을 우선 사용합니다.</figcaption></figure>

~~~python
inventory = [
    ("orders", "1.0.1", "1.0.0", False),
    ("reports", "1.0.1", None, True),
    ("portal", "1.0.1", "1.0.1", True),
    ("legacy", "0.8.2", "0.8.2", True),
]

for app, locked, running, proxied in inventory:
    if running is None:
        action = "request runtime evidence"
    elif running == "1.0.0":
        action = "upgrade deployed image"
    elif running == "1.0.1":
        action = "record patched build for this advisory"
    else:
        action = "compare runtime version with maintainer guidance"
    print(f"{app}: lock={locked}, live={running}, proxy={proxied}: {action}")
~~~

표본을 `badhost-starlette-authorization-and-proxy-conditions.py`로 저장하고 `python3 badhost-starlette-authorization-and-proxy-conditions.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
orders: lock=1.0.1, live=1.0.0, proxy=False: upgrade deployed image
reports: lock=1.0.1, live=None, proxy=True: request runtime evidence
portal: lock=1.0.1, live=1.0.1, proxy=True: record patched build for this advisory
legacy: lock=0.8.2, live=0.8.2, proxy=True: compare runtime version with maintainer guidance
~~~

첫 행은 잠금 파일에 수정 버전이 있어도 이전 이미지가 실행 중입니다. 두 번째 행은 프록시를 쓰지만 실행 중 버전이 빠졌으므로 보류합니다. 플랫폼 담당자는 이미지 목록과 시작 기록을 맞춰 보고, 애플리케이션 담당자는 URL 경로 기반 인가 여부를 검토하세요. 프록시가 있더라도 유지보수자 권고의 헤더 거부·정규화와 신뢰 범위 조건은 구성 기록으로 따로 확인합니다. 가상 인벤토리만 처리했으며 요청을 구성하거나 서비스를 시험하지 않았습니다.
