---
{
  "title": "자사 쇼핑몰 아키텍처 3편. 병목을 측정하고 트래픽에 맞춰 확장하기",
  "description": "카탈로그 커서 조회부터 읽기 모델 전환과 단일 쓰기 소유권을 유지하는 배포까지.",
  "language": "ko",
  "translationKey": "2026-11-30-own-store-architecture-part-3",
  "routeSlug": "2026-11-30-own-store-architecture-part-3",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/indexes-ordering.html",
    "https://www.postgresql.org/docs/17/sql-explain.html",
    "https://www.postgresql.org/docs/17/warm-standby.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PostgreSQL 정렬 인덱스·EXPLAIN·복제 문서를 대조했고 로컬 카탈로그 읽기 SQL을 실행했다."
}
---

트래픽이 늘면 **느린 업무와 막히는 자원**부터 짝지어 측정한다. 카탈로그와 주문 조회가 밀리면 읽기 부하부터 줄이고, 마지막 `TOTE-NVY` 한 개의 예약 경합은 원본 PostgreSQL에서 처리한다. 주문 9001은 여전히 SKU 101 1개, 18,000 KRW다.

## 병목에 따라 바꿀 곳을 정한다

같은 구간에서 업무별 표본 수, 사용자 오류율, 성공 요청의 p95 지연을 보고 DB 잠금 대기, 풀에서 연결을 기다리는 시간·포화도, 큐의 가장 오래된 작업 지연을 연결한다. 아래는 진단 예시다.

| 업무와 신호 | 선택지 | 남는 제약 |
|---|---|---|
| 상품 목록 p95와 읽기 I/O 증가 | 조회 컬럼·인덱스·커서 확인 후 이미지와 공개 응답에 CDN·캐시 적용 | 가격과 품절 표시가 늦을 수 있다. 주문 단계가 원본에서 재확인한다. |
| 체크아웃 오류와 SKU 잠금·풀 대기 증가 | 트랜잭션 단축, 풀 예산과 동시 접수 제한 확인 | 같은 SKU의 마지막 수량은 한 쓰기 소유자가 직렬화한다. |
| 결제 대사·알림 큐 지연 증가 | 아웃박스 작업자 분리, 동시성·재시도 상한 조정 | PG 제한과 중복 처리 계약이 남는다. 큐를 키우면 대기만 쌓일 수 있다. |

## 먼저 카탈로그 쿼리를 고친다

![카탈로그 첫 요청 → 판매 SKU만 시간·ID 역순 → 끝 행의 시간·ID 저장 → 커서보다 작은 다음 행](/assets/img/architecture/2026-11-30-own-store-architecture-part-3-ko.svg)

PostgreSQL 17에서 1편의 두 SKU 시드를 사용한다. 공개 목록은 `listed`인 행을 `published_at DESC, id DESC`로 읽는다. 첫 요청은 커서가 없고 다음 요청의 입력은 페이지 끝 행의 두 값이다. 이 예제의 페이지 크기는 1이다.

```sql
CREATE INDEX sku_list_cursor ON sku (published_at DESC, id DESC)
WHERE listed;

SELECT id, code, price_minor, published_at
FROM sku WHERE listed
ORDER BY published_at DESC, id DESC LIMIT 1;

PREPARE list_after(timestamptz, bigint) AS
SELECT id, code, price_minor, published_at
FROM sku
WHERE listed AND (published_at, id) < ($1, $2)
ORDER BY published_at DESC, id DESC LIMIT 1;

EXECUTE list_after('2026-11-01 00:00:00+00', 102);
EXPLAIN (COSTS OFF) EXECUTE list_after('2026-11-01 00:00:00+00', 102);
```

