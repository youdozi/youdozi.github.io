---
{
  "title": "PS5 리모트 플레이가 집 밖에서 안 될 때",
  "description": "집에서는 연결되는 PS5의 외부 접속 오류를 대기 모드, 외부 Wi-Fi, 모바일 데이터 순서로 좁히는 방법입니다.",
  "language": "ko",
  "translationKey": "2026-12-19-ps5-remote-play-outside",
  "routeSlug": "2026-12-19-ps5-remote-play-outside",
  "kind": "post",
  "publishedAt": "2026-12-19T18:26:49+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "hardware"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "2026년 12월 19일 Sony PlayStation 공식 문서의 메뉴와 연결 조건을 대조했습니다. 실제 PS5·휴대폰·공유기에서 접속하거나 오류를 재현하지 않았습니다.",
  "reviewSources": [
    "https://www.playstation.com/ko-kr/support/games/playstation-remote-play-on-mobile-devices/",
    "https://www.playstation.com/ko-kr/support/games/ps4-remote-play-connection-troubleshooting/",
    "https://www.playstation.com/ko-kr/support/error-codes/ps5/nw-102308-4/",
    "https://status.playstation.com/"
  ]
}
---

집 Wi-Fi에서는 PS5 화면이 뜨는데 집 밖에서만 연결이 실패한다면, **PS5가 대기 모드에서 깨어나는지** 먼저 확인하세요. 그다음 같은 기기와 계정으로 외부 네트워크 두 곳을 비교하면 어느 쪽을 점검할지 좁힐 수 있습니다. 설치와 첫 연결은 [11월 30일 PS5 리모트 플레이 가이드](/ko/posts/2026-11-30-ps5-remote-play-guide/)에 정리했습니다.

![집에서는 접속되지만 밖에서 실패할 때 대기 모드 재접속, 외부 네트워크 두 곳 비교, 실패 기록과 문의로 이어지는 흐름](/assets/img/architecture/2026-12-19-ps5-remote-play-outside-ko.svg)

그림은 집 Wi-Fi에서 접속된 뒤에도 오류가 남는 경우를 보여줍니다. 증상별 예외와 두 곳 모두 성공했을 때의 판단은 아래에 있습니다.

## 대기 모드부터 확인

