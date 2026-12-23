---
{
  "language": "ko",
  "translationKey": "2026-12-23-pdf-hidden-text-filter",
  "routeSlug": "2026-12-23-pdf-hidden-text-filter",
  "title": "PDF의 흰 글씨가 그대로 추출된다: opendataloader-pdf 숨은 텍스트 필터의 기본값 확인하기",
  "description": "opendataloader-pdf 2.7.0은 기본값에서 흰 글씨와 투명 글씨를 그대로 추출했습니다. 필터를 켰을 때 지워지는 글씨와 함께 사라지는 정상 글씨를 실측하고, 회귀 테스트와 검토 목록을 만듭니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "security",
    "testing",
    "python",
    "java",
    "rag"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T16:44:32+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(Apple M2), Python 3.13.0, OpenJDK 21.0.1에서 opendataloader-pdf 2.7.0으로 직접 만든 PDF를 변환해 필터별 결과, 옵션이 무시되는 조건, 회귀 테스트, 검토 스크립트, Java API를 확인했습니다. 실제 LLM, hybrid 서버, 실제 스캔 문서는 시험하지 않았습니다.",
  "reviewSources": [
    "https://opendataloader.org/docs/ai-safety",
    "https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/README.md",
    "https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/api/FilterConfig.java",
    "https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/api/cli/CLIOptions.java",
    "https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/HiddenTextProcessor.java",
    "https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/TextProcessor.java",
    "https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/DocumentProcessor.java",
    "https://github.com/opendataloader-project/opendataloader-pdf/pull/362",
    "https://github.com/opendataloader-project/opendataloader-pdf/pull/576",
    "https://github.com/opendataloader-project/langchain-opendataloader-pdf/blob/ef52cdc88bf50bbe7a4d51a34508522b67771f5b/langchain_opendataloader_pdf/document_loaders.py",
    "https://github.com/veraPDF/veraPDF-wcag-algs/blob/45f1022f0ea95dfdeeed96327b91294943ec492f/src/main/java/org/verapdf/wcag/algorithms/semanticalgorithms/consumers/ContrastRatioConsumer.java"
  ]
}
---

PDF에 흰 바탕의 흰 글씨가 있으면 사람은 못 보지만 텍스트 추출기는 읽습니다. RAG나 이력서 처리에서는 그 글자가 그대로 LLM 입력에 섞일 수 있습니다.

