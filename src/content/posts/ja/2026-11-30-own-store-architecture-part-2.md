---
{
  "title": "自社ECのアーキテクチャ 第2回：初回本番の在庫引き当てと決済",
  "description": "モジュラーモノリスで在庫引き当て、外部決済、出荷、返金の状態を分けて扱います。",
  "language": "ja",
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
  "reviewScope": "PostgreSQLの行ロックとStripeの冪等・Webhook契約を照合し、在庫競合、再試行、複数SKUのロールバックをローカルで確認しました。"
}
---

初回本番は商品、注文、在庫、決済、出荷をモジュール化し、一つのアプリと正本のPostgreSQLで運用します。バックグラウンドワーカーが決済事業者への呼び出し、引き当て期限切れ、照合、通知を担当します。架空の注文9001は `TOTE-NVY` 1点で18,000 KRWです。在庫はDBを正本とし、決済結果は決済事業者に確認します。

## 先にスキーマを拡張する

| 追加データ | 制約と責務 |
|---|---|
| 在庫引き当て | `inventory.reserved` は0以上、`on_hand` 以下です。この販売在庫の残高には、入金確定後に出荷を待つ数量を含めません。`stock_hold` は注文とSKUの組ごとに1行で、数量と期限を持ちます。 |
| 注文リクエストと決済試行 | `checkout_request` の顧客とリクエストキーの組は一意です。リクエストのハッシュと注文IDを保存します。`payment_attempt` は注文FK、一意な操作キー、金額、通貨を持ち、事業者アカウントと決済IDの組が一意です。 |
| Webhook、出荷、返金 | `webhook_inbox` は事業者アカウントとイベントIDの組で重複を防ぎます。`shipment` は注文FKと独自の状態を持ちます。`refund` は決済FK、正の金額、一意な返金操作キーと、事業者アカウント・返金IDの一意な組を持ちます。 |
| アウトボックスと監査 | この例の `outbox` は注文とイベント種別の組ごとに1行です。監査には操作者、対象、時刻、理由を記録します。 |

注文の待機、引き当て済み、確定、取消と、決済試行の要求済み、結果不明、成功、失敗は別に記録します。出荷は準備中と発送済み、返金は受付済み、処理中、結果不明、完了、失敗を持ちます。本番では価格と明細を確定し、注文とリクエストキーを同時に保存します。顧客、キー、ハッシュが同じなら既存注文を返し、ハッシュが異なる場合は競合として拒否します。引き当て対象になった明細は変更不可とします。

## 短いトランザクションで引き当てる

![注文9001 · pending → 注文をロック → SKU順に引当 → 引当 + アウトボックス / 失敗時にロールバック](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-ja.svg)

第1回のSQLを実行したPostgreSQL 17テストDBで、引き当て用DDLと呼び出しを実行します。入力は注文ID `9001` です。最初に注文をロックし、複数のSKUは不変の数値IDの昇順でロックします。期限切れ、消費、取消も同じ順序を守ります。図は `pending` の初回引き当てです。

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

期待結果は `reserved` で、SKU 101の引き当て数は1になります。引き当てとアウトボックスのイベントは同時にコミットされます。引き当て済みの注文を再処理すると現在の状態を返します。存在しない注文や引き当て不可の注文は `order_not_reservable`、在庫不足は `insufficient_stock` となり、先に処理したSKUを含めてロールバックします。有効期間は例として15分です。本番ではロック待ちと文のタイムアウトを短く設定し、ワーカーで期限を確認します。ローカル17.12で正常系、再呼び出し、2セッションの残り1点を巡る競合、2番目のSKU不足による全体のロールバックを確認しました。

## 決済と出荷につなぐ

ワーカーはコミット後にアウトボックスを読みます。注文をロックして引き当て期限と決済状態を確認します。成功済みの決済は処理済みとして扱います。処理中や結果不明の試行があれば元の操作を再開するか照合します。その判断と新規試行の保存は注文をロックした同じトランザクションで行います。請求額は注文のスナップショットから求めます。短いトランザクションで決済試行と固定の事業者冪等キーを保存し、**DBトランザクションの外で**事業者を呼び出します。結果は別トランザクションで保存します。送信後に異常終了しても同じ操作IDで再開します。重複イベントで業務処理を繰り返さないよう、消費側が状態とキーを確認します。タイムアウトは結果不明とし、元の操作を照会して照合します。事業者の冪等キーが期限切れの場合、安易な再送は再課金を招きます。

Webhookは生の本文と署名、許可されたアカウントと環境を検証し、イベントIDを永続化してから応答します。注文、決済ID、金額、通貨を照合し、重複や順序の逆転は記録済みの状態または事業者への問い合わせで処理します。ブラウザーの成功画面は表示用です。Stripeの文書は事業者固有のキーと署名の例です。

期限切れと決済確定は同じ注文をロックして競合を解決します。有効な引き当てがある状態で入金を確認したら、同じ数量を `reserved` と `on_hand` の両方から引き、引き当てを消費します。注文確定と一緒にコミットしてから出荷を許可します。期限切れでは引き当てだけを解放します。解放後に決済を確認したら出荷を止めて照合します。固定の操作IDで、未入金なら承認を取り消し、入金済みなら返金します。部分返金では決済行をロックし、**完了・処理中・結果不明の返金額と新規額の合計 ≤ 確定した受取額**を確認して操作を保存します。応答を失ったら、新規操作を作る前に元の返金を照会します。

## 本番へ切り替える順序

テーブルと制約を先にデプロイし、テスト環境でワーカーと署名検証付き受信口をつなぎます。価格・在庫変更、出荷、返金承認の運営権限を分け、注文にアクセスできる範囲はサーバーで確認します。注文と返金の操作履歴を残し、隔離環境でバックアップを復元して復旧時点と所要時間を記録します。少数の本番注文を受ける前に、残り1点の競合、重複・逆順通知、遅い決済確定、返金競合をリハーサルします。実行したのは引き当てSQLです。決済、Webhook、出荷、復旧は設計と本番前検証の対象です。

## 関連記事

- [在庫が残り1点のとき](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [管理画面の設計](../2026-11-23-commerce-admin-screen/)

## 公式ドキュメント

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

前の記事 — [自社ECのアーキテクチャ 第1回：単一アプリとPostgreSQLで試作する](../2026-11-30-own-store-architecture-part-1/)

次の記事 — [自社ECのアーキテクチャ 第3回：ボトルネックを測り、負荷に応じて拡張する](../2026-11-30-own-store-architecture-part-3/)
