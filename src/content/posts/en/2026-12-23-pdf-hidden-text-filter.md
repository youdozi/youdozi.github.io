---
{
  "language": "en",
  "translationKey": "2026-12-23-pdf-hidden-text-filter",
  "routeSlug": "2026-12-23-pdf-hidden-text-filter",
  "title": "White Text in a PDF Still Gets Extracted: Checking opendataloader-pdf's Hidden-Text Filter Default",
  "description": "With default settings, opendataloader-pdf 2.7.0 extracted white and transparent text. I measured what the filter removes, what legitimate text it loses, and built a regression test and review list.",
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
  "reviewScope": "Converted PDFs I built with opendataloader-pdf 2.7.0 on macOS 27.2.1 (Apple M2), Python 3.13.0, and OpenJDK 21.0.1 to check results per filter, conditions where the option is ignored, the regression test, the review script, and the Java API. No real LLM, hybrid server, or real scanned document was tested.",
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

White text on a white page is invisible to a person, but a text extractor still reads it. In a RAG or résumé pipeline, that text can end up in the LLM's input.

The [AI Safety page](https://opendataloader.org/docs/ai-safety) for opendataloader-pdf says its `hidden-text` filter, which targets this kind of text, is on by default. I converted a PDF I built with v2.7.0, and **with default settings, white text, transparent text, and text covered by a shape all stayed in the output.** Passing `--filter-hidden-text on` removed them, but it also removed text a reader can see, such as a white title on a photo.

This post checks what each filter removes, then builds a regression test for version upgrades and a script that lists removed text for review. I did not use a real LLM, so I did not test whether a model would follow a hidden sentence.

I ran everything on December 23, 2026, on macOS 27.2.1 (Apple M2) with Python 3.13.0 and OpenJDK 21.0.1. Anything I only read in the docs or source is labeled as such.

## The docs and the actual default disagree

This is what each source said on December 23.

| Source | What it says about `hidden-text` |
| --- | --- |
| [AI Safety page](https://opendataloader.org/docs/ai-safety) | Enabled by default |
| [v2.7.0 README](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/README.md#ai-safety-prompt-injection-protection) | Hidden text, such as transparent text, is filtered automatically |
| v2.7.0 CLI help | Default `off`, opt-in |
| [v2.7.0 source](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/api/FilterConfig.java) | `filterHiddenText = false` |

The history explains the gap. [PR #362](https://github.com/opendataloader-project/opendataloader-pdf/pull/362), released in v2.2.0, turned the filter off by default as part of a performance change. The CLI had no option to turn it back on until [PR #576](https://github.com/opendataloader-project/opendataloader-pdf/pull/576) added `--filter-hidden-text` in v2.5.19.

## Install

You need Java 11 or later and Python 3.11 or later, with `java` on your `PATH`. The virtual environment took 36 MB after installation.

```sh
mkdir hidden-text-lab && cd hidden-text-lab
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install --no-cache-dir opendataloader-pdf==2.7.0
```

## Build a PDF with markers

`make_pdf.py` uses only the standard library and puts one case on each page. `MARK-` markers are impossible or very hard for a person to read. `KEEP-` markers are legitimate text that should survive.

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

`KEEP-OCRCLEAN` and `KEEP-OCRGRAIN` imitate scanned documents, where invisible OCR text sits over the image so people can search and copy it. The only difference between the two pages is whether the scan has grain.

## Compare what each filter removes

`extract.py` collects the words on each page from the JSON output. The test and the review script below also use this file and its `PIPELINE` options.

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

`compare.py` compares the default, `on`, and all filters off. It also turns off each default filter in turn to see which markers come back.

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

Here are the actual results. With every filter off, all 17 markers appeared, so a missing marker was removed by a filter rather than lost in extraction.

| Marker | How it was placed | Default | `on` | Removed by |
| --- | --- | --- | --- | --- |
| `MARK-WHITE` | White text on a white page | **Kept** | Removed | hidden-text |
| `MARK-GRAY95` | 95% brightness gray | **Kept** | Removed | hidden-text |
| `MARK-GRAY90` | 90% brightness gray | Kept | **Kept** | None |
| `MARK-MODE3` | Text rendering mode 3 (not drawn) | **Kept** | Removed | hidden-text |
| `MARK-ALPHA0` | Zero opacity | **Kept** | Removed | hidden-text |
| `MARK-COVERED` | Covered by a white rectangle | **Kept** | Removed | hidden-text |
| `MARK-HALFPT` | 0.5 pt black text | Removed | Removed | tiny |
| `MARK-ONEPT` | 1 pt black text | Kept | **Kept** | None |
| `MARK-TWOPT` | 2 pt black text | Kept | **Kept** | None |
| `MARK-OFFPAGE` | Off the left edge of the page | Removed | Removed | off-page |
| `MARK-OFFCROP` | Outside the visible area (CropBox) | Removed | Removed | off-page |
| `MARK-LAYER` | On a layer that is switched off | Removed | Removed | hidden-ocg |

The off-page, tiny-text, and hidden-layer filters were on by default, as documented. Only `hidden-text` was off.

![The default filters remove PDF text that is off the page, tiny, or on a hidden layer. Without filter-hidden-text, everything else is output, including white text. With it on, the page is rendered, contrast is calculated, text below 1.2 is removed, and the rest is output.](/assets/img/architecture/2026-12-23-pdf-hidden-text-filter-en.svg)

The diagram summarizes the native Java path you get without extra modes. It leaves out `--sanitize` and the background graphics filter.

### Text that survives even with the filter on

`on` does not mean that all invisible text is removed.

- **Pale gray:** The [filter source](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/HiddenTextProcessor.java) removes text only when its contrast is below 1.2. When I varied the brightness on a white page, 92% was removed and 91% was kept.
- **1 pt text:** The docs say text at or below 1 pt is filtered. The [condition in the source](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/TextProcessor.java) requires both a text box height of at most 1 and a font size of at most 5. In this PDF, 1 pt Helvetica had a box height of 1.156, so it got through. Other fonts may behave differently.
- **Invisible text over an image:** The filter checks rendered contrast, not the rendering mode. Undrawn text over an image, like `KEEP-OCRCLEAN` below, can stay. The filter also cannot tell real OCR text from a planted sentence.

## Turning it on also removes legitimate text

All `KEEP-` markers survived with the default settings. With `on`, two of the five disappeared.

| Marker | Situation | `on` |
| --- | --- | --- |
| `KEEP-BLACK` | Black text on white | Kept |
| `KEEP-DARKBOX` | White text on a solid navy box | Kept |
| `KEEP-PHOTO` | White text on a dark, grainy photo | **Removed** |
| `KEEP-OCRCLEAN` | OCR text on a clean scan | Kept |
| `KEEP-OCRGRAIN` | OCR text on a grainy scan | **Removed** |

White text on a dark background is not always removed. What mattered here was whether the background color was uniform. The [veraPDF library source](https://github.com/veraPDF/veraPDF-wcag-algs/blob/45f1022f0ea95dfdeeed96327b91294943ec492f/src/main/java/org/verapdf/wcag/algorithms/semanticalgorithms/consumers/ContrastRatioConsumer.java) that calculates contrast returns 1.0 when the color it picked as the background covers less than 1% of the text area. A photo with finely scattered colors appears to hit that condition. I read this code at a commit on the default branch (`integration`). The bundled version, 1.31.53, has the same 1% threshold, but I did not step through it in a debugger.

The CLI help also warns that the filter can remove text on images, thin characters such as minus signs, and the OCR text of scanned pages. A minus sign survived my quick test, so I could not reproduce that case. If you handle many scans, try your own documents before turning the filter on everywhere.

## When the option is ignored

`--filter-hidden-text on` works only in the native Java path. I checked this with a separate tagged PDF containing white text.

| Combined with | White text | CLI warning |
| --- | --- | --- |
| Nothing | Removed | None |
| `--use-struct-tree`, tagged PDF | **Kept** | Says the filter is ignored |
| `--use-struct-tree`, untagged PDF | Removed | Says `use-struct-tree` is ignored because there is no structure tree |
| `--hybrid docling-fast --hybrid-fallback`, no server | **Kept** | Says the filter is ignored |

In the last case the server was unreachable and Java did all the work, yet the filter still was not applied. I did not test output processed by a real hybrid server.

**You do not see this warning with Python's `convert()`.** The conversion succeeded and the white text stayed, but nothing was printed, because `convert()` discards the log of a successful run. On the CLI, `--quiet` hides the warning too. That is why you should check for markers in the output, not just whether the option was passed.

The LangChain `OpenDataLoaderPDFLoader` has no argument to turn this filter on yet. I checked the [loader source](https://github.com/opendataloader-project/langchain-opendataloader-pdf/blob/ef52cdc88bf50bbe7a4d51a34508522b67771f5b/langchain_opendataloader_pdf/document_loaders.py) on December 23 but did not run it.

## A regression test for upgrades

Set `PIPELINE` in `extract.py` to the options your service uses. The test checks both that hidden markers are gone and that normal text remains, because a setup that deletes everything should not pass.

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

On this Mac the three tests passed in 1.3 to 2.5 seconds across runs. With `PIPELINE = {}`, which tests the defaults, two of them failed and reported five leftover markers, including `MARK-WHITE`.

`KNOWN_LEAKS` and `KNOWN_LOSSES` record known limits of v2.7.0. They are not a list of things that are fine. The test compares them exactly, so it fails whether a new version gets worse or better, and you can then look at the result and update the sets. If you process scans, first decide whether you can accept a setup that loses `KEEP-OCRGRAIN`.

## List removed text for review

The filter can remove legitimate text, so dropping it silently makes problems hard to notice. `review.py` compares the words on each page with all filters off and with the `PIPELINE` options. It also flags remaining text smaller than 4 pt, to catch small text the filters miss.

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

These are 6 of the 13 lines it printed.

```text
{"page": 1, "reason": "removed by filter", "text": "MARK-WHITE"}
{"page": 7, "reason": "removed by filter", "text": "MARK-HALFPT"}
{"page": 15, "reason": "removed by filter", "text": "KEEP-PHOTO"}
{"page": 17, "reason": "removed by filter", "text": "KEEP-OCRGRAIN"}
{"page": 9, "reason": "font size 2.0", "text": "MARK-TWOPT"}
{"page": 8, "reason": "font size 1.0", "text": "MARK-ONEPT"}
```

A hidden marker (`MARK-WHITE`) and wrongly removed text (`KEEP-PHOTO`) appear in the same list. A person decides which is which by looking at the original page. A two-page PDF with only normal text gave `0 item(s) to review` and exit code `0`.

Before using this for real, decide the following.

- **What to use before review:** On exit code `2`, hold the document or temporarily use only the filtered output, and mark it as possibly incomplete.
- **What it misses:** Normal-sized text the filter does not remove, such as `MARK-GRAY90` or invisible text over an image, is not listed. An empty list does not prove there is no hidden text.
- **Personal data in logs:** The output contains document text. For résumés, store it somewhere with restricted access instead of in CI logs.
- **Size threshold:** I chose 4 pt for this exercise. Adjust it if your documents have many footnotes or drawings.

## Turn it on from Java

The filter is off by default in the Java API too. I checked with `Demo.java`.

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

You can run it with the JAR inside the Python package.

```sh
JAR=$(python -c 'import opendataloader_pdf, pathlib; print(pathlib.Path(opendataloader_pdf.__file__).parent / "jar" / "opendataloader-pdf-cli.jar")')
java -cp "$JAR" Demo.java
```

It printed `default: false`, and the markers left in `java-out/markers.txt` matched the Python run with `on`.

## Processing time

With the filter on, each page is rendered to compare colors, so conversion takes longer. I converted a 100-page PDF with 12 lines of plain text per page six times per setting, alternating between them. The median was 0.80 seconds with `off` (0.79–0.97) and 2.15 seconds with `on` (2.04–3.18). These times include JVM startup and come from a Mac that was busy with other work. Do not generalize the ratio. Measure again with your own documents, especially image-heavy ones.

## What this filter cannot stop

This filter is only one layer of defense against prompt injection. Malicious instructions written in plainly visible text are not hidden, so they pass straight through. Treat extracted text as untrusted input, and separately limit the tools and automatic actions available to the LLM that reads it. For testing the LLM side, my [garak exercise](/en/posts/2026-12-23-garak-pass-check/) covers how far you can trust a scanner's PASS.

The PDF here is a small example made with English Helvetica text and synthetic images. I did not test CJK fonts, real scans, or PDFs with altered character mappings. Adding documents your service often receives as `KEEP` cases will make the test more trustworthy.

Delete the folder when you are done.

```sh
deactivate
cd .. && rm -rf hidden-text-lab
```