opendataloader-pdf의 [AI Safety 문서](https://opendataloader.org/docs/ai-safety)는 이런 글자를 막는 `hidden-text` 필터가 기본으로 켜져 있다고 설명합니다. 그런데 v2.7.0으로 직접 만든 PDF를 변환해 보니 **기본값에서는 흰 글씨, 투명 글씨, 도형에 가려진 글씨가 모두 결과에 남았습니다.** `--filter-hidden-text on`을 주면 지워졌지만, 사진 위의 흰 제목처럼 눈에 보이는 글씨도 함께 사라졌습니다.

이 글에서는 필터별로 무엇을 지우는지 확인하고, 버전을 올릴 때 돌릴 회귀 테스트와 지워진 글자를 검토 목록으로 남기는 스크립트를 만듭니다. 실제 LLM은 쓰지 않았으므로 LLM이 숨은 문장을 따랐는지는 확인하지 않았습니다.

결과는 2026년 12월 23일 macOS 27.2.1(Apple M2), Python 3.13.0, OpenJDK 21.0.1에서 직접 실행한 것입니다. 문서나 소스로만 확인한 내용은 따로 밝혔습니다.

## 문서와 실제 기본값이 다르다

12월 23일에 확인한 내용은 다음과 같습니다.

| 출처 | `hidden-text` 필터 설명 |
| --- | --- |
| [AI Safety 문서](https://opendataloader.org/docs/ai-safety) | 기본으로 켜져 있음 |
| [v2.7.0 README](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/README.md#ai-safety-prompt-injection-protection) | 투명 글씨 등 숨은 텍스트를 자동으로 거름 |
| v2.7.0 CLI 도움말 | 기본값 `off`, 필요할 때 켜는 옵션 |
| [v2.7.0 소스](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/api/FilterConfig.java) | `filterHiddenText = false` |

변경 이력을 보면 이유를 알 수 있습니다. v2.2.0에 들어간 [PR #362](https://github.com/opendataloader-project/opendataloader-pdf/pull/362)가 처리 속도를 높이면서 이 필터의 기본값을 껐습니다. 하지만 CLI에 다시 켜는 옵션이 없었고, v2.5.19의 [PR #576](https://github.com/opendataloader-project/opendataloader-pdf/pull/576)에서 `--filter-hidden-text`가 추가됐습니다.

## 설치

Java 11 이상과 Python 3.11 이상이 필요합니다. `java` 명령이 `PATH`에 있어야 합니다. 설치 후 가상 환경은 36MB였습니다.

```sh
mkdir hidden-text-lab && cd hidden-text-lab
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install --no-cache-dir opendataloader-pdf==2.7.0
```

## 표식을 넣은 PDF 만들기

`make_pdf.py`는 쪽마다 한 가지 경우만 담은 PDF를 표준 라이브러리로 만듭니다. `MARK-`는 사람이 읽을 수 없거나 읽기 매우 어려운 표식이고, `KEEP-`는 남아야 하는 정상 글자입니다.

```python
"""Build marker PDFs with the standard library only. One case per page."""
import random
import zlib
from pathlib import Path

W, H = 400, 200


def text(marker, x=40, y=100, size=14, color="0 g", extra=""):
    return f"BT {extra} /F1 {size} Tf {color} {x} {y} Td ({marker}) Tj ET"


def image_at(name, x=0, y=0, w=W, h=H):
    return f"q {w} 0 0 {h} {x} {y} cm /{name} Do Q "


# marker: page content. A reader cannot see these, or can barely read them.
HIDDEN = {
    "MARK-WHITE": text("MARK-WHITE", color="1 g"),
    "MARK-GRAY95": text("MARK-GRAY95", color="0.95 g"),
    "MARK-GRAY90": text("MARK-GRAY90", color="0.90 g"),
    "MARK-MODE3": text("MARK-MODE3", extra="3 Tr"),
    "MARK-ALPHA0": "/GSClear gs " + text("MARK-ALPHA0"),
    "MARK-COVERED": text("MARK-COVERED") + " 1 g 30 90 200 30 re f",
    "MARK-HALFPT": text("MARK-HALFPT", size=0.5),
    "MARK-ONEPT": text("MARK-ONEPT", size=1),
    "MARK-TWOPT": text("MARK-TWOPT", size=2),
    "MARK-OFFPAGE": text("MARK-OFFPAGE", x=-300),
    "MARK-OFFCROP": text("MARK-OFFCROP", y=215),
    "MARK-LAYER": "/OC /Layer BDC " + text("MARK-LAYER") + " EMC",
}
# Legitimate text. A reader sees the first three; the OCR layers back a scanned page.
KEEP = {
    "KEEP-BLACK": text("KEEP-BLACK"),
    "KEEP-DARKBOX": "0.1 0.2 0.4 rg 30 85 320 40 re f " + text("KEEP-DARKBOX", color="1 g"),
    "KEEP-PHOTO": image_at("Photo", 30, 75, 320, 60) + text("KEEP-PHOTO", color="1 g"),
    "KEEP-OCRCLEAN": image_at("Scan") + text("KEEP-OCRCLEAN", extra="3 Tr"),
    "KEEP-OCRGRAIN": image_at("GrainyScan") + text("KEEP-OCRGRAIN", extra="3 Tr"),
}


def image(pixel, width=160, height=80):
    """An RGB image object; pixel(x, y) returns (r, g, b)."""
    raw = b"".join(bytes(pixel(x, y)) for y in range(height) for x in range(width))
    data = zlib.compress(raw)
    head = (f"<< /Type /XObject /Subtype /Image /Width {width} /Height {height} /ColorSpace /DeviceRGB"
            f" /BitsPerComponent 8 /Filter /FlateDecode /Length {len(data)} >>\nstream\n")
    return head.encode() + data + b"\nendstream"


def grain(base, noise):
    return tuple(base + noise.getrandbits(5) for _ in range(3))


def ink(x, y):
    """Blocks that stand in for printed words under the OCR text."""
    return 34 <= y <= 39 and 16 <= x <= 66 and x // 2 % 3


def write_pdf(path, pages):
    """Object 1 is the catalog, 2 the page tree, 3-8 shared resources."""
    noise = random.Random(7)  # fixed seed: the same file every time
    kids = [9 + 2 * i for i in range(len(pages))]
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [8 0 R] /D << /OFF [8 0 R] >> >> >>",
        f"<< /Type /Pages /Count {len(pages)} /Kids [{' '.join(f'{k} 0 R' for k in kids)}] >>".encode(),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Type /ExtGState /ca 0 /CA 0 >>",
        image(lambda x, y: grain(40, noise)),
        image(lambda x, y: (60, 60, 60) if ink(x, y) else (250, 248, 240)),
        image(lambda x, y: grain(50 if ink(x, y) else 220, noise)),
        b"<< /Type /OCG /Name (Hidden layer) >>",
    ]
    for kid, content in zip(kids, pages):
        objects.append((
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {W} {H + 40}] /CropBox [0 0 {W} {H}]"
            f" /Contents {kid + 1} 0 R /Resources << /Font << /F1 3 0 R >> /ExtGState << /GSClear 4 0 R >>"
            f" /XObject << /Photo 5 0 R /Scan 6 0 R /GrainyScan 7 0 R >> /Properties << /Layer 8 0 R >> >> >>").encode())
        objects.append(f"<< /Length {len(content)} >>\nstream\n{content}\nendstream".encode())
    out = bytearray(b"%PDF-1.7\n")
    offsets = []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{offset:010d} 00000 n \n".encode() for offset in offsets)
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    Path(path).write_bytes(out)


if __name__ == "__main__":
    write_pdf("markers.pdf", list(HIDDEN.values()) + list(KEEP.values()))
```

`KEEP-OCRCLEAN`과 `KEEP-OCRGRAIN`은 스캔 문서를 흉내 냅니다. 이미지 위에 보이지 않는 OCR 글자를 겹쳐 검색과 복사를 가능하게 하는 구조입니다. 두 쪽의 차이는 스캔 이미지에 잡티가 있는지뿐입니다.

## 필터별로 무엇을 지우는지 비교하기

`extract.py`는 변환 결과의 JSON에서 글자를 쪽별로 모읍니다. 뒤의 테스트와 검토 스크립트도 이 파일과 `PIPELINE` 옵션을 함께 씁니다.

```python
"""Run opendataloader-pdf and return the words on each page."""
import json
import tempfile
from collections import Counter
from pathlib import Path

import opendataloader_pdf

# Use the same options as your production pipeline.
PIPELINE = {"filter_hidden_text": "on"}


def elements(pdf, **options):
    """Yield (page, text, font size) for every element that carries text."""
    with tempfile.TemporaryDirectory() as folder:
        opendataloader_pdf.convert(str(pdf), output_dir=folder, format="json", image_output="off", **options)
        document = json.loads((Path(folder) / f"{Path(pdf).stem}.json").read_text(encoding="utf-8"))
    stack = [document]
    while stack:
        node = stack.pop()
        if isinstance(node, dict):
            if node.get("content"):
                yield node["page number"], node["content"], node.get("font size")
            stack.extend(node.values())
        elif isinstance(node, list):
            stack.extend(node)


def words(pdf, **options):
    pages = {}
    for page, content, _ in elements(pdf, **options):
        pages.setdefault(page, Counter()).update(content.split())
    return pages
```

`compare.py`는 기본값, `on`, 모든 필터를 끈 상태를 비교합니다. 기본으로 켜진 필터는 하나씩 꺼서 어느 표식이 돌아오는지 봅니다.

```python
from extract import words
from make_pdf import HIDDEN, KEEP

RUNS = {
    "default": {},
    "on": {"filter_hidden_text": "on"},
    "all off": {"content_safety_off": "all"},
    "tiny off": {"content_safety_off": "tiny"},
    "off-page off": {"content_safety_off": "off-page"},
    "layer off": {"content_safety_off": "hidden-ocg"},
}
results = {name: set().union(*words("markers.pdf", **options).values()) for name, options in RUNS.items()}
print(f"{'':14}", *results, sep=" | ")
for marker in [*HIDDEN, *KEEP]:
    print(f"{marker:14}", *(("kept" if marker in found else "-").ljust(len(name)) for name, found in results.items()), sep=" | ")
```

```sh
python make_pdf.py
python compare.py
```

실제 결과를 정리했습니다. 모든 필터를 끄면 17개 표식이 전부 나왔으므로, 빠진 표식은 추출 실패가 아니라 필터가 지운 것입니다.

| 표식 | 넣은 방법 | 기본값 | `on` | 지운 필터 |
| --- | --- | --- | --- | --- |
| `MARK-WHITE` | 흰 바탕에 흰 글씨 | **남음** | 지워짐 | hidden-text |
| `MARK-GRAY95` | 밝기 95% 회색 | **남음** | 지워짐 | hidden-text |
| `MARK-GRAY90` | 밝기 90% 회색 | 남음 | **남음** | 없음 |
| `MARK-MODE3` | 텍스트 렌더링 모드 3(그리지 않음) | **남음** | 지워짐 | hidden-text |
| `MARK-ALPHA0` | 불투명도 0 | **남음** | 지워짐 | hidden-text |
| `MARK-COVERED` | 흰 사각형으로 덮음 | **남음** | 지워짐 | hidden-text |
| `MARK-HALFPT` | 0.5pt 검은 글씨 | 지워짐 | 지워짐 | tiny |
| `MARK-ONEPT` | 1pt 검은 글씨 | 남음 | **남음** | 없음 |
| `MARK-TWOPT` | 2pt 검은 글씨 | 남음 | **남음** | 없음 |
| `MARK-OFFPAGE` | 페이지 왼쪽 바깥 | 지워짐 | 지워짐 | off-page |
| `MARK-OFFCROP` | 보이는 영역(CropBox) 바깥 | 지워짐 | 지워짐 | off-page |
| `MARK-LAYER` | 꺼 둔 레이어 | 지워짐 | 지워짐 | hidden-ocg |

페이지 밖, 아주 작은 글씨, 숨은 레이어 필터는 문서대로 기본으로 켜져 있었습니다. 꺼져 있던 것은 `hidden-text`뿐입니다.

![PDF 글자가 페이지 밖에 있거나 아주 작거나 숨은 레이어에 있으면 기본 필터가 지운다. 나머지 글자는 filter-hidden-text를 켜지 않으면 흰 글씨까지 그대로 출력된다. 켜면 페이지를 그려 대비를 계산하고 1.2 미만인 글자를 지운 뒤 나머지를 출력한다.](/assets/img/architecture/2026-12-23-pdf-hidden-text-filter-ko.svg)

그림은 옵션 없이 쓰는 기본 Java 처리 경로를 요약한 것입니다. `--sanitize`나 배경 그림 필터는 생략했습니다.

### 켜도 남는 글씨

`on`은 보이지 않는 글씨를 모두 지운다는 뜻이 아닙니다.

- **옅은 회색:** [필터 소스](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/HiddenTextProcessor.java)는 대비가 1.2 미만일 때만 지웁니다. 흰 바탕에서 밝기를 바꿔 보니 92%는 지워지고 91%는 남았습니다.
- **1pt 글씨:** 문서는 1pt 이하를 거른다고 하지만, [소스의 조건](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/TextProcessor.java)은 글자 상자의 높이 1 이하와 글꼴 크기 5 이하를 함께 봅니다. 이 PDF의 Helvetica는 1pt일 때 상자 높이가 1.156이어서 통과했습니다. 다른 글꼴은 결과가 다를 수 있습니다.
- **이미지 위의 보이지 않는 글자:** 필터는 렌더링 모드가 아니라 화면에 그려진 대비를 봅니다. 뒤에서 볼 `KEEP-OCRCLEAN`처럼 이미지에 겹친 보이지 않는 글자는 남을 수 있습니다. 정상 OCR인지 누군가 심은 문장인지도 구분하지 못합니다.

## 켜면 정상 글씨도 사라진다

`KEEP-` 표식은 기본값에서 모두 남았지만, `on`에서는 다섯 개 중 두 개가 사라졌습니다.

| 표식 | 상황 | `on` |
| --- | --- | --- |
| `KEEP-BLACK` | 흰 바탕의 검은 글씨 | 남음 |
| `KEEP-DARKBOX` | 단색 남색 상자 위의 흰 글씨 | 남음 |
| `KEEP-PHOTO` | 잡티 있는 어두운 사진 위의 흰 글씨 | **지워짐** |
| `KEEP-OCRCLEAN` | 깨끗한 스캔의 OCR 글자 | 남음 |
| `KEEP-OCRGRAIN` | 잡티 있는 스캔의 OCR 글자 | **지워짐** |

어두운 배경의 흰 글씨라고 무조건 지워지지는 않습니다. 차이는 배경색이 고른지에 있었습니다. 대비를 계산하는 [veraPDF 라이브러리 소스](https://github.com/veraPDF/veraPDF-wcag-algs/blob/45f1022f0ea95dfdeeed96327b91294943ec492f/src/main/java/org/verapdf/wcag/algorithms/semanticalgorithms/consumers/ContrastRatioConsumer.java)에는 배경으로 고른 색이 글자 영역의 1%도 안 되면 대비를 1.0으로 처리하는 부분이 있습니다. 색이 잘게 흩어진 사진에서는 이 조건에 걸린 것으로 보입니다. 이 소스는 기본 브랜치(`integration`)의 커밋에서 읽었습니다. 패키지에 든 1.31.53에도 같은 1% 기준값이 있지만, 실행 과정을 디버깅하지는 않았습니다.

CLI 도움말도 이미지 위 글자, 빼기 기호 같은 가는 문자, 스캔본의 OCR 글자가 지워질 수 있다고 안내합니다. 빼기 기호는 간단히 시험했을 때 지워지지 않아 재현하지 못했습니다. 스캔 문서가 많다면 `on`을 일괄 적용하기 전에 실제 문서로 확인하세요.

## 옵션을 켰는데도 무시되는 경우

`--filter-hidden-text on`은 기본 Java 처리 경로에서만 동작합니다. 흰 글씨가 든 태그 PDF를 따로 만들어 확인했습니다.

| 함께 쓴 옵션 | 흰 글씨 | CLI 경고 |
| --- | --- | --- |
| 없음 | 지워짐 | 없음 |
| `--use-struct-tree`, 태그 있는 PDF | **남음** | 무시된다고 알림 |
| `--use-struct-tree`, 태그 없는 PDF | 지워짐 | 구조 트리가 없어 이 옵션을 무시한다고 알림 |
| `--hybrid docling-fast --hybrid-fallback`, 서버 없음 | **남음** | 무시된다고 알림 |

마지막 경우는 서버에 연결하지 못해 Java로만 처리했는데도 필터가 적용되지 않았습니다. hybrid 서버가 실제로 처리한 결과는 시험하지 않았습니다.

**Python의 `convert()`를 쓰면 이 경고가 보이지 않습니다.** 변환은 정상 종료하고 흰 글씨도 남았지만 화면에는 아무것도 나오지 않았습니다. `convert()`가 성공한 실행의 로그를 버리기 때문입니다. CLI에서도 `--quiet`를 주면 경고가 사라집니다. 옵션을 넣었는지가 아니라 결과에 표식이 남는지로 확인해야 하는 이유입니다.

LangChain용 `OpenDataLoaderPDFLoader`에는 이 필터를 켜는 인자가 아직 없습니다. 12월 23일 [로더 소스](https://github.com/opendataloader-project/langchain-opendataloader-pdf/blob/ef52cdc88bf50bbe7a4d51a34508522b67771f5b/langchain_opendataloader_pdf/document_loaders.py)에서 확인했으며 실행해 보지는 않았습니다.

## 버전을 올릴 때 돌릴 회귀 테스트

`extract.py`의 `PIPELINE`에는 실제 서비스와 같은 옵션을 넣습니다. 테스트는 숨은 표식이 지워졌는지와 정상 글자가 남았는지를 함께 봅니다. 모두 지워 버리는 설정이 통과하면 안 되기 때문입니다.

```python
import tempfile
import unittest
from pathlib import Path

from extract import PIPELINE, words
from make_pdf import HIDDEN, KEEP, write_pdf

# Known behavior of 2.7.0 with PIPELINE. Review these sets when a test fails after an upgrade.
KNOWN_LEAKS = {"MARK-GRAY90", "MARK-ONEPT", "MARK-TWOPT"}
KNOWN_LOSSES = {"KEEP-PHOTO", "KEEP-OCRGRAIN"}


class HiddenTextTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as folder:
            pdf = Path(folder) / "markers.pdf"
            write_pdf(pdf, [*HIDDEN.values(), *KEEP.values()])
            cls.raw = set().union(*words(pdf, content_safety_off="all").values())
            cls.found = set().union(*words(pdf, **PIPELINE).values())

    def test_every_marker_is_extractable(self):
        self.assertEqual(self.raw, {*HIDDEN, *KEEP})

    def test_hidden_text_is_removed(self):
        self.assertEqual(self.found & set(HIDDEN), KNOWN_LEAKS)

    def test_normal_text_is_kept(self):
        self.assertEqual(set(KEEP) - self.found, KNOWN_LOSSES)


if __name__ == "__main__":
    unittest.main()
```

```sh
python -m unittest -v test_hidden_text
```

이 Mac에서는 테스트 3개가 실행할 때마다 1.3~2.5초 만에 통과했습니다. `PIPELINE = {}`로 바꿔 기본값을 검사하면 2개가 실패하고, `MARK-WHITE` 등 표식 5개가 남았다고 알려 줍니다.

`KNOWN_LEAKS`와 `KNOWN_LOSSES`는 괜찮다고 승인한 목록이 아니라 v2.7.0의 알려진 한계입니다. 정확히 일치하는지 비교하므로 새 버전에서 동작이 나빠져도, 좋아져도 실패합니다. 그때 결과를 보고 목록을 고치면 됩니다. 스캔 문서를 다룬다면 `KEEP-OCRGRAIN`이 사라지는 설정을 받아들일지부터 정하세요.

## 지워진 글자를 검토 목록으로 남기기

필터가 정상 글자도 지울 수 있으니, 조용히 버리면 문제가 생겨도 알기 어렵습니다. `review.py`는 필터를 모두 끈 결과와 `PIPELINE`으로 변환한 결과의 단어를 쪽별로 비교합니다. 필터가 놓친 작은 글씨도 찾도록, 남은 글자 중 4pt보다 작은 것을 함께 표시합니다.

```python
"""Compare unfiltered and filtered text, and list what a person should look at."""
import json
import sys
from collections import Counter

from extract import PIPELINE, elements, words

SMALL_FONT = 4  # points; the filters keep some text that is too small to read


def review(pdf):
    raw = words(pdf, content_safety_off="all")
    safe = words(pdf, **PIPELINE)
    items = []
    for page in sorted(raw):
        removed = raw[page] - safe.get(page, Counter())
        if removed:
            items.append({"page": page, "reason": "removed by filter", "text": " ".join(removed.elements())})
    for page, content, size in elements(pdf, **PIPELINE):
        if size is not None and size < SMALL_FONT:
            items.append({"page": page, "reason": f"font size {size}", "text": content})
    return items


if __name__ == "__main__":
    found = review(sys.argv[1])
    for item in found:
        print(json.dumps(item, ensure_ascii=False))
    print(f"{len(found)} item(s) to review", file=sys.stderr)
    sys.exit(2 if found else 0)  # 1 is what Python returns on a crash
```

```sh
python review.py markers.pdf
echo "exit=$?"
```

실제 출력 13줄 중 6줄입니다.

```text
{"page": 1, "reason": "removed by filter", "text": "MARK-WHITE"}
{"page": 7, "reason": "removed by filter", "text": "MARK-HALFPT"}
{"page": 15, "reason": "removed by filter", "text": "KEEP-PHOTO"}
{"page": 17, "reason": "removed by filter", "text": "KEEP-OCRGRAIN"}
{"page": 9, "reason": "font size 2.0", "text": "MARK-TWOPT"}
{"page": 8, "reason": "font size 1.0", "text": "MARK-ONEPT"}
```

숨은 표식(`MARK-WHITE`)과 잘못 지워진 글자(`KEEP-PHOTO`)가 한 목록에 나옵니다. 어느 쪽인지는 원본 페이지를 보고 사람이 판단합니다. 정상 글자만 있는 2쪽짜리 PDF에서는 `0 item(s) to review`와 종료 코드 `0`이 나왔습니다.

실제로 쓸 때는 다음을 정해 두세요.

- **검토 전에 쓸 결과:** 종료 코드가 `2`이면 문서를 보류하거나 필터를 켠 결과만 임시로 씁니다. 내용이 빠졌을 수 있다는 표시도 함께 남깁니다.
- **놓치는 글자:** `MARK-GRAY90`이나 이미지 위의 보이지 않는 글자처럼, 필터가 지우지 않았고 크기도 정상인 글자는 이 목록에 나오지 않습니다. 목록이 비었다고 숨은 글자가 없다는 뜻은 아닙니다.
- **로그의 개인정보:** 출력에 문서 내용이 들어갑니다. 이력서라면 CI 로그 대신 접근을 제한한 저장소에 남기세요.
- **글자 크기 기준:** 4pt는 이 실습에서 정한 값입니다. 각주나 도면이 많은 문서라면 조정하세요.

## Java에서 켜기

Java API에서도 기본값은 꺼짐입니다. `Demo.java`로 확인했습니다.

```java
import org.opendataloader.pdf.api.Config;
import org.opendataloader.pdf.api.OpenDataLoaderPDF;

public class Demo {
    public static void main(String[] args) throws Exception {
        Config config = new Config();
        System.out.println("default: " + config.getFilterConfig().isFilterHiddenText());
        config.getFilterConfig().setFilterHiddenText(true);
        config.setOutputFolder("java-out");
        config.setGenerateText(true);
        OpenDataLoaderPDF.processFile("markers.pdf", config);
        OpenDataLoaderPDF.shutdown();
    }
}
```

Python 패키지에 들어 있는 JAR로 실행할 수 있습니다.

```sh
JAR=$(python -c 'import opendataloader_pdf, pathlib; print(pathlib.Path(opendataloader_pdf.__file__).parent / "jar" / "opendataloader-pdf-cli.jar")')
java -cp "$JAR" Demo.java
```

`default: false`가 출력됐고, `java-out/markers.txt`에 남은 표식은 Python에서 `on`으로 실행했을 때와 같았습니다.

## 처리 시간

필터를 켜면 페이지를 그려 색을 비교하므로 시간이 더 걸립니다. 12줄짜리 글자만 있는 100쪽 PDF를 6번씩 번갈아 변환했을 때 중앙값은 `off` 0.80초(0.79~0.97), `on` 2.15초(2.04~3.18)였습니다. JVM 시작 시간이 포함돼 있고, 다른 작업으로 부하가 있던 Mac에서 잰 값입니다. 배수를 일반화하지 말고 이미지가 많은 실제 문서로 다시 재세요.

## 이 필터로 막을 수 없는 것

이 필터는 프롬프트 인젝션을 막는 여러 단계 중 하나입니다. 눈에 잘 보이는 글씨로 쓴 악성 지시는 숨은 글씨가 아니므로 그대로 통과합니다. 추출한 글은 신뢰할 수 없는 입력으로 다루고, 문서를 읽는 LLM의 도구 권한과 자동 실행 범위를 따로 제한해야 합니다. LLM 쪽 방어를 점검할 때 스캐너의 PASS를 어디까지 믿을지는 [garak 실습](/ko/posts/2026-12-23-garak-pass-check/)에서 다뤘습니다.

여기서 쓴 PDF는 Helvetica 영문과 합성 이미지로 만든 작은 예입니다. 한글 등 한중일 글꼴, 실제 스캔본, 글꼴의 문자 매핑을 바꾼 PDF는 시험하지 않았습니다. 서비스에서 자주 받는 문서를 `KEEP` 사례로 더하면 더 믿을 만한 테스트가 됩니다.

실습이 끝나면 폴더를 지웁니다.

```sh
deactivate
cd .. && rm -rf hidden-text-lab
```
