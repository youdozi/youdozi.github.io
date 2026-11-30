---
{
  "title": "자사 쇼핑몰 아키텍처 2편. 첫 운영의 재고 예약과 결제 처리",
  "description": "모듈러 모놀리스에서 재고 예약, 외부 결제, 출고, 환불을 독립 상태로 운영하는 방법.",
  "language": "ko",
  "translationKey": "2026-11-30-own-store-architecture-part-2",
  "routeSlug": "2026-11-30-own-store-architecture-part-2",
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
    "https://www.postgresql.org/docs/17/explicit-locking.html",
    "https://docs.stripe.com/api/idempotent_requests",
    "https://docs.stripe.com/webhooks"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PostgreSQL 행 잠금과 Stripe의 멱등·웹훅 계약을 대조했다. 로컬 SQL에서 예약 경합, 재시도, 다중 SKU 롤백을 확인했다."
}
---

첫 운영에서는 앱을 상품·주문·재고·결제·출고 모듈로 나누되 한 애플리케이션과 원본 PostgreSQL을 유지한다. 백그라운드 작업자는 결제대행사(PG) 호출, 예약 만료, 대사와 알림을 처리한다. 가상의 주문 9001은 `TOTE-NVY` 1개, 18,000 KRW다. 재고 원본은 DB이며 결제 승인 사실은 PG에서 확인한다.

## 스키마를 먼저 확장한다

| 추가할 데이터 | 제약과 책임 |
|---|---|
| 재고 예약 | `inventory.reserved`는 0~판매 원장 재고 범위다. 여기서 `on_hand`는 수취가 확정돼 출고만 남은 수량을 제외한 원장 재고다. `stock_hold`는 주문·SKU당 한 행이며 수량과 만료 시각이 있다. |
| 주문 요청·결제 시도 | `checkout_request`의 고유 키는 고객·요청 키다. 요청 해시와 주문 ID를 저장한다. `payment_attempt`에 주문 FK, 고유 작업 키, 금액·통화, PG 계정과 결제 ID의 고유 조합을 둔다. |
| 웹훅·출고·환불 | `webhook_inbox`는 PG 계정·이벤트 ID가 고유하다. `shipment`는 주문 FK와 자체 상태를 갖는다. `refund`는 결제 FK, 양의 금액, 고유 환불 작업 키와 PG 계정·환불 ID의 고유 조합를 갖는다. |
| 아웃박스·감사 | `outbox`는 이 예에서 주문·이벤트 종류당 한 행이다. 운영 감사에는 행위자·대상·시각·변경 이유를 남긴다. |

주문은 대기·예약·확정·취소, 결제 시도는 요청·미확인·성공·실패, 출고는 준비·발송, 환불은 접수·진행·미확인·완료·실패를 따로 기록한다. 운영에서는 가격과 항목을 확정한 뒤 주문·요청 키를 함께 저장한다. 같은 고객과 키에 같은 요청이면 기존 주문을 반환하고, 해시가 다르면 충돌로 거절한다. 예약에 들어간 항목은 불변으로 취급한다.

## 짧은 트랜잭션으로 재고를 잡는다

![주문 9001 · pending → 주문 잠금 → SKU 순서로 예약 → 예약 + 아웃박스 / 실패 시 롤백](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-ko.svg)

1편 SQL을 실행한 PostgreSQL 17 테스트 DB에서 다음 예약용 DDL과 호출을 실행한다. 호출 입력은 주문 ID `9001`이다. 주문을 먼저 잠그고 여러 SKU는 변경되지 않는 숫자 ID 오름차순으로 잠근다. 만료·소비·취소 처리도 같은 순서를 지킨다. 그림은 `pending`의 첫 예약 경로를 보여 준다.

```sql
ALTER TABLE inventory ADD COLUMN reserved integer NOT NULL DEFAULT 0
  CHECK (reserved BETWEEN 0 AND on_hand);

CREATE TABLE stock_hold (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  sku_id bigint NOT NULL REFERENCES inventory(sku_id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'consumed', 'released')),
  PRIMARY KEY (order_id, sku_id)
);
CREATE TABLE outbox (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  event_type text NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (order_id, event_type)
);

CREATE FUNCTION reserve_order(p_order_id bigint) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  current_status text;
  item record;
  deadline timestamptz := statement_timestamp() + interval '15 minutes';
BEGIN
  SELECT status INTO current_status FROM shop_order
    WHERE id = p_order_id FOR UPDATE;
  IF current_status = 'reserved' THEN
    RETURN current_status;
  END IF;
  IF current_status IS DISTINCT FROM 'pending' OR NOT EXISTS (
    SELECT 1 FROM order_item WHERE order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'order_not_reservable';
  END IF;

  FOR item IN
    SELECT sku_id, quantity FROM order_item
      WHERE order_id = p_order_id ORDER BY sku_id
  LOOP
    UPDATE inventory SET reserved = reserved + item.quantity
      WHERE sku_id = item.sku_id AND on_hand - reserved >= item.quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'insufficient_stock for SKU %', item.sku_id;
    END IF;
    INSERT INTO stock_hold VALUES
      (p_order_id, item.sku_id, item.quantity, deadline, 'active');
  END LOOP;

  UPDATE shop_order SET status = 'reserved' WHERE id = p_order_id;
  INSERT INTO outbox (order_id, event_type) VALUES (p_order_id, 'stock_reserved');
  RETURN 'reserved';
END $$;

BEGIN;
SELECT reserve_order(9001);
COMMIT;
```