첫 페이지는 SKU 102 `TOTE-NAT`, 같은 시각의 다음 페이지는 SKU 101 `TOTE-NVY`다. 마지막 커서 뒤는 빈 결과다. 같은 시각에 ID로 순서를 고정해 행을 건너뛰지 않는다. 커서는 같은 정렬·필터에 묶고 게시 시각 변경이나 목록 변경까지 고정하는 스냅샷이 필요한 경우 별도 계약을 둔다.

로컬 17.12에서 인덱스 DDL, 첫·다음·빈 페이지와 `EXPLAIN`을 확인했다. 두 행 시드의 계획은 성능 근거로 삼을 수 없다. 운영에서는 추정 계획부터 읽고, 실제 실행하는 `EXPLAIN (ANALYZE, BUFFERS)`는 대표 데이터가 있는 격리 환경과 읽기 전용 쿼리에서 제한 시간을 두고 비교한다. 쓰기 비용과 인덱스 구축 영향도 본다.

## 읽기 경로를 먼저 전환한다

CDN에는 이미지와 공개 목록만 싣고, 가격·재고는 체크아웃에서 원본을 읽는다. 최적화 후에도 읽기 부하가 크다면 허용 지연이 정해진 조회부터 복제본에 보낸다. 주문 직후 조회는 원본으로 보내 복제 지연으로 주문이 사라져 보이는 일을 막는다. 검색이나 별도 읽기 모델은 검색 요구나 조회 부하가 입증됐을 때 추가한다. 독립 배포나 자원 격리가 필요하다는 근거가 생기면 읽기 모듈부터 분리할 수 있다.

| 전환 단계 | 완료 조건 |
|---|---|
| 확장 → 백필 | 기존 경로를 유지하고 새 읽기 구조와 변경 캡처를 먼저 추가한다. 정렬된 PK 범위별 체크포인트를 남기고 버전 조건이 있는 upsert로 재실행한다. 최신 변경·삭제를 오래된 스캔이 덮지 않도록 버전과 삭제 표식을 보존한다. 배치 반영 뒤 체크포인트를 기록하며, 그 사이 장애를 내고 같은 배치를 재실행해 결과가 동일한지 확인한다. |
| 대조 → 소량 전환 | 같은 변경 기준점까지 따라잡은 뒤 키·금액·수량·삭제 건을 대조한다. 소량 트래픽으로 시작해 같은 업무의 오류율·p95·잠금·풀·큐·복제 지연을 기준선과 비교한다. |
| 중단 또는 확대 → 축소 | 데이터 불일치, 중복·초과 판매는 즉시 중단한다. 지연·오류가 사전에 합의한 예산을 넘으면 읽기를 원본으로 돌리고 그 용량을 확인한다. 기준을 유지하고 복구를 리허설한 뒤 확대하며, 옛 필드·경로는 소비자와 의존성이 사라진 뒤 줄인다. |

읽기 전환 동안 주문과 재고의 쓰기 원본은 하나다. 쓰기를 옮겨야 한다면 주문 재시도·웹훅·작업자까지 현재 소유자를 따르게 하고 옛 쓰기 권한과 진행 중 작업을 차단한다. 새 소유자가 커밋하거나 외부 작업을 시작한 뒤에는 라우팅만 돌리면 그 기록을 잃거나 두 번 처리할 수 있다. 접수를 제한하고 새 커밋·외부 효과를 대사한 뒤, 역이행과 호환성이 검증된 경우에만 쓰기 권한을 돌린다. 그 외에는 새 원본에서 복구한다.

## 관련 글

- [레거시 현대화의 쓰기 책임 이전](../2026-11-30-legacy-order-modernization-part-5/)

## 공식 문서

- [Indexes Ordering](https://www.postgresql.org/docs/17/indexes-ordering.html)
- [Sql Explain](https://www.postgresql.org/docs/17/sql-explain.html)
- [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html)

이전 글 — [자사 쇼핑몰 아키텍처 2편. 첫 운영의 재고 예약과 결제 처리](../2026-11-30-own-store-architecture-part-2/)
