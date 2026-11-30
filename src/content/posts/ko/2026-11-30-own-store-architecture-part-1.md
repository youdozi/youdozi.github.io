---
{
  "title": "자사 쇼핑몰 아키텍처 1편. 앱 하나와 PostgreSQL로 프로토타입 만들기",
  "description": "상품과 판매 SKU를 나누고 장바구니의 가격을 다시 확인해 주문 스냅샷을 남기는 최소 구현.",
  "language": "ko",
  "translationKey": "2026-11-30-own-store-architecture-part-1",
  "routeSlug": "2026-11-30-own-store-architecture-part-1",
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
    "https://www.postgresql.org/docs/17/ddl-constraints.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PostgreSQL 17 제약 문서를 대조했고, 격리된 PostgreSQL에서 시드와 주문 스냅샷의 정상·오류 경로를 확인했다."
}
---

프로토타입에서는 **구매자가 상품을 담아 주문을 확인하고, 운영자가 그 주문을 찾아 처리할 수 있는지** 먼저 확인한다. 가상의 상점은 판매자 한 곳이 실물 상품을 팔고, 창고 한 곳과 통화 하나를 쓴다. 앱 하나가 구매 화면과 관리자 화면을 제공하고 관리형 PostgreSQL 하나에 기록한다. 운영 DB와 별개인 테스트 DB를 쓰고 결제는 앱 내부 시뮬레이터의 승인·거절·타임아웃으로 재현한다.

## 데이터와 구현 순서

상품 10번 **Canvas Tote**의 판매 옵션은 SKU 101 `TOTE-NVY`와 SKU 102 `TOTE-NAT`다. 각 옵션에 재고 1개가 있고 단가는 18,000원이다. 장바구니 301에는 SKU 101이 1개 들어 있다. 금액은 KRW의 최소 단위인 원을 정수로 저장한다. 수량은 SKU별 1~99개, 단가는 0~100000000원이다. 예제 합계는 스냅샷 단가 × 수량의 합이며 배송비·세금·할인은 생략한다.

| 순서 | 구현과 확인 |
|---|---|
| 상품 → 장바구니 | 운영자가 상품과 SKU별 가격·재고를 등록하고 구매자가 옵션과 수량을 담는다. 없는 SKU와 범위 밖 수량을 거절한다. |
| 견적 확인 → 주문 | 서버가 판매 여부·가격·수량을 새로 읽고 주문에 SKU 코드·단가·수량을 복사한다. 가격이 바뀌면 새 견적을 보여 주고 다시 동의를 받는다. |
| 가짜 결제 → 조회 | 테스트 승인·거절·타임아웃을 확인한다. 구매자는 주문 결과를 보고 운영자는 주문 9001을 찾아 당시 금액을 확인한다. |

아래 두 SQL 블록을 비어 있는 PostgreSQL 17 테스트 DB에서 순서대로 실행한다. PK는 행을 식별하고 FK는 존재하는 상품·SKU·장바구니·주문을 연결한다. 복합 PK는 같은 SKU의 중복 행을 막는다. 한 장바구니당 주문 하나를 허용하고, 주문이 생긴 뒤 그 장바구니는 애플리케이션에서 닫는다.

```sql
CREATE TABLE product (
  id bigint PRIMARY KEY,
  title text NOT NULL
);
CREATE TABLE sku (
  id bigint PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES product(id),
  code text NOT NULL UNIQUE,
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  listed boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL
);
CREATE TABLE inventory (
  sku_id bigint PRIMARY KEY REFERENCES sku(id),
  on_hand integer NOT NULL CHECK (on_hand >= 0)
);
CREATE TABLE cart (
  id bigint PRIMARY KEY
);
CREATE TABLE cart_item (
  cart_id bigint REFERENCES cart(id),
  sku_id bigint REFERENCES sku(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku_id)
);
CREATE TABLE shop_order (
  id bigint PRIMARY KEY,
  cart_id bigint NOT NULL UNIQUE REFERENCES cart(id),
  currency text NOT NULL CHECK (currency = 'KRW'),
  status text NOT NULL CHECK (status IN ('pending', 'reserved', 'confirmed', 'cancelled'))
);
CREATE TABLE order_item (
  order_id bigint REFERENCES shop_order(id),
  sku_id bigint REFERENCES sku(id),
  sku_code text NOT NULL,
  unit_minor bigint NOT NULL CHECK (unit_minor BETWEEN 0 AND 100000000),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (order_id, sku_id)
);

INSERT INTO product VALUES (10, 'Canvas Tote');
INSERT INTO sku VALUES
  (101, 10, 'TOTE-NVY', 18000, true, '2026-11-01 00:00:00+00'),
  (102, 10, 'TOTE-NAT', 18000, true, '2026-11-01 00:00:00+00');
INSERT INTO inventory VALUES (101, 1), (102, 1);
INSERT INTO cart VALUES (301);
INSERT INTO cart_item VALUES (301, 101, 1);
```

