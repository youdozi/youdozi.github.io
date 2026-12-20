---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-python-cache-ttl-tests",
  "routeSlug": "2026-12-20-python-cache-ttl-tests",
  "title": "缓存一重构，测试就失败了：用 Python 抓住真正的过期错误",
  "description": "只用 Python 标准库注入时钟，复现 TTL 到期前、到期时和到期后的读取。对比依赖存储结构的测试与能发现过期错误的测试。",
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
  "reviewScope": "核对固定版本的指南与 Python 文档，并在 Python 3.13.0 上运行缓存重构和到期边界实验。",
  "reviewSources": [
    "https://docs.python.org/3.13/library/time.html#time.monotonic_ns",
    "https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md",
    "https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888"
  ]
}
---

把缓存的存储结构从元组改成数据类记录后，检查内部存储格式的测试失败了。通过相同的 `put()` 和 `get()` 接口运行的 3 个 TTL 测试全部通过。随后把过期条件从 `>=` 改成 `>`，缓存恰好在到期时返回了旧值，检查这一时刻的公开行为测试随即失败。

上一篇文章用 Java 和 JUnit 介绍 Red → Green → Refactor。这篇改用 Python 缓存，对比测试失败的两种原因：存储格式变了，或者实际返回值出了错。[AI 辅助 TDD](/zh-CN/posts/2026-11-02-ai-assisted-tdd/)

## `put()` 和 `get()` 的过期约定

`put(key, value, ttl_ns)` 保存字符串，将当前时钟读数加上 TTL（存活时间）得到到期时刻。到期前调用 `get(key)` 会返回缓存值。键不存在，或时钟读数达到到期时刻时，返回 `None`。读取时发现条目已过期，就在本次读取中删除该条目。

默认时钟 `time.monotonic_ns()` 返回不会倒退的单调时钟读数，单位为整数纳秒。这个例子比较的是同一个时钟的读数。测试把一个函数传给 `clock`，直接把写入时的读数设为 `100 ns`，把读取时的读数设为 `109`、`110` 或 `111 ns`。TTL 为 `10 ns`，因此到期时刻是 `110 ns`。读数由测试直接给出，无需调用 `sleep()` 就能复现。 [Python 的 `time.monotonic_ns()` 文档](https://docs.python.org/3.13/library/time.html#time.monotonic_ns)

![put 保存值和到期时刻，到期时刻等于时钟读数加 TTL。get 找不到键时返回 None。键存在且读数达到或超过到期时刻时，删除条目并返回 None。到期前返回原值。](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-zh-CN.svg)

`put()` 记录到期时刻。`get()` 仅在键存在时读取时钟，发现条目过期就先删除，再返回 `None`。

## 在两种实现上运行同一组测试

在装有 Python 3.7 或更高版本的环境中，找一个空目录，把下面的代码保存为 `cache_ttl.py`。代码只用标准库。`PrivateLayout` 检查 `_entries` 中是否存着指定的元组。`PublicBehavior` 注入时钟后只调用 `put()` 和 `get()`。每个边界测试都新建一个缓存，这样 `110 ns` 的读取即使删了自己的条目，`111 ns` 的测试也能独立检查过期条件。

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

先分别在两种实现上运行两组测试。对比中，`record private` 按预期以退出码 `1` 结束。请逐行执行这些命令。

```bash
python3 -B cache_ttl.py tuple private
python3 -B cache_ttl.py tuple public
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

在 `RecordCache.get()` 中改动下面这一行。去掉等号后，代码会误把 `110 ns` 的条目判定为有效。

```diff
-        if self._clock() >= entry.deadline:
+        if self._clock() > entry.deadline:
```

执行下面两条命令，然后恢复 `>=`，再执行一次这两条命令。

```bash
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

## 实际运行结果

实测环境为 macOS 27.2.1（arm64）和 Python 3.13.0。三个时刻对应的列记录了公开行为测试中 `get("sku")` 的实际返回值。测试通过数的分母是该组实际运行的测试数。

| 实现与状态 | 内部结构测试 | 公开行为测试 | 109 ns | 110 ns | 111 ns |
| --- | ---: | ---: | --- | --- | --- |
| 元组基准实现 | 1/1 | 3/3 | `'tea'` | `None` | `None` |
| 记录结构重构 | 0/1 | 3/3 | `'tea'` | `None` | `None` |
| 记录结构中的 `>` 错误 | 0/1 | 2/3 | `'tea'` | `'tea'` | `None` |
| 记录结构恢复 `>=` | 0/1 | 3/3 | `'tea'` | `None` | `None` |

![运行输出节选。记录结构的内部测试拿到 None，与预期元组不符，因而失败。去掉等号后，公开测试在到期时拿到 tea 而失败。恢复等号后，3 个公开测试全部通过。](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-terminal.png)

采用记录结构的实现所产生的部分测试输出。

重构后，内部测试找不到 `_entries`，所以采用记录结构的三轮运行都失败了。这个失败无法区分正常重构与过期错误。公开行为测试中的 `test_at_deadline` 只在引入错误后失败。改用 `>` 后，`109 ns` 和 `111 ns` 的返回值保持原样，恰好在 `110 ns` 时，返回值从 `None` 变成了 `'tea'`。

示例只覆盖单进程中单个字符串键在读取时的过期行为。TTL 输入校验、后台清理、并发访问、分布式缓存以及生产环境时钟的实际分辨率均在实验范围之外。

## 实验参考的 TDD 指南

在 2026-12-20 KST 的 GitHub Trending 日榜上看到的 `mattpocock/skills` 项目中，`tdd` 指南建议通过公开接口验证行为，并从规范等独立依据中确定预期值。此前的入门文章介绍的是 Red → Green → Refactor，而这个修订版把重构放在单独的评审阶段。文件没有版本号，因此这里引用 2026-12-11 21:10:06 KST 修改该文件的提交 `5bcbabacf49c8158152a05ce361e0b5b846dd888`。上表来自本文 Python 代码的实际运行。 [固定到提交的 `SKILL.md`](https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md) · [GitHub 提交记录](https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888)
