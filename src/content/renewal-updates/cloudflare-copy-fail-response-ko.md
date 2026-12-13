---
updatedAt: "2026-12-13T09:37:53Z"
description: "재부팅을 마친 호스트에서 배포판이 수정했다고 밝힌 커널이 실제로 실행 중일 때 패치 완료로 기록합니다."
---

재부팅을 마친 호스트에서 배포판이 수정했다고 밝힌 커널이 실제로 실행 중일 때 패치 완료로 기록합니다. 수정 패키지를 설치하고도 이전 커널로 실행 중인 호스트는 재부팅 확인 대상으로 남습니다.

Cloudflare는 5월 7일 자사 대응 기록에서 임시 완화책을 적용하고 수정 커널을 스테이징에서 검증한 뒤 5월 4일부터 재부팅 자동화가 정상 속도로 돌아갔다고 설명했습니다. 영향이 없었다는 결론도 Cloudflare 환경에 한정됩니다. Ubuntu의 4월 30일 kmod 권고는 수정 커널이 나오기 전 임시 조치였고, 후속 안내는 수정 커널 설치 후 재부팅을 요구합니다. 배포판별 수정 빌드는 해당 배포판의 권고에서 확인합니다. [Cloudflare 대응 기록](https://blog.cloudflare.com/copy-fail-linux-vulnerability-mitigation/) · [Ubuntu 임시 조치](https://ubuntu.com/security/notices/USN-8226-1) · [Ubuntu 커널 업데이트 안내](https://ubuntu.com/blog/copy-fail-vulnerability-fixes-available)

운영 기록에는 호스트별 배포판과 커널 계열, 해당 권고가 지정한 패키지 빌드, 재부팅 이후 실행 커널, 정상 서비스 점검 결과를 남깁니다. 가상 기록에서 A는 임시 완화만 확인했고 B에는 수정 패키지가 설치됐지만 이전 커널이 실행 중입니다. C만 수정 커널과 서비스 점검을 모두 확인했습니다. 아래 판정은 증거의 상태를 분류합니다. 패치 공지와 운영 기록을 대조했으며 시스템에서 취약점이나 완화책을 시험하는 절차는 포함하지 않습니다.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="호스트 증거 → 실행 커널 확인 → 패치 상태 기록">
<title>호스트 증거 → 실행 커널 확인 → 패치 상태 기록</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">호스트 증거</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">실행 커널 확인</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">패치 상태 기록</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
records = [
    ("A", False, False, True, False),
    ("B", True, False, True, False),
    ("C", True, True, False, True),
]

for host, installed, running, mitigated, healthy in records:
    if running:
        status = "verified" if healthy else "check service"
    elif installed:
        status = "check reboot"
    else:
        status = "temporary mitigation" if mitigated else "patch pending"
    print(host, status)
~~~

~~~text
A temporary mitigation
B check reboot
C verified
~~~

[2026-05-08 한국어 날짜판의 해당 항목](/ko/digest/2026-05-08/#3-how-cloudflare-responded-to-the-copy-fail-linux-vulnerability)
