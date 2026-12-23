---
{
  "language": "zh-CN",
  "translationKey": "2026-12-23-pdf-hidden-text-filter",
  "routeSlug": "2026-12-23-pdf-hidden-text-filter",
  "title": "PDF 里的白字会被照样提取：验证 opendataloader-pdf 隐藏文本过滤器的默认值",
  "description": "opendataloader-pdf 2.7.0 在默认设置下会照样提取白字和透明文字。本文实测开启过滤器后会删除哪些文字、误删哪些正常文字，并编写回归测试和待审清单。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Python 3.13.0 和 OpenJDK 21.0.1 上，用 opendataloader-pdf 2.7.0 转换自制 PDF，确认了各过滤器的结果、选项被忽略的条件、回归测试、审查脚本和 Java API。未测试真实 LLM、hybrid 服务器和真实扫描文档。",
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

白底上的白字，人眼看不到，文本提取工具却能读到。在 RAG 或简历处理流程中，这些文字可能会直接混入 LLM 的输入。

opendataloader-pdf 的 [AI Safety 文档](https://opendataloader.org/docs/ai-safety)称，用来拦截这类文字的 `hidden-text` 过滤器默认开启。但我用 v2.7.0 转换自制的 PDF 后发现，**在默认设置下，白字、透明文字和被图形遮住的文字全都留在了结果里。** 加上 `--filter-hidden-text on` 后它们会被删除，但照片上的白色标题等肉眼可见的文字也会一起消失。

本文先确认每个过滤器会删除什么，再编写升级版本时使用的回归测试，以及把被删文字列入待审清单的脚本。实验没有使用真实 LLM，因此没有验证模型是否会听从隐藏的句子。

以下结果均于 2026 年 12 月 23 日在 macOS 27.2.1（Apple M2）、Python 3.13.0 和 OpenJDK 21.0.1 上实际运行得到。仅通过文档或源码确认的内容会另行说明。

## 文档与实际默认值不一致

12 月 23 日查到的内容如下。

| 来源 | 对 `hidden-text` 过滤器的说明 |
| --- | --- |
| [AI Safety 文档](https://opendataloader.org/docs/ai-safety) | 默认开启 |
| [v2.7.0 README](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/README.md#ai-safety-prompt-injection-protection) | 自动过滤透明文字等隐藏文本 |
| v2.7.0 CLI 帮助 | 默认 `off`，需要时手动开启 |
| [v2.7.0 源码](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/api/FilterConfig.java) | `filterHiddenText = false` |

从变更记录可以看出原因。随 v2.2.0 发布的 [PR #362](https://github.com/opendataloader-project/opendataloader-pdf/pull/362) 在提升处理速度时，把这个过滤器改成了默认关闭。但当时 CLI 没有重新开启它的选项，直到 v2.5.19 的 [PR #576](https://github.com/opendataloader-project/opendataloader-pdf/pull/576) 才加入 `--filter-hidden-text`。

## 安装

需要 Java 11 或更高版本、Python 3.11 或更高版本，并且 `java` 命令要在 `PATH` 中。安装后虚拟环境占用 36MB。

```sh
mkdir hidden-text-lab && cd hidden-text-lab
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install --no-cache-dir opendataloader-pdf==2.7.0
```

## 制作带标记的 PDF

`make_pdf.py` 只用标准库生成 PDF，每页放一种情况。`MARK-` 是人看不到或极难看清的标记，`KEEP-` 是应当保留的正常文字。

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

`KEEP-OCRCLEAN` 和 `KEEP-OCRGRAIN` 模拟扫描文档：在图像上叠加一层不可见的 OCR 文字，方便搜索和复制。两页的区别只在于扫描图像有没有噪点。

## 比较每个过滤器删除了什么

`extract.py` 从转换得到的 JSON 中按页收集文字。后面的测试和审查脚本也会使用这个文件和其中的 `PIPELINE` 选项。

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

`compare.py` 比较默认设置、`on` 和关闭全部过滤器的结果，并逐一关闭默认开启的过滤器，看哪些标记会重新出现。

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

实际结果整理如下。关闭全部过滤器后，17 个标记全部出现。因此，缺少的标记是被过滤器删除的，而不是提取失败。

| 标记 | 放置方式 | 默认 | `on` | 由哪个过滤器删除 |
| --- | --- | --- | --- | --- |
| `MARK-WHITE` | 白底白字 | **保留** | 删除 | hidden-text |
| `MARK-GRAY95` | 亮度 95% 的灰色 | **保留** | 删除 | hidden-text |
| `MARK-GRAY90` | 亮度 90% 的灰色 | 保留 | **保留** | 无 |
| `MARK-MODE3` | 文本渲染模式 3（不绘制） | **保留** | 删除 | hidden-text |
| `MARK-ALPHA0` | 不透明度为 0 | **保留** | 删除 | hidden-text |
| `MARK-COVERED` | 用白色矩形盖住 | **保留** | 删除 | hidden-text |
| `MARK-HALFPT` | 0.5pt 黑字 | 删除 | 删除 | tiny |
| `MARK-ONEPT` | 1pt 黑字 | 保留 | **保留** | 无 |
| `MARK-TWOPT` | 2pt 黑字 | 保留 | **保留** | 无 |
| `MARK-OFFPAGE` | 页面左侧之外 | 删除 | 删除 | off-page |
| `MARK-OFFCROP` | 可见区域（CropBox）之外 | 删除 | 删除 | off-page |
| `MARK-LAYER` | 已关闭的图层 | 删除 | 删除 | hidden-ocg |

页面外文字、极小文字和隐藏图层的过滤器与文档一致，默认都是开启的。关闭的只有 `hidden-text`。

![PDF 文字如果在页面外、极小或位于隐藏图层，会被默认过滤器删除。其余文字在未开启 filter-hidden-text 时原样输出，白字也不例外。开启后会渲染页面并计算对比度，删除低于 1.2 的文字，再输出剩余文字。](/assets/img/architecture/2026-12-23-pdf-hidden-text-filter-zh-CN.svg)

图中概括的是不加其他模式时的原生 Java 处理路径，省略了 `--sanitize` 和背景图形过滤器。

### 开启后仍会留下的文字

`on` 并不表示会删除所有看不见的文字。

- **浅灰色：** [过滤器源码](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/HiddenTextProcessor.java)只删除对比度低于 1.2 的文字。在白底上改变亮度测试时，92% 被删除，91% 被保留。
- **1pt 文字：** 文档称会过滤 1pt 及以下的文字，但[源码中的条件](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/TextProcessor.java)要求文字框高度不超过 1，同时字号不超过 5。这个 PDF 中 1pt 的 Helvetica 文字框高度为 1.156，所以没有被过滤。换成其他字体，结果可能不同。
- **图像上的不可见文字：** 过滤器看的是渲染后的对比度，而不是渲染模式。像后文的 `KEEP-OCRCLEAN` 这样叠加在图像上的不可见文字可能会保留。过滤器也无法区分正常 OCR 文字和被人植入的句子。

## 开启后，正常文字也会消失

默认设置下，`KEEP-` 标记全部保留。改为 `on` 后，五个中有两个消失了。

| 标记 | 场景 | `on` |
| --- | --- | --- |
| `KEEP-BLACK` | 白底黑字 | 保留 |
| `KEEP-DARKBOX` | 纯深蓝色块上的白字 | 保留 |
| `KEEP-PHOTO` | 带噪点的深色照片上的白字 | **删除** |
| `KEEP-OCRCLEAN` | 干净扫描件的 OCR 文字 | 保留 |
| `KEEP-OCRGRAIN` | 带噪点扫描件的 OCR 文字 | **删除** |

深色背景上的白字并不一定会被删除，这里的差别在于背景颜色是否均匀。负责计算对比度的 [veraPDF 库源码](https://github.com/veraPDF/veraPDF-wcag-algs/blob/45f1022f0ea95dfdeeed96327b91294943ec492f/src/main/java/org/verapdf/wcag/algorithms/semanticalgorithms/consumers/ContrastRatioConsumer.java)中有一项处理：如果选作背景的颜色在文字区域中占比不到 1%，就把对比度视为 1.0。颜色细碎分散的照片似乎正好符合这个条件。这段源码取自默认分支（`integration`）的一个提交。软件包内置的 1.31.53 也有同样的 1% 阈值，但我没有调试其执行过程。

CLI 帮助也提醒，图像上的文字、减号等细小字符以及扫描件的 OCR 文字可能会被删除。我简单测试时减号没有被删除，未能复现这种情况。如果要处理大量扫描件，请先用实际文档验证，再决定是否全面开启。

## 开启了选项却被忽略的情况

`--filter-hidden-text on` 只在原生 Java 处理路径中有效。我另外制作了一个含白字的带标签 PDF 来确认。

| 同时使用的选项 | 白字 | CLI 警告 |
| --- | --- | --- |
| 无 | 删除 | 无 |
| `--use-struct-tree`，带标签的 PDF | **保留** | 提示过滤器被忽略 |
| `--use-struct-tree`，无标签的 PDF | 删除 | 提示没有结构树，因此忽略 `use-struct-tree` |
| `--hybrid docling-fast --hybrid-fallback`，无服务器 | **保留** | 提示过滤器被忽略 |

最后一种情况因为连不上服务器，完全由 Java 处理，过滤器却仍未生效。我没有测试由真实 hybrid 服务器处理的结果。

**使用 Python 的 `convert()` 时看不到这条警告。** 转换正常结束，白字也留了下来，屏幕上却没有任何输出，因为 `convert()` 会丢弃成功运行的日志。在 CLI 中加上 `--quiet`，警告同样会消失。所以，不能只看有没有传入选项，还要检查结果里是否残留标记。

LangChain 的 `OpenDataLoaderPDFLoader` 目前还没有开启这个过滤器的参数。这是 12 月 23 日查看[加载器源码](https://github.com/opendataloader-project/langchain-opendataloader-pdf/blob/ef52cdc88bf50bbe7a4d51a34508522b67771f5b/langchain_opendataloader_pdf/document_loaders.py)确认的，没有实际运行。

## 升级版本时运行的回归测试

在 `extract.py` 的 `PIPELINE` 中填入与实际服务相同的选项。测试既检查隐藏标记是否已删除，也检查正常文字是否保留，因为把所有内容都删掉的配置不应该通过。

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

在这台 Mac 上，3 个测试多次运行均在 1.3～2.5 秒内通过。改成 `PIPELINE = {}` 测试默认设置时，有 2 个失败，并提示残留了 `MARK-WHITE` 等 5 个标记。

`KNOWN_LEAKS` 和 `KNOWN_LOSSES` 记录的是 v2.7.0 的已知局限，并不代表这些情况可以接受。测试要求完全一致，因此新版本无论变差还是变好都会失败，届时查看结果再更新清单即可。如果要处理扫描文档，请先决定能否接受会丢失 `KEEP-OCRGRAIN` 的配置。

## 把被删文字列入待审清单

过滤器可能误删正常文字，如果悄悄丢弃，出了问题也很难发现。`review.py` 按页比较关闭全部过滤器与使用 `PIPELINE` 选项时的单词。为了找出过滤器漏掉的小字，它还会标出剩余文字中小于 4pt 的部分。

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

以下是实际输出 13 行中的 6 行。

```text
{"page": 1, "reason": "removed by filter", "text": "MARK-WHITE"}
{"page": 7, "reason": "removed by filter", "text": "MARK-HALFPT"}
{"page": 15, "reason": "removed by filter", "text": "KEEP-PHOTO"}
{"page": 17, "reason": "removed by filter", "text": "KEEP-OCRGRAIN"}
{"page": 9, "reason": "font size 2.0", "text": "MARK-TWOPT"}
{"page": 8, "reason": "font size 1.0", "text": "MARK-ONEPT"}
```

隐藏标记（`MARK-WHITE`）和被误删的文字（`KEEP-PHOTO`）会出现在同一份清单里，由人查看原始页面后判断属于哪一种。只含正常文字的 2 页 PDF 输出 `0 item(s) to review`，退出码为 `0`。

实际使用前，请先确定以下几点。

- **审查前使用哪份结果：** 退出码为 `2` 时，暂缓处理该文档，或临时只用过滤后的结果，并注明内容可能有缺失。
- **会漏掉的文字：** 像 `MARK-GRAY90` 或图像上的不可见文字这样，过滤器没有删除、字号也正常的文字，不会出现在清单中。清单为空并不代表没有隐藏文字。
- **日志中的个人信息：** 输出包含文档内容。处理简历时，请存到限制访问的位置，不要写入 CI 日志。
- **字号阈值：** 4pt 是本实验选定的值。如果文档有很多脚注或图纸，请自行调整。

## 在 Java 中开启

Java API 中的默认值也是关闭。我用 `Demo.java` 做了确认。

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

可以用 Python 包内的 JAR 运行。

```sh
JAR=$(python -c 'import opendataloader_pdf, pathlib; print(pathlib.Path(opendataloader_pdf.__file__).parent / "jar" / "opendataloader-pdf-cli.jar")')
java -cp "$JAR" Demo.java
```

程序输出了 `default: false`，`java-out/markers.txt` 中留下的标记也与 Python 使用 `on` 时一致。

## 处理时间

开启过滤器后需要渲染页面来比较颜色，因此耗时更长。我用一个 100 页、每页只有 12 行文字的 PDF，两种设置交替各转换 6 次。`off` 的中位数为 0.80 秒（0.79～0.97），`on` 为 2.15 秒（2.04～3.18）。这些数值包含 JVM 启动时间，而且测量时这台 Mac 还在运行其他任务。不要把这个倍数当作普遍结论，请用实际文档重新测量，尤其是图像较多的文档。

## 这个过滤器挡不住什么

这个过滤器只是防御提示词注入的其中一层。用清晰可见的文字写成的恶意指令不属于隐藏文字，会原样通过。应把提取出的文字当作不可信输入，并另行限制读取文档的 LLM 可用的工具权限和自动执行范围。检查 LLM 一侧的防御时，扫描器的 PASS 能信到什么程度，可以参考 [garak 实验](/zh-CN/posts/2026-12-23-garak-pass-check/)。

这里使用的 PDF 只是由 Helvetica 英文和合成图像构成的小例子。我没有测试中日韩字体、真实扫描件，也没有测试改动过字体字符映射的 PDF。把服务中经常收到的文档加入 `KEEP` 用例，测试会更可靠。

实验结束后删除文件夹。

```sh
deactivate
cd .. && rm -rf hidden-text-lab
```
