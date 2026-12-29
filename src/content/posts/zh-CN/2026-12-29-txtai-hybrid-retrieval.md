---
{
  "language": "zh-CN",
  "translationKey": "2026-12-29-txtai-hybrid-retrieval",
  "routeSlug": "2026-12-29-txtai-hybrid-retrieval",
  "title": "用 txtai 的 RAG 检索区分错误码相同的两类故障",
  "description": "用 7 篇合成故障处理文档，对比稠密向量检索、BM25 和 txtai 混合检索的前 3 个文档 ID 与正确文档的名次。",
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
  "reviewScope": "核对了 txtai 9.16.0 的常规配置和固定版本的查询、评分文档。在 macOS arm64、Python 3.12.12 和固定修订版本的 MiniLM 上，用 7 篇合成英文文档和 3 个查询验证了排名、RRF 分数、错误码分词和标识符过滤。未测量处理性能、其他语言或模型、生产数据上的表现及生成答案。",
  "reviewSources": [
    "https://github.com/trending?since=daily&spoken_language_code=en",
    "https://neuml.github.io/txtai/embeddings/configuration/general/",
    "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md"
  ]
}
---

同样是 `DL-407`，发票导出和 SFTP 传输需要不同的处理办法。用 7 篇合成故障处理文档测试 txtai 9.16.0 时，查询同时包含错误码和症状，三种检索方式都把 SFTP 文档排在首位。查询只用自然语言描述支付症状时，稠密向量检索和混合检索先返回了正确文档，BM25 则把它排在第三位。这里比较的是 RAG 为生成模型选取候选文档的检索阶段。

## 在检索前确定正确文档

这次用 GitHub Trending 英语列表中的 `neuml/txtai` 比较三种查询。文档和正确文档的 ID 在检索前就已固定。`code` 只查 `TK-208`，对应的 A 说明了如何更新证书。`symptom` 询问为什么重新提交订单后又发生了一笔扣款，对应的 D 建议复用原来的幂等键。`mixed` 同时提到 `DL-407` 和文件传输密码变更。发票导出文档 B 也有这个错误码，说明如何更新 SFTP 任务凭据的 C 才对应这次故障。 [GitHub Trending 英语列表](https://github.com/trending?since=daily&spoken_language_code=en) · [txtai 常规配置](https://neuml.github.io/txtai/embeddings/configuration/general/)

实验前的预期是，只有错误码时 BM25 会有较好的表现，改用不同说法描述症状时稠密向量检索会占优。混合查询用来检验同时利用两种线索能否让 C 排得比单独使用任一方式更靠前。

![用相同的文档与查询得到稠密向量排名和 BM25 排名。混合检索用 RRF 融合两组排名。查看各方式的前 3 个 ID 与正确文档的名次。](/assets/img/architecture/2026-12-29-txtai-hybrid-retrieval-zh-CN.svg)

稠密向量检索按句子嵌入的相似度排序。BM25 根据匹配词项的出现频率、稀有程度和文档长度排序。下面的混合索引沿用同一模型和 BM25 配置分别生成两组排名，再用倒数排名融合（RRF）合并。

## 在 CPU 上运行相同查询

实验在 macOS arm64 和 Python 3.12.12 上运行。以下命令固定了实际使用的主要软件包版本。请先检查磁盘余量。实验开始时约有 1.9 GiB 可用，临时虚拟环境和模型缓存共使用约 890 MiB。准备好 Python 3.12 和 `uv` 后，把下面的 Python 代码保存为 `retrieval.py`，再执行命令。首次运行会下载公开模型文件，推理和检索都在 CPU 上完成。 [固定修订版本的公开模型](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41)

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

`keyword: True` 只启用关键词索引。指定模型路径和 `hybrid: True` 会同时创建稠密向量索引和关键词索引。示例显式设置了 `scoring`，因此还要用 `terms: True` 启用词项索引。用 `normalize: False` 关闭 BM25 分数归一化后，9.16.0 使用 RRF。候选文档每出现在一组排名中，就累加一次 `weight / (k + rank)`，名次从 1 开始。这里用 `rrf: 0` 将分母中的常数 `k` 固定为 0，再用 `weights=0.5` 给两组排名各分配 0.5 的权重。在此版本中，省略权重后，三个查询的分数和返回顺序都相同。根据两组排名算出的 RRF 分数也与实际返回的分数一致。 [9.16.0 查询文档](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause) · [9.16.0 评分文档](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md)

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

三种检索方式的候选上限都是文档总数 7。程序只显示前 3 个结果，但正确文档的名次从返回的完整列表中计算。结果少于 3 个时按实际数量显示，列表中没有正确文档时打印 `-`。

## 实际检索结果

每个单元格显示 **最多 3 个文档 ID / 正确文档的名次**。

| 查询 | 正确文档 ID | 稠密向量 | BM25 | 混合检索 |
| --- | --- | --- | --- | --- |
| `code` | A | A, C, B / 1 | A / 1 | A, C, B / 1 |
| `symptom` | D | D, E, B / 1 | B, E, D / 3 | D, B, E / 1 |
| `mixed` | C | C, B, F / 1 | C, F, B / 1 | C, B, F / 1 |

对于 `code`，三种方式都把 A 排在第一位，BM25 只返回了 A。在 `symptom` 中，支付故障文档 D 的用词与查询不同。BM25 把 B 和 E 排在 D 前面，稠密向量检索和混合检索先返回了 D。混合检索中，D 在稠密向量和 BM25 中分别排第一和第三，B 则分别排第三和第一，二者的 RRF 分数相同。表格记录的是实际返回顺序，包含同分结果。对于 `mixed`，三种方式都把 C 排在第一位。含相同错误码的 B 也出现在三种方式的前 3 个结果中。混合检索在这个案例里没有提高正确文档的名次。

## 错误码必须匹配时

下面是在同一 BM25 索引中只改变查询写法得到的结果。

```text
'TK-208' ['tk', '208'] A
'tk-208' ['tk', '208'] A
'TK208' ['tk208'] -
'TK 208' ['tk', '208'] A
```

在这个配置下，BM25 的分词器把 `TK-208` 转成小写，并在连字符处切分。`tk-208` 和 `TK 208` 也会得到相同的词项。`TK208` 会成为一个词项，在这组文档中没有匹配结果。如果错误码必须匹配，可以将 `error_code` 存为结构化字段，在不同服务可能复用错误码时再用 `service` 过滤。例如，`error_code = 'DL-407' AND service = 'sftp'` 决定哪些候选符合条件，检索分数决定这些候选的排序。在 txtai SQL 中组合 `similar()` 与过滤条件时，系统会先按相似度选出候选。设置候选数量时要考虑过滤后还会剩下多少结果。 [9.16.0 的相似度检索与 SQL 过滤](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause)

这项练习只比较 7 篇固定的合成英文文档和 3 个查询。实验未测量延迟、吞吐量、其他语言的检索质量、其他嵌入模型或生产数据上的表现，也未测量生成答案的准确性。
