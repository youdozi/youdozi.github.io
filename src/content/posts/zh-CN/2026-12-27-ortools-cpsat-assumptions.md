---
{
  "language": "zh-CN",
  "translationKey": "2026-12-27-ortools-cpsat-assumptions",
  "routeSlug": "2026-12-27-ortools-cpsat-assumptions",
  "title": "用 OR-Tools CP-SAT 找出排班规则冲突",
  "description": "排班模型返回 INFEASIBLE 时，把 CP-SAT 假设文字映射回排班规则，再放宽其中一条，重新求解以确认是否有解。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2，arm64）上用 CPython 3.13.0 和 OR-Tools 9.15.6755 验证了四种模拟排班场景的状态、排班结果和冲突核心。",
  "reviewSources": [
    "https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto",
    "https://pypi.org/project/ortools/9.15.6755/"
  ]
}
---

排班求解返回 `INFEASIBLE` 时，可以用 OR-Tools CP-SAT 的假设（assumptions）缩小排查范围，找出哪些排班规则同时生效时会导致无解。下面的例子中，一条规则要求 Ada 上夜班，另一条则要求她当天不上夜班。即使同时启用 Bo 的白班规则，返回的冲突核心也只包含 Ada 的这两条规则。

## 将假设文字对应到排班规则

给 Ada、Bo、Chen 安排一天的白班和夜班。每个班次恰好安排一人，每人最多上一班。这两条约束在每次求解时都适用。另有三条可单独启用或停用的规则：`ada_covers_night` 安排 Ada 上夜班，`ada_off_night` 要求 Ada 不上夜班，`bo_covers_day` 安排 Bo 上白班。

![输入基础约束和要启用的排班规则，添加对应假设并用一个工作线程求解。有解时输出排班，INFEASIBLE 时输出冲突规则名，其他情况只报告状态。](/assets/img/architecture/2026-12-27-ortools-cpsat-assumptions-zh-CN.svg)

图中展示了一次求解。代码更换启用的规则组合，按同样的流程运行四次。`OnlyEnforceIf` 在 Python 中写作 `only_enforce_if(enabled)`，只有当对应的文字为真时才强制执行约束。传给 `add_assumptions` 的正文字在本次求解中被假定为真。代码将停用规则对应的文字显式固定为假。[官方故障排查文档](https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility) · [v9.15 版文档](https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility)

示例在 macOS 27.2.1（Apple M2，arm64）上使用 CPython 3.13.0 和 OR-Tools 9.15.6755 运行。将代码保存为 `roster.py`，在同一目录中执行以下命令。[PyPI 上的 9.15.6755](https://pypi.org/project/ortools/9.15.6755/)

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

## 四种场景的实际输出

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

正常情况下，Bo 上白班，Ada 上夜班。同时启用 Ada 的两条规则时返回 `INFEASIBLE`，加上 Bo 的白班规则后，冲突核心也没有变化。三条规则中只停用 `ada_covers_night` 后，Bo 仍然上白班，Chen 接手夜班。

## 读取冲突核心并重新验证规则

这个模型没有目标函数，两种有解的场景都返回了 `OPTIMAL`。代码遇到 `FEASIBLE` 也会读取排班结果，只有在 `INFEASIBLE` 时才调用 `sufficient_assumptions_for_infeasibility()`。遇到 `UNKNOWN` 或 `MODEL_INVALID` 时，排班结果和冲突核心都不会读取。返回值是各假设文字的索引。示例中只把正文字注册为假设，因此可以用 `enabled.index` 查找对应的规则名。

只将核心中的假设设为真，在现有硬约束下，模型仍然无解。每个班次的人数要求和每人的班次上限也可能参与冲突，但由于没有注册为假设，它们不会作为条目出现在核心中。如果仅有基础约束时就已经无解，先检查这些约束，再考虑放宽排班规则。返回的集合足以说明一处冲突。API 不保证核心中每一项都不可删减，也不保证核心的元素个数最少或核心唯一。为符合 v9.15 缩减核心的条件，示例没有设置目标函数，并且只使用一个工作线程。[v9.15 响应定义中的冲突核心说明](https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto)

在实际排班中，可以根据返回的规则名选择一条规则放宽，再求解一次。消除一组冲突后，仍可能存在其他冲突。运行验证仅覆盖上述环境中的四种模拟场景，未验证其他平台或版本、带目标函数的模型以及生产规模的数据。
