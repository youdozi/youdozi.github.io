---
updatedAt: "2026-12-13T09:42:46Z"
description: "NetScaler 장비의 업데이트 기록과 각 리스너의 노출 통제 증거를 별도 승인 항목으로 두세요."
---

NetScaler 장비의 업데이트 기록과 각 리스너의 노출 통제 증거를 별도 승인 항목으로 두세요. 2026년 9월 27일 Citrix 권고는 CVE-2026-88771에 기본 구성도 포함하고, CVE-2026-88772에는 DTLS 활성 조건을 명시했습니다. 공급사는 10월 3일과 8일에도 별도 공지를 냈습니다. 10월 19일 Cloudflare 글은 웹 로그인 앞단과 원본 접근 통제를 설명하며 DTLS 리스너를 별도로 검토하라고 안내합니다. [10월 19일 Cloudflare 안내](https://blog.cloudflare.com/protect-your-netscaler-gateway/) · [9월 27일 Citrix 권고](https://support.citrix.com/external/article/CTX697096) · [10월 3일 권고](https://support.citrix.com/external/article/CTX697174) · [10월 8일 권고](https://support.citrix.com/external/article/CTX697191/citrix-netscaler-adc-and-citrix-netscale)

[날짜판 해당 항목](/ko/digest/2026-10-20/#3-beyond-the-patch-protecting-your-netscaler-gateway-against-future-vulnerabilities)

## 장비와 리스너의 가상 인수 기록

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="장비·리스너의 가상 인수 기록 → 빌드 서명과 경로별 증거 대조 → 남은 담당자 확인 배정" style="max-width:100%;height:auto;color:inherit"><title>장비·리스너의 가상 인수 기록 → 빌드 서명과 경로별 증거 대조 → 남은 담당자 확인 배정</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">장비·리스너의 가상 인수 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">빌드 서명과 경로별 증거 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">남은 담당자 확인 배정</text></svg><figcaption>장비 담당의 업데이트 확인 뒤 네트워크 담당의 리스너별 근거를 확인합니다.</figcaption></figure>

~~~python
records = [
    ("gateway-a/web", True, False),
    ("gateway-a/dtls", True, True),
    ("gateway-b/web", False, True),
]

for listener, update_verified, path_verified in records:
    if not update_verified:
        owner = "appliance owner: verify advisory actions"
    elif not path_verified:
        owner = "network owner: verify listener policy"
    else:
        owner = "both reviews recorded"
    print(f"{listener}: {owner}")
~~~

표본을 `netscaler-patching-and-origin-controls.py`로 저장하고 `python3 netscaler-patching-and-origin-controls.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
gateway-a/web: network owner: verify listener policy
gateway-a/dtls: both reviews recorded
gateway-b/web: appliance owner: verify advisory actions
~~~

업데이트가 확인된 장비의 웹 리스너라도 원본 허용 정책 기록이 없으면 닫지 않습니다. 같은 장비의 DTLS는 해당 경로의 노출 설정을 따로 확인합니다. 장비 담당자는 제품 계열·빌드·해당 권고의 조치 기록을, 네트워크 담당자는 리스너와 허용 출발지, 정책 적용 대상을 기록하세요. 코드는 운영 증거의 유무만 다루며 장비·주소·리스너에 접속하지 않습니다.
