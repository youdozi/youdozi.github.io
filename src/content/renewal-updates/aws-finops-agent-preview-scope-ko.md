---
updatedAt: "2026-12-13T07:53:09Z"
description: "가상의 청구 자료로 두 달의 계정 범위를 맞추고, 절감 추정액과 관측된 비용 감소액의 차이를 계산합니다."
---

예상 절감액을 검토하려면 청구 자료에서 같은 계정과 같은 비용 지표를 먼저 맞추세요. 아래 가상 사례에서는 월 100달러 절감 권고를 검토했고, 두 달의 청구 비용은 70달러 줄었습니다. 대상 계정 하나가 빠지면 전체 비용 비교를 보류합니다.

[6월 29일 날짜판](/ko/digest/2026-06-29/#1-aws-previews-finops-agent-for-cost-analysis-and-optimization)은 6월 28일 InfoQ 보도를 정리했습니다. AWS의 6월 9일 공지는 미리보기 제공 리전을 미국 동부(버지니아 북부)로 안내했고, 비용·사용량 데이터에서 GovCloud와 중국 리전을 제외했습니다. 12월 2일 후속 공지는 미리보기의 새 이름을 AWS Ops Agent for FinOps로 소개하고 관리 계정이나 위임 관리자 계정에서 조직의 멤버 계정 비용을 읽는 구성을 설명합니다. 팀이 검토하는 보고서의 실제 계정 범위는 별도로 대조해야 합니다. [InfoQ 보도](https://www.infoq.com/news/2026/06/aws-finops-agent/) · [6월 AWS 공지](https://aws.amazon.com/about-aws/whats-new/2026/06/aws-finops-agent-preview/) · [12월 AWS 공지](https://aws.amazon.com/about-aws/whats-new/2026/12/aws-ops-agent-finops/)

## 대상 계정 누락부터 확인하기

<figure><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 122" width="280" height="122" role="img" aria-label="대상 계정과 전후 월 비용 → 누락 → 보류 / 모두 있음 → 계산 → 비용 감소 및 추정액과의 차이." style="max-width:100%;height:auto;color:inherit"><title>대상 계정과 전후 월 비용 → 누락 → 보류 / 모두 있음 → 계산 → 비용 감소 및 추정액과의 차이.</title><rect x="1" y="1" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="22" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">대상 계정과 전후 월 비용</text><path d="M140 33v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="45" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="66" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">누락 → 보류 / 모두 있음 → 계산</text><path d="M140 77v10m-3-3 3 3 3-3" fill="none" stroke="currentColor" /><rect x="1" y="89" width="278" height="32" rx="5" fill="none" stroke="currentColor" /><text x="140" y="110" fill="currentColor" font-family="sans-serif" font-size="13" text-anchor="middle">비용 감소 및 추정액과의 차이</text></svg></figure>

`app`과 `data`가 비교 대상입니다. 두 달 모두 마감됐으며 통화, 리전·서비스 범위, 비용 지표와 크레딧·환불 처리 기준이 같다고 가정합니다. 코드가 검산하는 입력은 가상 월별 USD 비용과 한 권고의 월 100달러 추정액입니다. 계정 이름의 교집합으로 전후 자료가 모두 있는지 확인합니다.

```python
target = {"app", "data"}
before = {"app": 800, "data": 400}
after = {"app": 730, "data": 400}
estimated_monthly_savings = 100

def compare(current):
    missing = target - (before.keys() & current.keys())
    if missing:
        return f"hold: missing {', '.join(sorted(missing))}"

    cost_before = sum(before[account] for account in target)
    cost_after = sum(current[account] for account in target)
    cost_drop = cost_before - cost_after
    shortfall = estimated_monthly_savings - cost_drop
    return (f"before={cost_before} after={cost_after} "
            f"estimate={estimated_monthly_savings} drop={cost_drop} "
            f"shortfall={shortfall}")

print(compare(after))
print(compare({"app": 730}))
```

Python 3.13에서 실행한 결과입니다. 전체 비용은 1,200달러에서 1,130달러로 감소해 권고 추정액과의 차이는 30달러입니다. 두 번째 입력에서 `data`의 비용이 누락돼 전체 비교를 보류합니다.

```text
before=1200 after=1130 estimate=100 drop=70 shortfall=30
hold: missing data
```

AWS Cost Optimization Hub 문서에서 리소스 권고의 월 추정액은 비교 기간을 730시간으로 환산한 값입니다. 위의 70달러는 두 달 청구 비용의 차이입니다. 권고로 인한 절감액을 산정하려면 변경일, 사용량, 단가 및 할인 변화를 함께 확인해야 합니다. 예제는 로컬 숫자 검산이며 AWS 계정이나 제품 호출을 포함하지 않습니다. [AWS 월 절감액 추정 문서](https://docs.aws.amazon.com/cost-management/latest/userguide/coh-estimated-monthly-savings.html)
