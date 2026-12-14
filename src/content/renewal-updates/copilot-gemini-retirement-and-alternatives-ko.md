---
updatedAt: "2026-12-14T00:31:55Z"
description: "Gemini의 Copilot 종료 예고와 완료 공지에서 대안이 달라진 사례로 팀의 후보 선택 기준을 정리합니다."
---

7월 2일 GitHub는 Gemini 2.5 Pro와 Gemini 3 Flash가 7월 31일 Copilot에서 종료될 예정이라고 발표했습니다. 7월 31일 완료 공지는 Chat, 인라인 편집, Ask·Agent 모드, 코드 완성을 포함한 Copilot 전반의 종료를 확인했습니다. 두 발표의 대상은 Copilot이며 Google API의 같은 모델 이름에는 별도의 지원 일정이 적용됩니다. [7월 2일 예고](https://github.blog/changelog/2026-07-02-upcoming-deprecation-of-gemini-2-5-pro-and-gemini-3-flash) · [7월 31일 완료 발표](https://github.blog/changelog/2026-07-31-gemini-2-5-pro-and-gemini-3-flash-deprecated)

| 종료 모델 | 7월 2일 추천 | 7월 31일 추천 |
| --- | --- | --- |
| Gemini 2.5 Pro | Gemini 3.1 Pro | Gemini 3.1 Pro(미리보기) |
| Gemini 3 Flash | Gemini 3.5 Flash | Gemini 3.6 Flash |

예를 들어 팀이 짧은 릴리스 노트 초안과 여러 모듈에 걸친 수정 계획을 각각 생성한다고 가정합니다. 초안 후보는 누락된 변경 항목이 없는지 검사하고 응답 시간 상한을 정합니다. 수정 계획 후보는 바뀌어야 하는 모듈을 모두 식별했는지 확인합니다. 팀이 미리보기 모델을 허용하지 않는다면 계획이 정확해도 7월 완료 공지의 Pro 후보는 당시 도입 조건을 충족하지 못합니다.

기업 모델 정책은 후보가 사용자에게 보이는지에도 영향을 줍니다. 이후 공식 이력에는 Gemini 3.1 Pro와 두 Flash 대안의 종료도 기록됐습니다. 지금 후보를 고를 때는 대상 기능과 클라이언트의 지원 목록을 먼저 확인하고, 위 작업처럼 팀에서 결과를 평가할 수 있는 입력을 사용하세요. 사례에는 모델별 실측이 포함되지 않았습니다. [공식 모델 종료 이력](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history) · [8월 1일 다이제스트의 종료 항목](/ko/digest/2026-08-01/#4-gemini-25-pro-and-gemini-3-flash-deprecated)

[2026-07-05 한국어 다이제스트의 해당 기사](/ko/digest/2026-07-05/#4-upcoming-deprecation-of-gemini-25-pro-and-gemini-3-flash)
