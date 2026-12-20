---
{
  "language": "ko",
  "translationKey": "2026-12-20-python-cache-ttl-tests",
  "routeSlug": "2026-12-20-python-cache-ttl-tests",
  "title": "캐시를 리팩터링했더니 테스트가 깨졌다 — 실제 만료 버그를 잡는 Python 테스트 만들기",
  "description": "Python 표준 라이브러리로 캐시의 시계를 주입하고 TTL 만료 직전·정각·직후를 재현합니다. 저장 구조 변경에 깨진 테스트와 만료 버그를 잡은 테스트를 비교합니다.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "python",
    "testing",
    "tdd",
    "cache",
    "refactoring"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T13:14:03+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "공식 지침과 Python 문서를 대조하고 Python 3.13.0에서 캐시 리팩터링과 만료 경계 오류를 직접 실행했습니다.",
  "reviewSources": [
    "https://docs.python.org/3.13/library/time.html#time.monotonic_ns",
    "https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md",
    "https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888"
  ]
}
---

캐시의 저장 구조를 튜플에서 데이터 클래스로 바꾸자 내부 저장 형식을 검사하던 테스트가 실패했습니다. 같은 `put()`과 `get()`을 호출한 TTL 테스트는 3개 모두 통과했습니다. 그 후 만료 조건을 `>=`에서 `>`로 바꾸자 정확히 만료 시각에 오래된 값이 반환됐고, 그 시각을 확인한 공개 동작 테스트가 실패했습니다.

앞선 글은 Java·JUnit으로 TDD의 Red → Green → Refactor를 설명합니다. 이번에는 Python 캐시에서 테스트 실패가 가리키는 두 원인, 저장 형식 변경과 반환값 오류를 비교합니다. [AI와 TDD로 코드 작성하기](/ko/posts/2026-11-02-ai-assisted-tdd/)

## `put()`과 `get()`의 만료 계약

`put(key, value, ttl_ns)`는 문자열 값을 저장하고, 현재 시각과 TTL(캐시 유효 기간)을 더해 만료 시각을 정합니다. `get(key)`는 만료 시각 전까지 값을 반환합니다. 키가 없거나 현재 시각이 만료 시각에 도달하면 `None`을 반환합니다. 읽다가 만료를 확인한 항목은 그 자리에서 삭제합니다.

