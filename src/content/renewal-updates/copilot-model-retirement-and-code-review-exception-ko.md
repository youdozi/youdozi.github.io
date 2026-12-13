---
updatedAt: "2026-12-13T03:34:00Z"
description: "GPT-5.2의 당시 Code Review 예외를 Chat의 모델 선택과 구분해 전환 여부를 판단하는 방법입니다."
---

6월 5일 GitHub는 GPT-5.2와 GPT-5.2-Codex를 Chat, 인라인 편집, Ask·Agent 모드, 코드 완성 등 대부분의 Copilot 환경에서 종료했다고 발표했습니다. 같은 발표에 따르면 Copilot Code Review에는 GPT-5.2가 남았습니다. 이 예외의 범위는 발표 당시 GitHub의 코드 리뷰 기능입니다. 다른 공급자 API의 지원 여부는 해당 서비스에서 확인해야 합니다. [6월 5일 완료 공지](https://github.blog/changelog/2026-06-05-gpt-5-2-and-gpt-5-2-codex-deprecated) · [5월 2일 다이제스트의 예고와 정정](/ko/digest/2026-05-02/#6-upcoming-deprecation-of-gpt-52-and-gpt-52-codex)

팀이 같은 변경에 대해 VS Code Chat으로 수정안을 만들고 GitHub의 PR에서 자동 리뷰를 받는다고 가정합니다. Chat 선택기에서 GPT-5.2가 사라져도 PR 자동 리뷰를 끄거나 그 모델을 직접 재지정할 근거는 되지 않습니다. GitHub의 리뷰 문서는 조직의 Models 설정이 Chat에 적용되며 Code Review는 해당 페이지에서 허용하지 않은 모델도 사용할 수 있다고 설명합니다. [GitHub Copilot Code Review 문서](https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review)

이 팀이 검증할 결과는 두 가지입니다. Chat에서는 지원 후보가 대상 좌석에 보이고 수정안이 기존 테스트를 통과하는지 확인합니다. PR에서는 대상 저장소의 리뷰 설정과 요청한 리뷰가 게시되는지를 확인합니다. 리뷰 댓글이 달렸다는 사실로 그 리뷰가 GPT-5.2를 사용했다고 판정할 수는 없습니다. 당시 추천은 GPT-5.2에 GPT-5.5, GPT-5.2-Codex에 GPT-5.3-Codex였고 기업 정책에 따라 대안 접근 허용이 필요할 수 있었습니다. GPT-5.5도 이후 종료 이력에 올라 있으므로 현행 후보와 리뷰 사용 조건을 각각 확인합니다. [GitHub Copilot 지원 모델 및 종료 이력](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history)
