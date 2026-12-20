---
{
  "language": "en",
  "translationKey": "2026-12-21-anarlog-transcript-search",
  "routeSlug": "2026-12-21-anarlog-transcript-search",
  "title": "Why a phrase disappears from a meeting transcript in Python",
  "description": "Use 925 Korean transcript fragments from Anarlog to reproduce two whitespace bugs and map a search hit back to its source range.",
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
  "reviewScope": "Compared three joins and checked every character offset in the public Korean sample with Python 3.13.0.",
  "reviewSources": [
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md",
    "https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json",
    "https://docs.python.org/3/library/bisect.html#bisect.bisect_right"
  ]
}
---

A search for the Korean phrase “무엇을 도와드” returns no hits, even though the words appear in the transcript. Check how the fragments were joined. **Keeping the original spaces and adding no separators** gives one match in this sample. Both inserting spaces and trimming every fragment give zero.

## A fragment boundary can split a word

The [Korean sample](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/crates/data/src/korean_1/transcription.json) from the meeting notes app [Anarlog](https://github.com/fastrepl/anarlog/blob/4d49b57281e76d199bf89d33f96ae55d1629be2e/README.md) contains 925 records with start, end and text fields. Of these, 127 contain only whitespace in the text field. This exercise tests a custom reader for the file. It makes no claim about the app’s own search.

Counting from zero, fragment 8 is “무”, 9 is “엇을␣” and 10 is “도와드릴”. The symbol ␣ marks one space. Adding a separator splits the first word into “무 엇을”. Trimming each fragment removes the space after fragment 9, producing “무엇을도와드릴”.

![The match begins in fragment 8 and ends in fragment 10. The last syllable 릴 is outside the query but inside the returned range.](/assets/img/architecture/2026-12-21-anarlog-transcript-search-en.svg)

## Map a hit back to the source

Download the pinned file in an empty directory. Save the Python block as find.py alongside it and run `python3 find.py`. This uses the standard library and prints only a summary.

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

![The raw join finds one match. Both alternatives find zero. The first match returns (8, 10, 2154, 3200).](/assets/img/architecture/2026-12-21-anarlog-transcript-search-terminal.png)

In Python 3.13.0, raw printed 1 and both spaces and strip printed 0. The first two match values are fragment indices. The remaining values, 2154 and 3200, come from the original start and end fields. Fragment 10 includes the extra syllable 릴, so the range is a coarse playback cue that extends beyond the query.

## Avoid an off-by-one error

Each entry in ends points just past a fragment. Imagine a first fragment of length one. Character 0 belongs to it, but character 1 already belongs to the next fragment. [bisect_right](https://docs.python.org/3/library/bisect.html#bisect.bisect_right) moves past equal boundaries. For the last matching character, add the query length to the starting position and subtract one.

I checked all 1,873 character positions against a direct enumeration of fragment indices. Empty queries raise an error and missing phrases return None. The function returns only the first hit. If you collapse whitespace or normalize Unicode before searching, keep a mapping to the original offsets. I did not check audio synchronization.

[Related exercise · Find missing values in jcode logs](/en/posts/2026-12-20-jcode-ndjson-stream/)
