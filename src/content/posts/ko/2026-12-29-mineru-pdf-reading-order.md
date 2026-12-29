---
{
  "language": "ko",
  "translationKey": "2026-12-29-mineru-pdf-reading-order",
  "routeSlug": "2026-12-29-mineru-pdf-reading-order",
  "title": "RAG에 넣기 전 PDF 두 단의 읽기 순서를 어떻게 검사할까?",
  "description": "두 페이지짜리 합성 PDF에서 PyMuPDF의 두 추출 모드와 MinerU Flash TXT를 비교해 블록 누락과 두 단 읽기 순서를 따로 검사합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "mineru",
    "pdf",
    "rag"
  ],
  "kind": "post",
  "publishedAt": "2026-12-29T21:40:34+09:00",
  "reviewedAt": "2026-12-29",
  "reviewStatus": "source-audited",
  "reviewScope": "MinerU 4.5.6 태그의 CLI·tier 문서와 설치본을 대조했습니다. macOS arm64에서 Python 3.13.0, DocVortex 0.10.1, pypdfium2 5.16.1, PyMuPDF 1.27.2.3으로 합성 PDF 두 페이지의 ID 누락·중복과 순서를 오프라인에서 확인했습니다. OCR, 모델 기반 파싱, RAG 답변 품질과 처리 속도는 평가 범위 밖입니다.",
  "reviewSources": [
    "https://github.com/opendatalab/MinerU",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md",
    "https://pymupdf.readthedocs.io/en/latest/app1.html"
  ]
}
---

PDF를 RAG 검색용 청크로 나누기 전에, 사람이 정한 블록 순서와 추출 순서를 비교하세요. 아래 합성 PDF에서는 PyMuPDF 두 모드와 MinerU Flash TXT 모두 두 단의 ID 네 개를 찾았습니다. 그러나 세 출력 모두 왼쪽 단의 두 번째 문장보다 오른쪽 단의 첫 문장을 먼저 내보냈습니다. 이 순서로 인접 문장을 묶으면 서로 다른 절차가 같은 청크에 들어갈 수 있습니다.

## 추출 전에 기준 순서 고정하기

두 페이지에 영어 한 줄짜리 블록을 네 개씩 둡니다. 1쪽 대조군은 한 단이며, 쓰는 순서와 읽는 순서가 모두 `S1 S2 S3 S4`입니다. 2쪽은 왼쪽 단을 끝낸 뒤 오른쪽 단을 읽도록 설계했습니다. 기준은 `L1 L2 R1 R2`이며, PDF에는 같은 높이의 좌우 블록을 번갈아 `L1 R1 L2 R2` 순서로 씁니다. 좌표는 화면 배치를 정하고, `insert_text` 호출 순서는 PDF에 기록하는 순서를 정합니다. 표, 헤더, 이미지, PDF 읽기 순서 태그는 넣지 않았습니다.

![한 단과 두 단의 합성 PDF를 PyMuPDF 두 모드와 MinerU Flash TXT로 추출합니다. 페이지별 ID로 누락·초과와 순서 일치를 검사합니다. 두 단은 L1, L2, R1, R2가 기준이지만 세 출력 모두 L1, R1, L2, R2였습니다.](/assets/img/architecture/2026-12-29-mineru-pdf-reading-order-ko.svg)

`missing`과 `extra`는 ID별 개수를 비교합니다. 중복 ID도 `extra`에 나타납니다. `exact`는 전체 ID 목록을 순서대로 비교합니다. 그림은 페이지 수와 파싱 모드 확인을 생략했습니다.

## 로컬에서 재현하기

