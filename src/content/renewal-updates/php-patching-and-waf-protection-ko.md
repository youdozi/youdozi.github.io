---
updatedAt: "2026-12-13T09:37:53Z"
description: "PHP 패치 작업을 닫으려면 웹 요청을 받는 워커의 패키지 빌드를 먼저 확인합니다."
---

PHP 패치 작업을 닫으려면 웹 요청을 받는 워커의 패키지 빌드를 먼저 확인합니다. WAF 규칙을 적용한 경로와 예외는 별도 운영 기록에 남깁니다. 셸의 PHP만 새 버전인 경우 웹 워커의 패치는 미확인입니다.

PHP의 10월 21일 권고는 CVE-2026-109618·CVE-2026-109619의 업스트림 수정 버전으로 8.5.12, 8.4.27, 8.3.36, 8.2.35를 명시했습니다. 배포판 패키지는 배포판 공지의 수정 빌드와 맞춰 봅니다. Cloudflare의 10월 23일 후속 안내는 별개인 CVE-2026-115560에 관한 것으로, 알려진 시도에 대한 해당 WAF 규칙의 보호 범위를 기본 `session.upload_progress.name`을 사용하는 경우로 한정합니다. PHP 프로젝트는 11월 19일 이 후속 문제의 수정 버전으로 8.5.13, 8.4.28, 8.3.37, 8.2.36을 공지했습니다. [PHP 10월 권고](https://www.php.net/archive/2026.php) · [Cloudflare 공지 및 10월 23일 추가 안내](https://blog.cloudflare.com/php-vulnerabilities-waf-protection/) · [PHP 11월 19일 권고](https://github.com/php/php-src/security/advisories/GHSA-658j-r8rw-q6mx)

가상 운영 기록 A는 WAF 배포를 확인했지만 웹 워커 빌드를 확인하지 않았습니다. B는 워커 패치를 확인했지만 기본 필드 이름을 사용하지 않아 10월 23일의 후속 규칙 범위 밖입니다. C는 두 상태를 문서와 대조했습니다. 아래 코드는 CVE별 패치 판정을 입력으로 받으며 웹 서버나 WAF를 호출하지 않습니다. 실제 점검에서는 워커 교체 뒤 정상 업로드와 WAF 적용 경로를 확인합니다. [10월 24일 WAF 개별판](/ko/digest/2026-10-24-cloudflare-waf-response-rule-limits/)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="운영 기록 → 워커 패치 판정 → 후속 규칙 범위 판정 → 두 상태 기록">
<title>운영 기록 → 워커 패치 판정 → 후속 규칙 범위 판정 → 두 상태 기록</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">운영 기록</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">워커 패치 판정</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">후속 규칙 범위 판정</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">두 상태 기록</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
records = [
    ("A", False, True, True),
    ("B", True, True, False),
    ("C", True, True, True),
]

for site, worker_patch_verified, waf_deployed, default_field in records:
    patch = "patch verified" if worker_patch_verified else "check worker build"
    if not default_field:
        waf = "outside documented rule scope"
    elif waf_deployed:
        waf = "matches documented rule conditions"
    else:
        waf = "check WAF deployment"
    print(site, patch, "/", waf)
~~~

~~~text
A check worker build / matches documented rule conditions
B patch verified / outside documented rule scope
C patch verified / matches documented rule conditions
~~~

[2026-10-22 한국어 날짜판의 해당 항목](/ko/digest/2026-10-22/#1-cloudflare-deploys-protections-against-php2shell-vulnerability)
