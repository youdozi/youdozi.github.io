---
{
  "language": "en",
  "translationKey": "2026-12-20-jcode-ndjson-stream",
  "routeSlug": "2026-12-20-jcode-ndjson-stream",
  "title": "Why a Python reader reports zero tokens for a jcode log",
  "description": "Reproduce a silent miscount on two public jcode NDJSON files. Check the event type and distinguish a missing key from an actual zero.",
  "categories": [
    "ai"
  ],
  "tags": [
    "jcode",
    "python",
    "ndjson",
    "testing"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:42:01+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Tested both fixtures, missing keys, conflicts and invalid types with Python 3.13.0.",
  "reviewSources": [
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson",
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson",
    "https://github.com/ndjson/ndjson-spec"
  ]
}
---

If both token counters show zero, inspect one raw event. In one of jcode’s examples, `get("input", 0)` silently lost ten input tokens. **Select the event type first, then check the field names.** Both files yield ten input tokens and three output tokens.

## When output contains text

Open the [legacy fixture](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson) and the [named fixture](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson) from the jcode coding tool. The first line of each is a `tool_done` event. Its `output` holds text read by a tool. Token counts appear in the second line, under `token_usage`. Summing every field called output would pull a string into the calculation.

[NDJSON](https://github.com/ndjson/ndjson-spec) separates JSON texts with line breaks. The `\n` inside the first string is an escaped newline. Split on physical line breaks before parsing each record. Both fixtures carry `v=1`, so the version alone cannot tell you which keys to read.

![Skip the tool result and read either naming convention in the usage event to obtain 10 input and 3 output tokens per file.](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-en.svg)

## Compare two readers on the same files

Download the examples in an empty directory. Save the Python block there as probe.py and run `python3 probe.py`. It uses only the standard library.

```bash
base=https://raw.githubusercontent.com/1jehuang/jcode/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1
curl -fsSLO "$base/legacy.ndjson"
curl -fsSLO "$base/named.ndjson"
```

```python
import json
from pathlib import Path

def count(event, key):
    values = [event[k] for k in (key, key + "_tokens") if k in event]
    if not values or any(type(v) is not int or v < 0 for v in values):
        raise ValueError(key)
    if len(set(values)) != 1:
        raise ValueError("conflict: " + key)
    return values[0]

for name in ("legacy", "named"):
    rows = Path(name + ".ndjson").read_text(encoding="utf-8").split("\n")
    events = [json.loads(line) for line in rows if line.strip()]
    usage = [e for e in events if e["ev"] == "token_usage"]
    assert len(usage) == 1
    e = usage[0]
    print(name, "events", len(events))
    print("old only", e.get("input", 0), e.get("output", 0))
    print("checked", count(e, "input"), count(e, "output"))
```

![The old keys give 0 and 0 for named. The checked reader returns 10 and 3 for both.](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-terminal.png)

With Python 3.13.0 I got two events per file. The old only row showed 10 and 3 for legacy but 0 and 0 for named, which uses input_tokens and output_tokens. The checked row showed 10 and 3 in both cases. These are two representations of the same example. Adding them would double the count.

## Keep a real zero

With both aliases set to zero the function returned zero once. Conflicting values of 1 and 2 raised ValueError, as did two missing keys. A negative integer, a string and a Boolean also failed. The exact type check matters because Python treats bool as a subclass of int.

The assertion assumes one usage event per fixture. Before aggregating a longer log, find out whether each record is cumulative or incremental. I left the cache input field separate and did not call a model or verify billing.

[Related exercise · Assemble streaming messages in AG-UI](/en/posts/2026-12-20-ag-ui-text-delta/)
