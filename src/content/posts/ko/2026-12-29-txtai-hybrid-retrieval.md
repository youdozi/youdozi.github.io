---
{
  "language": "ko",
  "translationKey": "2026-12-29-txtai-hybrid-retrieval",
  "routeSlug": "2026-12-29-txtai-hybrid-retrieval",
  "title": "같은 오류 코드, 다른 장애를 txtai의 RAG 검색으로 구분하기",
  "description": "합성 장애 대응 문서 7개에서 dense 벡터 검색, BM25, txtai 하이브리드 검색의 상위 3개 문서와 정답 순위를 비교합니다.",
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
  "reviewScope": "txtai 9.16.0의 일반 설정과 버전 고정 query·scoring 문서를 대조했습니다. macOS arm64, Python 3.12.12, 고정 MiniLM 리비전에서 합성 영어 문서 7개와 질의 3개를 실행해 순위, RRF 점수, 코드 토큰화와 식별자 필터를 확인했습니다. 처리 성능, 다른 언어·모델·운영 데이터와 생성 답변은 측정하지 않았습니다.",
  "reviewSources": [
    "https://github.com/trending?since=daily&spoken_language_code=en",
    "https://neuml.github.io/txtai/embeddings/configuration/general/",
    "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause",
    "https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md"
  ]
}
---

같은 `DL-407`이라도 청구서 내보내기와 SFTP 전송에는 서로 다른 대응이 필요합니다. 합성 장애 대응 문서 7개로 txtai 9.16.0의 검색을 비교했더니, 코드와 증상을 함께 준 질문에서 세 방식 모두 SFTP 문서를 1위에 올렸습니다. 코드 없이 결제 증상을 풀어 쓴 질문에서는 dense와 하이브리드는 올바른 문서를 가장 먼저 반환했고, BM25에서는 3위였습니다. RAG에서 생성 모델에 전달할 후보를 고르는 단계만 비교했습니다.

## 검색 전에 정답을 정하기

