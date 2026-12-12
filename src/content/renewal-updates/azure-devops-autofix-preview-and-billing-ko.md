---
updatedAt: "2026-12-12T16:27:00Z"
description: "Azure Repos에서 Copilot Autofix로 만든 PR을 검토하고, 대상 브랜치의 재스캔과 연결된 Azure 구독에서 경고 상태와 비용을 확인합니다."
---

## Autofix PR을 병합한 뒤 어디서 해결을 확인하나

Autofix로 수정 PR을 열어도 경고의 상태는 스캔 결과를 따라갑니다. Microsoft는 6월 11일 Azure DevOps용 GitHub Advanced Security에서 참여 승인을 순차적으로 통지하는 제한 비공개 미리보기를 발표했습니다. Sprint 275는 제한 공개 미리보기를 발표했고, Sprint 280 공지 시점에는 추가 참여를 받지 않았습니다. 11월 17일 Sprint 282는 코드 스캔과 의존성 취약점에 대한 에이전트 기반 Autofix 공개 미리보기를 공지했습니다. [6월 11일 발표](https://devblogs.microsoft.com/devops/copilot-autofix-for-github-advanced-security-for-azure-devops/) · [Sprint 275](https://learn.microsoft.com/en-us/azure/devops/release-notes/2026/sprint-275-update) · [Sprint 280](https://learn.microsoft.com/en-us/azure/devops/release-notes/2026/sprint-280-update) · [Sprint 282](https://learn.microsoft.com/en-us/azure/devops/release-notes/2026/sprint-282-update)

예를 들어 미리보기 사용이 가능한 Azure Repos 저장소에서 CodeQL 경고 하나를 처리한다고 가정합니다. 저장소에서 코드 스캔과 Autofix를 켜고, 경고 읽기 권한과 Microsoft 호스팅 Azure Pipelines 병렬 작업 용량을 확보한 상태입니다. [Autofix 요구 사항과 지원 경고](https://learn.microsoft.com/en-us/azure/devops/repos/security/github-advanced-security-autofix?view=azure-devops)

| 단계 | 확인할 항목 | 경고 판정 |
| --- | --- | --- |
| 경고 상세에서 `Generate fix` 선택 | 생성 진행 상태와 관련 PR을 확인합니다. 변경안이 나오지 않으면 수동으로 수정합니다. | 제안을 생성하는 동안 경고는 열린 상태입니다. |
| Autofix PR 검토 | 변경 파일 전체와 경고 ID를 대조하고 기존 승인·빌드·회귀 검사를 적용합니다. | PR 검사 결과로 변경의 병합 여부를 정합니다. |
| 병합 후 대상 브랜치 재스캔 | 원래 경고를 보고한 CodeQL을 실행한 뒤 결과를 Advanced Security에 게시합니다. | 새 결과를 처리한 뒤 경고 상태에서 해소 여부를 확인합니다. Autofix가 병합 후 스캔을 시작하지 않으므로 기존 파이프라인이 실행되는지 확인합니다. |

수정 생성에 쓴 AI 크레딧은 Azure DevOps 조직에 연결된 Azure 구독으로 청구됩니다. Azure Portal의 해당 구독에서 **Cost Management → Cost analysis**를 열고 미터를 **AI Credit for AzDO GAC**로 설정합니다. 조직 태그 `_organizationname_`으로 거른 뒤 `_projectname_`으로 그룹화하면 프로젝트별 비용을 확인할 수 있습니다. GitHub Copilot의 사용자 한도나 예산은 이 미터에 적용되지 않으며 Azure 예산은 임계값 알림을 보냅니다. 이 표는 공식 문서에 따른 예상 확인 순서이며 실제 PR, 경고 해소 또는 청구액을 측정하지 않았습니다. [Autofix 과금과 비용 확인](https://learn.microsoft.com/en-us/azure/devops/repos/security/github-advanced-security-autofix?view=azure-devops#billing)

[7월 1일 다이제스트의 Azure DevOps 정정](/ko/digest/2026-07-01/#2-microsoft-brings-ai-powered-vulnerability-remediation-to-azure-devops-with-copilot-autofix)