예상 결과 `reserved`와 함께 SKU 101의 예약 수량은 1이 된다. 예약 행과 발행할 이벤트는 같은 커밋에 들어간다. 완료된 예약 호출을 반복하면 기존 상태가 반환된다. 없거나 예약 불가한 주문은 `order_not_reservable`, 남은 재고가 모자라면 `insufficient_stock`을 반환하는 SQL 오류가 나고 앞 SKU의 변경까지 롤백된다. 15분은 예제 예약 기간이다. 운영에서는 짧은 잠금·문장 타임아웃을 두고 작업자가 유효기한을 다시 확인한다. 로컬 17.12에서 정상·중복 호출, 마지막 재고를 두 세션이 경쟁하는 경우, 두 번째 SKU 부족 시 다중 SKU 전체 롤백을 확인했다.

## 결제와 출고를 이어 붙인다

작업자는 예약 커밋 뒤 아웃박스를 읽는다. 주문을 잠가 예약 유효성과 결제 상태를 확인한다. 이미 성공한 결제는 건너뛴다. 진행 중이거나 미확인인 시도는 새 시도 대신 기존 작업으로 재개하거나 대사한다. 새 시도의 기록과 이 판정은 주문 잠금을 잡은 같은 트랜잭션에서 한다. 결제 금액은 주문 스냅샷에서 계산한다. 짧은 DB 트랜잭션에서 결제 시도와 고정 PG 멱등 키를 먼저 기록하고, **트랜잭션 밖에서** PG를 호출한다. 결과는 별도 트랜잭션에 반영한다. 전송 뒤 작업자가 죽어도 같은 작업 ID로 재개하며 중복 이벤트가 업무 효과를 반복하지 않도록 소비자가 상태와 키를 확인한다. 타임아웃은 미확인으로 두고 원래 작업을 조회·대사한다. PG의 키 유효기간이 지나면 단순 재호출로 새 결제를 만들지 않는다.

웹훅은 원문 본문·서명과 허용 계정·환경을 검증한 뒤 이벤트 ID를 내구 저장하고 응답한다. 처리 시 주문·결제 ID·금액·통화를 대조하고 중복·역순 도착은 이미 기록된 상태나 PG 조회로 처리한다. 브라우저 성공 화면으로 결제를 확정하지 않는다. Stripe 문서는 제품별 키·서명 계약의 예다.

만료와 승인 처리는 같은 주문을 잠가 경합을 판정한다. 유효한 예약으로 수취가 확인되면 해당 수량만큼 `reserved`와 `on_hand`를 함께 줄이고 예약을 소비하고 주문을 확정하는 변경을 함께 커밋한다. 그 뒤 출고를 허용한다. 만료 시 예약만 해제한다. 해제 후 도착한 승인에는 출고를 막고 대사해 고정 작업 ID로 미수취 승인은 취소하고 수취한 금액은 환불한다. 부분 환불은 결제 행을 잠근 상태에서 **완료·진행·미확인 환불 합계 + 새 금액 ≤ 확정 수취액**을 확인하고 새 작업을 저장한다. 응답을 잃으면 새 작업을 만들기 전에 기존 환불을 조회한다.

## 운영 전환 순서

신규 테이블·제약을 먼저 배포하고, 작업자와 서명 검증 수신기를 테스트 환경에서 연결한다. 운영 역할은 가격·재고, 출고, 환불 승인으로 나누고 서버에서 주문 접근 범위를 확인한다. 주문·환불을 추적할 감사 기록과 격리 복원에서 확인한 복구 시점·소요 시간을 확보한다. 제한된 운영 주문을 열기 전에 마지막 재고, 중복·역순 통지, 늦은 승인, 환불 경합을 리허설한다. 위 실행 범위는 예약 SQL이며 PG·웹훅·출고·복구는 설계와 운영 전 검증 항목이다.

## 관련 글

- [마지막 한 개 재고](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [관리자 화면 설계](../2026-11-23-commerce-admin-screen/)

## 공식 문서

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

이전 글 — [자사 쇼핑몰 아키텍처 1편. 앱 하나와 PostgreSQL로 프로토타입 만들기](../2026-11-30-own-store-architecture-part-1/)

다음 글 — [자사 쇼핑몰 아키텍처 3편. 병목을 측정하고 트래픽에 맞춰 확장하기](../2026-11-30-own-store-architecture-part-3/)