macOS arm64에서 Python `3.13.0`과 uv `0.9.11`을 사용했습니다. 빈 작업 디렉터리에서 PyPI 패키지를 가상환경에 설치합니다. Apple Silicon에서는 MinerU 기본 패키지의 플랫폼 의존성으로 Torch도 설치됩니다. 파싱에는 가중치를 받지 않았습니다. [MinerU 저장소](https://github.com/opendatalab/MinerU)

```sh
uv venv --python 3.13.0 .venv
uv --no-cache pip install --python .venv/bin/python \
  --default-index https://pypi.org/simple \
  --only-binary :all: --no-binary jieba \
  'mineru==4.5.6' 'docvortex==0.10.1' 'pypdfium2==5.16.1' 'PyMuPDF==1.27.2.3'
```

아래를 `make_pdf.py`로 저장합니다. `x`는 두 단의 가로 위치를 나누고, `y`는 각 줄의 기준선을 지정합니다.

```python
import pymupdf

pages = [
    [
        ("S1 Open the vent.", 54, 80),
        ("S2 Check the gauge.", 54, 145),
        ("S3 Record the reading.", 54, 210),
        ("S4 Close the vent.", 54, 275),
    ],
    [
        ("L1 Close the inlet.", 54, 80),
        ("R1 Open the outlet.", 330, 80),
        ("L2 Record inlet pressure.", 54, 145),
        ("R2 Record outlet pressure.", 330, 145),
    ],
]

with pymupdf.open() as pdf:
    for placements in pages:
        page = pdf.new_page(width=612, height=400)
        for text, x, y in placements:
            page.insert_text((x, y), text, fontsize=12)
    pdf.save("fixtures.pdf")
```

다음을 `check_order.py`로 저장합니다. PyMuPDF는 `get_text("text", sort=False)`로 원래 기록 순서의 텍스트를, `sort=True`로 위치를 고려한 텍스트를 가져옵니다. MinerU는 중간 JSON의 페이지별 `blocks` 배열에서 텍스트를 꺼내며 좌표로 다시 정렬하지 않습니다. 이 코드는 예제의 평문 블록만 읽습니다. [PyMuPDF 텍스트 추출 문서](https://pymupdf.readthedocs.io/en/latest/app1.html)

```python
import json
import re
from collections import Counter
from pathlib import Path

import pymupdf

expected = [
    ["S1", "S2", "S3", "S4"],
    ["L1", "L2", "R1", "R2"],
]
pattern = re.compile(r"\b(?:S[1-4]|[LR][12])\b")


def check(label, page_texts):
    if len(page_texts) != len(expected):
        raise ValueError(f"{label}: expected {len(expected)} pages")
    for page, (text, want) in enumerate(zip(page_texts, expected), start=1):
        got = pattern.findall(text)
        missing = list((Counter(want) - Counter(got)).elements())
        extra = list((Counter(got) - Counter(want)).elements())
        print(f"{label} p{page}: {' '.join(got)}"
              f" | missing={missing} extra={extra} exact={got == want}")


with pymupdf.open("fixtures.pdf") as pdf:
    for sort in (False, True):
        check(f"PyMuPDF sort={sort}", [
            page.get_text("text", sort=sort) for page in pdf
        ])

middle = json.loads(Path("flash.json").read_text(encoding="utf-8"))
producer = middle["metadata"]["producer"]
mode = middle["extensions"]["mineru"]
print(f'{producer["name"]} {producer["version"]}'
      f' tier={mode["tier"]} parse_mode={mode["parse_mode"]}')
assert (mode["tier"], mode["parse_mode"]) == ("flash", "txt")
assert [page["page_idx"] for page in middle["pages"]] == [0, 1]
check("MinerU Flash TXT", [
    "\n".join(
        span["content"]
        for block in page["blocks"] if block["type"] == "text"
        for span in block["content"] if span["type"] == "text"
    )
    for page in middle["pages"]
])
```

설치 뒤에는 macOS의 `sandbox-exec`로 네트워크를 차단합니다. 로컬 `mineru-kit parse`에 `--tier flash --ocr-mode txt`를 줘 PDF에 들어 있는 텍스트를 사용합니다. MinerU 4.5.6의 Flash TXT는 레이아웃 신뢰도가 임계값보다 낮으면 PP-DocLayoutV4를 쓸 수 있습니다. 이 비교에서는 임계값을 `0`으로 지정해 그 조건을 끄고, 설치된 코드에서 해당 분기와 출력의 tier·모드 필드를 확인했습니다. 이 합성 입력에서는 DocVortex의 네이티브 경로를 비교했으며 OCR이나 VLM을 실행하지 않았습니다. [4.5.6 CLI 문서](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md) · [4.5.6 tier 문서](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md)

```sh
export MINERU_HOME="$PWD/mineru-home"
export MINERU_UPDATE_CHECK_ENABLED=false MINERU_TELEMETRY_DISABLED=1
cat > offline.sb <<'EOF'
(version 1)
(allow default)
(deny network*)
EOF
sandbox-exec -f offline.sb .venv/bin/python make_pdf.py
MINERU_FLASH_LAYOUT_CONFIDENCE_THRESHOLD=0 \
  sandbox-exec -f offline.sb .venv/bin/mineru-kit parse fixtures.pdf \
  -o flash.json --tier flash --ocr-mode txt --format middle_json
sandbox-exec -f offline.sb .venv/bin/python check_order.py
```

## 실제 출력과 적용 범위

```text
PyMuPDF sort=False p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=False p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
PyMuPDF sort=True p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=True p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
mineru 4.5.6 tier=flash parse_mode=txt
MinerU Flash TXT p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
MinerU Flash TXT p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
```

2쪽에서 `missing=[]`와 `extra=[]`인데도 `exact=False`입니다. 세 추출 경로 모두 같은 순서로 어긋났습니다. 마지막으로 같은 오프라인 환경에서 기본 임계값인 `0.90`으로 다시 실행했습니다. 이 PDF에서는 중간 JSON이 바이트 단위로 같았고 `cmp`는 출력 없이 종료 코드 0을 반환했습니다.

```sh
MINERU_FLASH_LAYOUT_CONFIDENCE_THRESHOLD=0.90 \
  sandbox-exec -f offline.sb .venv/bin/mineru-kit parse fixtures.pdf \
  -o flash-default.json --tier flash --ocr-mode txt --format middle_json
cmp flash.json flash-default.json
```

배치 파이프라인에서 이 검사를 넣을 곳은 추출 뒤, 청크 생성 전입니다. 각 문서 종류에 맞게 몇 페이지의 순서를 먼저 정하고 페이지별 누락·중복과 순서 오류를 따로 확인할 수 있습니다. 여기서 확인한 범위는 영어 평문 두 페이지의 ID와 중간 JSON입니다. Basic·Standard의 레이아웃 모델, 스캔 OCR, 다른 언어, 복잡한 PDF, 처리 속도나 최종 RAG 답변 품질은 평가하지 않았습니다.
