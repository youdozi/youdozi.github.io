---
{
  "title": "自社ECのアーキテクチャ 第1回：単一アプリとPostgreSQLで試作する",
  "description": "商品と販売SKUを分け、カートの価格を確認し直して注文のスナップショットを保存します。",
  "language": "ja",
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
  "reviewScope": "PostgreSQL 17の制約を公式文書で確認し、隔離環境で初期データと注文スナップショットの正常系・異常系を実行しました。"
}
---

プロトタイプで最初に確かめるのは、**購入者が注文して内容を確認し、運営担当者が同じ注文を見つけて処理できるか**です。架空の店舗は単一の販売者が実物商品を扱い、倉庫と通貨は一つずつです。一つのアプリで購入者画面と管理画面を提供し、マネージドPostgreSQLにデータを書き込みます。本番とは別のテストDBを使い、アプリ内の決済シミュレーターで承認、拒否、タイムアウトを再現します。

## データと実装順序

商品10の **Canvas Tote** には、販売バリエーションとしてSKU 101 `TOTE-NVY` とSKU 102 `TOTE-NAT` があります。在庫は各1点、単価は18,000 KRWです。カート301にはSKU 101が1点入っています。金額は韓国ウォンの最小単位であるウォンを整数で保存します。SKUごとの数量は1〜99点、単価は0〜100000000ウォンです。合計は明細ごとの保存単価×数量を足した値です。送料、税、割引は例から省きます。

| 順序 | 実装と確認 |
|---|---|
| 商品 → カート | 担当者が商品とSKU別の価格・在庫を登録し、購入者がバリエーションと数量を選びます。存在しないSKUや範囲外の数量は拒否します。 |
| 見積もり → 注文 | サーバーが販売状態、価格、在庫を読み直し、SKUコード、単価、数量を注文にコピーします。価格が変わった場合は新しい見積もりを示し、再確認を求めます。 |
| 模擬決済 → 照会 | シミュレーターで承認、拒否、タイムアウトを試します。購入者が結果を見られ、担当者が注文9001と当時の金額を確認できるようにします。 |

空のPostgreSQL 17テストDBで、次のSQLを上から順に実行します。主キーは行を識別し、外部キーは実在する商品、SKU、カート、注文を参照します。複合主キーは同一SKUの明細重複を防ぎます。カート1件につき注文1件を許可し、注文を作成したらアプリ側でカートを閉じます。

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

### カートの内容を注文に保存する

![カート301 · SKU 101を1点 → 販売状態・価格・在庫を確認 → 注文9001を保存 / 見積もりを更新](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-ja.svg)

図はカート301の単一SKU注文の流れです。`301`、`101`、`9001`、`18000` は再現用の入力値です。実際のアプリはカート所有者を認証し、サーバーで注文IDを発行します。購入者が確認した価格は比較に使い、ロックしたSKU行の単価を保存します。この `pending` は決済待ちです。在庫の引き当てや減算は行いません。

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

期待結果は `9001 | KRW | 18000` です。販売停止、価格変更、在庫不足の場合は `refresh_quote` を返して注文と明細をロールバックします。同じカートの再利用は一意制約で拒否します。ローカルのPostgreSQL 17.12で、正常出力、価格変更と在庫不足、カートの重複、外部キー・一意性・範囲・通貨の制約、価格変更後のスナップショット保持を確認しました。

## 初回本番へ進む条件

購入者と担当者が承認、拒否、処理中を区別し、同じ注文を照会できたら本番向けの処理を追加します。テスト注文、テスト顧客、決済キー、Webhook URLは別環境に置き、本番には移しません。実決済の前に在庫競合、リトライ、決済照合、運営権限、バックアップ復元を検証します。次回は同じテスト注文9001の在庫を引き当てます。

## 関連記事

- [ECのデータベース設計](../2026-11-22-commerce-database-design/)
- [購入者画面の設計](../2026-11-23-commerce-storefront-design/)

## 公式ドキュメント

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

次の記事 — [自社ECのアーキテクチャ 第2回：初回本番の在庫引き当てと決済](../2026-11-30-own-store-architecture-part-2/)
