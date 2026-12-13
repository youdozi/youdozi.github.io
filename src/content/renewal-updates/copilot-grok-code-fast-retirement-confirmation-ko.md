---
updatedAt: "2026-12-13T03:34:00Z"
description: "Grok Code Fast 1의 Copilot 종료 발표 이후 모델 이름을 고정한 작업에서 대체 여부를 판정하는 예입니다."
---

GitHub는 Grok Code Fast 1의 종료일을 5월 15일로 예고한 뒤, 같은 날 Copilot 전반에서 종료했다고 발표했습니다. Chat, 인라인 편집, Ask·Agent 모드, 코드 완성이 발표에 포함됐습니다. 앞선 예고는 모델 제공자의 지원 종료 때문에 일정을 앞당겼다고 설명했습니다. 5월 15일 완료 발표가 확인하는 대상은 GitHub Copilot입니다. [5월 15일 완료 발표](https://github.blog/changelog/2026-05-15-grok-code-fast-1-deprecated) · [5월 9일 다이제스트의 종료 예고](/ko/digest/2026-05-09/#5-upcoming-deprecation-of-grok-code-fast-1)

## 모델이 바뀐 뒤에도 작업이 끝났다고 볼 수 있나

가령 팀의 Copilot 연동이 변경 사항을 분류하는 JSON을 받고, 연동에서 사용할 모델을 명시한다고 합시다. 성공의 근거는 요청이 돌아왔다는 사실과 실제로 쓰인 모델, 소비 쪽의 형식 검사입니다. 대상 후보를 사용했다는 근거가 없으면 전환 여부는 미확인으로 남깁니다. 후보가 확인돼도 필수 필드인 `category`가 빠지면 작업은 실패입니다. 이 두 경우를 구별하면 정책·설정 확인과 프롬프트·출력 검토를 각각 진행할 수 있습니다.

완료 공지의 당시 후보는 GPT-5 mini와 Claude Haiku 4.5였습니다. Enterprise 관리자가 정책에서 후보를 허용해야 할 수 있으므로, 선택지를 비교할 때는 대상 연동에서 지원하는 모델과 계정에 실제로 보이는 모델을 함께 확인합니다. 본문의 JSON 사례는 가상이며 계정 정책 변경이나 대체 전후 호출은 수행하지 않았습니다. [Copilot 모델 지원 목록](https://docs.github.com/en/copilot/reference/ai-models/supported-models)
