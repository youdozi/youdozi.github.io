---
{
  "language": "ko",
  "translationKey": "2026-12-27-ortools-cpsat-assumptions",
  "routeSlug": "2026-12-27-ortools-cpsat-assumptions",
  "title": "OR-Tools CP-SAT에서 충돌하는 근무표 규칙 찾기",
  "description": "근무표가 INFEASIBLE일 때 CP-SAT의 가정 리터럴을 규칙 이름에 연결해 충돌을 좁히고, 규칙 하나를 해제해 해가 생기는지 확인합니다.",
  "categories": [
    "python"
  ],
  "tags": [
    "python",
    "or-tools",
    "cp-sat",
    "scheduling"
  ],
  "kind": "post",
  "publishedAt": "2026-12-27T23:54:03+09:00",
  "reviewedAt": "2026-12-27",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(Apple M2, arm64)에서 CPython 3.13.0과 OR-Tools 9.15.6755로 합성 근무표 네 경우의 상태, 배정 및 충돌 코어를 확인했습니다.",
  "reviewSources": [
    "https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto",
    "https://pypi.org/project/ortools/9.15.6755/"
  ]
}
---

근무표를 풀다가 `INFEASIBLE`이 나오면, OR-Tools CP-SAT의 가정(assumptions)을 써서 어떤 업무 규칙을 함께 적용했을 때 해가 사라지는지 좁힐 수 있습니다. 아래 예제에서는 Ada에게 야간 근무를 맡기는 규칙과 그날 야간 휴무를 보장하는 규칙이 충돌합니다. Bo의 주간 배정 규칙을 함께 켜도 결과에는 Ada의 두 규칙만 들어갔습니다.

## 가정 리터럴을 업무 규칙에 연결하기

하루의 주간·야간 교대에 Ada, Bo, Chen을 배정합니다. 각 교대에는 정확히 한 명이 필요하고, 한 사람은 최대 한 교대에 들어갈 수 있습니다. 이 두 제약은 모든 실행에 적용됩니다. 그 위에 `ada_covers_night`(Ada 야간 배정), `ada_off_night`(Ada 야간 휴무), `bo_covers_day`(Bo 주간 배정)를 각각 켜고 끌 수 있게 만듭니다.

![기본 제약과 사용할 업무 규칙을 입력하고, 규칙별 가정을 추가해 워커 하나로 풉니다. 해가 있으면 배정을, INFEASIBLE이면 충돌 규칙 이름을, 그 외에는 상태만 보고합니다.](/assets/img/architecture/2026-12-27-ortools-cpsat-assumptions-ko.svg)

그림은 한 번의 실행을 보여 줍니다. 코드는 활성 규칙 조합을 바꾸며 같은 흐름을 네 번 실행합니다. `OnlyEnforceIf`의 Python 표기인 `only_enforce_if(enabled)`는 리터럴이 참일 때만 연결된 제약을 강제합니다. `add_assumptions`에 넘긴 양의 리터럴은 이번 풀이에서 참으로 가정합니다. 사용하지 않는 규칙의 리터럴은 코드에서 명시적으로 거짓으로 고정합니다. [공식 문제 해결 문서](https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility) · [v9.15 문서](https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility)

