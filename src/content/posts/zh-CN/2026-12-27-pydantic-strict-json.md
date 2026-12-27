---
{
  "language": "zh-CN",
  "translationKey": "2026-12-27-pydantic-strict-json",
  "routeSlug": "2026-12-27-pydantic-strict-json",
  "title": "同一份 JSON，为什么 Pydantic 的 strict=True 校验结果不同？",
  "description": "用 Pydantic 2.12.5 直接校验事件 JSON，再比较经过 json.loads 后的结果，看看日期和 UUID 的实际类型，以及向整数字段传入字符串或布尔值时的错误。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）上使用 CPython 3.13.0、Pydantic 2.12.5 和 pydantic-core 2.41.5，复现了 JSON 和 Python 输入在严格模式下的校验结果及错误码。",
  "reviewSources": [
    "https://pydantic.dev/docs/validation/latest/concepts/strict_mode/",
    "https://github.com/pydantic/pydantic/releases/tag/v2.12.5",
    "https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter",
    "https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/"
  ]
}
---

在 Pydantic v2 中，`strict=True` 接受什么样的输入，取决于调用的校验 API。把事件的 JSON 原文交给 `model_validate_json()`，日期和 UUID 字符串会分别转换为 `date` 和 `UUID`。如果先运行 `json.loads()`，再调用 `model_validate()`，这两个字段都会触发类型错误。第二种调用收到的日期和 UUID 都是 Python 的 `str`，因此适用的是 Python 输入的严格模式规则。[Pydantic 严格模式文档](https://pydantic.dev/docs/validation/latest/concepts/strict_mode/)

## 用两条路径校验同一份 JSON 原文

![两条路径都使用 strict=True 校验同一份 JSON 原文。model_validate_json 返回包含 date、UUID 和 int 的 Event。json.loads 先生成包含 str、str 和 int 的字典，之后 model_validate 对 day 报出 date_type，对 event_id 报出 is_instance_of。](/assets/img/architecture/2026-12-27-pydantic-strict-json-zh-CN.svg)

图中使用的是 `count` 为整数 `2` 的原始输入。下面的代码会运行图中的两条路径，并比较日期和 UUID 已转换的字典，以及只修改 `count` 的情况。

示例在 macOS 27.2.1（Apple M2）上运行，版本为 CPython 3.13.0、Pydantic 2.12.5 和 pydantic-core 2.41.5。运行下面的命令需要 `uv`。将代码保存为 `event.py`，然后在同一目录中运行命令。[Pydantic 2.12.5 发布说明](https://github.com/pydantic/pydantic/releases/tag/v2.12.5)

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

以下是实际输出。校验成功的调用按 `day`、`event_id`、`count` 的顺序打印类型名称。失败的调用则打印从 `ValidationError.errors()` 中提取的字段位置和错误码。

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

## 为什么日期和 UUID 字符串能通过，带引号的整数却不能？

JSON 没有专门的日期和 UUID 类型，所以这里用字符串表示两者。以严格模式校验 JSON 时，Pydantic 会把示例中格式有效的字符串转换成对应的 Python 类型。以严格模式校验 Python 输入时，相同的 `str` 会被拒绝，预先构造好的 `date` 和 `UUID` 实例可以通过。[2.12 严格模式文档中的日期示例](https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter)

`count` 为整数 `2` 时，两条路径都能通过。即使日期和 UUID 有效，字符串 `"2"` 和 JSON 布尔值 `true`（Python 中的 `True`）也会在两条路径上触发 `int_type`。2.12 的转换表注明，JSON 严格模式接受 UUID 字符串，而 `int` 的严格校验不接受字符串或布尔值。表中 `date` ← `str` 这一行遗漏了 JSON 严格模式允许这种转换的标记。日期的行为可以通过上面的严格模式示例和实际输出确认。[Pydantic 2.12 转换表](https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/)

## 在输入边界该用哪个 API？

如果输入约定接收未经解析的 JSON，就用 `model_validate_json(raw, strict=True)` 校验数据在 JSON 中的表示。如果调用方传来的是 Python 对象，就用 `model_validate(data, strict=True)`。如果这个边界也需要接收日期或 UUID 字符串，应明确在哪一步转换。

测试时，传入生产代码实际接收的数据形态。对于接收 JSON 的边界，传入原文并检查校验后的字段值和类型。对于接收 Python 对象的边界，确认 `date` 和 `UUID` 实例能通过，而对应字段仍为字符串的字典会被拒绝。如果两条路径都对外提供，还应确认 `"2"` 和 `true` 或 `True` 都会在 `count` 上触发 `int_type` 错误。
