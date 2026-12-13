---
updatedAt: "2026-12-13T09:42:46Z"
description: "eMudhra 사고 조치에는 실제 인증서를 검증하는 각 프로세스의 신뢰 정책이 필요합니다."
---

eMudhra 사고 조치에는 실제 인증서를 검증하는 각 프로세스의 신뢰 정책이 필요합니다. Cloudflare는 2026년 10월 19일 약 17시 UTC에 중간 인증서 8개의 키 손상을 인지했다고 10월 20일 공지에 기록했습니다. Tunnel의 당시 안내 버전은 cloudflared 2026.10.2이며 컨테이너 사용자는 수정 이미지를 재배포해야 합니다. 애플리케이션은 HTTP 라이브러리·런타임·OS·자체 CA 번들 중 어느 정책을 쓰는지 먼저 확인하세요. [10월 20일 사고 안내](https://blog.cloudflare.com/emudhra-certificate-compromise/) · [cloudflared 2026.10.2 릴리스](https://github.com/cloudflare/cloudflared/releases/tag/2026.10.2) 같은 사고를 다룬 Go 릴리스 이력에는 10월 19일 수정 버전인 Go 1.27.3과 1.26.10도 기록돼 있습니다. Go 런타임을 바꿨다면 실제 바이너리가 수정 버전으로 다시 빌드·배포됐는지 확인하세요. [Go 릴리스 이력](https://go.dev/doc/devel/release#go1.27.minor)

[날짜판 해당 항목](/ko/digest/2026-10-21/#1-8-emudhra-certificates-are-compromised-heres-what-you-need-to-know)

## 클라이언트별 가상 증빙 요청

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="가상 클라이언트 인벤토리 → 실제 검증 주체와 갱신 근거 확인 → 운영 담당자에게 남은 조치 배정" style="max-width:100%;height:auto;color:inherit"><title>가상 클라이언트 인벤토리 → 실제 검증 주체와 갱신 근거 확인 → 운영 담당자에게 남은 조치 배정</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">가상 클라이언트 인벤토리</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">실제 검증 주체와 갱신 근거 확인</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">운영 담당자에게 남은 조치 배정</text></svg><figcaption>같은 팀의 시스템이라도 각 프로세스가 로드하는 정책으로 판정합니다.</figcaption></figure>

~~~python
clients = [
    ("browser", "managed policy", "desktop", True),
    ("worker", "bundled CA", "application", False),
    ("tunnel", "running image", "platform", False),
]

for name, verifier, owner, confirmed in clients:
    action = "record scope" if confirmed else f"ask {owner} for deployment evidence"
    print(f"{name}: {verifier}, {action}")
~~~

표본을 `emudhra-certificate-trust-review.py`로 저장하고 `python3 emudhra-certificate-trust-review.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
browser: managed policy, record scope
worker: bundled CA, ask application for deployment evidence
tunnel: running image, ask platform for deployment evidence
~~~

가상 브라우저의 관리 정책이 확인돼도 배치 워커가 자체 번들을 쓰면 브라우저 결과를 적용할 수 없습니다. 워커 담당자는 실행 이미지의 번들과 배포 이력을, 플랫폼 담당자는 Tunnel에서 실행 중인 이미지 다이제스트와 버전을 확인합니다. 인증서 오류가 나면 검증은 켜 둔 채 서버 체인과 클라이언트가 로드한 정책을 대조합니다. 예제는 기록을 배정하며 인증서 검증이나 네트워크 연결은 수행하지 않습니다.
