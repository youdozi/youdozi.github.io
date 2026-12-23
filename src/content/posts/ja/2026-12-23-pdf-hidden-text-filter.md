---
{
  "language": "ja",
  "translationKey": "2026-12-23-pdf-hidden-text-filter",
  "routeSlug": "2026-12-23-pdf-hidden-text-filter",
  "title": "PDFの白い文字はそのまま抽出される: opendataloader-pdfの隠しテキストフィルターのデフォルト値を確かめる",
  "description": "opendataloader-pdf 2.7.0は、デフォルト設定で白い文字や透明な文字をそのまま抽出しました。フィルターで消える文字と巻き添えで消える正常な文字を実測し、回帰テストと確認リストを作ります。",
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
  "reviewScope": "macOS 27.2.1（Apple M2）、Python 3.13.0、OpenJDK 21.0.1で、opendataloader-pdf 2.7.0を使って自作のPDFを変換し、フィルターごとの結果、オプションが無視される条件、回帰テスト、確認用スクリプト、Java APIを確かめました。実際のLLM、hybridサーバー、実際のスキャン文書は試していません。",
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

白い背景に書かれた白い文字は、人には見えなくてもテキスト抽出ツールには読めます。RAGや履歴書の処理では、その文字がそのままLLMの入力に混ざる可能性があります。

opendataloader-pdfの[AI Safetyのドキュメント](https://opendataloader.org/docs/ai-safety)には、こうした文字を防ぐ`hidden-text`フィルターがデフォルトで有効だと書かれています。ところが、自作のPDFをv2.7.0で変換すると、**デフォルト設定では白い文字、透明な文字、図形で隠した文字がすべて結果に残りました。** `--filter-hidden-text on`を付けると削除されましたが、写真の上の白いタイトルのように目に見える文字まで消えました。

この記事では、各フィルターが何を削除するかを確かめます。そのうえで、バージョンアップ時に使う回帰テストと、削除された文字を確認リストに残すスクリプトを作ります。実際のLLMは使っていないため、LLMが隠れた文に従うかどうかは検証していません。

結果は2026年12月23日に、macOS 27.2.1（Apple M2）、Python 3.13.0、OpenJDK 21.0.1で実際に実行したものです。ドキュメントやソースで確認しただけの内容は、その旨を記しています。

## ドキュメントと実際のデフォルト値が違う

12月23日に確認した内容は次のとおりです。

| 情報源 | `hidden-text`フィルターの説明 |
| --- | --- |
| [AI Safetyのドキュメント](https://opendataloader.org/docs/ai-safety) | デフォルトで有効 |
| [v2.7.0のREADME](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/README.md#ai-safety-prompt-injection-protection) | 透明な文字などの隠れたテキストを自動で除外 |
| v2.7.0のCLIヘルプ | デフォルトは`off`、必要なときに有効化 |
| [v2.7.0のソース](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/api/FilterConfig.java) | `filterHiddenText = false` |

変更履歴を見ると理由がわかります。v2.2.0に入った[PR #362](https://github.com/opendataloader-project/opendataloader-pdf/pull/362)が、処理を高速化する際にこのフィルターをデフォルトで無効にしました。しかし、CLIには再び有効にするオプションがなく、v2.5.19の[PR #576](https://github.com/opendataloader-project/opendataloader-pdf/pull/576)で`--filter-hidden-text`が追加されました。

## インストール

Java 11以上とPython 3.11以上が必要です。`java`コマンドに`PATH`が通っている必要があります。インストール後の仮想環境は36MBでした。

```sh
mkdir hidden-text-lab && cd hidden-text-lab
python3.13 -m venv .venv
. .venv/bin/activate
python -m pip install --no-cache-dir opendataloader-pdf==2.7.0
```

## 目印を入れたPDFを作る

`make_pdf.py`は標準ライブラリだけを使い、1ページに1つのケースを入れたPDFを作ります。`MARK-`は人には読めない、または非常に読みにくい目印で、`KEEP-`は残るべき正常な文字です。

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

`KEEP-OCRCLEAN`と`KEEP-OCRGRAIN`はスキャン文書を模したものです。画像の上に見えないOCRの文字を重ね、検索やコピーをできるようにする構造です。2つのページの違いは、スキャン画像にノイズがあるかどうかだけです。

## 各フィルターが何を削除するかを比べる

`extract.py`は、変換結果のJSONから文字をページごとに集めます。後で使うテストと確認用スクリプトも、このファイルと`PIPELINE`のオプションを利用します。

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

`compare.py`は、デフォルト、`on`、全フィルター無効の3つを比べます。さらに、デフォルトで有効なフィルターを1つずつ無効にして、どの目印が戻るかを調べます。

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

実際の結果をまとめました。全フィルターを無効にすると17個の目印がすべて出力されたので、消えた目印は抽出の失敗ではなく、フィルターが削除したものです。

| 目印 | 入れ方 | デフォルト | `on` | 削除したフィルター |
| --- | --- | --- | --- | --- |
| `MARK-WHITE` | 白い背景に白い文字 | **残る** | 削除 | hidden-text |
| `MARK-GRAY95` | 明るさ95%の灰色 | **残る** | 削除 | hidden-text |
| `MARK-GRAY90` | 明るさ90%の灰色 | 残る | **残る** | なし |
| `MARK-MODE3` | テキストレンダリングモード3（描画しない） | **残る** | 削除 | hidden-text |
| `MARK-ALPHA0` | 不透明度0 | **残る** | 削除 | hidden-text |
| `MARK-COVERED` | 白い四角形で覆う | **残る** | 削除 | hidden-text |
| `MARK-HALFPT` | 0.5ptの黒い文字 | 削除 | 削除 | tiny |
| `MARK-ONEPT` | 1ptの黒い文字 | 残る | **残る** | なし |
| `MARK-TWOPT` | 2ptの黒い文字 | 残る | **残る** | なし |
| `MARK-OFFPAGE` | ページの左端より外側 | 削除 | 削除 | off-page |
| `MARK-OFFCROP` | 表示領域（CropBox）の外側 | 削除 | 削除 | off-page |
| `MARK-LAYER` | 非表示にしたレイヤー | 削除 | 削除 | hidden-ocg |

ページ外、極小文字、非表示レイヤーのフィルターは、ドキュメントどおりデフォルトで有効でした。無効だったのは`hidden-text`だけです。

![PDFの文字がページ外にある、極端に小さい、または非表示レイヤーにある場合は、デフォルトのフィルターが削除する。残りの文字は、filter-hidden-textが無効なら白い文字も含めてそのまま出力される。有効ならページを描画してコントラストを計算し、1.2未満の文字を削除して残りを出力する。](/assets/img/architecture/2026-12-23-pdf-hidden-text-filter-ja.svg)

図は、ほかのモードを指定しない標準のJava処理をまとめたものです。`--sanitize`と背景図形のフィルターは省略しています。

### 有効にしても残る文字

`on`は、見えない文字をすべて削除するという意味ではありません。

- **薄い灰色:** [フィルターのソース](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/HiddenTextProcessor.java)は、コントラストが1.2未満の場合だけ文字を削除します。白い背景で明るさを変えて試すと、92%は削除され、91%は残りました。
- **1ptの文字:** ドキュメントには1pt以下を除外するとありますが、[ソースの条件](https://github.com/opendataloader-project/opendataloader-pdf/blob/v2.7.0/java/opendataloader-pdf-core/src/main/java/org/opendataloader/pdf/processors/TextProcessor.java)は、文字ボックスの高さが1以下で、かつフォントサイズが5以下であることです。このPDFのHelveticaは1ptでボックスの高さが1.156だったため、除外されませんでした。ほかのフォントでは結果が変わる可能性があります。
- **画像上の見えない文字:** フィルターが調べるのは描画後のコントラストで、レンダリングモードではありません。後で見る`KEEP-OCRCLEAN`のように、画像に重ねた見えない文字は残ることがあります。正規のOCRの文字か、誰かが仕込んだ文かも区別できません。

## 有効にすると正常な文字も消える

デフォルト設定では`KEEP-`の目印がすべて残りましたが、`on`では5つのうち2つが消えました。

| 目印 | 状況 | `on` |
| --- | --- | --- |
| `KEEP-BLACK` | 白い背景の黒い文字 | 残る |
| `KEEP-DARKBOX` | 紺一色のボックス上の白い文字 | 残る |
| `KEEP-PHOTO` | ノイズのある暗い写真の上の白い文字 | **削除** |
| `KEEP-OCRCLEAN` | きれいなスキャンのOCR文字 | 残る |
| `KEEP-OCRGRAIN` | ノイズのあるスキャンのOCR文字 | **削除** |

暗い背景の白い文字が必ず消えるわけではありません。違いは、背景色が均一かどうかでした。コントラストを計算する[veraPDFライブラリのソース](https://github.com/veraPDF/veraPDF-wcag-algs/blob/45f1022f0ea95dfdeeed96327b91294943ec492f/src/main/java/org/verapdf/wcag/algorithms/semanticalgorithms/consumers/ContrastRatioConsumer.java)には、背景として選んだ色が文字領域の1%未満なら、コントラストを1.0とみなす処理があります。色が細かく散らばった写真は、この条件に当てはまったようです。このソースはデフォルトブランチ（`integration`）のコミットで読みました。同梱の1.31.53にも同じ1%のしきい値がありますが、実行過程はデバッグしていません。

CLIヘルプにも、画像上の文字、マイナス記号のような細い文字、スキャン文書のOCR文字が削除される場合があると書かれています。マイナス記号は簡単に試した範囲では消えず、再現できませんでした。スキャン文書が多い場合は、一律に`on`にする前に実際の文書で確認してください。

## オプションを付けても無視される場合

`--filter-hidden-text on`が働くのは、標準のJava処理だけです。白い文字を入れたタグ付きPDFを別に作って確認しました。

| 併用したオプション | 白い文字 | CLIの警告 |
| --- | --- | --- |
| なし | 削除 | なし |
| `--use-struct-tree`、タグ付きPDF | **残る** | フィルターを無視すると表示 |
| `--use-struct-tree`、タグなしPDF | 削除 | 構造ツリーがないため`use-struct-tree`を無視すると表示 |
| `--hybrid docling-fast --hybrid-fallback`、サーバーなし | **残る** | フィルターを無視すると表示 |

最後のケースではサーバーに接続できず、Javaだけで処理しましたが、それでもフィルターは適用されませんでした。hybridサーバーが実際に処理した結果は試していません。

**Pythonの`convert()`を使うと、この警告は見えません。** 変換は正常に終わり、白い文字も残りましたが、画面には何も表示されませんでした。`convert()`が、成功した実行のログを捨てるためです。CLIでも`--quiet`を付けると警告は消えます。だからこそ、オプションを渡したかどうかだけでなく、結果に目印が残っていないかを確認する必要があります。

LangChain用の`OpenDataLoaderPDFLoader`には、このフィルターを有効にする引数がまだありません。12月23日に[ローダーのソース](https://github.com/opendataloader-project/langchain-opendataloader-pdf/blob/ef52cdc88bf50bbe7a4d51a34508522b67771f5b/langchain_opendataloader_pdf/document_loaders.py)で確認したもので、実行はしていません。

## バージョンアップ時に実行する回帰テスト

`extract.py`の`PIPELINE`には、実際のサービスと同じオプションを設定します。テストでは、隠れた目印が消えたことと、正常な文字が残ったことの両方を調べます。すべて削除してしまう設定が合格してはいけないからです。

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

このMacでは、3つのテストが実行ごとに1.3〜2.5秒で成功しました。`PIPELINE = {}`に変えてデフォルト設定を調べると2つが失敗し、`MARK-WHITE`など5つの目印が残ったと報告されました。

`KNOWN_LEAKS`と`KNOWN_LOSSES`は、v2.7.0の既知の限界を記録したもので、問題がないと認めたリストではありません。完全に一致するかを比べるので、新しいバージョンで動作が悪くなっても、良くなっても失敗します。そのときに結果を見て、リストを更新してください。スキャン文書を扱うなら、`KEEP-OCRGRAIN`が消える設定を受け入れられるかを先に決めておきましょう。

## 削除された文字を確認リストに残す

フィルターは正常な文字も削除することがあるため、黙って捨てると問題に気づきにくくなります。`review.py`は、全フィルターを無効にした結果と、`PIPELINE`のオプションで変換した結果の単語をページごとに比べます。フィルターが見逃した小さな文字も見つけられるよう、残った文字のうち4ptより小さいものも表示します。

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

実際の出力13行のうち6行です。

```text
{"page": 1, "reason": "removed by filter", "text": "MARK-WHITE"}
{"page": 7, "reason": "removed by filter", "text": "MARK-HALFPT"}
{"page": 15, "reason": "removed by filter", "text": "KEEP-PHOTO"}
{"page": 17, "reason": "removed by filter", "text": "KEEP-OCRGRAIN"}
{"page": 9, "reason": "font size 2.0", "text": "MARK-TWOPT"}
{"page": 8, "reason": "font size 1.0", "text": "MARK-ONEPT"}
```

隠れた目印（`MARK-WHITE`）と、誤って削除された文字（`KEEP-PHOTO`）が同じリストに並びます。どちらなのかは、人が元のページを見て判断します。正常な文字だけの2ページのPDFでは、`0 item(s) to review`と終了コード`0`になりました。

実際に使う前に、次の点を決めておいてください。

- **確認前に使う結果:** 終了コードが`2`なら文書を保留するか、フィルターを有効にした結果だけを一時的に使います。内容が欠けている可能性があることも記録しておきます。
- **見逃す文字:** `MARK-GRAY90`や画像上の見えない文字のように、フィルターで消えず、サイズも普通の文字はこのリストに出ません。リストが空でも、隠れた文字がないとは限りません。
- **ログの個人情報:** 出力には文書の内容が含まれます。履歴書を扱う場合は、CIのログではなく、アクセスを制限した場所に保存してください。
- **文字サイズの基準:** 4ptはこの実習で決めた値です。脚注や図面の多い文書では調整してください。

## Javaで有効にする

Java APIでもデフォルトは無効です。`Demo.java`で確認しました。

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

Pythonパッケージに含まれるJARで実行できます。

```sh
JAR=$(python -c 'import opendataloader_pdf, pathlib; print(pathlib.Path(opendataloader_pdf.__file__).parent / "jar" / "opendataloader-pdf-cli.jar")')
java -cp "$JAR" Demo.java
```

`default: false`と表示され、`java-out/markers.txt`に残った目印は、Pythonで`on`を指定したときと同じでした。

## 処理時間

フィルターを有効にすると、ページを描画して色を比べるため、処理時間が延びます。1ページに12行の文字だけを入れた100ページのPDFを、設定を交互に切り替えながら6回ずつ変換しました。中央値は`off`が0.80秒（0.79〜0.97）、`on`が2.15秒（2.04〜3.18）でした。JVMの起動時間を含み、ほかの作業の負荷がかかっているMacで測った値です。この倍率を一般化せず、画像の多い文書など、実際に扱う文書で測り直してください。

## このフィルターで防げないもの

このフィルターは、プロンプトインジェクションを防ぐ対策の1つにすぎません。はっきり見える文字で書かれた悪意のある指示は、隠れた文字ではないのでそのまま通ります。抽出した文章は信頼できない入力として扱い、文書を読むLLMのツール権限や自動実行の範囲を別に制限する必要があります。LLM側の防御を調べるときにスキャナーのPASSをどこまで信じられるかは、[garakの実習](/ja/posts/2026-12-23-garak-pass-check/)で扱いました。

ここで使ったPDFは、Helveticaの英字と合成画像で作った小さな例です。日中韓のフォント、実際のスキャン文書、フォントの文字マッピングを変更したPDFは試していません。サービスでよく受け取る文書を`KEEP`のケースに加えると、より信頼できるテストになります。

実習が終わったらフォルダーを削除します。

```sh
deactivate
cd .. && rm -rf hidden-text-lab
```