### 장바구니를 주문으로 복사하기

![장바구니 301 · SKU 101 1개 → 판매 여부·가격·재고 확인 → 주문 9001 저장 / 견적 갱신](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-ko.svg)

그림은 장바구니 301의 단일 SKU 주문만 보여 준다. 다음 SQL에서 `301`, `101`, `9001`, `18000`은 재현용 입력이다. 실제 앱은 장바구니 소유자를 인증하고 서버에서 주문 ID를 발급한다. 클라이언트가 확인한 가격은 비교에만 쓰고, 잠근 SKU 행의 가격으로 저장한다. 이 단계의 `pending`은 결제 대기이며 재고를 예약하거나 차감하지 않는다.

```sql
BEGIN;
DO $$
DECLARE
  line record;
  expected_price constant bigint := 18000;
BEGIN
  SELECT s.id, s.code, s.price_minor, c.quantity, i.on_hand
    INTO line
    FROM cart_item c
    JOIN sku s ON s.id = c.sku_id
    JOIN inventory i ON i.sku_id = s.id
   WHERE c.cart_id = 301 AND s.id = 101 AND s.listed
     FOR UPDATE OF c, s, i;

  IF NOT FOUND OR line.price_minor <> expected_price
               OR line.on_hand < line.quantity THEN
    RAISE EXCEPTION 'refresh_quote';
  END IF;

  INSERT INTO shop_order VALUES (9001, 301, 'KRW', 'pending');
  INSERT INTO order_item VALUES
    (9001, line.id, line.code, line.price_minor, line.quantity);
END $$;
COMMIT;

SELECT o.id, o.currency, sum(i.unit_minor * i.quantity) AS total_minor
FROM shop_order o JOIN order_item i ON i.order_id = o.id
WHERE o.id = 9001
GROUP BY o.id, o.currency;
```

예상 결과는 `9001 | KRW | 18000`이다. 판매 불가·가격 변경·수량 부족이면 `refresh_quote`와 함께 주문과 항목이 롤백된다. 중복 장바구니는 고유 제약에서 걸린다. 로컬 PostgreSQL 17.12에서 정상 출력, 가격 변경·재고 부족·중복 장바구니 거절, FK·고유·범위·통화 제약과 가격 변경 뒤 스냅샷 보존을 확인했다.

## 첫 운영으로 넘어가는 조건

구매자와 운영자가 승인·거절·처리 중 화면을 구분하고 같은 주문을 찾을 수 있으면 운영 경로를 붙인다. 테스트 주문·고객·결제 키·웹훅 주소는 별도 환경에 격리하고 운영 데이터로 이관하지 않는다. 실결제 전에 재고 경합, 요청 재시도, PG 대사, 운영 권한과 백업 복원을 검증한다. 다음 편은 같은 주문 9001을 테스트 DB에서 이어 받아 재고를 잡는다.

## 관련 글

- [커머스 DB 설계](../2026-11-22-commerce-database-design/)
- [구매자 화면 설계](../2026-11-23-commerce-storefront-design/)

## 공식 문서

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

다음 글 — [자사 쇼핑몰 아키텍처 2편. 첫 운영의 재고 예약과 결제 처리](../2026-11-30-own-store-architecture-part-2/)
