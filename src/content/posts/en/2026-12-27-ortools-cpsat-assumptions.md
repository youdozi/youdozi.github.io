---
{
  "language": "en",
  "translationKey": "2026-12-27-ortools-cpsat-assumptions",
  "routeSlug": "2026-12-27-ortools-cpsat-assumptions",
  "title": "Finding conflicting roster rules with OR-Tools CP-SAT",
  "description": "When a roster is INFEASIBLE, map CP-SAT assumption literals back to the scheduling rules and solve again after relaxing one rule.",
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
  "reviewScope": "Checked statuses, assignments, and conflict cores for four synthetic roster cases on macOS 27.2.1 (Apple M2, arm64) with CPython 3.13.0 and OR-Tools 9.15.6755.",
  "reviewSources": [
    "https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto",
    "https://pypi.org/project/ortools/9.15.6755/"
  ]
}
---

When a roster solve returns `INFEASIBLE`, OR-Tools CP-SAT assumptions can narrow down which scheduling rules make a solution impossible when applied together. In this example, one rule assigns Ada to the night shift and another gives her the night off. The returned core contained those two rules even when Bo's day assignment was also active.

## Map assumption literals to scheduling rules

Assign Ada, Bo, and Chen to day and night shifts for a single day. Each shift needs exactly one person, and each person can work at most one shift. These two constraints apply in every run. Three rules can be switched on or off independently: `ada_covers_night` assigns Ada to the night shift, `ada_off_night` gives her the night off, and `bo_covers_day` assigns Bo to the day shift.

![Start with the base constraints and selected roster rules. Add one assumption per active rule and solve with one worker. Print the assignments if there is a solution, the rule names for INFEASIBLE, or just the status otherwise.](/assets/img/architecture/2026-12-27-ortools-cpsat-assumptions-en.svg)

The diagram shows one run. The code follows the same path four times with different combinations of active rules. The Python spelling of `OnlyEnforceIf`, `only_enforce_if(enabled)`, enforces the attached constraint only when its literal is true. `add_assumptions` supplies the positive literals that the solver assumes true for that run. The code explicitly fixes the literals for inactive rules to false. [Official troubleshooting guide](https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility) · [v9.15 guide](https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility)

The example ran on macOS 27.2.1 (Apple M2, arm64) with CPython 3.13.0 and OR-Tools 9.15.6755. Save the code as `roster.py` and run these commands in the same directory. [9.15.6755 on PyPI](https://pypi.org/project/ortools/9.15.6755/)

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

## Observed output for the four cases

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

The normal case assigned Bo to the day shift and Ada to the night shift. Enabling both Ada rules returned `INFEASIBLE`. Adding Bo's day rule left the core unchanged. Turning off just `ada_covers_night` with the other two rules still active kept Bo on days and gave Chen the night shift.

## Read the core and test a rule change

This model has no objective function and returned `OPTIMAL` in both cases with a solution. The code reads assignments for `FEASIBLE` as well and calls `sufficient_assumptions_for_infeasibility()` only for `INFEASIBLE`. For `UNKNOWN` or `MODEL_INVALID`, it reads neither assignments nor a core. The returned values are assumption literal indices. This example uses only positive literals as assumptions, so it looks up each rule name by `enabled.index`.

The assumptions in the core alone are enough to make the model infeasible under the existing hard constraints. The staffing and per-person shift limits can contribute to a conflict, but they never appear as core entries because they are outside the assumptions list. If the base constraints alone are infeasible, check them before relaxing scheduling rules. The returned set is sufficient to explain a conflict. The API guarantees neither that every member is essential nor that the core has the fewest members or is unique. This example uses one worker and no objective to match the conditions for core reduction in v9.15. [Core field in the v9.15 response schema](https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto)

For a real roster, use the returned names to pick a rule to relax and solve again. Resolving one core can leave other conflicts. The execution check covered the four synthetic cases in the environment above. It did not cover other platforms or versions, models with an objective function, or production-scale data.
