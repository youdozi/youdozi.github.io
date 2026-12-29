---
{
  "language": "ja",
  "translationKey": "2026-12-29-mineru-pdf-reading-order",
  "routeSlug": "2026-12-29-mineru-pdf-reading-order",
  "title": "RAGに取り込む前に、2段組みPDFの読み順をどう確かめるか",
  "description": "2ページの合成PDFを使い、PyMuPDFの2つの抽出モードとMinerU Flash TXTで、ブロックIDの欠落と読み順を別々に確認します。",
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
  "reviewScope": "MinerU 4.5.6のリリースタグにあるCLIとティアの文書をインストール済みパッケージと照合しました。arm64 macOS上でPython 3.13.0、DocVortex 0.10.1、pypdfium2 5.16.1、PyMuPDF 1.27.2.3を使い、合成PDFの2ページについてIDの個数と順序をオフラインで確認しました。OCR、モデルによる解析、RAGの回答品質、処理速度は評価範囲外です。",
  "reviewSources": [
    "https://github.com/opendatalab/MinerU",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md",
    "https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md",
    "https://pymupdf.readthedocs.io/en/latest/app1.html"
  ]
}
---

PDFをRAGの検索用チャンクに分割する前に、人が決めたブロックの読み順と抽出結果を照合します。以下の合成PDFでは、PyMuPDFの2つのモードとMinerU Flash TXTのいずれも、2段組みのページから4つのIDをすべて抽出しました。ただし、どの出力でも左段の2文目より先に右段の1文目が現れました。この順序で隣接する文をまとめると、別々の手順が同じチャンクに入る可能性があります。

## 抽出前に期待する読み順を決める

各ページに英語の1行ブロックを4つ置きます。1ページ目は1段組みの対照で、書き込み順も読み順も `S1 S2 S3 S4` です。2ページ目は左段を上から下まで読み、その後に右段を読みます。期待する順序は `L1 L2 R1 R2` ですが、PDFには同じ高さの行を左右交互に `L1 R1 L2 R2` の順で書き込みます。座標がページ上の配置を決め、`insert_text` の呼び出し順が書き込み順を決めます。表、ヘッダー、画像、PDFの読み順タグは含めていません。

![1段と2段の合成PDFをPyMuPDFの2つのモードとMinerU Flash TXTで抽出し、ページごとにIDの欠落・過剰と順序を確認します。2段の読み順はL1、L2、R1、R2ですが、3つの出力はすべてL1、R1、L2、R2でした。](/assets/img/architecture/2026-12-29-mineru-pdf-reading-order-ja.svg)

`missing` と `extra` はIDごとの出現回数を比較します。重複したIDも `extra` に現れます。`exact` はIDの並び全体を比較します。図ではページ数と解析モードの確認を省略しています。

## ローカルで再現する

arm64のmacOSでPython `3.13.0` とuv `0.9.11` を使いました。空の作業ディレクトリに仮想環境を作り、PyPIのパッケージをインストールします。Apple SiliconではMinerUの基本パッケージのプラットフォーム依存関係としてTorchもインストールされます。解析時にモデルの重みはダウンロードしていません。 [MinerUリポジトリ](https://github.com/opendatalab/MinerU)

```sh
uv venv --python 3.13.0 .venv
uv --no-cache pip install --python .venv/bin/python \
  --default-index https://pypi.org/simple \
  --only-binary :all: --no-binary jieba \
  'mineru==4.5.6' 'docvortex==0.10.1' 'pypdfium2==5.16.1' 'PyMuPDF==1.27.2.3'
```

以下を `make_pdf.py` として保存します。`x` 座標で段を分け、`y` 座標で各行のベースラインを指定します。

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

以下を `check_order.py` として保存します。PyMuPDFの `get_text("text", sort=False)` はPDFへの書き込み順でテキストを取得し、`sort=True` はページ上の位置を考慮します。MinerUでは中間JSONの各ページの `blocks` 配列からテキストを取り出し、配列順を保ちます。このコードが扱うのは、例で使うプレーンテキストのブロックです。 [PyMuPDFのテキスト抽出文書](https://pymupdf.readthedocs.io/en/latest/app1.html)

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

インストール後はmacOSの `sandbox-exec` でネットワークを遮断します。ローカルの `mineru-kit parse` に `--tier flash --ocr-mode txt` を指定し、PDFに埋め込まれたテキストを使用します。MinerU 4.5.6のFlash TXTは、ネイティブレイアウトの信頼度がしきい値を下回るとPP-DocLayoutV4を使うことがあります。ここではしきい値を `0` に設定してその条件を無効にし、インストール済みコードの分岐と出力のティア・解析モードを確認しました。この合成入力ではDocVortexのネイティブ経路を比較し、OCRやVLMは実行していません。 [4.5.6のCLI文書](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/cli_tools.md) · [4.5.6のティア文書](https://github.com/opendatalab/MinerU/blob/mineru-4.5.6-released/docs/en/usage/tiers.md)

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

## 実際の出力と評価範囲

```text
PyMuPDF sort=False p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=False p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
PyMuPDF sort=True p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
PyMuPDF sort=True p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
mineru 4.5.6 tier=flash parse_mode=txt
MinerU Flash TXT p1: S1 S2 S3 S4 | missing=[] extra=[] exact=True
MinerU Flash TXT p2: L1 R1 L2 R2 | missing=[] extra=[] exact=False
```

2ページ目は `missing=[]`、`extra=[]` ですが、`exact=False` です。3つの抽出経路はすべて同じ順序で期待値とずれました。同じオフライン環境で既定のしきい値 `0.90` を指定して再実行すると、このPDFでは中間JSONがバイト単位で一致しました。`cmp` は何も出力せず、終了コード0を返しました。

```sh
MINERU_FLASH_LAYOUT_CONFIDENCE_THRESHOLD=0.90 \
  sandbox-exec -f offline.sb .venv/bin/mineru-kit parse fixtures.pdf \
  -o flash-default.json --tier flash --ocr-mode txt --format middle_json
cmp flash.json flash-default.json
```

バッチ処理に組み込むなら、抽出の後、チャンク分割の前にこの検査を置きます。文書の種類ごとに数ページの読み順を先に決めておけば、ページ単位で欠落、重複、順序のずれを別々に確かめられます。今回確認したのは、英語のプレーンテキスト2ページのIDと中間JSONです。BasicやStandardのレイアウトモデル、スキャンのOCR、他の言語、複雑なPDF、処理速度、RAGの最終的な回答品質は評価していません。
