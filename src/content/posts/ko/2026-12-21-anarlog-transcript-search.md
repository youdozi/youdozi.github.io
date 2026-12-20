---
{
  "language": "ko",
  "translationKey": "2026-12-21-anarlog-transcript-search",
  "routeSlug": "2026-12-21-anarlog-transcript-search",
  "title": "회의록에 분명히 있는 말이 검색되지 않을 때, Anarlog 전사 JSON으로 원인 찾기",
  "description": "한국어 전사 조각 925개로 공백 처리에 따라 검색 결과가 달라지는 이유를 재현하고, Python으로 검색어를 원본 구간에 연결합니다.",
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
  "reviewScope": "Anarlog의 공개 한국어 표본에서 Python 3.13.0으로 세 가지 결합 방식과 모든 문자 위치를 확인했습니다.",
  "reviewSources": [
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md",
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json",
    "https://docs.python.org/3/library/bisect.html#bisect.bisect_right"
  ]
}
---

회의록에서 ‘무엇을 도와드’를 검색했는데 한 건도 나오지 않는다면, 검색창에 입력한 문구보다 먼저 전사 조각을 합치는 코드를 살펴보세요. **이 표본은 각 조각에 들어 있는 공백을 그대로 살려 이어 붙여야** 한 건이 나옵니다. 조각마다 공백을 추가해도, 앞뒤 공백을 잘라내도 결과가 0건입니다.

## 조각의 경계와 단어의 경계가 다른 경우

회의 노트 앱 [Anarlog](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md)의 [공개 한국어 전사 파일](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json)에는 시작값, 종료값, 텍스트를 담은 항목이 925개 있습니다. 이 중 127개는 공백 문자만 담고 있습니다. 여기서는 앱의 검색 기능을 평가하지 않고, 이 파일을 가져와 직접 검색 기능을 만들 때 생기는 문제를 재현합니다.

0부터 세면 8번은 ‘무’, 9번은 ‘엇을␣’, 10번은 ‘도와드릴’입니다. 그림의 ␣는 실제 공백 한 칸을 뜻합니다. 사이마다 공백을 넣으면 ‘무 엇을’로 갈라집니다. 반대로 각 조각에 strip을 적용하면 9번 끝의 공백이 사라져 ‘무엇을도와드릴’이 됩니다.

![8번 무, 9번 엇을과 공백, 10번 도와드릴을 이어 검색하면 8번부터 10번까지가 선택되고 마지막 릴은 검색어 밖에 남습니다.](/assets/img/architecture/2026-12-21-anarlog-transcript-search-ko.svg)

## 검색한 문구를 원본 위치로 되돌리기

빈 폴더에서 아래 명령으로 고정된 버전의 파일을 받으세요. Python 코드를 같은 폴더에 find.py로 저장하고 `python3 find.py`를 실행합니다. 표준 라이브러리만 쓰며 원문 전체를 화면에 출력하지 않습니다.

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

![원문 연결은 1건, 공백 추가와 제거는 각각 0건이며 첫 일치는 (8, 10, 2154, 3200)입니다.](/assets/img/architecture/2026-12-21-anarlog-transcript-search-terminal.png)

Python 3.13.0에서 raw는 1, spaces와 strip은 각각 0이었습니다. match의 앞 두 값은 처음과 끝 조각의 인덱스입니다. 뒤의 2154와 3200은 원본의 start와 end입니다. 10번의 마지막 글자 ‘릴’은 검색어에 없지만 같은 조각에 속하므로 반환 범위에는 포함됩니다. 재생 위치를 잡는 데 쓸 수 있는 대략적인 범위입니다.

## 경계에서 한 칸 어긋나는 오류 막기

ends에는 각 조각이 끝난 직후의 문자 위치를 저장합니다. 길이가 1인 첫 조각을 생각해 보세요. 0번 글자는 첫 조각에 있고 1번 글자는 이미 다음 조각에 있습니다. [bisect_right](https://docs.python.org/3/library/bisect.html#bisect.bisect_right)는 같은 경계값을 지나 다음 위치를 찾습니다. 마지막 글자는 시작 위치에 검색어 길이를 더한 뒤 1을 빼야 합니다.

원문 1,873개 문자 위치를 조각별로 직접 나열한 인덱스와 대조해 모두 일치했습니다. 빈 검색어는 거부하고 일치하지 않으면 None을 반환합니다. 첫 일치만 찾으며, 검색 전에 공백을 줄이거나 유니코드를 정규화한다면 변환한 위치와 원본 위치의 대응표가 추가로 필요합니다. 실제 음성과의 동기화는 확인하지 않았습니다.

[관련 실습 · jcode 로그에서 값이 사라지는 이유](/ko/posts/2026-12-20-jcode-ndjson-stream/)
