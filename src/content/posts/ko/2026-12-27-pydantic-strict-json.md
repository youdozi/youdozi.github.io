---
{
  "language": "ko",
  "translationKey": "2026-12-27-pydantic-strict-json",
  "routeSlug": "2026-12-27-pydantic-strict-json",
  "title": "같은 JSON인데 Pydantic의 strict=True 결과가 왜 다를까?",
  "description": "Pydantic 2.12.5에서 같은 이벤트 JSON을 직접 검증하거나 json.loads를 거쳐 검증해 봅니다. 날짜와 UUID의 타입이 어떻게 달라지고, 문자열과 불리언을 정수 필드에 넣으면 어떤 오류가 나는지 확인합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2)에서 CPython 3.13.0, Pydantic 2.12.5, pydantic-core 2.41.5로 JSON과 파이썬 입력의 strict 검증 결과와 오류 코드를 재현했습니다.",
  "reviewSources": [
    "https://pydantic.dev/docs/validation/latest/concepts/strict_mode/",
    "https://github.com/pydantic/pydantic/releases/tag/v2.12.5",
    "https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter",
    "https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/"
  ]
}
---

Pydantic v2에서 `strict=True`를 켜도 검증 API에 따라 허용되는 입력이 달라집니다. 같은 이벤트 JSON을 `model_validate_json()`에 바로 넘기면 날짜와 UUID 문자열이 각각 `date`와 `UUID`로 변환됩니다. `json.loads()`를 거쳐 `model_validate()`에 넘기면 두 필드에서 타입 오류가 납니다. 두 번째 호출에는 날짜와 UUID가 파이썬 `str`로 들어가므로 파이썬 입력의 strict 규칙이 적용됩니다. [Pydantic strict 모드 문서](https://pydantic.dev/docs/validation/latest/concepts/strict_mode/)

## 같은 원문을 두 경로로 검증하기

![같은 JSON 원문을 두 경로에서 strict=True로 검증합니다. model_validate_json은 date, UUID, int가 들어 있는 Event를 반환합니다. json.loads는 str, str, int를 담은 dict를 만들고, 이어서 model_validate는 day에 date_type, event_id에 is_instance_of 오류를 냅니다.](/assets/img/architecture/2026-12-27-pydantic-strict-json-ko.svg)

그림은 `count`가 정수 `2`인 기본 입력만 보여 줍니다. 아래 코드는 같은 두 경로를 실행하고, 날짜와 UUID를 미리 변환한 딕셔너리와 `count`만 바꾼 경우도 비교합니다.

macOS 27.2.1(Apple M2)에서 CPython 3.13.0, Pydantic 2.12.5, pydantic-core 2.41.5로 실행했습니다. 아래 명령에는 `uv`가 필요합니다. 코드를 `event.py`로 저장하고 같은 디렉터리에서 실행하세요. [Pydantic 2.12.5 릴리스 노트](https://github.com/pydantic/pydantic/releases/tag/v2.12.5)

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

실제 출력입니다. 성공한 줄에는 `day`, `event_id`, `count` 순서로 타입 이름을 표시하고, 실패한 줄에는 `ValidationError.errors()`에서 추출한 필드 위치와 오류 코드를 표시합니다.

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

## 날짜와 UUID는 왜 통과하고 문자열 정수는 왜 실패할까?

JSON에는 날짜와 UUID 전용 타입이 없어 둘 다 문자열로 표현합니다. 이 예제의 유효한 날짜·UUID 문자열은 JSON strict 검증에서 해당 파이썬 타입으로 변환됩니다. 파이썬 strict 검증에서는 같은 `str` 값이 거부되고, 미리 만든 `date`·`UUID` 인스턴스를 주면 통과합니다. [2.12 strict 모드의 날짜 예제](https://pydantic.dev/docs/validation/2.12/concepts/strict_mode/#as-a-validation-parameter)

`count`의 `2`는 두 경로에서 모두 정수입니다. 반면 `"2"`와 JSON의 `true`(파이썬의 `True`)는 날짜와 UUID를 올바르게 채워도 양쪽에서 `int_type`을 냅니다. 2.12 변환표는 UUID 문자열을 JSON strict에서 허용하고, 엄격한 `int` 검증에서는 문자열과 불리언을 허용하지 않는다고 표시합니다. 변환표의 `date` ← `str` 행에는 JSON strict 허용 표시가 빠져 있어, 날짜 동작은 위 strict 모드 예제와 실행 결과로 확인할 수 있습니다. [Pydantic 2.12 변환표](https://pydantic.dev/docs/validation/2.12/concepts/conversion_table/)

## 입력 경계에서 어떤 API를 쓸까?

아직 파싱하지 않은 JSON이 입력 계약이라면 `model_validate_json(raw, strict=True)`로 JSON 표현을 검증합니다. 호출부가 이미 파이썬 객체를 넘긴다면 `model_validate(data, strict=True)`를 사용하고, 날짜·UUID 문자열도 받아야 한다면 어느 단계에서 변환할지 명시하세요.

테스트에서는 운영 코드가 실제로 받는 형태를 그대로 넣으세요. JSON 경계에서는 원문을 전달하고 성공 후 필드 값과 타입을 검사합니다. 파이썬 객체 경계에서는 변환된 `date`·`UUID`가 통과하고 문자열 딕셔너리는 거부되는지 확인합니다. 두 경로를 모두 제공한다면 `"2"`와 `true` 또는 `True`가 각각 `count`의 `int_type` 오류를 내는지 확인하세요.
