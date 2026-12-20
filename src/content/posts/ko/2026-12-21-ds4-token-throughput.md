---
{
  "language": "ko",
  "translationKey": "2026-12-21-ds4-token-throughput",
  "routeSlug": "2026-12-21-ds4-token-throughput",
  "title": "ds4 벤치마크에서 65,536토큰 처리 시간이 37초나 달라지는 이유",
  "description": "M5 Max 공개 CSV를 Python으로 읽어 32개 구간의 프리필 시간을 계산합니다. 마지막 행의 속도를 전체 입력에 적용하면 생기는 오차와 생성 시간의 차이를 확인합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "ds4",
    "python",
    "llm",
    "benchmark"
  ],
  "kind": "post",
  "publishedAt": "2026-12-21T00:11:45+09:00",
  "reviewedAt": "2026-12-21",
  "reviewStatus": "source-audited",
  "reviewScope": "ds4의 공개 성능표와 CSV를 대조하고 Python 3.13.0으로 구간별 시간과 누락 검사를 재현했습니다.",
  "reviewSources": [
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md",
    "https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv"
  ]
}
---

긴 문서를 로컬 언어 모델에 넣으면 입력을 읽는 데 얼마나 걸릴까요? ds4의 M5 Max 성능표에서 65,536토큰을 마지막 행의 초당 398.50토큰으로 나누면 164.46초입니다. 그런데 **각 구간에서 처리한 토큰 수를 해당 구간의 속도로 나누고 시간을 더하면 127.19초**입니다. 두 계산에 같은 공개 데이터를 썼는데 37초 넘게 차이가 납니다.

## 마지막 행에서 실제로 읽은 토큰은 몇 개일까?

모델이 답을 생성하기 전에 입력을 처리하는 단계를 프리필(prefill)이라고 합니다. [ds4 벤치마크 설명](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/docs/PERFORMANCE.md)에 따르면 Flash Q2 기준 실험은 문맥을 2,048토큰씩 늘리면서 새로 추가한 구간의 속도를 기록합니다. [M5 Max 128GB 원본 CSV](https://github.com/antirez/ds4/blob/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv)에서 ctx_tokens는 누적 길이, prefill_tokens는 이번에 처리한 양입니다.

첫 행은 2,048 ÷ 790.18로 약 2.59초입니다. 마지막 행은 문맥이 63,488에서 65,536으로 늘어난 구간이므로 2,048 ÷ 398.50으로 약 5.14초입니다. 마지막 속도를 전체에 적용하면 앞부분도 같은 속도로 처리했다고 가정하게 됩니다.

![마지막 속도만 쓰면 164.46초이고 첫 구간 2.59초부터 마지막 구간 5.14초까지 합치면 127.19초입니다.](/assets/img/architecture/2026-12-21-ds4-token-throughput-ko.svg)

## Python으로 공개 CSV 다시 계산하기

빈 폴더에서 아래 명령으로 버전을 고정한 CSV를 받으세요. Python 코드를 같은 폴더에 audit.py로 저장하고 `python3 audit.py`를 실행합니다. 표준 라이브러리만 사용하므로 모델 가중치를 받을 필요가 없습니다.

```bash
curl -fsSLO https://raw.githubusercontent.com/antirez/ds4/dd23541a2df726dae82fbba1cbb4fb233a6e5f02/speed-bench/m5_max.csv
```

```python
import csv
from math import fsum

with open("m5_max.csv", encoding="utf-8", newline="") as f:
    rows = list(csv.DictReader(f))

total = 0
seconds = []
for r in rows:
    n = int(r["prefill_tokens"])
    rate = float(r["prefill_tps"])
    total += n
    if n <= 0 or rate <= 0 or total != int(r["ctx_tokens"]):
        raise ValueError("check intervals")
    seconds.append(n / rate)

if total != 65536:
    raise ValueError("incomplete sweep")
elapsed = fsum(seconds)
last = rows[-1]
generation = int(last["gen_tokens"]) / float(last["gen_tps"])
print("intervals", len(rows))
print(f"last rate only  {total / rate:.2f} s")
print(f"sum of times    {elapsed:.2f} s")
print(f"effective rate  {total / elapsed:.2f} t/s")
print(f"last generation {generation:.2f} s")
```

![Python이 32개 구간에서 계산한 프리필 127.19초, 평균 처리량 515.28토큰/초, 마지막 생성 4.63초입니다.](/assets/img/architecture/2026-12-21-ds4-token-throughput-terminal.png)

Python 3.13.0에서 전체 토큰 수를 반올림 전 시간 합계로 나누면 초당 515.28토큰이 나왔습니다. 구간마다 걸린 시간이 다르므로 속도 열의 단순 평균과 구별해야 합니다. 복사본에서 중간 행을 하나 지우면 check intervals, 끝부분을 자르면 incomplete sweep 오류로 계산이 멈췄습니다.

## 127.19초 뒤에 첫 답이 보일까?

이 수치는 공개된 처리량으로 복원한 프리필 시간의 합입니다. 마지막 행의 생성 속도는 초당 27.64토큰으로, 별도로 생성한 128토큰에 약 4.63초가 걸린다는 계산입니다. 첫 토큰이 나올 때까지 기다린 시간으로 해석하거나, 매 구간의 시험 출력을 한 번의 답변에 모두 더하면 안 됩니다.

이미 63,488토큰을 처리한 상태에서 마지막 구간만 이어 읽는다면 5.14초가 더 적절한 참고값입니다. 실제 요청 시간을 알고 싶다면 같은 모델과 양자화 설정에서 캐시 상태를 기록하고 요청부터 첫 토큰과 마지막 토큰까지 따로 재세요. 여기서는 모델을 실행하지 않았으며 가중치 로딩, 캐시 복원, 통신 시간은 측정하지 않았습니다.

[관련 실습 · Harness² 평가표에서 평균의 분모 확인하기](/ko/posts/2026-12-20-harness2-score-audit/)
