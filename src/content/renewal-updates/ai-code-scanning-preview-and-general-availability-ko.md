---
updatedAt: "2026-12-12T16:27:00Z"
description: "GitHub PR용 AI Scan의 정식 제공 조건을 저장소 유형과 PR 출처별로 비교하고, 과금과 병합 제어 범위를 확인합니다."
---

## AI Scan을 어디에서 실행할 수 있나

GitHub PR용 AI Scan은 CodeQL이 분석하지 않는 언어나 프레임워크의 PR 변경을 검사하는 보완 기능입니다. 7월 14일 공개 미리보기에는 기업 정책 허용, 조직 활성화, CodeQL 기본 설정과 Copilot 라이선스가 필요했습니다. 10월 15일 정식 제공 이후에는 Copilot 라이선스 조건이 없어졌으며, 현행 문서에서는 CodeQL 기본 설정 없이도 AI Scan을 실행할 수 있다고 설명합니다. 코드 스캔과 해당 저장소에 적용되는 AI Scan 설정은 켜져 있어야 합니다. [7월 14일 미리보기](https://github.blog/changelog/2026-07-14-code-scanning-shows-ai-security-detections-on-pull-requests) · [10월 15일 정식 제공](https://github.blog/changelog/2026-10-15-ai-scan-for-pull-requests-generally-available) · [현행 AI Scan 문서](https://docs.github.com/en/enterprise-cloud@latest/code-security/concepts/code-scanning/ai-powered-security-detections)

같은 Dockerfile 변경을 검토하더라도 저장소의 공개 범위와 PR이 만들어진 위치에 따라 결과가 달라집니다. 아래는 코드 스캔을 사용하는 저장소에서 문서상 실행 자격을 판단하는 예입니다.

| 저장소와 PR 조건 | AI Scan 판정 |
| --- | --- |
| 개인 소유 공개 저장소의 기본 브랜치에 같은 저장소에서 PR 생성 | 저장소 관리자가 AI Scan을 켜면 실행 대상입니다. |
| 조직 소유 공개 저장소의 기본 브랜치에 같은 저장소에서 PR 생성 | 기업 정책이 적용되는 곳에서는 정책 허용을 확인합니다. 조직이 활성화하고 저장소에 적용되는 설정이 켜지면 실행 대상입니다. |
| 조직 소유 비공개·내부 저장소의 보호 브랜치에 같은 저장소에서 PR 생성 | 조직 설정에 더해 GitHub Code Security 또는 GitHub Advanced Security가 필요합니다. |
| 개인 소유 비공개 저장소 또는 관리형 사용자 계정의 개인 네임스페이스 | 현행 문서상 제공 범위에서 제외됩니다. |
| 포크에서 온 PR 또는 Dependabot이 만든 PR | AI Scan 실행 대상에서 제외됩니다. |
| 기본 브랜치도 보호 브랜치도 아닌 브랜치를 대상으로 PR 생성 | 현행 문서상 실행 대상에서 제외됩니다. |

발견 사항은 PR의 대화와 변경 파일 화면에 `AI` 표시로 나오는 권고입니다. 이를 발견해도 코드 스캔 검사는 실패 처리되지 않으며 규칙 집합으로 이 결과에 따른 병합 차단을 설정할 수 없습니다. 팀에서 필수 검사를 운영한다면 기존 규칙 집합과 검토 절차를 유지하고, AI Scan 권고는 별도로 검토하세요. [정식 제공 공지](https://github.blog/changelog/2026-10-15-ai-scan-for-pull-requests-generally-available)

공개 저장소도 실제 스캔이 실행되면 **Code Security AI Credits**를 사용합니다. 기업은 청구 화면의 **AI usage → Advanced Security**에서 사용량을 확인할 수 있습니다. 개인 소유 공개 저장소는 소유자가 청구 대상이며, 조직이나 기업이 소유자의 Copilot 라이선스를 제공하는 경우 해당 조직이나 기업으로 청구됩니다. 실제 PR이나 과금 계정에서 시험한 결과는 포함하지 않았습니다. [AI Scan 청구 조건](https://docs.github.com/en/enterprise-cloud@latest/code-security/concepts/code-scanning/ai-powered-security-detections#billing) · [제품별 사용량 확인](https://docs.github.com/en/billing/how-tos/products/view-productlicense-use)

[7월 15일 다이제스트의 코드 스캔 정정](/ko/digest/2026-07-15/#1-code-scanning-shows-ai-security-detections-on-pull-requests)
