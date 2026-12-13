---
updatedAt: "2026-12-13T09:37:53Z"
description: "AI 코드 검토의 예산을 잡을 때는 실행당 비용을 완료할 변경 요청 수와 한 요청당 실행 횟수에 곱합니다."
---

AI 코드 검토의 예산을 잡을 때는 실행당 비용을 완료할 변경 요청 수와 한 요청당 실행 횟수에 곱합니다. 한 번 실행할 때의 비용이 68% 줄어도 재검토가 늘면 월 청구는 같은 비율로 줄지 않습니다.

Cloudflare는 10월 19일 자사 검토 시스템에서 평균 실행 비용이 가장 비쌌던 2주간의 2.43달러에서 0.77달러로 내려갔다고 보고했습니다. 0.77달러는 코드 품질 검토에 높은 추론 강도를 적용한 조건의 값입니다. Cloudflare는 비용 절감분의 약 40%를 검토 도구의 코드 변경과 최적화에 돌렸습니다. 품질 결과는 검토 유형마다 달랐고, 작성자가 지적된 줄을 수정했다는 관찰만으로 지적이 정확했는지 확정할 수 없습니다. [Cloudflare의 비용 기준과 품질 검토](https://blog.cloudflare.com/obsessive-inference-optimization/)

가상 예산에서는 변경 요청 100건과 최초 검토 1회를 고정합니다. 실행당 2.50달러가 0.80달러가 되는 두 후보 모두 68% 절감입니다. 후보 A는 재검토 없이 총 80달러, 후보 B는 요청당 재검토가 두 번이라 총 240달러입니다. 기준 비용 250달러와 비교하면 총비용 절감률은 각각 68%와 4%입니다. 실행 기록에서 분모에 넣을 재시도와 사람의 재검토를 구분하고, 실제 비교에서는 변경 규모와 검토 유형을 맞춰 비용과 결과를 함께 봅니다.

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="136" viewBox="0 0 300 136" style="max-width:100%;height:auto" role="img" aria-label="변경 요청 수 → 실행당 비용·재검토 반영 → 총비용과 절감률">
<title>변경 요청 수 → 실행당 비용·재검토 반영 → 총비용과 절감률</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">변경 요청 수</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">실행당 비용·재검토 반영</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">총비용과 절감률</text>
</svg>
<figcaption>가상 표본의 처리 순서를 위에서 아래로 읽습니다.</figcaption>
</figure>

Python 3에서 아래 가상 입력을 실행한 결과입니다. 입력 데이터와 판정만 확인했습니다.

~~~python
changes = 100
baseline_cents = changes * 250
new_run_cents = 80

for reruns in (0, 2):
    total_cents = changes * (1 + reruns) * new_run_cents
    savings = (baseline_cents - total_cents) * 100 / baseline_cents
    print(reruns, f"${total_cents / 100:.2f}", f"{savings:.0f}%")
~~~

~~~text
0 $80.00 68%
2 $240.00 4%
~~~

[2026-10-20 한국어 날짜판의 해당 항목](/ko/digest/2026-10-20/#2-cutting-our-inference-bill-by-68-by-being-obsessive-about-optimization)
