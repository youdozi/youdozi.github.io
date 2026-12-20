---
{
  "language": "zh-CN",
  "translationKey": "2026-12-21-anarlog-transcript-search",
  "routeSlug": "2026-12-21-anarlog-transcript-search",
  "title": "会议记录里明明有这句话，为什么搜不到？用 Python 检查 Anarlog 转写文件",
  "description": "用 Anarlog 的 925 个韩语转写片段复现两种空格处理错误，并将搜索结果映射回原始片段。",
  "categories": [
    "ai"
  ],
  "tags": [
    "anarlog",
    "python",
    "search",
    "transcription"
  ],
  "kind": "post",
  "publishedAt": "2026-12-21T01:32:19+09:00",
  "reviewedAt": "2026-12-21",
  "reviewStatus": "source-audited",
  "reviewScope": "在 Python 3.13.0 中对比三种拼接方式，并核对公开韩语样本的所有字符位置。",
  "reviewSources": [
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md",
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json",
    "https://docs.python.org/3/library/bisect.html#bisect.bisect_right"
  ]
}
---

搜索韩语短语“무엇을 도와드”却找不到结果，先看看转写片段是怎么拼接的。这个样本中，**保留原有空格，直接拼接片段**可以找到一处匹配。给片段之间加空格，或者逐段去掉首尾空格，结果都会变成零。

## 片段的边界可能落在词内

会议笔记应用 [Anarlog](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md) 的[韩语转写样本](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json)包含 925 条记录，每条都有 start、end 和 text 字段。其中 127 条的 text 只含空白字符。本例测试自行编写的文件读取程序，未测试应用本身的搜索功能。

从 0 开始编号，片段 8 是“무”，片段 9 是“엇을␣”，片段 10 是“도와드릴”。图中 ␣ 代表一个空格。插入分隔符会把第一个词拆成“무 엇을”。逐段执行 strip 又会删掉片段 9 末尾的空格，得到“무엇을도와드릴”。

![匹配从片段 8 开始，到片段 10 结束。最后一个字 릴 不在搜索词中，但在返回范围内。](/assets/img/architecture/2026-12-21-anarlog-transcript-search-zh-CN.svg)

## 将搜索结果定位到原始片段

在空目录中下载固定版本的文件。将 Python 代码保存为同目录下的 find.py，运行 `python3 find.py`。只用标准库，屏幕上仅显示结果摘要。

```bash
curl -fsSLO https://raw.githubusercontent.com/fastrepl/anarlog/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json
```

```python
import json
from bisect import bisect_right
from itertools import accumulate
from pathlib import Path

rows = json.loads(Path("transcription.json").read_text(encoding="utf-8"))
parts = [r["text"] for r in rows]
text = "".join(parts)
ends = list(accumulate(map(len, parts)))

def locate(q):
    if not q:
        raise ValueError("empty query")
    pos = text.find(q)
    if pos < 0:
        return None
    first = bisect_right(ends, pos)
    last = bisect_right(ends, pos + len(q) - 1)
    return first, last, rows[first]["start"], rows[last]["end"]

q = "무엇을 도와드"
print("rows", len(rows))
print("raw", text.count(q))
print("spaces", " ".join(parts).count(q))
print("strip", "".join(p.strip() for p in parts).count(q))
print("match", locate(q))
```

![直接拼接找到一处，另外两种方式都没有匹配。首次匹配返回 (8, 10, 2154, 3200)。](/assets/img/architecture/2026-12-21-anarlog-transcript-search-terminal.png)

在 Python 3.13.0 中，raw 输出 1，spaces 和 strip 均输出 0。match 的前两个值是片段索引，后两个值 2154 和 3200 来自原始记录的 start 和 end。片段 10 还包含搜索词之外的 릴，所以这个范围只适合粗略定位播放位置。

## 如何避免边界偏移一位

ends 保存每个片段结束后的第一个位置。假设第一个片段只有一个字符，位置 0 属于它，位置 1 已经属于下一个片段。[bisect_right](https://docs.python.org/3/library/bisect.html#bisect.bisect_right) 会越过相等的边界值。查找最后一个匹配字符时，要在起始位置加上搜索词长度后再减 1。

我逐段列出每个字符所属的片段索引，核对了全部 1,873 个位置，结果一致。空搜索词会触发异常，找不到时返回 None。函数只返回首次匹配。如果搜索前要合并空白或进行 Unicode 规范化，请保留转换后位置到原文位置的映射。本例没有核对音频同步。

[相关练习 · 排查 jcode 日志中的缺失值](/zh-CN/posts/2026-12-20-jcode-ndjson-stream/)
