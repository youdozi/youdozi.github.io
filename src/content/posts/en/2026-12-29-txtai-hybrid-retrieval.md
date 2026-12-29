---
{
  "language": "en",
  "translationKey": "2026-12-29-txtai-hybrid-retrieval",
  "routeSlug": "2026-12-29-txtai-hybrid-retrieval",
  "title": "One error code, two incidents in txtai retrieval for RAG",
  "description": "Compare the top three document IDs and the rank of the correct runbook across dense, BM25, and txtai hybrid retrieval on seven synthetic runbooks.",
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
  "reviewScope": "Checked the general configuration and versioned query and scoring documentation for txtai 9.16.0. Reproduced rankings, RRF scores, code tokenization, and identifier filtering with seven synthetic English documents and three queries on macOS arm64 using Python 3.12.12 and a pinned MiniLM revision. Retrieval performance, other languages, models or production data, and generated answers were outside the measurement.",
  "reviewSources": [
    "https://github.com/trending?since=daily&spoken_language_code=en",
    "https://neuml.github.io/txtai/embeddings/configuration/general/",
    "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md"
  ]
}
---

The same `DL-407` code calls for different fixes in an invoice export and an SFTP transfer. In a test of txtai 9.16.0 with seven synthetic runbooks, all three search modes put the SFTP runbook first when the query included the code and the symptom. When the query described a payment symptom without a code, dense and hybrid search returned the correct runbook first, while BM25 returned it third. The comparison covers the retrieval step that selects candidates for a RAG model.

## Label the correct documents before searching

The test uses `neuml/txtai`, found on GitHub Trending's English-language list. The documents and correct IDs were fixed before running the queries. The `code` query contains only `TK-208`. Its answer is A, which describes renewing a certificate. The `symptom` query asks why resubmitting an order led to a second payment. The answer is D, which says to reuse the original idempotency key. The `mixed` query mentions `DL-407` and a change to the file transfer password. The invoice export runbook B shares the code, and C has the relevant fix for updating the SFTP job's credentials. [GitHub Trending in English](https://github.com/trending?since=daily&spoken_language_code=en) · [txtai general configuration](https://neuml.github.io/txtai/embeddings/configuration/general/)

The hypothesis was that BM25 would do well on the code-only query and dense search would help with the paraphrased symptom. The mixed query tests whether combining both signals can move C above its rank in either single search mode.

![Rank the same documents for the same query with dense vectors and BM25. Hybrid retrieval fuses the two rankings with RRF. Read the top three IDs and the rank of the correct document for each mode.](/assets/img/architecture/2026-12-29-txtai-hybrid-retrieval-en.svg)

Dense search ranks documents by sentence embedding similarity. BM25 ranks by matching terms, taking into account their frequency, rarity, and document length. The hybrid index below uses the same model and BM25 settings to produce two rankings, then combines them with reciprocal rank fusion (RRF).

## Run the same queries on a CPU

The test ran on macOS arm64 with Python 3.12.12. The commands pin the main packages used in the run. Check free space first. The test started with about 1.9 GiB free, and the temporary virtual environment and model cache used about 890 MiB. With Python 3.12 and `uv` available, save the Python example as `retrieval.py` and run these commands. The first run downloads public model files. Inference and retrieval run on the CPU. [Public model at the pinned revision](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41)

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

`keyword: True` enables keyword-only indexing. A model path with `hybrid: True` creates both dense and keyword indexes. The example supplies `scoring` explicitly, so it sets `terms: True` to enable the term index. With BM25 score normalization turned off by `normalize: False`, 9.16.0 uses RRF. Each list that returns a candidate contributes `weight / (k + rank)`, with ranks starting at 1. Here `rrf: 0` sets the denominator constant `k` to 0, and `weights=0.5` gives each list a weight of 0.5. Omitting the weight in this version produced the same scores and order for all three queries. Calculating the RRF scores from the two rankings also reproduced the scores returned by txtai. [9.16.0 query documentation](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause) · [9.16.0 scoring documentation](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md)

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

All three modes use a candidate limit of 7, the size of the corpus. The script displays only the first three results and measures the rank of the correct document in the full returned list. It displays fewer IDs when fewer documents are returned and prints `-` when the correct ID is absent.

## Observed retrieval results

Each cell shows **up to three document IDs / rank of the correct document**.

| Query | Correct ID | Dense | BM25 | Hybrid |
| --- | --- | --- | --- | --- |
| `code` | A | A, C, B / 1 | A / 1 | A, C, B / 1 |
| `symptom` | D | D, E, B / 1 | B, E, D / 3 | D, B, E / 1 |
| `mixed` | C | C, B, F / 1 | C, F, B / 1 | C, B, F / 1 |

For `code`, all three modes ranked A first, and BM25 returned A alone. In `symptom`, payment runbook D used different words from the query. BM25 put B and E ahead of D. Dense and hybrid returned D first. In hybrid search, D ranked first in dense and third in BM25, while B ranked third in dense and first in BM25, so their RRF scores tied. The table records the returned order, including ties. For `mixed`, all three modes ranked C first. B shared the code and appeared in every top three. Hybrid search did not improve the correct document's rank over either single mode in this case.

## When the error code must match

Changing only the spelling of the query in the same BM25 index produced the following results.

```text
'TK-208' ['tk', '208'] A
'tk-208' ['tk', '208'] A
'TK208' ['tk208'] -
'TK 208' ['tk', '208'] A
```

The BM25 tokenizer in this configuration lowercases `TK-208` and splits it at the hyphen. `tk-208` and `TK 208` yield the same tokens. `TK208` yields one token and found no match in this corpus. If the code must match, store `error_code` as a structured field and filter by `service` as well when codes overlap across services. For example, `error_code = 'DL-407' AND service = 'sftp'` determines which candidates are eligible, while retrieval scores determine their order. In txtai SQL, combining `similar()` with a filter draws the similarity candidates first. Size that candidate pool with the filter in mind. [9.16.0 similarity search and SQL filters](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause)

This exercise uses seven synthetic English documents and three fixed queries. It did not measure latency, throughput, retrieval quality in other languages, performance with other embedding models or production data, or the accuracy of generated answers.
