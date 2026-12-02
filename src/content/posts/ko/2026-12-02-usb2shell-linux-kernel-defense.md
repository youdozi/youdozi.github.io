---
{
  "title": "USB2Shell(CVE-2026-98232) — 로그인 전에 USB를 처리하는 Linux 커널의 취약점",
  "description": "USB2Shell의 USB 장치 인식 위험과 Debian·Ubuntu의 수정 기준을 살펴보고, 공급사 패치 적용 전후에 실행 중인 Linux 커널을 확인하는 방법을 정리합니다.",
  "language": "ko",
  "translationKey": "2026-12-02-usb2shell-linux-kernel-defense",
  "routeSlug": "2026-12-02-usb2shell-linux-kernel-defense",
  "kind": "post",
  "publishedAt": "2026-12-02T09:55:46+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "linux",
    "usb",
    "usb2shell",
    "security"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "공식 CVE·배포판 공지와 USB 장치 정책 문서 대조.",
  "reviewSources": [
    "https://www.cve.org/CVERecord?id=CVE-2026-98232",
    "https://cveawg.mitre.org/api/cve/CVE-2026-98232",
    "https://security-tracker.debian.org/tracker/CVE-2026-98232",
    "https://ubuntu.com/security/CVE-2026-98232",
    "https://access.redhat.com/security/cve/cve-2026-98232",
    "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening"
  ]
}
---

패치되지 않은 Linux 커널은 USB 저장장치를 처음 인식할 때 장치 응답의 길이를 충분히 검증하지 않아 메모리가 손상될 수 있습니다. 조건에 따라 관리자 권한으로 코드가 실행될 위험도 있습니다. 외부인이 닿을 수 있는 USB 포트가 있는 키오스크, 현장 게이트웨이, 휴대 장비부터 점검하세요. [공식 CVE 기록](https://www.cve.org/CVERecord?id=CVE-2026-98232)

## 화면을 잠가도 커널은 장치를 인식합니다

화면 잠금은 사용자 세션을 보호합니다. 자동 마운트 설정은 인식된 장치의 파일시스템을 열지 결정합니다. 커널의 장치 인식은 그보다 앞서 진행되므로 로그인이나 파일시스템 마운트 없이도 이 취약점의 영향이 발생할 수 있습니다.

Linux CNA가 CVE를 공개한 날짜는 **2026년 10월 6일**입니다. 배포판의 패치 제공 시점은 릴리스와 패키지에 따라 다릅니다. CVSS 3.1 기본 점수 **8.4**는 Red Hat의 평가입니다. 장비에 해당 패키지가 설치되어 있는지와 실제 침해 여부는 각각 별도의 증거로 확인해야 합니다. [CVE 공개 메타데이터](https://cveawg.mitre.org/api/cve/CVE-2026-98232) · [Red Hat 평가](https://access.redhat.com/security/cve/cve-2026-98232)

## 실행 중인 커널을 배포판 공지와 대조하기

![점검 흐름. 배포판과 실행 중인 커널을 읽고 공지와 대조한 뒤, 수정이 필요한 장비에 패치를 적용하고 재부팅하여 커널과 핵심 장비의 동작을 확인합니다.](/assets/img/architecture/usb2shell-kernel-check-ko.svg)

점검할 Linux 호스트의 셸에서 아래 명령을 실행하세요. 두 명령은 정보를 읽기만 하므로 관리자 권한 없이 실행할 수 있습니다. 예상 출력은 배포판 정보(보통 `ID`, `VERSION_ID`)와 현재 실행 중인 커널의 릴리스 문자열입니다.

```sh
cat /etc/os-release
uname -r
```

실행 커널을 설치한 공급사 패키지와 연결한 뒤 해당 릴리스와 패키지 계열의 공지를 확인하세요. 배포판은 기존 커널 계열에 수정 사항을 백포트하므로 커널 숫자만 비교해서 취약 여부를 판단할 수 없습니다. 다음 표는 **수정 기준**입니다. 예를 들어 Debian 13 보안 저장소의 표에는 확인 시점에 더 새 버전인 `6.12.118-1`이 표시되었고, 수정 기준은 `6.12.113-1`입니다. [Debian 보안 추적기](https://security-tracker.debian.org/tracker/CVE-2026-98232) · [Ubuntu 보안 공지](https://ubuntu.com/security/CVE-2026-98232)

| 배포판 | 소스 패키지 | 수정 기준 또는 상태 |
| --- | --- | --- |
| Debian 12 | `linux` | 영향 없음. 취약 코드가 기본 패키지에 없음 |
| Debian 12 | `linux-6.12` | `6.12.113-1~deb12u1` |
| Debian 13 | `linux` | `6.12.113-1` |
| Ubuntu 22.04 LTS | `linux-hwe-6.8` | `6.8.0-149.149~22.04.1` |

## 패치 적용 후 장비 확인하기

영향받는 장비에는 공급사가 지원하는 커널 패치를 적용하고 유지보수 시간에 재부팅하세요. 재부팅 후 같은 명령을 다시 실행해 실행 중인 커널이 수정된 패키지의 빌드와 일치하는지 확인하세요. 그다음 장비의 핵심 기능과 필요한 주변 장치가 정상 동작하는지 점검하세요.

패치가 지연되면 노출된 USB 포트의 물리적 접근을 제한하세요. 조직이 필요한 주변 장치와 동작을 검증한 USB 장치 허용 정책도 적용할 수 있습니다. 이런 조치는 임시로 노출을 줄이는 방법입니다. [Red Hat USB 장치 보호 가이드](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening)
