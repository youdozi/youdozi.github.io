---
updatedAt: "2026-12-13T09:37:53Z"
description: "포함 크레딧이 소진됐을 때 사용을 계속할 수 있는지는 비용 센터 풀, 추가 지출 정책, 종량제 예산을 함께 봐야 알 수 있습니다."
---

포함 크레딧이 소진됐을 때 사용을 계속할 수 있는지는 비용 센터 풀, 추가 지출 정책, 종량제 예산을 함께 봐야 알 수 있습니다. GitHub의 7월 2일 발표 당시 풀 설정은 REST API에서 제공됐고 설정 화면은 예고 상태였습니다. 8월 4일 GitHub는 Billing Preview 앱을 종료하고 청구 설정에서 사용량을 확인하도록 안내했습니다. 12월 확인한 문서는 비용 센터 홈에서 풀 한도와 소비량을 볼 수 있다고 설명합니다. 7월 7일에 출시된 청구 화면의 사용자별 예산 설정은 별도 기능입니다. [7월 2일 풀 발표](https://github.blog/changelog/2026-07-02-cost-centers-now-support-included-usage-caps) · [7월 7일 사용자별 예산](https://github.blog/changelog/2026-07-07-per-user-budgets-for-cost-centers-in-the-billing-ui/) · [8월 4일 앱 종료](https://github.blog/changelog/2026-08-04-retiring-the-copilot-billing-preview-app/) · [현재 예산 문서](https://docs.github.com/en/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets)

가상 비용 센터에 Business 라이선스 1개와 Enterprise 라이선스 1개가 있으면 문서 기준 포함분은 1,900 + 3,900 = 5,800 크레딧입니다. 한 달의 요청량을 5,600 또는 6,200으로 놓고 추가 사용을 허용하는 경우에만 강제 차단형 종량제 예산 3달러를 적용합니다. 크레딧당 1센트이면 6,200 중 5,800은 포함분, 300은 유료분, 100은 예산 초과로 남습니다. 추가 사용을 금지하면 400 전체가 차단됩니다. 실제 청구는 요청 단위와 사용자별·기업별 정책의 영향을 받습니다. 예제는 한 크레딧씩 차감하는 합산 모델입니다. [라이선스별 풀 계산](https://docs.github.com/en/copilot/concepts/billing-and-usage/organizations-and-enterprises/budgets) · [추가 사용 단가](https://docs.github.com/en/copilot/how-tos/manage-and-track-spending/manage-company-spending)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="요청량 → 포함분 우선 배정 → 허용 시 예산 적용 → 사용·차단량">
<title>요청량 → 포함분 우선 배정 → 허용 시 예산 적용 → 사용·차단량</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">요청량</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">포함분 우선 배정</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">허용 시 예산 적용</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">사용·차단량</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
pool = 1_900 + 3_900
budget_cents = 300
cents_per_credit = 1

for demand in (5_600, 6_200):
    for allow_overage in (False, True):
        included = min(demand, pool)
        excess = demand - included
        paid = min(excess, budget_cents // cents_per_credit) if allow_overage else 0
        print(demand, allow_overage, included, paid, excess - paid)
~~~

~~~text
5600 False 5600 0 0
5600 True 5600 0 0
6200 False 5800 0 400
6200 True 5800 300 100
~~~

[2026-07-03 한국어 날짜판의 해당 항목](/ko/digest/2026-07-03/#5-cost-centers-now-support-ai-credit-pools)
