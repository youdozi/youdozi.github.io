---
{
  "language": "en",
  "translationKey": "2026-12-20-cinetic-caption-frame-check",
  "routeSlug": "2026-12-20-cinetic-caption-frame-check",
  "title": "Which frame gets a caption at 3.467 seconds? A Python lab with Cinetic",
  "description": "Reproduce a one-frame rounding error at 60 fps and check 24 WebVTT cues against 3,600 sample times.",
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
  "reviewScope": "Compared two Python 3.13.0 calculations of the frame set using the official WebVTT file.",
  "reviewSources": [
    "https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md",
    "https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt",
    "https://www.w3.org/TR/webvtt1/"
  ]
}
---

The second Cinetic cue starts at 3.467 seconds. Multiplying by 60 gives 208.02. Truncating that value puts the caption on frame 208, about 0.33 milliseconds early. **With zero-based frames sampled at their start, the first eligible frame is 209.**

[Cinetic](https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md) is a motion design project for coding agents. Its showcase is listed as 60 seconds at 1080p60. We use only the timing lines in the [English captions](https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt) and assume a constant rate of exactly 60 fps.

## Why round both boundaries up?

Frames 208 and 209 start at 3,466.67 and 3,483.33 ms. The end time of 6,017 ms yields 361.02. Frame 362 is the first to start at or after the end, so the cue is off. The Python interval is `range(209, 362)`, ending on frame 361.

![Frame 208 precedes cue two, frames 209 through 361 show it and frame 362 excludes it](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-en.svg)

Integer milliseconds avoid floating-point rounding. For nonnegative integer n, `(n + 999) // 1000` computes the ceiling of n divided by 1,000. At the end boundary it gives the first frame to exclude.

## Replay the timing with one caption file

In an empty directory, use curl to fetch the media revision from December 16, 2026 UTC. No video or plugin is required. Save the Python code as frames.py and run `python3 frames.py`.

```sh
rev=1a3b25601cc390525eee35bdb5052751f8d0197f
curl -fsSL "https://raw.githubusercontent.com/Leonxlnx/cinetic/$rev/cinetic-v3-launch.en.vtt" -o demo.vtt
```

The [WebVTT specification](https://www.w3.org/TR/webvtt1/) allows settings after the end timestamp. Some lines here include `line:6%`, so the parser takes only the first token on the right. It expects this file’s full hours, minutes, seconds and milliseconds format.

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

### Observed output on Python 3.13.0

```text
cues 24
covered 3247 uncovered 353
cue 2 3467 6017 ms
floor 208 first 209
last 361 exclusive 362
```

![24 cues, 3,247 covered samples, 353 uncovered samples and frame 209 as the start of cue two](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-terminal.png)

## How to check the arithmetic

The first calculation takes the union of the frame ranges so overlapping cues count only once per frame. The second tests each of the 3,600 sample times directly against the inclusive start and exclusive end. The sets matched element for element.

The 353 samples without text do not establish a captioning error. You would need to watch and listen for silence or deliberate pauses. This lab did not measure player rendering or audio synchronization.

When building a renderer, also test a cue ending on an exact frame boundary. A cue ending at one second includes frame 59 and excludes frame 60. For 59.94 fps or variable frame rates, use the actual presentation timestamps.

[Related lab · Assemble streaming AG-UI messages](/en/posts/2026-12-20-ag-ui-text-delta/)
