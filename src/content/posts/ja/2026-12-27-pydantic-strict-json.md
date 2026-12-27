---
{
  "language": "ja",
  "translationKey": "2026-12-27-pydantic-strict-json",
  "routeSlug": "2026-12-27-pydantic-strict-json",
  "title": "同じJSONでもPydanticのstrict=Trueで結果が変わるのはなぜか",
  "description": "Pydantic 2.12.5で同じイベントのJSONを直接検証する場合と、json.loadsを経由する場合を比べます。日付とUUIDの型や、整数フィールドに文字列や真偽値を渡したときのエラーを確認します。",
  "categories": [
    "python"
  ],
  "tags": [
    "python",
    "pydantic",
    "json",
    "validation"
  ],
  "kind": "post",
  "publishedAt": "2026-12-27T22:56:44+09:00",
  "reviewedAt": "2026-12-27",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）でCPython 3.13.0、Pydantic 2.12.5、pydantic-core 2.41.5を使い、JSONとPython入力を厳格モードで検証した結果とエラーコードを再現しました。",
  "reviewSources": [
    "https://pydantic.dev/docs/validation/latest/concepts/strict_mode/",
    "https://github.com/pydantic/pydantic/releases/tag/v2.12.5",
    "https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter",
    "https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/"
  ]
}
---

Pydantic v2では、`strict=True`で受け付ける入力が検証APIによって変わります。イベントのJSONをそのまま`model_validate_json()`に渡すと、日付とUUIDの文字列はそれぞれ`date`と`UUID`に変換されます。同じJSONを`json.loads()`でデコードしてから`model_validate()`に渡すと、両方のフィールドで型エラーが発生します。後者のAPIには日付もUUIDもPythonの`str`として渡るため、Python入力向けの厳格モードのルールが適用されます。[Pydanticの厳格モードのドキュメント](https://pydantic.dev/docs/validation/latest/concepts/strict_mode/)

## 同じJSONテキストを2通りの経路で検証する

![同じJSONテキストを2つの経路でstrict=Trueで検証します。model_validate_jsonはdate、UUID、intを持つEventを返します。json.loadsがstr、str、intを持つdictを作り、続くmodel_validateはdayにdate_type、event_idにis_instance_ofのエラーを出します。](/assets/img/architecture/2026-12-27-pydantic-strict-json-ja.svg)

図は`count`が整数の`2`である元の入力を示しています。以下のコードは図の2つの経路を実行し、日付とUUIDを変換済みの辞書や、`count`だけを変更した入力でも結果を比べます。

macOS 27.2.1（Apple M2）でCPython 3.13.0、Pydantic 2.12.5、pydantic-core 2.41.5を使って実行しました。コマンドの実行には`uv`が必要です。コードを`event.py`として保存し、同じディレクトリでコマンドを実行してください。[Pydantic 2.12.5のリリースノート](https://github.com/pydantic/pydantic/releases/tag/v2.12.5)

```bash
uv venv --python 3.13.0 .venv
uv pip install --python .venv/bin/python 'pydantic==2.12.5' 'pydantic-core==2.41.5'
.venv/bin/python event.py
```

```python
import json
from datetime import date
from uuid import UUID

from pydantic import BaseModel, ValidationError


class Event(BaseModel):
    day: date
    event_id: UUID
    count: int


def show(label, validate, data):
    try:
        event = validate(data, strict=True)
    except ValidationError as exc:
        print(label, [(e["loc"], e["type"]) for e in exc.errors()])
    else:
        values = (event.day, event.event_id, event.count)
        print(label, tuple(type(v).__name__ for v in values))


raw = """{
  "day": "2026-12-27",
  "event_id": "550e8400-e29b-41d4-a716-446655440000",
  "count": 2
}"""
decoded = json.loads(raw)
native = {
    "day": date.fromisoformat(decoded["day"]),
    "event_id": UUID(decoded["event_id"]),
    "count": decoded["count"],
}

show("JSON", Event.model_validate_json, raw)
print("json.loads", tuple(type(v).__name__ for v in decoded.values()))
show("decoded dict", Event.model_validate, decoded)
show("native dict", Event.model_validate, native)

for count in ("2", True):
    print(f"count={count!r}")
    show("JSON", Event.model_validate_json, json.dumps({**decoded, "count": count}))
    show("native dict", Event.model_validate, {**native, "count": count})
```

実際の出力です。成功した呼び出しは`day`、`event_id`、`count`の順に型名を表示し、失敗した呼び出しは`ValidationError.errors()`から取り出したフィールドの位置とエラーコードを表示します。

```text
JSON ('date', 'UUID', 'int')
json.loads ('str', 'str', 'int')
decoded dict [(('day',), 'date_type'), (('event_id',), 'is_instance_of')]
native dict ('date', 'UUID', 'int')
count='2'
JSON [(('count',), 'int_type')]
native dict [(('count',), 'int_type')]
count=True
JSON [(('count',), 'int_type')]
native dict [(('count',), 'int_type')]
```

## 日付とUUIDの文字列は通るのに、なぜ「2」という文字列は通らないのか

JSONには日付やUUID専用の型がないため、この入力ではどちらも文字列で表します。JSONの厳格モードでは、例の有効な日付とUUIDの文字列が対応するPythonの型に変換されます。Python入力の厳格モードでは、同じ`str`が拒否され、あらかじめ組み立てた`date`と`UUID`のインスタンスが受け付けられます。[2.12の厳格モードのドキュメントにある日付の例](https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter)

`count`の整数`2`はどちらの経路でも通ります。文字列`"2"`とJSONの真偽値`true`（Pythonでは`True`）は、日付とUUIDが有効でも、どちらの経路でも`int_type`になります。2.12の変換表では、UUIDの文字列はJSONの厳格モードで許可され、厳格な`int`検証では文字列と真偽値が許可されません。`date` ← `str`の行にはJSONの厳格モードで許可されるという表示がなく、日付の挙動は上の厳格モードの例と実行結果で確認できます。[Pydantic 2.12の変換表](https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/)

## 入力の境界ではどのAPIを使うか

未処理のJSONを受け取る仕様なら、`model_validate_json(raw, strict=True)`でJSONとしての表現を検証します。呼び出し元がすでにPythonオブジェクトを渡す場合は、`model_validate(data, strict=True)`を使います。その境界で日付やUUIDの文字列も受け付けるなら、どの段階で変換するかを明示してください。

テストでは本番のコードが実際に受け取る形式を渡します。JSONを受け取る境界では、元のテキストを渡し、検証後のフィールドの値と型を確認します。Pythonオブジェクトを受け取る境界では、`date`と`UUID`のインスタンスが通り、同じフィールドが文字列の辞書は拒否されることを確認します。両方の経路を提供する場合は、`"2"`と`true`または`True`がそれぞれ`count`の`int_type`エラーになることも確認してください。
