---
{
  "title": "Claude Duet, 내가 자리를 비운 동안 어디까지 일을 맡길 수 있을까?",
  "description": "Claude Duet으로 배포 회의 브리핑을 준비하는 예시와 작업 승인 범위, 한국 이용 조건, 백그라운드 사용 한도를 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-11-claude-duet-release-briefing",
  "routeSlug": "2026-12-11-claude-duet-release-briefing",
  "kind": "post",
  "publishedAt": "2026-12-11T13:50:46+09:00",
  "categories": ["ai"],
  "tags": ["claude-duet", "ai"],
  "reviewedAt": "2026-12-11",
  "reviewStatus": "source-audited",
  "reviewScope": "Anthropic 공식 발표와 한국어 도움말에서 공개 일정, 한국 이용 조건, Team 설정, 작업 승인 범위와 사용 한도를 확인했습니다. 배포 회의 프롬프트는 설명용 예시입니다.",
  "reviewSources": [
    "https://claude.com/resources/articles/claude-duet",
    "https://claude.com/ko/resources/articles/claude-duet-waitlist-lifted",
    "https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0"
  ]
}
---

오전 회의에 들어가기 전, 어제 논의한 배포 일정과 아직 답이 없는 질문만 모아 보고 싶을 때가 있다. Claude Duet에 연결된 메일과 캘린더를 살펴 브리핑과 후속 답장 초안을 준비하도록 맡길 수 있다. Duet은 클라우드에서 작업하므로 앱을 닫아도 일을 이어간다. Anthropic은 2026년 10월 21일에 연구 프리뷰를 공개했고, 12월 10일에 프리뷰를 종료하면서 지원 국가에서 대기자 명단 없이 이용할 수 있도록 했다. [연구 프리뷰 발표](https://claude.com/resources/articles/claude-duet) · [대기자 명단 해제 발표](https://claude.com/ko/resources/articles/claude-duet-waitlist-lifted)

## 자료 수집부터 승인 요청까지

Duet은 Claude 계정에 설정한 메모리, 스킬, 커넥터를 활용한다. 아침 브리핑에 일정과 우선순위를 담고, 낮에는 연결된 앱을 몇 시간 간격으로 확인한다. 따로 일을 맡기면 관련 자료를 찾아 초안이나 파일을 만들고, 결과가 준비됐거나 결정이 필요할 때 대화에 알린다. [Claude Duet 작동 방식](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_772aa534d2)

Anthropic에 따르면 Duet은 이메일 발송이나 결제처럼 영향이 큰 작업을 앞두고 승인을 기다리도록 설계됐다. 바로 승인할 수 없으면 작업의 나머지 부분을 진행한 뒤 다시 승인을 요청한다. 이메일 초안 저장이나 참석자 없는 일정 추가는 사전 확인 없이 할 수 있다. 한 번만 허용하거나 상시 규칙을 지정할 수 있으며, 결제는 루틴이나 상시 규칙을 설정한 경우에도 사전 승인을 요청하도록 설계됐다. 반복 작업을 맡길 때는 연결 앱에서 어떤 데이터를 읽고 무엇을 바꿀 수 있는지 함께 살펴야 한다. [개인정보 보호와 제어](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_ce094d5506) · [승인 규칙](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_a254d43bab)

## 개발팀이라면 배포 회의 준비부터

가령 배포 회의 전날, 메일과 캘린더를 연결한 상태에서 아래처럼 부탁할 수 있다. 그림은 이 요청에서 자료를 찾는 단계부터 사람이 브리핑의 근거를 확인하는 단계까지 보여준다.

![연결된 메일과 캘린더에서 최근 24시간의 배포 대화를 찾고, 확정 일정·미답변 질문·담당자 미확인 항목으로 나눈다. 원문 링크와 후속 메시지 초안을 받은 사람이 근거를 확인한다.](/assets/img/architecture/claude-duet-release-briefing-ko.svg)

```text
내일 오전 배포 회의를 준비하려고 해. 연결된 메일과 캘린더에서
최근 24시간의 배포 관련 대화를 찾아줘.
확정된 일정, 답변이 필요한 질문, 담당자가 불명확한 항목으로 나누고
각 항목에 원문 링크를 붙여줘.
후속 메시지는 초안까지만 작성해 줘. 발송과 일정 변경은 하지 마.
```

브리핑을 받으면 원문 링크를 열어 일정과 담당자를 확인한다. 대화에 나온 예상 날짜가 확정 일정에 들어갔거나 답변을 기다리는 사람이 담당자로 표시됐다면, 일정이 확정됐다는 답변이나 담당자를 명시한 대화를 기준으로 다시 정리해 달라고 할 수 있다. 이렇게 하면 자료를 모으는 일을 맡기면서도 회의에서 판단할 근거를 남길 수 있다.

## 한국에서 쓸 수 있나?

대한민국은 공식 지원 국가다. 이용 가능 여부는 유료 플랜의 결제 국가를 기준으로 한다. 결제 국가가 대한민국인 Pro·Max·Ultra 사용자는 대기 신청 없이 이용할 수 있고, Team은 조직에서 Duet을 활성화해야 한다. [이용 조건](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_22b361062b) · [지원 국가 목록](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_8bf29e2380)

Anthropic은 지원 국가의 Team 조직에서 소유자가 설정을 선택하지 않으면 2026년 12월 17일에 Duet이 기본 활성화된다고 안내한다. 소유자는 조직 설정에서 미리 켜거나 12월 17일 이후에도 비활성 상태로 둘 수 있다. 네트워크 송출을 비활성화했거나 신뢰할 수 있는 기기를 활성화한 조직은 자동 활성화 예외에 해당한다. [Team 활성화 설정](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_c7f9c57281)

아침 브리핑과 연결 앱을 주기적으로 확인하는 체크인은 주간 한도에만 반영된다. 따로 맡긴 작업에는 해당 플랜의 5시간 세션 한도와 주간 한도가 적용되며, 사용량은 작업 규모에 따라 달라질 수 있다. 배포 브리핑처럼 범위가 좁은 업무 하나에서 시작하면, 원문을 대조하는 데 드는 시간과 플랜 사용량을 함께 살피기 쉽다. [가격 및 사용 한도](https://support.claude.com/ko/articles/17631495-claude-duet-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0#h_e4ba6bb43f)
