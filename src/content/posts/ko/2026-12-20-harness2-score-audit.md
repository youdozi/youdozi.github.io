---
{
  "language": "ko",
  "translationKey": "2026-12-20-harness2-score-audit",
  "routeSlug": "2026-12-20-harness2-score-audit",
  "title": "AI 평가 점수가 50%에서 66.67%로 올랐는데 왜 순위가 뒤집힐까? Harness² 집계 실습",
  "description": "두 실험 모두 네 문제 중 세 문제를 채점했는데 공통 문제만 비교하자 순위가 바뀌었습니다. Python으로 미채점과 0점을 구별하고 평가 대상이 같은지 확인합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "harness2",
    "python",
    "benchmark",
    "testing"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:49:23+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Harness²의 평균 계산을 소스에서 확인하고 Python 3.13.0으로 가상 실험 두 건을 비교했습니다.",
  "reviewSources": [
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111",
    "https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume"
  ]
}
---

에이전트 설정을 바꾼 뒤 평균 점수가 50.00%에서 66.67%로 올랐습니다. 새 설정을 채택해도 될까요? **두 실험에서 채점한 문제 수가 같아도 문제 ID가 다르면 판단을 보류하세요.** 아래 가상 실험에서 두 설정이 모두 채점받은 문제만 남기면 기존 설정 A가 75.00%, 새 설정 B가 50.00%입니다.

## 평균을 내기 전에 분모에 들어간 문제 확인하기

[Google Research의 Harness²](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/README.md)는 프롬프트와 도구, 메모리처럼 모델이 에이전트로 작동하도록 돕는 구성을 개선하는 프로젝트입니다. 이 글에서는 결과 보고서에서 부분 점수 평균을 구하는 부분만 살펴봅니다.

[공식 집계 함수](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/harness2/core/report.py#L80-L111)는 실행 모드와 k 값별로 행을 묶고, 채점된 행의 frac 평균에 100을 곱합니다. 채점하지 못한 행은 따로 셉니다. 따라서 채점 결과가 0이라면 평균에 포함해야 합니다. 아래에서는 문제당 한 행을 가정하고 미채점을 None으로 표시합니다. 공통 ID를 추려 다시 계산하는 단계는 비교를 위해 추가했습니다.

![A는 t1·t2·t3에서 50%, B는 t1·t2·t4에서 66.67%이고 공통 문제 t1·t2에서는 A가 75%, B가 50%입니다.](/assets/img/architecture/2026-12-20-harness2-score-audit-ko.svg)

## Python으로 순위가 바뀌는 조건 재현하기

아래 코드를 audit.py로 저장한 뒤 `python3 audit.py`를 실행하세요. Python 표준 라이브러리만 사용합니다. 값은 0부터 1까지의 부분 점수이며 실제 모델의 성적과는 무관합니다.

```python
from statistics import mean

a = {"t1": 1,    "t2": 0.5,  "t3": 0,    "t4": None}
b = {"t1": 0.75, "t2": 0.25, "t3": None, "t4": 1}

def graded(run):
    return {k for k, v in run.items() if v is not None}

def score(run, ids):
    if not ids:
        return "N/A"
    return f"{100 * mean(run[k] for k in sorted(ids)):.2f}%"

common = graded(a) & graded(b)
for name, run in [("A", a), ("B", b)]:
    ids = graded(run)
    print(name, sorted(ids), score(run, ids))
print("shared", sorted(common))
print("A", score(a, common), "B", score(b, common))
```

![Python 실행 결과에서 실험별 채점 ID 세 개와 공통 ID 두 개, 두 방식의 평균을 확인할 수 있습니다.](/assets/img/architecture/2026-12-20-harness2-score-audit-terminal.png)

Python 3.13.0에서 A는 t3의 0점을 포함해 1.5 ÷ 3으로 계산됐습니다. B는 t3 대신 만점인 t4가 들어가 2 ÷ 3이 됐습니다. 두 실험에서 모두 채점한 t1과 t2를 보면 B의 점수는 각각 0.25씩 낮습니다. B의 전체 평균이 높아진 이유를 문제별로 확인할 수 있습니다.

## 공통 문제에서 이기면 채택해도 될까?

공통 문제는 네 개 중 두 개뿐입니다. 특히 어려운 문제에서만 채점이 실패했다면 남은 두 문제로 전체 성능을 판단하기 어렵습니다. 코드에서 `if v`를 쓰면 0점인 t3까지 빠져 A의 평균이 75%로 부풀려집니다. `is not None`으로 0을 보존하고, 공통 문제가 없을 때 N/A가 나오는지도 확인했습니다.

보고서에 평균과 함께 채점 수, 미채점 ID, 공통 문제 수를 남기세요. 이 사례에서 먼저 살펴볼 대상은 A의 t4와 B의 t3입니다. [공식 재개 안내](https://github.com/google-research/harness2/blob/6868817518876de8fd170c6a8354daca273b6191/docs/EXPERIMENTS.md#results-and-resume)에 따르면 같은 명령을 반복해 실행을 재개할 수 있습니다. 모델이나 문제 구성을 바꿀 때는 HARNESS2_RUNS_DIR을 새 경로로 지정하세요. 이 실습에서는 실제 에이전트 실행이나 재개 동작을 시험하지 않았습니다.

[함께 읽기 · jcode 로그에서 0과 누락 구별하기](/ko/posts/2026-12-20-jcode-ndjson-stream/)
