---
updatedAt: "2026-12-12T15:11:43Z"
description: "GitHub Enterprise Cloud에서 팀 이동, 사용자 직접 할당과 개인 예산이 AI 크레딧 예산 적용과 비용 귀속에 미치는 영향을 예시로 살펴봅니다."
---

## 팀이 바뀌면 어떤 예산이 적용되나

GitHub Enterprise Cloud에서 기업 팀을 비용 센터에 연결했다면, 팀원이 옮길 때 그 사용자가 적용받는 비용 센터의 사용자별 예산도 바뀔 수 있습니다. 이동을 확인할 때는 팀 이름 외에 사용자 직접 할당과 개인 예산을 함께 봐야 합니다. 아래는 7월 7일 발표를 바탕으로, 후속 공식 문서의 예산 우선순위와 실제 청구 귀속 규칙을 적용한 사례입니다. [7월 7일 변경 기록](https://github.blog/changelog/2026-07-07-per-user-budgets-for-cost-centers-in-the-billing-ui) · [GitHub 예산 문서](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets)

가령 Copilot을 쓰는 민지가 플랫폼 팀에서 제품 팀으로 옮긴다고 가정합니다. 두 기업 팀이 각각 다른 비용 센터에 속하고, 사용자별 월 예산 설정값은 플랫폼 30달러, 제품 15달러입니다. 다음 금액은 적용되는 설정값이며 이동 직후의 잔여 한도나 실제 청구액을 뜻하지 않습니다.

| 이동 후 조건 | 사용자별 예산의 예상 적용 |
| --- | --- |
| 제품 팀을 통해서만 비용 센터에 속함 | 제품 비용 센터의 사용자별 예산 15달러 |
| 민지를 플랫폼 비용 센터에 직접 할당한 상태 | 직접 할당이 팀 소속보다 우선해 플랫폼의 사용자별 예산 30달러 |
| 제품 비용 센터에 속하며 민지 개인의 예산 25달러도 설정됨 | 범위가 더 좁은 개인 예산 25달러 |
| 두 센터에서 모두 빠졌으며 개인 예산도 없음 | 조직 등 다른 경로로 비용 센터가 적용되는지 확인합니다. 비용 센터 사용자별 예산이 없으면 설정된 공통 사용자별 예산을 적용합니다. |

두 센터에 속한 기업 팀을 모두 유지하면 직접 할당이 없는 경우 먼저 만들어진 팀에 따라 비용이 귀속됩니다. 또 이번 결제 주기에 플랫폼 센터에 귀속된 사용분은 이동 후에도 그 센터에 남습니다. 사용 이력이 있는 사람이 이전 예산의 사용자 목록에 보일 수 있으므로, 현재 구성원 수와 이번 주기의 사용 이력 목록을 구분해서 읽으세요. [비용 센터 귀속 규칙](https://docs.github.com/en/enterprise-cloud@latest/billing/reference/cost-center-allocation) · [비용 센터 예산의 사용자 표시 규칙](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets#when-users-appear-in-a-cost-center-user-level-budget)

## 개인 사용 한도와 팀 초과 지출 상한

사용자별 예산은 포함분과 종량제 사용을 합쳐 한 사람의 AI 크레딧 소비를 제한하며, 한도에 닿으면 사용을 중지합니다. 비용 센터 전체 예산은 해당 센터의 종량제 요금을 제한합니다. 예를 들어 제품 센터의 추가 AI 크레딧 지출을 월 100달러에서 막으려면 센터 전체에 AI 크레딧 예산을 만들고 `Stop usage when budget limit is reached`를 켭니다. 민지가 개인 한도에 먼저 닿으면 센터 예산에 여유가 있어도 그 개인의 사용은 중지됩니다. 반대로 적용되는 센터 또는 상위 종량제 한도를 먼저 소진하면 개인 한도가 남아도 초과 사용이 막힐 수 있습니다. [사용량 기반 예산의 적용 방식](https://docs.github.com/en/enterprise-cloud@latest/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets) · [비용 센터 예산 설정 안내](https://docs.github.com/en/enterprise-cloud@latest/billing/tutorials/control-costs-at-scale#3-set-budgets-to-control-additional-spending)

이동 전후에는 결제 화면의 비용 센터 리소스에서 기업 팀과 사용자 직접 할당을 대조합니다. 이어 해당 사용자의 개인 예산과 센터의 사용자별 예산을 확인하고, 상세 사용량 보고서의 `cost_center_name`에서 이동 이후 기록이 어느 센터에 잡히는지 볼 수 있습니다. 실제 기업 계정에서 이동이나 한도 도달을 시험한 결과는 이 예시에 포함하지 않았습니다. [비용 센터 운영 안내](https://docs.github.com/en/enterprise-cloud@latest/billing/tutorials/control-costs-at-scale) · [청구 귀속 확인 방법](https://docs.github.com/en/enterprise-cloud@latest/billing/reference/cost-center-allocation#understanding-cost-center-usage-and-attribution)

[7월 8일 다이제스트의 GitHub 예산 정정 요약](/ko/digest/2026-07-08/#3-per-user-budgets-for-cost-centers-in-the-billing-ui)
