---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-cinetic-caption-frame-check",
  "routeSlug": "2026-12-20-cinetic-caption-frame-check",
  "title": "3.467 秒开始的字幕该从哪一帧显示？用 Python 核对 Cinetic 字幕",
  "description": "重现 60 fps 下字幕提前一帧的问题，用 3,600 个采样时刻核对 24 条 WebVTT 字幕。",
  "categories": [
    "ai"
  ],
  "tags": [
    "cinetic",
    "python",
    "webvtt",
    "video"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:24:18+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "用 Python 3.13.0 对官方 WebVTT 文件进行两种计算并核对帧集合。",
  "reviewSources": [
    "https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md",
    "https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt",
    "https://www.w3.org/TR/webvtt1/"
  ]
}
---

Cinetic 的第二条字幕从 3.467 秒开始。乘以 60 得到 208.02。直接舍去小数部分就会在编号 208 的帧上显示字幕，提前约 0.33 毫秒。**从 0 开始编号，并在每帧开始时判断是否显示字幕，首个符合条件的帧编号是 209。**

[Cinetic](https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md) 是一个借助编程智能体制作动态图形的项目。官方演示视频标注为 60 秒、1080p60。本实验只读取[英文字幕](https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt)中的时间信息，假设帧率恒定为每秒 60 帧。

## 为什么起点和终点都要向上取整？

编号 208 和 209 的帧分别从 3,466.67 和 3,483.33 毫秒开始。结束时间 6,017 毫秒换算后是 361.02。编号 362 的帧最先到达或超过结束时间，因此不再显示这条字幕。对应的 Python 区间是 `range(209, 362)`，最后显示到编号 361。

![第二条字幕在编号 208 时尚未开始，在 209 到 361 之间显示，从 362 起不再显示](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-zh-CN.svg)

使用整数毫秒可以避免浮点舍入误差。对于非负整数 n，`(n + 999) // 1000` 等于 n 除以 1,000 后向上取整。用于结束时间时，结果表示第一个要排除的帧编号。

## 用一份字幕文件复现实验

在空目录中用 curl 下载固定到 2026 年 12 月 16 日 UTC 媒体提交的文件。无需下载视频或安装插件。将下面的 Python 代码保存为 frames.py，运行 `python3 frames.py`。

```sh
rev=1a3b25601cc390525eee35bdb5052751f8d0197f
curl -fsSL "https://raw.githubusercontent.com/Leonxlnx/cinetic/$rev/cinetic-v3-launch.en.vtt" -o demo.vtt
```

[WebVTT 规范](https://www.w3.org/TR/webvtt1/)允许在结束时间后添加位置等设置。文件中有些行带有 `line:6%`，因此只读取右侧的第一项。脚本适用于这份包含时、分、秒和毫秒的文件。

```python
from pathlib import Path

def ms(stamp):
    h, m, s = stamp.split(":")
    sec, frac = s.split(".")
    return ((int(h) * 60 + int(m)) * 60 + int(sec)) * 1000 + int(frac)

def first(t):
    return (t * 60 + 999) // 1000

spans = []
for line in Path("demo.vtt").read_text(encoding="utf-8-sig").splitlines():
    if " --> " not in line:
        continue
    left, right = line.split(" --> ", 1)
    a, b = ms(left), ms(right.split()[0])
    if not 0 <= a < b <= 60000:
        raise ValueError(line)
    spans.append((a, b))

frames = set()
for a, b in spans:
    frames.update(range(first(a), first(b)))
reference = {i for i in range(3600)
             if any(a * 60 <= i * 1000 < b * 60 for a, b in spans)}
assert frames == reference
print("cues", len(spans))
print("covered", len(frames), "uncovered", 3600 - len(frames))
a, b = spans[1]
print("cue 2", a, b, "ms")
print("floor", a * 60 // 1000, "first", first(a))
print("last", first(b) - 1, "exclusive", first(b))
```

### Python 3.13.0 实测结果

```text
cues 24
covered 3247 uncovered 353
cue 2 3467 6017 ms
floor 208 first 209
last 361 exclusive 362
```

![24 条字幕覆盖 3,247 个时刻，另有 353 个时刻没有字幕，第二条从编号 209 开始](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-terminal.png)

## 如何验证计算结果？

第一种方法将每条字幕的帧范围取并集，即使字幕重叠也只计一次。第二种方法逐一检查 0 至 3,599 的采样时刻是否大于等于开始时间且小于结束时间。两个集合的元素完全一致。

353 个采样时刻没有字幕，并不能说明字幕有遗漏。判断是否为静音片段或有意留白，需要结合画面和声音。本实验没有测量播放器实际显示时间或音频同步情况。

编写渲染器时，还应测试字幕恰好在帧边界结束的情况。例如字幕在第 1 秒结束，最后显示到编号 59，排除编号 60。对于 59.94 fps 或可变帧率视频，请使用实际显示时间戳重新计算。

[相关实验 · 在 AG-UI 中拼接流式消息](/zh-CN/posts/2026-12-20-ag-ui-text-delta/)
