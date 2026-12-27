---
{
  "language": "en",
  "translationKey": "2026-12-27-pydantic-strict-json",
  "routeSlug": "2026-12-27-pydantic-strict-json",
  "title": "Why the same JSON gives different results with Pydantic strict=True",
  "description": "Validate the same event JSON directly and after json.loads in Pydantic 2.12.5. See the resulting date and UUID types and the errors when an integer field receives a string or boolean.",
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
  "reviewScope": "Reproduced strict JSON and Python validation results and error codes on macOS 27.2.1 (Apple M2) with CPython 3.13.0, Pydantic 2.12.5, and pydantic-core 2.41.5.",
  "reviewSources": [
    "https://pydantic.dev/docs/validation/latest/concepts/strict_mode/",
    "https://github.com/pydantic/pydantic/releases/tag/v2.12.5",
    "https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter",
    "https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/"
  ]
}
---

In Pydantic v2, the validation API determines which inputs `strict=True` accepts. Pass an event’s JSON directly to `model_validate_json()` and it converts the date and UUID strings to `date` and `UUID`. Pass the same JSON through `json.loads()` first and `model_validate()` raises a type error for each field. The second call receives Python `str` values for the date and UUID, so it applies the strict rules for Python input. [Pydantic strict mode documentation](https://pydantic.dev/docs/validation/latest/concepts/strict_mode/)

## Validate the same JSON text both ways

![Both paths validate the same JSON text with strict=True. model_validate_json returns an Event containing date, UUID, and int values. json.loads produces a dict containing str, str, and int, then model_validate reports date_type for day and is_instance_of for event_id.](/assets/img/architecture/2026-12-27-pydantic-strict-json-en.svg)

The diagram shows the original payload with `count` set to the integer `2`. The code runs both paths, then tries a dict with the date and UUID already converted and repeats the checks with different `count` values.

The example ran on macOS 27.2.1 (Apple M2) with CPython 3.13.0, Pydantic 2.12.5, and pydantic-core 2.41.5. The commands require `uv`. Save the code as `event.py` and run the commands in the same directory. [Pydantic 2.12.5 release notes](https://github.com/pydantic/pydantic/releases/tag/v2.12.5)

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

Here is the observed output. Successful calls print the type names in `day`, `event_id`, `count` order. Failed calls print the field locations and error codes from `ValidationError.errors()`.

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

## Why do date and UUID strings pass while a quoted integer fails?

JSON has no dedicated date or UUID type, so the payload represents both as strings. In strict JSON validation, Pydantic converts the valid strings in this example to the corresponding Python types. Strict Python validation rejects those same `str` values and accepts the already constructed `date` and `UUID` instances. [Date example in the 2.12 strict mode documentation](https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter)

Both paths accept the integer `2` for `count`. The string `"2"` and the JSON boolean `true` (`True` in Python) produce `int_type` in both paths even with valid date and UUID values. The 2.12 conversion table marks UUID strings as accepted in strict JSON mode and excludes strings and booleans from strict `int` validation. Its `date` ← `str` row omits the strict JSON allowance. The strict mode example above and the observed output show how dates behave. [Pydantic 2.12 conversion table](https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/)

## Which API fits your input boundary?

If your input contract is raw JSON, use `model_validate_json(raw, strict=True)` to validate its JSON representation. If the caller already supplies Python objects, use `model_validate(data, strict=True)`. If the application also accepts date or UUID strings at that boundary, decide where to convert them and make that step explicit.

Test the form your production code actually receives. At a JSON boundary, pass the raw text and check the resulting field values and types. At a Python object boundary, check that `date` and `UUID` instances pass and that a dict with strings for those fields fails. If you expose both paths, check that `"2"` and `true` or `True` each produce `int_type` for `count`.
