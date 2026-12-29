---
{
  "language": "ja",
  "translationKey": "2026-12-29-txtai-hybrid-retrieval",
  "routeSlug": "2026-12-29-txtai-hybrid-retrieval",
  "title": "同じエラーコードの異なる障害をtxtaiのRAG検索で見分ける",
  "description": "合成した7件の障害対応手順を使い、密ベクトル検索、BM25、txtaiのハイブリッド検索で上位3件の文書IDと正解の順位を比較します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "txtai",
    "rag",
    "bm25",
    "hybrid-search"
  ],
  "kind": "post",
  "publishedAt": "2026-12-29T16:27:10+09:00",
  "reviewedAt": "2026-12-29",
  "reviewStatus": "source-audited",
  "reviewScope": "txtai 9.16.0の一般設定と、バージョンを固定したクエリ・スコア設定の文書を照合しました。macOS arm64、Python 3.12.12、リビジョンを固定したMiniLMで、合成した英語文書7件とクエリ3件を使い、順位、RRFスコア、コードのトークン化、識別子による絞り込みを確認しました。処理性能、他の言語・モデル・本番データ、生成された回答は測定していません。",
  "reviewSources": [
    "https://github.com/trending?since=daily&spoken_language_code=en",
    "https://neuml.github.io/txtai/embeddings/configuration/general/",
    "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md"
  ]
}
---

同じ `DL-407` でも、請求書のエクスポートとSFTP転送では対処が異なります。合成した7件の障害対応手順を使ってtxtai 9.16.0で比較すると、コードと症状を含むクエリでは、3方式すべてでSFTPの文書が1位でした。コードを使わずに決済の症状を言い換えたクエリでは、密ベクトル検索とハイブリッド検索は正解を最初に返し、BM25では正解は3位でした。比較の対象は、RAGで生成モデルに渡す候補を選ぶ検索段階です。

## 検索前に正解を決める

