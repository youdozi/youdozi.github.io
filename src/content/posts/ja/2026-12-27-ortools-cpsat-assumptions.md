---
{
  "language": "ja",
  "translationKey": "2026-12-27-ortools-cpsat-assumptions",
  "routeSlug": "2026-12-27-ortools-cpsat-assumptions",
  "title": "OR-Tools CP-SAT でシフト表のルールの衝突を見つける",
  "description": "シフト表が INFEASIBLE のとき、CP-SAT の仮定リテラルから衝突する勤務ルールを特定し、ルールを一つ緩和して解が得られるかを確かめます。",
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
  "reviewScope": "macOS 27.2.1（Apple M2、arm64）で CPython 3.13.0 と OR-Tools 9.15.6755 を使い、架空のシフト表の4ケースについてステータス、割り当て、衝突コアを確認しました。",
  "reviewSources": [
    "https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility",
    "https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto",
    "https://pypi.org/project/ortools/9.15.6755/"
  ]
}
---

シフト表を解いて `INFEASIBLE` が返ったとき、OR-Tools CP-SAT の仮定（assumptions）を使うと、どの勤務ルールを同時に適用すると解がなくなるかを絞り込めます。以下の例では、Ada を夜勤に入れるルールと、同じ日の夜勤を免除するルールが衝突します。Bo を日勤に入れるルールも有効にして実行しましたが、返されたコアに含まれたのは Ada の二つのルールだけでした。

## 仮定リテラルを勤務ルールに対応付ける

ある一日の日勤と夜勤に、Ada、Bo、Chen を割り当てます。各シフトの担当はちょうど一人で、一人が担当できるのは最大一シフトです。この二つの制約はすべての実行に適用します。その上で、`ada_covers_night`（Ada を夜勤に割り当てる）、`ada_off_night`（Ada の夜勤を免除する）、`bo_covers_day`（Bo を日勤に割り当てる）を個別に切り替えます。

![基本制約と使用する勤務ルールを入力し、有効なルールの仮定を追加してワーカー一つで解きます。解があれば割り当て、INFEASIBLE なら衝突するルール名、それ以外ならステータスだけを表示します。](/assets/img/architecture/2026-12-27-ortools-cpsat-assumptions-ja.svg)

図は一回の実行を示しています。コードでは有効なルールの組み合わせを変え、同じ流れを四回実行します。`OnlyEnforceIf` の Python での表記は `only_enforce_if(enabled)` で、リテラルが真のときだけ対応する制約を適用します。`add_assumptions` に渡した正リテラルは、その実行で真と仮定されます。無効なルールのリテラルはコードで明示的に偽に固定します。[公式トラブルシューティング](https://github.com/google/or-tools/blob/main/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility) · [v9.15 のドキュメント](https://github.com/google/or-tools/blob/v9.15/ortools/sat/docs/troubleshooting.md#using-assumptions-to-explain-infeasibility)

macOS 27.2.1（Apple M2、arm64）で、CPython 3.13.0 と OR-Tools 9.15.6755 を使って実行しました。コードを `roster.py` として保存し、同じディレクトリで次のコマンドを実行してください。[PyPI の 9.15.6755](https://pypi.org/project/ortools/9.15.6755/)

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

## 4ケースの実際の出力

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

通常の組み合わせでは Bo が日勤、Ada が夜勤を担当しました。Ada の二つのルールを同時に有効にすると `INFEASIBLE` になり、Bo の日勤ルールを加えてもコアは変わりませんでした。三つのうち `ada_covers_night` だけを無効にすると、Bo は日勤のままで、Chen が夜勤に入りました。

## コアを読み、ルールを変えて再確認する

このモデルには目的関数がなく、解が得られた二つのケースでは `OPTIMAL` が返りました。コードは `FEASIBLE` でも割り当てを読み出し、`INFEASIBLE` のときだけ `sufficient_assumptions_for_infeasibility()` を呼びます。`UNKNOWN` や `MODEL_INVALID` の場合は割り当てもコアも読み出しません。戻り値は仮定リテラルのインデックスです。この例は正リテラルだけを仮定に登録するため、`enabled.index` をキーにルール名を引けます。

コアに含まれる仮定だけを真としても、既存のハード制約の下では解がありません。シフトごとの必要人数と一人あたりの担当上限も衝突に関わり得ますが、仮定に登録していないためコアの項目には現れません。基本制約だけで解がない場合は、勤務ルールを緩和する前に基本制約を確認します。返された集合は衝突を説明するのに十分です。どの要素も取り除けないこと、要素数が最小であること、コアが一意であることは API で保証されません。v9.15 でコアを縮小する条件に合わせ、目的関数を置かず、ワーカーは一つにしました。[v9.15 のレスポンススキーマにあるコアの説明](https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto)

実際のシフト表では、返されたルール名から緩和する候補を選び、もう一度解きます。一つのコアを解消しても別の衝突が残る場合があります。実行確認は上記の環境と架空のシフト表4ケースに限ります。他のプラットフォームやバージョン、目的関数があるモデル、本番規模のデータは検証していません。