PS5를 켠 채 집 Wi-Fi에서 연결한 다음, 연결을 끊고 PS5를 대기 모드로 전환해 같은 기기로 한 번 더 접속합니다. 켜져 있을 때만 된다면 **설정 → 시스템 → 절전 모드 → 대기 모드에서 사용할 수 있는 기능**에서 **인터넷 접속 유지하기**와 **네트워크를 통해 PS5의 전원을 켤 수 있게 하기**를 확인하세요. 완전히 꺼진 PS5는 이 방식으로 깨울 수 없습니다. 이미 밖에 있고 본체 상태를 확인할 수 없다면 여기서 멈추고 귀가 후 확인하세요. [PlayStation 모바일 설정](https://www.playstation.com/ko-kr/support/games/playstation-remote-play-on-mobile-devices/)

## 외부 연결 두 곳 비교

PS5 전원 상태와 계정은 그대로 두고, 사용 권한이 있는 외부 Wi-Fi와 휴대폰 모바일 데이터로 각각 한 번 연결해 보세요. 모바일 데이터는 앱에서 **설정 → 모바일 데이터 → 모바일 데이터 사용하기**를 확인하고 Wi-Fi를 끈 상태에서 비교합니다. Wi-Fi가 연결돼 있으면 앱은 계속 Wi-Fi를 사용합니다. 데이터 한도나 요금이 걱정되면 외부 Wi-Fi 두 곳으로 비교하세요. 통신사나 네트워크에 따라 모바일 데이터 연결이 제한될 수 있습니다. [PlayStation 모바일 설정](https://www.playstation.com/ko-kr/support/games/playstation-remote-play-on-mobile-devices/)

한 곳에서만 실패하면 해당 Wi-Fi 관리자나 이동통신사에 결과를 전달하세요. 모바일 앱의 **설정 → NAT 유형**에서 유형 3이 나오거나 유형을 확인할 수 없으면 접속이 제한될 수 있습니다. 두 곳 모두 실패하면 집에서 PS5의 **설정 → 네트워크 → 연결 상태 → 인터넷 접속 테스트하기**를 확인하고 아래 기록을 남기세요. 두 곳 모두 성공하면 현재 오류가 재현되지 않은 상태이므로 각각의 연결 조건을 기록해 두면 됩니다. [PlayStation 연결 문제 해결](https://www.playstation.com/ko-kr/support/games/ps4-remote-play-connection-troubleshooting/)

## 오류가 표시될 때

| 증상 | 안전한 점검 순서 |
| --- | --- |
| 앱 로그인 실패 | PlayStation 서비스 상태를 먼저 봅니다. 장애가 있으면 복구까지 기다립니다. 정상이라면 기기의 인터넷 연결과 PS5에서 쓰는 계정을 확인하고 앱을 다시 시작합니다. |
| PS5를 찾지 못함 또는 연결 시간 초과 | 위 순서대로 대기 모드를 먼저 확인하고 외부 네트워크를 비교합니다. 앱에 코드가 나오면 문구와 함께 기록합니다. |
| PS5에 `NW-102308-4` 표시 | Sony가 콘솔의 PlayStation 연결 중 통신 오류로 분류한 코드입니다. 서비스 상태를 확인하고, 본체에 접근할 수 있을 때 인터넷 접속 테스트 결과를 기록합니다. |
| 연결 후 영상이 끊김 | 집 쪽 업로드와 외부 기기 쪽 다운로드부터 살핍니다. Sony 기준은 양쪽 연결에서 업로드·다운로드 각각 최소 5Mbps, 권장 각각 15Mbps 이상입니다. 속도를 충족해도 연결 품질은 달라질 수 있습니다. |

[PlayStation 서비스 상태](https://status.playstation.com/) · [NW-102308-4 공식 설명](https://www.playstation.com/ko-kr/support/error-codes/ps5/nw-102308-4/) · [PlayStation 연결 문제 해결](https://www.playstation.com/ko-kr/support/games/ps4-remote-play-connection-troubleshooting/)

## 점검을 멈추고 문의할 때

두 외부망에서 같은 오류가 반복되거나 공유기·보안 설정을 바꿔야 하는 단계라면 진단을 멈추세요. 방화벽과 공유기 설정은 그대로 유지하세요. 문의할 때는 **오류 문구·코드, 발생 시각, PS5 전원 상태, 각 네트워크에서의 결과, 이미 확인한 NAT 유형**을 전달합니다. 집 인터넷 테스트가 실패하면 홈 인터넷 제공업체에, 특정 외부망만 실패하면 해당 관리자나 통신사에, 집 인터넷이 정상인데 두 외부망에서 계속 실패하면 PlayStation 지원에 문의하세요.

아래는 그림을 옮긴 **의사코드**입니다. 입력은 연결을 시도한 뒤 사람이 기록한 관찰값입니다. 예를 들어 집 대기 모드와 외부 Wi-Fi는 성공하고 모바일 데이터만 실패했다면, 예상 결과는 이동통신사 문의입니다.

```text
if home_rest_mode_connection == failed:
    return check_console_at_home
if outside_a == failed and outside_b == failed:
    return record_results_and_contact_support
if outside_a == failed or outside_b == failed:
    return contact_provider_of_failed_network
return record_working_conditions
```

*2026년 12월 19일 Sony PlayStation 공식 문서의 메뉴와 연결 조건을 대조했습니다. 실제 PS5·휴대폰·공유기에서 접속하거나 오류를 재현하지 않았습니다.*
