---
updatedAt: "2026-12-13T03:34:00Z"
description: "GPT-4.1의 Copilot 종료 예고와 완료를 대조하고 채팅과 인라인 편집을 쓰는 팀의 전환 기준을 제시합니다."
---

GitHub는 5월 7일 GPT-4.1을 Copilot에서 6월 1일 종료한다고 예고했습니다. 6월 2일 발표는 실제 종료일을 6월 1일로 기록했습니다. 발표가 열거한 범위에는 Chat, 인라인 편집, Ask·Agent 모드와 코드 완성이 포함됩니다. OpenAI API 등 별도 경로의 지원 상태는 해당 서비스 문서에서 확인해야 합니다. [5월 7일 예고](https://github.blog/changelog/2026-05-07-upcoming-deprecation-of-gpt-4-1) · [6월 2일 완료 공지](https://github.blog/changelog/2026-06-02-gpt-4-1-deprecated)

예를 들어 VS Code에서 채팅으로 테스트를 만든 뒤 인라인 편집으로 코드 한 줄을 고치는 팀이라면, 두 작업을 각각 통과해야 전환이 끝납니다. 채팅의 성공 조건은 생성한 테스트가 기존 구현에서는 실패하고 수정 후 통과하는 것입니다. 인라인 편집에서는 요청한 한 줄 밖의 파일이나 함수가 바뀌면 다시 검토합니다. 채팅 선택기에 후보가 보인다는 사실만으로 인라인 편집이나 코드 완성의 동작까지 판단할 수는 없습니다.

당시 대안인 GPT-5.5도 GitHub의 종료 이력에 10월 19일 종료로 기록돼 있습니다. 새로 전환할 때는 사용하는 기능·클라이언트·좌석에 맞는 후보를 골라 실제 사용자의 선택지와 대조하세요. Enterprise에서는 모델 정책이 후보 접근에 영향을 줄 수 있습니다. 위 기준은 팀의 가상 작업으로, 실제 모델 전환이나 비교 실행 결과는 포함하지 않습니다. [GitHub Copilot 지원 모델 및 종료 이력](https://docs.github.com/en/copilot/reference/ai-models/supported-models#model-retirement-history)
