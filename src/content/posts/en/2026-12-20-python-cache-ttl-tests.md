---
{
  "language": "en",
  "translationKey": "2026-12-20-python-cache-ttl-tests",
  "routeSlug": "2026-12-20-python-cache-ttl-tests",
  "title": "The cache refactor broke a test. How do you catch a real expiry bug in Python?",
  "description": "Inject a clock with the Python standard library and test just before, at, and just after TTL expiry. Compare a storage-coupled test with one that catches an expiry bug.",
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
  "reviewScope": "Checked the pinned guidance and Python documentation and ran the cache refactor and expiry regression on Python 3.13.0.",
  "reviewSources": [
    "https://docs.python.org/3.13/library/time.html#time.monotonic_ns",
    "https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md",
    "https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888"
  ]
}
---

Switching the cache from tuples to dataclass records broke a test that inspected the storage layout. All 3 TTL tests using the same `put()` and `get()` calls still passed. Changing the expiry check from `>=` to `>` then returned a stale value exactly at the deadline, and the public behavior test for that instant failed.

The previous article introduces Red → Green → Refactor with Java and JUnit. This follow-up uses a Python cache to compare two reasons a test might fail, a change to the storage layout and an incorrect return value. [AI-assisted TDD](/en/posts/2026-11-02-ai-assisted-tdd/)

## The expiry contract for `put()` and `get()`

`put(key, value, ttl_ns)` stores a string and adds the TTL (time to live) to the current reading to calculate its deadline. `get(key)` returns the value until that deadline. If the key is absent or the clock has reached the deadline, it returns `None`. A read that finds an expired entry also removes it.

The default clock, `time.monotonic_ns()`, returns an integer reading in nanoseconds from a clock that cannot go backwards. The example compares readings from the same clock. Each test passes a function as `clock` and sets its reading directly to `100 ns` at the write and to `109`, `110`, or `111 ns` at the read. The TTL is `10 ns`, so the deadline is `110 ns`. Those readings are test inputs, so no `sleep()` is needed to reproduce them. [Python documentation for `time.monotonic_ns()`](https://docs.python.org/3.13/library/time.html#time.monotonic_ns)

![Put saves the value and the deadline computed from the clock reading plus the TTL. Get returns None for a missing key. For a present key, get deletes the entry and returns None at or after the deadline, and returns the value before the deadline.](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-en.svg)

`put()` records the deadline. `get()` reads the clock only when the key is present, then deletes an expired entry before returning `None`.

## Run the same tests against both implementations

In an empty directory with Python 3.7 or later available, save this code as `cache_ttl.py`. It uses the standard library. `PrivateLayout` checks for a particular tuple in `_entries`. `PublicBehavior` injects a clock and calls only `put()` and `get()`. Each boundary test starts with a fresh cache. That lets the `111 ns` test exercise the expiry condition even if the read at `110 ns` deletes its own entry.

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

Run both suites against each implementation. The `record private` command is expected to exit with code `1` in this comparison. Run the commands one line at a time.

```bash
python3 -B cache_ttl.py tuple private
python3 -B cache_ttl.py tuple public
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

Change this one line in `RecordCache.get()`. Removing the equality from the condition incorrectly keeps the entry valid at `110 ns`.

```diff
-        if self._clock() >= entry.deadline:
+        if self._clock() > entry.deadline:
```

Run the two commands below. Then restore `>=` and run the same two commands again.

```bash
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

## What the test runs showed

The tests ran on macOS 27.2.1 (arm64) with Python 3.13.0. The three time columns show the observed return values of `get("sku")` in the public tests. Pass counts are shown over the number of tests run in each suite.

| Implementation and state | Private layout tests | Public behavior tests | 109 ns | 110 ns | 111 ns |
| --- | ---: | ---: | --- | --- | --- |
| Tuple baseline | 1/1 | 3/3 | `'tea'` | `None` | `None` |
| Record refactor | 0/1 | 3/3 | `'tea'` | `None` | `None` |
| Record with `>` bug | 0/1 | 2/3 | `'tea'` | `'tea'` | `None` |
| Record with `>=` restored | 0/1 | 3/3 | `'tea'` | `None` | `None` |

![Test output excerpts. The record layout test fails because None differs from the expected tuple. With equality removed, the public test receives tea at the deadline and fails. All three public tests pass once equality is restored.](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-terminal.png)

Selected output from runs against the record implementation.

The private test could no longer find `_entries` after the refactor and failed in every record run. That failure could not distinguish the working refactor from the faulty one. The public test `test_at_deadline` failed only with the bug. Changing the check to `>` preserves the results at `109 ns` and `111 ns` and returns `'tea'` in place of `None` exactly at `110 ns`.

The example covers expiry on reads of a single string key in one process. TTL input validation, background cleanup, concurrent access, distributed caches, and the resolution of a production clock are outside the experiment.

## The TDD guidance behind the experiment

The `tdd` guidance in `mattpocock/skills`, found in GitHub Trending’s daily view on 2026-12-20 KST, recommends checking behavior through public interfaces and drawing expected values from an independent source such as a specification. This revision puts refactoring in a separate review stage, whereas the earlier introductory article presents Red → Green → Refactor. The file has no version number, so the source is pinned to `5bcbabacf49c8158152a05ce361e0b5b846dd888`, the commit that changed it at 2026-12-11 21:10:06 KST. The table reports runs of this article’s Python code. [`SKILL.md` at the pinned revision](https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md) · [GitHub commit history](https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888)
