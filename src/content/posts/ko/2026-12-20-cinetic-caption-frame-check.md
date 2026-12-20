---
{
  "language": "ko",
  "translationKey": "2026-12-20-cinetic-caption-frame-check",
  "routeSlug": "2026-12-20-cinetic-caption-frame-check",
  "title": "3.467초에 시작하는 자막은 몇 번째 프레임에 뜰까? Cinetic과 Python으로 확인하기",
  "description": "60fps 영상에서 자막을 한 프레임 일찍 그리는 내림 오류를 재현하고, Cinetic의 WebVTT 자막 24개를 3,600개 시점과 대조합니다.",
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
  "reviewScope": "공식 WebVTT 파일을 Python 3.13.0에서 두 방식으로 계산해 프레임 집합을 대조했습니다.",
  "reviewSources": [
    "https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md",
    "https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt",
    "https://www.w3.org/TR/webvtt1/"
  ]
}
---

Cinetic의 두 번째 자막은 3.467초에 시작합니다. 60을 곱하면 208.02입니다. 소수점을 버려 208번 프레임에 자막을 그리면 시작 시각보다 약 0.33밀리초 빠릅니다. **프레임 번호를 0부터 매기고 각 프레임이 시작할 때 자막을 판정한다면 첫 프레임은 209번입니다.**

[Cinetic](https://github.com/Leonxlnx/cinetic/blob/3f7836b6b7b49f09c4b9768d8930b1ca8004164b/README.md)은 코딩 에이전트로 모션 디자인을 만드는 프로젝트입니다. 공식 소개 영상은 60초, 1080p60으로 안내돼 있습니다. 여기서는 [공개 영어 자막](https://github.com/Leonxlnx/cinetic/blob/1a3b25601cc390525eee35bdb5052751f8d0197f/cinetic-v3-launch.en.vtt)의 시간 정보만 읽고, 초당 정확히 60프레임인 고정 프레임률을 가정합니다.

## 시작과 끝을 모두 올림하는 이유

208번은 3,466.67ms, 209번은 3,483.33ms에 시작합니다. 종료 시각 6,017ms를 같은 방식으로 계산하면 361.02입니다. 종료 시각에 도달한 첫 프레임인 362번부터는 이 자막을 그리지 않습니다. 따라서 Python 범위는 `range(209, 362)`이고 마지막 프레임은 361번입니다.

![두 번째 자막의 208번은 시작 전, 209번부터 361번까지 표시, 362번은 종료 후](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-ko.svg)

시간을 정수 밀리초로 바꾸면 부동소수점 반올림 없이 계산할 수 있습니다. 0 이상의 정수 n에 대해 `(n + 999) // 1000`은 n을 1,000으로 나눈 뒤 올림한 값입니다. 종료 시각에 이 식을 적용한 값은 표시하지 않을 첫 번호입니다.

## 자막 파일 하나로 재현하기

빈 폴더에서 curl로 2026년 12월 16일 UTC의 미디어 커밋에 고정한 파일을 받습니다. 영상과 플러그인은 필요 없습니다. 다음 Python 코드를 frames.py로 저장하고 `python3 frames.py`를 실행하세요.

```sh
rev=1a3b25601cc390525eee35bdb5052751f8d0197f
curl -fsSL "https://raw.githubusercontent.com/Leonxlnx/cinetic/$rev/cinetic-v3-launch.en.vtt" -o demo.vtt
```

[WebVTT 사양](https://www.w3.org/TR/webvtt1/)에서 종료 시각 다음에는 위치 같은 설정이 올 수 있습니다. 이 파일에도 `line:6%`가 있어 오른쪽의 첫 항목만 읽습니다. 이 코드는 시·분·초와 밀리초가 모두 있는 이 파일에 맞췄습니다.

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

### Python 3.13.0 실행 결과

```text
cues 24
covered 3247 uncovered 353
cue 2 3467 6017 ms
floor 208 first 209
last 361 exclusive 362
```

![자막 24개, 표시 시점 3,247개, 빈 시점 353개와 두 번째 자막의 첫 번호 209를 확인한 출력](/assets/img/architecture/2026-12-20-cinetic-caption-frame-check-terminal.png)

## 계산이 맞는지 확인하는 방법

첫 계산은 자막별 프레임 범위를 집합으로 합칩니다. 자막이 겹쳐도 한 시점을 한 번만 세기 위해서입니다. 두 번째 계산은 0번부터 3,599번까지 각 시점이 시작 이상, 종료 미만인지 직접 비교합니다. 두 집합은 원소까지 같았습니다.

3,600개 시점 중 353개에서 자막이 없었다고 해서 자막이 빠졌다고 결론 내릴 수는 없습니다. 소리가 없는 장면이나 의도한 여백인지 판단하려면 영상을 함께 봐야 합니다. 실제 플레이어의 표시 시각과 오디오 동기화는 측정하지 않았습니다.

직접 렌더러를 만든다면 종료 시각이 정확히 프레임 경계에 오는 경우도 시험하세요. 예를 들어 1초에 끝나면 60번은 제외하고 59번까지만 그립니다. 59.94fps나 가변 프레임률 영상은 실제 타임스탬프에 맞춰 다시 계산해야 합니다.

[관련 실습 · AG-UI에서 스트리밍 메시지 조립하기](/ko/posts/2026-12-20-ag-ui-text-delta/)