기본 시계인 `time.monotonic_ns()`는 뒤로 가지 않는 단조 시계의 값을 정수 나노초로 돌려줍니다. 이 예제에서는 같은 시계의 값끼리 비교합니다. 테스트는 `clock`에 현재 값을 돌려주는 함수를 넣고, 쓰기 때 `100 ns`, 읽기 때 `109`, `110`, `111 ns`를 직접 지정합니다. TTL은 `10 ns`이고 만료 시각은 `110 ns`입니다. 이 숫자들은 테스트가 정한 입력이라 `sleep()` 없이 정확히 재현됩니다. [Python `time.monotonic_ns()` 문서](https://docs.python.org/3.13/library/time.html#time.monotonic_ns)

![put이 값과 현재 시각에 TTL을 더한 만료 시각을 저장한다. get은 키가 없으면 None을 반환한다. 키가 있고 현재 시각이 만료 시각 이상이면 항목을 삭제하고 None을 반환한다. 그 전에는 값을 반환한다.](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-ko.svg)

`put()`이 만료 시각을 기록합니다. `get()`은 항목이 있을 때만 시계를 읽고, 만료됐으면 삭제한 뒤 `None`을 반환합니다.

## 같은 테스트를 두 구현에서 실행하기

Python 3.7 이상을 사용할 수 있는 빈 디렉터리에서 다음 코드를 `cache_ttl.py`로 저장합니다. 실습은 표준 라이브러리만 사용합니다. `PrivateLayout`은 `_entries`에 특정 튜플이 들어 있는지 검사합니다. `PublicBehavior`는 시계를 주입한 뒤 `put()`과 `get()`만 호출합니다. 경계마다 캐시를 새로 만들므로 `110 ns`의 조회에서 항목이 삭제돼도 `111 ns` 검사가 독립적으로 만료 조건을 확인합니다.

```python
import sys
import unittest
from dataclasses import dataclass
from time import monotonic_ns


class TupleCache:
    def __init__(self, clock=monotonic_ns):
        self._clock = clock
        self._entries = {}

    def put(self, key, value, ttl_ns):
        self._entries[key] = (value, self._clock() + ttl_ns)

    def get(self, key):
        entry = self._entries.get(key)
        if entry is None:
            return None
        value, deadline = entry
        if deadline <= self._clock():
            del self._entries[key]
            return None
        return value


@dataclass(frozen=True)
class Entry:
    value: str
    deadline: int


class RecordCache:
    def __init__(self, clock=monotonic_ns):
        self._clock = clock
        self._records = {}

    def put(self, key, value, ttl_ns):
        self._records[key] = Entry(value, self._clock() + ttl_ns)

    def get(self, key):
        entry = self._records.get(key)
        if entry is None:
            return None
        if self._clock() >= entry.deadline:
            del self._records[key]
            return None
        return entry.value


class PrivateLayout(unittest.TestCase):
    def test_stores_tuple(self):
        cache = self.cache_type(clock=lambda: 100)
        cache.put("sku", "tea", ttl_ns=10)
        entries = getattr(cache, "_entries", {})
        self.assertEqual(entries.get("sku"), ("tea", 110))


class PublicBehavior(unittest.TestCase):
    def check_at(self, read_at, expected):
        now = 100
        cache = self.cache_type(clock=lambda: now)
        cache.put("sku", "tea", ttl_ns=10)
        now = read_at
        self.assertEqual(cache.get("sku"), expected)

    def test_just_before_deadline(self):
        self.check_at(109, "tea")

    def test_at_deadline(self):
        self.check_at(110, None)

    def test_just_after_deadline(self):
        self.check_at(111, None)


if __name__ == "__main__":
    variant, suite = sys.argv[1:]
    case = {"private": PrivateLayout, "public": PublicBehavior}[suite]
    case.cache_type = {"tuple": TupleCache, "record": RecordCache}[variant]
    tests = unittest.defaultTestLoader.loadTestsFromTestCase(case)
    result = unittest.TextTestRunner(verbosity=2).run(tests)
    sys.exit(0 if result.wasSuccessful() else 1)
```

먼저 두 구현에 같은 테스트를 각각 실행합니다. `record private`의 종료 코드 `1`은 이 비교에서 의도한 결과입니다. 명령은 한 줄씩 실행합니다.

```bash
python3 -B cache_ttl.py tuple private
python3 -B cache_ttl.py tuple public
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

`RecordCache.get()`에서 다음 한 줄을 바꿉니다. `110 ns`에 항목이 유효하다고 잘못 판단하도록 만료 조건의 등호를 뺍니다.

```diff
-        if self._clock() >= entry.deadline:
+        if self._clock() > entry.deadline:
```

아래 두 명령을 실행한 뒤, 비교 연산자를 `>=`로 되돌리고 같은 두 명령을 다시 실행합니다.

```bash
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

## 실제로 관측한 결과

macOS 27.2.1(arm64)에서 Python 3.13.0으로 실행했습니다. 세 시각 열은 공개 테스트에서 실제로 관측한 `get("sku")` 반환값입니다. 통과 수는 해당 묶음이 실행한 테스트 수를 분모로 표시합니다.

| 구현과 상태 | 내부 구조 테스트 | 공개 동작 테스트 | 109 ns | 110 ns | 111 ns |
| --- | ---: | ---: | --- | --- | --- |
| 튜플 기준 구현 | 1/1 | 3/3 | `'tea'` | `None` | `None` |
| 레코드 리팩터링 | 0/1 | 3/3 | `'tea'` | `None` | `None` |
| 레코드 `>` 오류 | 0/1 | 2/3 | `'tea'` | `'tea'` | `None` |
| 레코드 `>=` 복구 | 0/1 | 3/3 | `'tea'` | `None` | `None` |

![실행 출력 발췌. 레코드의 내부 구조 테스트는 None과 튜플이 달라 실패했다. 등호를 뺀 공개 테스트는 만료 정각에 tea를 받아 실패했다. 등호를 복구한 공개 테스트 세 개는 모두 통과했다.](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-terminal.png)

레코드 버전에서 실행한 테스트 출력의 일부입니다.

레코드로 바꾼 뒤 내부 테스트는 `_entries`를 찾지 못해 계속 실패했습니다. 그 결과로는 정상 리팩터링과 만료 오류를 구별할 수 없었습니다. 공개 테스트의 `test_at_deadline`은 오류가 있는 실행에서만 실패했습니다. `>`로 바꾸면 `109 ns`와 `111 ns`의 결과는 그대로이고, `110 ns`에만 `None` 대신 `'tea'`가 반환됩니다.

이 예제는 한 프로세스에서 단일 문자열 키의 읽기 만료를 다룹니다. TTL 입력 검증, 백그라운드 정리, 동시 접근, 분산 캐시, 운영 시계의 실제 해상도는 검증 범위 밖입니다.

## 실험에 적용한 TDD 지침

2026-12-20 KST GitHub Trending 일간에서 찾은 `mattpocock/skills`의 `tdd` 지침은 공개 인터페이스를 통해 동작을 검증하고, 기대값을 명세처럼 구현과 독립된 근거에서 정하라고 설명합니다. 앞선 입문 글과 달리 이 판본의 지침은 리팩터링을 별도의 검토 단계에 둡니다. 파일에 버전 번호가 없어서 2026-12-11 21:10:06 KST에 이 파일을 변경한 커밋 `5bcbabacf49c8158152a05ce361e0b5b846dd888`을 기준으로 삼았습니다. 위 표는 이 글의 Python 코드를 직접 실행한 결과입니다. [커밋에 고정한 `SKILL.md`](https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md) · [GitHub 커밋 이력](https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888)
