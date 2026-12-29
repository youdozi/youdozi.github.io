---
{
  "language": "zh-CN",
  "translationKey": "2026-12-29-mineru-pdf-reading-order",
  "routeSlug": "2026-12-29-mineru-pdf-reading-order",
  "title": "把双栏 PDF 交给 RAG 前，如何检查阅读顺序？",
  "description": "用两页合成 PDF 对比 PyMuPDF 的两种文本提取模式和 MinerU Flash TXT，分别检查块 ID 缺失与双栏阅读顺序。",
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
  "reviewScope": "将 MinerU 4.5.6 发布标签中的 CLI 和档位文档与实际安装的软件包对照。在 arm64 macOS 上，用 Python 3.13.0、DocVortex 0.10.1、pypdfium2 5.16.1 和 PyMuPDF 1.27.2.3 离线检查两页合成 PDF 的 ID 数量与顺序。评估范围不包括 OCR、基于模型的解析、RAG 回答质量和处理速度。",
  "reviewSources": [
    "https://github.com/opendatalab/MinerU",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md",
    "https://pymupdf.readthedocs.io/en/latest/app1.html"
  ]
}
---

在把 PDF 切成 RAG 检索用的文本块之前，可以把提取出的顺序与人工确定的阅读顺序对照。在下面的合成 PDF 中，PyMuPDF 的两种模式和 MinerU Flash TXT 都找到了双栏页上的四个 ID。不过，三种输出都把右栏第一句放在了左栏第二句之前。按这个顺序合并相邻句子，可能会把两段独立的操作流程放进同一个文本块。

## 在提取前确定预期顺序

每页放四个单行英文块。第 1 页是单栏对照，写入顺序与阅读顺序都是 `S1 S2 S3 S4`。第 2 页应先从上到下读完左栏，再读右栏，因此预期值是 `L1 L2 R1 R2`。生成 PDF 时，每行先写左边再写右边，写入顺序为 `L1 R1 L2 R2`。坐标决定页面上的位置，`insert_text` 的调用顺序决定写入顺序。PDF 中没有表格、页眉、图像或 PDF 阅读顺序标签。

![使用 PyMuPDF 的两种模式和 MinerU Flash TXT 提取单栏与双栏页面，逐页检查缺失、多出的 ID 及顺序。双栏的预期顺序是 L1、L2、R1、R2，三种输出均为 L1、R1、L2、R2。](/assets/img/architecture/2026-12-29-mineru-pdf-reading-order-zh-CN.svg)

`missing` 和 `extra` 对比各个 ID 的出现次数。重复的 ID 也会出现在 `extra` 中。`exact` 对比完整的 ID 序列。图中省略了页数和解析模式的检查。

## 在本地复现

实验在 arm64 macOS 上使用 Python `3.13.0` 和 uv `0.9.11`。在空的工作目录中创建虚拟环境，安装 PyPI 软件包。Apple Silicon 上，Torch 是 MinerU 基础软件包的平台依赖，也会随之安装。解析时没有下载模型权重。 [MinerU 仓库](https://github.com/opendatalab/MinerU)

```sh
uv venv --python 3.13.0 .venv
uv --no-cache pip install --python .venv/bin/python \
  --default-index https://pypi.org/simple \
  --only-binary :all: --no-binary jieba \
  'mineru==4.5.6' 'docvortex==0.10.1' 'pypdfium2==5.16.1' 'PyMuPDF==1.27.2.3'
```

将下面的代码保存为 `make_pdf.py`。`x` 坐标隔开两栏，`y` 坐标指定每行的基线。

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

将下面的代码保存为 `check_order.py`。PyMuPDF 用 `get_text("text", sort=False)` 按原始写入顺序提取文本，设为 `sort=True` 时则考虑页面上的位置。对于 MinerU，检查脚本读取中间 JSON 里每页 `blocks` 数组中的文本，并保持数组的顺序。这里的代码只处理示例中的纯文本块。 [PyMuPDF 文本提取文档](https://pymupdf.readthedocs.io/en/latest/app1.html)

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

安装后，用 macOS 的 `sandbox-exec` 阻止网络访问。在本地运行 `mineru-kit parse`，指定 `--tier flash --ocr-mode txt` 以使用 PDF 内嵌文本。MinerU 4.5.6 的极速档（Flash）在 TXT 模式下可以在原生布局置信度低于阈值时调用 PP-DocLayoutV4。本次对比将阈值设为 `0`，使该条件不成立，并核对了已安装代码中的分支以及输出里的档位和解析模式。在这个合成输入上，对比使用的是 DocVortex 原生路径，没有运行 OCR 或 VLM。 [4.5.6 CLI 文档](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md) · [4.5.6 档位文档](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md)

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

## 实际输出与评估范围

```text
PyMuPDF sort=False p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=False p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
PyMuPDF sort=True p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=True p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
mineru 4.5.6 tier=flash parse_mode=txt
MinerU Flash TXT p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
MinerU Flash TXT p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
```

第 2 页的 `missing=[]`、`extra=[]`，但 `exact=False`。三种提取方式返回了同一个与预期不符的顺序。在同一离线环境中用默认阈值 `0.90` 再跑一次，这份 PDF 的中间 JSON 逐字节一致。`cmp` 没有输出，退出码为 0。

```sh
MINERU_FLASH_LAYOUT_CONFIDENCE_THRESHOLD=0.90 \
  sandbox-exec -f offline.sb .venv/bin/mineru-kit parse fixtures.pdf \
  -o flash-default.json --tier flash --ocr-mode txt --format middle_json
cmp flash.json flash-default.json
```

在批处理流水线里，可以在提取后、切分前执行这项检查。先为各类文档选定几页的阅读顺序，再逐页检查缺失、重复和顺序错误。本次验证范围是两页英文纯文本的 ID 与中间 JSON，没有评估基础档（Basic）或标准档（Standard）的布局模型、扫描件 OCR、其他语言、复杂 PDF、处理速度或最终 RAG 回答质量。
