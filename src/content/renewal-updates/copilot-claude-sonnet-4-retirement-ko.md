---
updatedAt: "2026-12-13T03:34:00Z"
description: "Copilot의 Claude Sonnet 4 종료 기록에서 날짜가 엇갈릴 때와 Anthropic API 연동을 함께 쓸 때의 확인 기준입니다."
---

GitHub는 5월 7일 변경 공지에서 Claude Sonnet 4를 5월 6일 Copilot 전반에서 종료했다고 밝혔습니다. GitHub의 지원 모델 문서에는 같은 모델의 종료일이 5월 1일로 표시됩니다. 예를 들어 5월 4일 장애 기록에 종료를 원인으로 적으려면 날짜가 엇갈리는 두 자료 외에 실제 제품과 요청 기록이 필요합니다. 현장에서 전환된 시각은 두 문서만으로 특정하기 어렵습니다. [5월 7일 완료 발표](https://github.blog/changelog/2026-05-07-claude-sonnet-4-deprecated) · [GitHub 모델 종료 이력](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history)

팀이 IDE에서는 Copilot Chat을 쓰고 문서 생성 작업에서는 Anthropic API를 직접 호출한다고 가정해 봅시다. 장애 보고서에 모델 이름만 있다면 어떤 쪽이 실패했는지 알기 어렵습니다. Copilot 경로는 해당 계정의 클라이언트와 좌석, 허용 정책을 확인하고, 직접 호출 경로는 요청 대상과 해당 서비스의 응답을 확인합니다. 가령 IDE에서 후보가 안 보여도 API 작업이 정상이라면, 공통 모델 이름만 보고 두 설정을 동시에 바꿀 이유는 없습니다.

5월 발표의 추천 대안은 Claude Sonnet 4.6이었고, Enterprise에서는 이를 허용하는 모델 정책이 필요할 수 있다고 안내했습니다. 지금 적용할 후보는 제품별 지원 목록과 요금제에서 다시 확인합니다. 예시는 요청 경로를 판별하는 방법이며 실제 장애나 공급자 API 실행 기록은 아닙니다.
