---
updatedAt: "2026-12-13T09:42:46Z"
description: "Copilot 클라우드 에이전트의 모델을 비교할 때는 같은 요구사항을 완료하는 데 든 실행을 한 묶음으로 보세요."
---

Copilot 클라우드 에이전트의 모델을 비교할 때는 같은 요구사항을 완료하는 데 든 실행을 한 묶음으로 보세요. GitHub의 2026년 5월 18일 공지는 Claude Haiku 4.5와 GPT-5.4-mini에 각각 0.33x를 표시했습니다. 6월 11일 사용량 보고서 공지는 6월 1일부터 AI 크레딧이 기본 과금 단위가 됐다고 설명합니다. 7월 2일 비용 센터 풀 공지는 Enterprise Cloud의 Business·Enterprise 포함 크레딧 배분을 다룹니다. 세 시점의 기록을 같은 가격표로 합치면 어떤 실행이 어떤 단위로 집계됐는지 놓치게 됩니다. [5월 18일 모델 공지](https://github.blog/changelog/2026-05-18-copilot-cloud-agent-fast-cost-efficient-models-for-simple-tasks) · [6월 11일 청구 기록 안내](https://github.blog/changelog/2026-06-11-ai-usage-report-updates/) · [7월 2일 풀 공지](https://github.blog/changelog/2026-07-02-cost-centers-now-support-included-usage-caps/) · [포함 크레딧과 초과 사용](/ko/digest/2026-07-03-copilot-credit-pools-and-additional-spending/)

[날짜판 해당 항목](/ko/digest/2026-05-19/#2-copilot-cloud-agent-fast-cost-efficient-models-for-simple-tasks)

## 재실행이 포함된 가상 비교

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="같은 변경의 가상 실행 기록 → 실행 횟수에 가상 배수 적용 → 완료 건별 가중치 합계" style="max-width:100%;height:auto;color:inherit"><title>같은 변경의 가상 실행 기록 → 실행 횟수에 가상 배수 적용 → 완료 건별 가중치 합계</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">같은 변경의 가상 실행 기록</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">실행 횟수에 가상 배수 적용</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">완료 건별 가중치 합계</text></svg><figcaption>1회마다 가상 단위 1개를 가정하고 수락까지의 실행을 합산합니다.</figcaption></figure>

~~~python
from decimal import Decimal

runs = [("baseline", 1, "1.00"), ("smaller model", 4, "0.33")]
for model, attempts, multiplier in runs:
    weighted = attempts * Decimal(multiplier)
    print(f"{model}: {weighted:.2f} illustrative units")
~~~

표본을 `copilot-cloud-agent-model-multipliers.py`로 저장하고 `python3 copilot-cloud-agent-model-multipliers.py`로 실행합니다. Python 3.13에서 실행한 결과입니다.

~~~text
baseline: 1.00 illustrative units
smaller model: 1.32 illustrative units
~~~

가상 예에서 기본 모델은 한 번에 수락됐고 작은 모델은 세 번 재실행해 네 번째에 수락됐습니다. 0.33이라는 배수는 그대로인데 실행 수가 늘어 합계가 역전됩니다. 예제 값은 청구서·크레딧·실제 모델 평가 결과와 별개입니다. 실무에서는 작업 ID, 실행 ID와 모델, 수락 기준, 검토 시간, 당시 청구 단위를 함께 남기세요.