GitHub Trending의 영어 목록에서 찾은 `neuml/txtai`로 세 가지 질의를 비교합니다. 문서와 정답 ID는 검색을 실행하기 전에 고정했습니다. `code`는 `TK-208`만 묻고, 인증서 갱신을 설명하는 A가 정답입니다. `symptom`은 주문을 다시 제출한 뒤 결제가 한 번 더 된 이유를 묻습니다. 기존 멱등성 키를 재사용하라는 D가 정답입니다. `mixed`는 `DL-407`과 파일 전송 비밀번호 변경을 함께 언급합니다. 청구서 내보내기의 B도 같은 코드를 갖지만, SFTP 작업의 자격 증명을 갱신하라는 C가 정답입니다. [GitHub Trending 영어 목록](https://github.com/trending?since=daily&spoken_language_code=en) · [txtai 일반 설정](https://neuml.github.io/txtai/embeddings/configuration/general/)

코드만 주면 BM25가 강하고, 증상을 다른 말로 쓰면 dense 검색이 유리하리라 예상했습니다. 두 단서를 같이 주면 하이브리드가 정답 C를 단독 방식보다 높이 올릴지도 확인했습니다.

![같은 문서와 질의로 dense 벡터 순위와 BM25 순위를 구하고, 하이브리드는 두 순위를 RRF로 합칩니다. 각 방식에서 상위 3개 ID와 정답 순위를 읽습니다.](/assets/img/architecture/2026-12-29-txtai-hybrid-retrieval-ko.svg)

dense 검색은 문장 임베딩의 유사도로, BM25는 겹치는 검색어의 출현 빈도·희소성 및 문서 길이를 반영해 순위를 매깁니다. 코드의 하이브리드 인덱스는 같은 모델과 BM25 설정으로 두 순위를 구한 뒤 RRF(Reciprocal Rank Fusion)로 합칩니다.

## CPU에서 같은 질의 실행하기

macOS arm64에서 Python 3.12.12로 실행했습니다. 아래 명령에는 사용한 주요 패키지 버전을 적었습니다. 먼저 여유 공간을 확인하세요. 실험 시작 시 약 1.9 GiB가 있었고, 임시 가상 환경과 모델 캐시에 약 890 MiB를 사용했습니다. Python 3.12와 `uv`가 준비된 곳에서 아래 Python 코드를 `retrieval.py`로 저장한 뒤 실행하세요. 첫 실행은 공개 모델 파일을 내려받습니다. 추론과 검색은 CPU에서 수행합니다. [고정 리비전의 공개 모델](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41)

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

`keyword: True`는 키워드 인덱스만 활성화하고, 모델 경로와 `hybrid: True`를 함께 주면 dense와 키워드 인덱스를 만듭니다. 이 예제는 `scoring`을 직접 지정하므로 `terms: True`로 용어 인덱스를 켭니다. `normalize: False`로 BM25 점수 정규화를 끄면 9.16.0은 RRF를 사용합니다. 각 후보가 나온 목록에서 `weight / (k + rank)`를 더하며, 순위는 1부터 시작합니다. 여기서는 `rrf: 0`으로 분모의 상수 `k`를 0으로 고정하고, `weights=0.5`로 양쪽에 0.5씩 줍니다. 이 버전에서 가중치를 생략해도 세 질의의 점수와 순서가 같았고, 각 목록의 순위로 계산한 RRF 점수도 실제 점수와 일치했습니다. [9.16.0 query 문서](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause) · [9.16.0 scoring 문서](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/configuration/scoring.md)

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

후보 제한은 세 방식 모두 문서 수인 7로 줍니다. 출력은 앞의 3개만 표시하고, 정답 순위는 반환된 전체 목록에서 셉니다. 결과가 3개 미만이면 있는 만큼 표시하고, 정답이 목록에 없으면 `-`를 출력합니다.

## 실제 검색 결과

각 셀은 **상위 3개까지의 문서 ID / 정답 순위**입니다.

| 질의 | 정답 | Dense | BM25 | 하이브리드 |
| --- | --- | --- | --- | --- |
| `code` | A | A, C, B / 1 | A / 1 | A, C, B / 1 |
| `symptom` | D | D, E, B / 1 | B, E, D / 3 | D, B, E / 1 |
| `mixed` | C | C, B, F / 1 | C, F, B / 1 | C, B, F / 1 |

`code`는 세 방식 모두 A가 1위였고, BM25는 A 한 건만 반환했습니다. `symptom`에서는 결제 해결책 D의 표현이 질문과 달랐습니다. BM25는 D보다 B와 E를 위에 놓았고, dense와 하이브리드는 D를 맨 앞에 놓았습니다. 하이브리드에서 D는 dense 1위·BM25 3위, B는 dense 3위·BM25 1위라 RRF 점수가 같았습니다. 표는 동점을 포함해 실제 반환 순서를 기록합니다. `mixed`에서는 세 방식 모두 C를 1위에 올렸습니다. 같은 코드가 있는 B도 세 방식 모두의 상위 3개에 남았고, 이 사례에서 하이브리드는 두 단독 방식보다 정답 순위를 높이지 못했습니다.

## 오류 코드가 일치해야 할 때

같은 BM25 인덱스에 질의 표기만 바꿔 실행한 결과입니다.

```text
'TK-208' ['tk', '208'] A
'tk-208' ['tk', '208'] A
'TK208' ['tk208'] -
'TK 208' ['tk', '208'] A
```

이 설정의 BM25 토크나이저는 `TK-208`을 소문자로 바꾸고 하이픈에서 나눕니다. `tk-208`과 `TK 208`도 같은 토큰이 되지만, `TK208`은 토큰 하나가 되어 이 자료에서는 매치가 없었습니다. 오류 코드가 반드시 일치해야 한다면 `error_code`를 구조화 필드에 저장하고, 서비스마다 코드가 겹치면 `service`도 함께 필터링하세요. 예를 들어 `error_code = 'DL-407' AND service = 'sftp'`는 후보의 자격을 정하고, 검색 점수는 자격을 갖춘 후보의 순서를 정합니다. txtai SQL의 `similar()`와 필터를 함께 쓰면 유사도 후보를 먼저 뽑으므로, 필터가 남기는 결과를 고려해 후보 수를 정해야 합니다. [9.16.0의 유사도 검색과 SQL 필터](https://github.com/neuml/txtai/blob/v9.16.0/docs/embeddings/query.md#similar-clause)

이 비교는 합성 영어 문서 7개와 질의 3개를 고정한 검색 실습입니다. 지연 시간과 처리량, 영어 이외의 검색 품질, 다른 임베딩 모델 및 운영 데이터에서의 성능, 생성 답변의 정확도는 측정하지 않았습니다.
