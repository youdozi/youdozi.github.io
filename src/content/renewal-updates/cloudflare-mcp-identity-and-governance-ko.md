---
updatedAt: "2026-12-13T09:36:40Z"
description: "도구 목록은 사용자가 접속할 서버를 알려 줍니다."
---

MCP 포털에서 조회 도구를 발견한 상담원이 같은 서버에서 주문을 취소해도 될까요? 도구 목록은 사용자가 접속할 서버를 알려 줍니다. 쓰기 권한은 서버가 대상 주문과 호출 동작을 함께 확인할 때 결정됩니다.

Cloudflare의 4월 14일 참조 구성은 내부 서버의 OAuth 제공자로 Cloudflare Access를 사용하고, 포털에서 서버 검색·로깅·데이터 유출 방지 정책을 모았습니다. 공급자의 배치 사례입니다. MCP의 2025-11-25 인가 명세는 이 제품과 별개로, HTTP에서 인가를 구현할 때 토큰이 대상 MCP 서버용인지 그 서버가 검증하도록 요구합니다. 주문의 소유권과 취소 권한은 아래 가상 서비스가 정한 업무 규칙입니다. [4월 14일 Cloudflare 참조 구성](https://blog.cloudflare.com/enterprise-mcp/) · [MCP 2025-11-25 인가 명세](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) · [InfoQ 보도](https://www.infoq.com/news/2026/04/cloudflare-mcp/) · [4월 23일 날짜판의 해당 항목](/ko/digest/2026-04-23/#1-cloudflare-outlines-mcp-architecture-as-enterprises-confront-security-and-governance-risks)

## 주문 조회와 취소의 권한을 나누는 예

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="주문 도구 요청 속성 → 신원·대상·동작·주문 대조 → 조회 허용 또는 거절" style="max-width:100%;height:auto;color:inherit"><title>주문 도구 요청 속성 → 신원·대상·동작·주문 대조 → 조회 허용 또는 거절</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">주문 도구 요청 속성</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">신원·대상·동작·주문 대조</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">조회 허용 또는 거절</text></svg><figcaption>인증을 마친 상담원이라도 주문 취소는 거절됩니다.</figcaption></figure>

상담원은 자신에게 배정된 주문만 조회할 수 있다고 가정합니다. 로컬 표본의 `identity_ok`와 `audience`는 신원과 토큰 대상에 대해 이미 확인한 사실입니다. 마지막 요청처럼 서버와 동작이 맞아도 배정 범위 밖의 주문이면 거절합니다.

~~~python
requests = [
    ("read assigned", True, "orders", "read", "O-7"),
    ("cancel assigned", True, "orders", "cancel", "O-7"),
    ("wrong audience", True, "billing", "read", "O-7"),
    ("other order", True, "orders", "read", "O-8"),
]
assigned_orders = {"O-7"}

for label, identity_ok, audience, action, order in requests:
    allowed = (
        identity_ok and audience == "orders"
        and action == "read" and order in assigned_orders
    )
    print(label, "allow" if allowed else "deny")
~~~

`python3 cloudflare-mcp-identity-and-governance.py`로 Python 3.13에서 가상 표본을 실행한 결과입니다.

~~~text
read assigned allow
cancel assigned deny
wrong audience deny
other order deny
~~~

백엔드 담당자는 사용자·서버·동작·대상 리소스를 한 요청 단위로 비교할 수 있어야 합니다. 포털 접속 로그만 남는다면 주문 취소가 허용됐는지 확인할 근거가 부족합니다. 이 예제는 토큰을 발급하거나 검증하지 않습니다.
