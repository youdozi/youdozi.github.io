---
{
  "language": "en",
  "translationKey": "2026-12-29-mineru-pdf-reading-order",
  "routeSlug": "2026-12-29-mineru-pdf-reading-order",
  "title": "How do you check two-column PDF reading order before RAG?",
  "description": "A two-page synthetic PDF separates missing block IDs from reading-order errors in two PyMuPDF text modes and MinerU Flash TXT.",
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
  "reviewScope": "Compared the MinerU 4.5.6 CLI and tier documentation at the release tag with the installed package. Checked ID counts and order on two synthetic PDF pages offline on arm64 macOS with Python 3.13.0, DocVortex 0.10.1, pypdfium2 5.16.1, and PyMuPDF 1.27.2.3. OCR, model-based parsing, RAG answer quality, and throughput were outside the evaluation.",
  "reviewSources": [
    "https://github.com/opendatalab/MinerU",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md",
    "https://pymupdf.readthedocs.io/en/latest/app1.html"
  ]
}
---

Before splitting a PDF into chunks for RAG retrieval, compare the extracted block order with a reading order set by a human. On the synthetic PDF below, both PyMuPDF modes and MinerU Flash TXT found all four IDs on the two-column page. All three put the first sentence on the right before the second sentence on the left. Chunking adjacent sentences in that order could put two separate procedures in the same chunk.

## Set the expected order before extraction

Each page has four one-line blocks of English text. The one-column control on page 1 is written and read in the same order, `S1 S2 S3 S4`. Page 2 is designed to be read down the left column, then down the right. Its expected sequence is `L1 L2 R1 R2`, but the PDF is written across each row in the order `L1 R1 L2 R2`. Coordinates determine placement on the page. The sequence of `insert_text` calls determines the write order. The PDF contains no tables, headers, images, or PDF reading-order tags.

![Extract a one-column and a two-column page with both PyMuPDF modes and MinerU Flash TXT. Compare missing and extra IDs and exact order per page. Page 2 is meant to read L1, L2, R1, R2. All three outputs read L1, R1, L2, R2.](/assets/img/architecture/2026-12-29-mineru-pdf-reading-order-en.svg)

`missing` and `extra` compare how often each ID appears. Duplicate IDs show up in `extra`. `exact` compares the whole sequence in order. The diagram omits the page count and parse mode checks.

## Reproduce locally

The test ran on arm64 macOS with Python `3.13.0` and uv `0.9.11`. Install the PyPI packages in a virtual environment in an empty working directory. On Apple Silicon, Torch is a platform dependency of the base MinerU package. The parse did not download model weights. [MinerU repository](https://github.com/opendatalab/MinerU)

```sh
uv venv --python 3.13.0 .venv
uv --no-cache pip install --python .venv/bin/python \
  --default-index https://pypi.org/simple \
  --only-binary :all: --no-binary jieba \
  'mineru==4.5.6' 'docvortex==0.10.1' 'pypdfium2==5.16.1' 'PyMuPDF==1.27.2.3'
```

Save this as `make_pdf.py`. The `x` coordinates separate the columns, and `y` sets each line’s baseline.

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

Save this as `check_order.py`. PyMuPDF reads text in the original write order with `get_text("text", sort=False)` and uses page positions with `sort=True`. For MinerU, the checker reads text from each page’s `blocks` array in the middle JSON and preserves that array’s order. It handles the plain text blocks in this fixture. [PyMuPDF text extraction documentation](https://pymupdf.readthedocs.io/en/latest/app1.html)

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

After installation, macOS `sandbox-exec` blocks network access. Running local `mineru-kit parse` with `--tier flash --ocr-mode txt` uses the PDF’s embedded text. MinerU 4.5.6 Flash TXT can use PP-DocLayoutV4 when native layout confidence falls below a threshold. This comparison sets the threshold to `0` to disable that condition. The branch was checked in the installed code, and the output records the tier and parse mode. On this synthetic input, the comparison used DocVortex’s native path without OCR or a VLM. [4.5.6 CLI documentation](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md) · [4.5.6 tier documentation](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md)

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

## Observed output and scope

```text
PyMuPDF sort=False p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=False p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
PyMuPDF sort=True p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=True p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
mineru 4.5.6 tier=flash parse_mode=txt
MinerU Flash TXT p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
MinerU Flash TXT p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
```

Page 2 has `missing=[]` and `extra=[]` alongside `exact=False`. All three extraction paths returned the same mismatched sequence. A rerun in the same offline environment with the default threshold of `0.90` produced byte-identical middle JSON for this fixture. `cmp` returned exit code 0 with no output.

```sh
MINERU_FLASH_LAYOUT_CONFIDENCE_THRESHOLD=0.90 \
  sandbox-exec -f offline.sb .venv/bin/mineru-kit parse fixtures.pdf \
  -o flash-default.json --tier flash --ocr-mode txt --format middle_json
cmp flash.json flash-default.json
```

In a batch pipeline, this check fits between extraction and chunking. Set an expected sequence for a few pages of each document type and check page-level omissions, duplicates, and ordering independently. This test covers IDs and middle JSON on two pages of English plain text. It did not evaluate Basic or Standard layout models, OCR on scans, other languages, complex PDFs, throughput, or final RAG answer quality.