macOS 27.2.1(Apple M2, arm64), CPython 3.13.0, OR-Tools 9.15.6755에서 실행했습니다. 코드를 `roster.py`로 저장한 뒤 같은 디렉터리에서 실행하세요. [PyPI의 9.15.6755 배포본](https://pypi.org/project/ortools/9.15.6755/)

```bash
uv venv --python 3.13.0 .venv
uv pip install --python .venv/bin/python 'ortools==9.15.6755'
.venv/bin/python roster.py
```

```python
from ortools.sat.python import cp_model


def diagnose(label, active_rules):
    staff = ("Ada", "Bo", "Chen")
    shifts = ("day", "night")
    model = cp_model.CpModel()
    works = {
        (person, shift): model.new_bool_var(f"{person}_{shift}")
        for person in staff
        for shift in shifts
    }
    for shift in shifts:
        model.add_exactly_one(works[person, shift] for person in staff)
    for person in staff:
        model.add_at_most_one(works[person, shift] for shift in shifts)

    rules = {
        "ada_covers_night": works["Ada", "night"] == 1,
        "ada_off_night": works["Ada", "night"] == 0,
        "bo_covers_day": works["Bo", "day"] == 1,
    }
    assumptions = []
    rule_by_index = {}
    for name, constraint in rules.items():
        enabled = model.new_bool_var(name)
        model.add(constraint).only_enforce_if(enabled)
        if name in active_rules:
            assumptions.append(enabled)
            rule_by_index[enabled.index] = name
        else:
            model.add(enabled == 0)
    model.add_assumptions(assumptions)

    solver = cp_model.CpSolver()
    solver.parameters.num_workers = 1
    status = solver.solve(model)
    print(f"{label}: {solver.status_name(status)}")
    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        for shift in shifts:
            assigned = next(p for p in staff if solver.value(works[p, shift]))
            print(f"  {shift}={assigned}")
    elif status == cp_model.INFEASIBLE:
        core = solver.sufficient_assumptions_for_infeasibility()
        print("  core:", sorted(rule_by_index[index] for index in core))
    else:
        print("  no schedule or conflict core available")


diagnose("normal", {"ada_covers_night", "bo_covers_day"})
diagnose("conflict", {"ada_covers_night", "ada_off_night"})
diagnose("with unrelated rule", {"ada_covers_night", "ada_off_night", "bo_covers_day"})
diagnose("relaxed", {"ada_off_night", "bo_covers_day"})
```

## 네 가지 조합의 실제 출력

```text
normal: OPTIMAL
  day=Bo
  night=Ada
conflict: INFEASIBLE
  core: ['ada_covers_night', 'ada_off_night']
with unrelated rule: INFEASIBLE
  core: ['ada_covers_night', 'ada_off_night']
relaxed: OPTIMAL
  day=Bo
  night=Chen
```

정상 조합에서는 Bo가 주간, Ada가 야간을 맡았습니다. Ada의 두 규칙을 함께 켜면 `INFEASIBLE`이었고, 여기에 Bo의 주간 규칙을 추가해도 코어는 그대로였습니다. 세 규칙 중 `ada_covers_night`만 끄자 Bo는 주간에 남고 Chen이 야간을 맡았습니다.

## 코어를 읽고 규칙을 다시 검증하기

목적 함수가 없는 이 모델은 해를 찾은 두 경우에 `OPTIMAL`을 반환했습니다. 코드는 `FEASIBLE`에서도 배정을 읽고, `INFEASIBLE`일 때만 `sufficient_assumptions_for_infeasibility()`를 호출합니다. `UNKNOWN`이나 `MODEL_INVALID`에서는 배정과 코어를 읽지 않습니다. 반환된 값은 가정 리터럴의 인덱스입니다. 예제는 양의 리터럴만 가정에 등록하므로 `enabled.index`를 키로 규칙 이름을 찾습니다.

코어에 들어 있는 가정만 참으로 두어도 기존 하드 제약 아래에서는 해가 없습니다. 가정으로 등록하지 않은 교대 인원·개인별 교대 상한은 모순에 기여할 수 있지만 코어의 항목에는 들어가지 않습니다. 기본 제약만으로도 해가 없다면 업무 규칙을 완화하기 전에 그 제약을 점검하세요. 반환된 집합은 충돌을 설명하기에 충분합니다. 그중 어떤 항목도 더 뺄 수 없는지, 원소 수가 가장 적은지, 다른 코어가 존재하는지는 API가 보장하지 않습니다. v9.15의 코어 축소가 적용되는 조건에 맞춰 목적 함수 없이 워커를 하나만 사용했습니다. [v9.15 응답 스키마의 코어 설명](https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto)

실제 근무표에서는 반환된 규칙 이름을 보고 완화할 후보를 고른 뒤 다시 푸세요. 코어 하나를 해소해도 다른 충돌이 남을 수 있습니다. 실행 검증 범위는 위 환경의 합성 근무표 네 경우이며, 다른 플랫폼·버전과 목적 함수가 있는 모델, 운영 규모 데이터는 검증하지 않았습니다.
