---
updatedAt: "2026-12-12T16:27:00Z"
description: "Grok Code Fast 1의 Copilot 종료 일정과 완료 공지를 대조하고, 팀의 IDE와 자동화에서 대체 모델을 확인하는 순서를 정리합니다."
---

## IDE와 자동화가 서로 다른 모델 설정을 쓸 때

Copilot Chat의 모델을 바꾼 뒤에도 자동화에 Grok Code Fast 1이 설정돼 있을 수 있습니다. 예를 들어 같은 팀이 VS Code 채팅과 모델 이름을 고정한 Copilot 연동을 함께 쓴다면, 모델 선택기와 연동 설정을 각각 확인해야 합니다.

| GitHub 공지일 | Copilot에서 바뀐 상태 |
| --- | --- |
| 2026년 5월 8일 | 5월 15일 종료를 예고했습니다. GitHub는 모델 제공자의 지원 종료로 일정을 앞당겼다고 설명했습니다. |
| 2026년 5월 15일 | GitHub가 Copilot Chat, 인라인 편집, Ask·Agent 모드와 코드 완성을 포함한 Copilot 전반에서 종료했다고 발표했습니다. |

이 일정의 범위는 GitHub Copilot입니다. 다른 제공자 API를 직접 호출하는 연동의 지원 상태는 해당 제공자의 문서에서 확인해야 합니다. [5월 8일 일정 공지](https://github.blog/changelog/2026-05-08-upcoming-deprecation-of-grok-code-fast-1) · [5월 15일 완료 공지](https://github.blog/changelog/2026-05-15-grok-code-fast-1-deprecated)

1. 팀의 IDE와 연동 설정에서 모델을 직접 지정하는 곳을 찾습니다. 공지 당시 GitHub는 GPT-5 mini와 Claude Haiku 4.5를 제시했습니다. 교체 시점에는 현재 모델 목록과 사용 중인 클라이언트·요금제의 지원 범위를 대조합니다.
2. Copilot Business 또는 Enterprise 좌석을 쓰는 팀이라면 조직·기업 소유자가 모델 정책을 확인합니다. 허용된 모델이 대상 계정의 선택기에 보이는지 확인한 다음, 모델을 고정한 연동에도 후보를 지정합니다.
3. 대표 작업 하나에서 연동이 지정된 모델로 요청을 보낼 수 있는지 확인합니다. 요청이 성공하면 기존 테스트와 응답 형식 검사도 통과하는지 대조합니다. 이 사례에는 모델 호출이나 교체 전후 성능 측정 결과를 포함하지 않았습니다. [지원 모델과 종료 이력](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history) · [Copilot 모델 접근 설정](https://docs.github.com/en/copilot/how-tos/copilot-on-github/set-up-copilot/configure-access-to-ai-models)

[5월 9일 다이제스트의 종료 예고](/ko/digest/2026-05-09/#5-upcoming-deprecation-of-grok-code-fast-1) · [5월 16일 다이제스트의 종료 완료](/ko/digest/2026-05-16/#5-grok-code-fast-1-deprecated)
