---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-jcode-ndjson-stream",
  "routeSlug": "2026-12-20-jcode-ndjson-stream",
  "title": "Python 读取 jcode 日志时，为什么输入和输出令牌数都是 0？",
  "description": "用 jcode 的两个公开 NDJSON 文件复现漏计。先筛选事件类型，再检查字段名，区分字段缺失与实际的零值。",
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
  "reviewScope": "使用 Python 3.13.0 检查两个样例以及字段缺失、取值冲突和类型错误。",
  "reviewSources": [
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson",
    "https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson",
    "https://github.com/ndjson/ndjson-spec"
  ]
}
---

如果统计表里的输入和输出都是 0，先看一行原始日志。在 jcode 的一个样例中，`get("input", 0)` 漏掉了 10 个输入令牌。**先筛选事件类型，再核对字段名**，两个文件都能读出 10 个输入令牌和 3 个输出令牌。

## 为什么有的 output 是字符串

打开编程工具 jcode 的 [legacy 样例](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/legacy.ndjson) 和 [named 样例](https://github.com/1jehuang/jcode/blob/bb44cfbd88fe090e6913c3120337111bd0f6310f/docs/fixtures/bridge-v1/named.ndjson)。两个文件的第一行都是 `tool_done` 事件，其中的 `output` 是工具读取的文本。第二行的 `token_usage` 才记录令牌数。只按字段名累加 output，就会把字符串也算进去。

[NDJSON 规范](https://github.com/ndjson/ndjson-spec) 用换行符分隔 JSON 文本。第一行字符串里的 `\n` 是转义后的换行符。先按文件中的实际换行符分行，再逐行解析。两个样例的版本都是 `v=1`，仅凭版本号也无法确定字段名。

![跳过工具输出，在用量事件中识别两种字段名，每个文件都得到输入 10、输出 3。](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-zh-CN.svg)

## 用相同文件对比两种读法

在空目录中运行以下命令下载两个样例。把 Python 代码保存为同一目录下的 probe.py，运行 `python3 probe.py`。只需 Python 标准库。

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

![只读旧字段时 named 得到 0 和 0，检查字段后两个文件都得到 10 和 3。](/assets/img/architecture/2026-12-20-jcode-ndjson-stream-terminal.png)

在 Python 3.13.0 中，每个文件都读到了两个事件。old only 这一行在 legacy 中显示 10 和 3，在 named 中却显示 0 和 0，因为后者用的是 input_tokens 和 output_tokens。checked 在两个文件中都显示 10 和 3。这是同一个例子的两种写法，相加会重复计数。

## 如何保留真实的零值

两个别名的值都是 0 时，函数只返回一次 0。分别传入 1 和 2，或同时省略两个字段，都会触发 ValueError。负数、字符串和布尔值也会被拒绝。Python 中 bool 是 int 的子类，所以这里严格检查类型。

断言要求每个文件只有一个用量事件。处理包含多条记录的日志前，先确认各条记录表示累计值还是增量。本例没有额外累加缓存输入字段，也没有调用模型或核对账单。

[相关练习 · 组装 AG-UI 流式消息](/zh-CN/posts/2026-12-20-ag-ui-text-delta/)