GitHub Trendingの英語一覧で見つけた `neuml/txtai` で3種類のクエリを試します。文書と正解IDは検索前に固定しました。`code` は `TK-208` だけで検索します。正解は証明書の更新手順を説明するAです。`symptom` は注文を再送信した後に決済がもう一度発生した理由を尋ねます。元の冪等性キーを再利用するよう案内するDが正解です。`mixed` は `DL-407` とファイル転送用パスワードの変更に言及します。請求書のエクスポートを扱うBにも同じコードがありますが、このケースに該当するのはSFTPジョブの認証情報を更新するCです。 [GitHub Trendingの英語一覧](https://github.com/trending?since=daily&spoken_language_code=en) · [txtaiの一般設定](https://neuml.github.io/txtai/embeddings/configuration/general/)

コードだけならBM25が強く、症状を言い換えた場合は密ベクトル検索が有利と予想しました。両方の手がかりを含む場合に、ハイブリッド検索が単独の方式よりCの順位を上げられるかも確かめます。

![同じ文書とクエリから、密ベクトル検索とBM25の順位を求めます。ハイブリッド検索はRRFで両方の順位を統合します。各方式で上位3件のIDと正解の順位を確認します。](/assets/img/architecture/2026-12-29-txtai-hybrid-retrieval-ja.svg)

密ベクトル検索は文埋め込みの類似度で順位を付けます。BM25は一致する語の出現頻度や希少性、文書の長さを考慮して順位を付けます。以下のハイブリッドインデックスは同じモデルとBM25設定で2つのランキングを作り、RRF（Reciprocal Rank Fusion）で統合します。

## CPUで同じクエリを実行する

macOS arm64とPython 3.12.12で実行しました。以下のコマンドでは、実行時の主なパッケージのバージョンを固定しています。最初に空き容量を確認してください。実験開始時の空きは約1.9 GiBで、一時的な仮想環境とモデルキャッシュは約890 MiBを使用しました。Python 3.12と `uv` を使える環境で、下のPythonコードを `retrieval.py` として保存してからコマンドを実行します。初回は公開モデルのファイルをダウンロードします。推論と検索はCPU上で行います。 [リビジョンを固定した公開モデル](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41)

```sh
df -h .
lab=$(mktemp -d "${TMPDIR:-/tmp}/txtai-retrieval.XXXXXX")
uv venv --python 3.12.12 "$lab/venv"
uv pip install --no-cache --python "$lab/venv/bin/python" \
  txtai==9.16.0 torch==2.16.0 transformers==5.27.1 faiss-cpu==1.16.1 \
  huggingface-hub==2.8.0 numpy==2.6.0 regex==2026.12.31 tokenizers==0.23.3
HF_HOME="$lab/hf" HF_HUB_DISABLE_IMPLICIT_TOKEN=1 HF_HUB_DISABLE_TELEMETRY=1 \
  "$lab/venv/bin/python" retrieval.py
```

`keyword: True` はキーワードインデックスだけを有効にします。モデルのパスと `hybrid: True` を指定すると、密ベクトルとキーワードの両方のインデックスを作ります。この例では `scoring` を明示するため、`terms: True` で語のインデックスを有効にします。BM25スコアの正規化を `normalize: False` で無効にすると、9.16.0はRRFを使います。候補が現れた各ランキングから `weight / (k + rank)` を加えます。順位は1から数えます。ここでは `rrf: 0` で分母の定数 `k` を0に固定し、`weights=0.5` で両方の重みを0.5にしました。このバージョンでは重みを省略しても、3つのクエリすべてでスコアと返却順が一致しました。両ランキングから計算したRRFスコアも実際に返された値と一致しました。 [9.16.0のクエリ仕様](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause) · [9.16.0のスコア設定](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md)

```python
from huggingface_hub import snapshot_download
from txtai import Embeddings
from txtai.pipeline import Tokenizer

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
TOP_K = 3

DOCS = [
    ("A", "TK-208: The signing certificate has expired. Renew it and reload the token verifier."),
    ("B", "DL-407: The invoice export is locked while the accounting period is closed. Reopen the period."),
    ("C", "DL-407: The nightly SFTP upload fails after credential rotation. Update the secret used by the transfer job."),
    ("D", "Duplicate card debits after a checkout retry: reuse the original idempotency key to avoid charging twice."),
    ("E", "Card declined at checkout: ask the buyer to verify their billing address or use another payment method."),
    ("F", "The SFTP upload stops halfway through a large file. Increase the idle timeout and resume the interrupted transfer."),
    ("G", "The invoice export produces an empty CSV. Clear the date range and regenerate the report."),
]

CASES = [
    ("code", "TK-208", "A"),
    ("symptom", "Why is there a second payment when I submit my order again?", "D"),
    ("mixed", "DL-407 after changing the password for the file transfer", "C"),
]

path = snapshot_download(
    MODEL,
    revision=REVISION,
    allow_patterns=[
        "config.json", "model.safetensors", "tokenizer.json", "tokenizer_config.json",
        "special_tokens_map.json", "vocab.txt", "modules.json",
        "sentence_bert_config.json", "config_sentence_transformers.json", "1_Pooling/config.json",
    ],
)
vector = {"path": path, "device": "cpu", "backend": "faiss"}
bm25 = {"method": "bm25", "terms": True, "normalize": False, "rrf": 0}
indexes = {
    "dense": Embeddings(vector),
    "bm25": Embeddings({"keyword": True, "scoring": bm25}),
    "hybrid": Embeddings({**vector, "hybrid": True, "scoring": bm25}),
}
for index in indexes.values():
    index.index(DOCS)

for name, query, gold in CASES:
    for method, index in indexes.items():
        options = {"weights": 0.5} if method == "hybrid" else {}
        ids = [doc_id for doc_id, _ in index.search(query, limit=len(DOCS), **options)]
        rank = ids.index(gold) + 1 if gold in ids else "-"
        print(name, method, ",".join(ids[:TOP_K]) or "-", rank)

keyword = indexes["bm25"]
tokenize = Tokenizer()
for query in ("TK-208", "tk-208", "TK208", "TK 208"):
    ids = [doc_id for doc_id, _ in keyword.search(query, limit=len(DOCS))]
    print(repr(query), tokenize(query), ",".join(ids[:TOP_K]) or "-")
```

候補数の上限は3方式とも文書数と同じ7です。先頭の3件だけを表示し、正解の順位は返された候補全体の中で数えます。結果が3件未満なら返った分だけ表示し、正解が含まれなければ `-` を表示します。

## 実際の検索結果

各セルは **上位3件までの文書ID / 正解の順位** を示します。

| クエリ | 正解ID | 密ベクトル | BM25 | ハイブリッド |
| --- | --- | --- | --- | --- |
| `code` | A | A, C, B / 1 | A / 1 | A, C, B / 1 |
| `symptom` | D | D, E, B / 1 | B, E, D / 3 | D, B, E / 1 |
| `mixed` | C | C, B, F / 1 | C, F, B / 1 | C, B, F / 1 |

`code` は3方式すべてでAが1位で、BM25が返したのはAだけでした。`symptom` では、決済の手順書Dがクエリと異なる言葉を使っていました。BM25はBとEをDより上位に置き、密ベクトル検索とハイブリッド検索はDを最初に返しました。ハイブリッドでは、Dが密ベクトル1位・BM25の3位、Bが密ベクトル3位・BM25の1位で、RRFスコアは同点でした。表には同点を含む実際の返却順を記録しています。`mixed` では、3方式ともCが1位でした。同じコードを持つBは、どの方式でも上位3件に残りました。このケースでハイブリッド検索による正解順位の上昇はありませんでした。

## エラーコードの一致が必須なら

同じBM25インデックスでクエリの表記だけを変えた結果です。

```text
'TK-208' ['tk', '208'] A
'tk-208' ['tk', '208'] A
'TK208' ['tk208'] -
'TK 208' ['tk', '208'] A
```

この設定のBM25トークナイザーは `TK-208` を小文字にしてハイフンで分割します。`tk-208` と `TK 208` からも同じトークンが得られます。`TK208` は1つのトークンになり、この文書集合では一致しませんでした。コードの一致が必須なら、`error_code` を構造化フィールドに保存し、サービス間でコードが重なる場合は `service` でも絞り込みます。たとえば `error_code = 'DL-407' AND service = 'sftp'` は候補に含める条件を決め、検索スコアは条件を満たした候補の順序を決めます。txtaiのSQLで `similar()` とフィルターを併用すると、先に類似度で候補を取得します。絞り込み後の件数を見込んで候補数を指定してください。 [9.16.0の類似度検索とSQLフィルター](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause)

この比較は、合成した英語文書7件とクエリ3件を固定した検索の実習です。レイテンシとスループット、英語以外の検索品質、別の埋め込みモデルや本番データを使った性能、生成された回答の正確さは測定していません。
