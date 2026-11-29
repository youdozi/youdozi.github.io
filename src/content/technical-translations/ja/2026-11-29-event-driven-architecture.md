---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-11-29-event-driven-architecture",
  "routeSlug": "2026-11-29-event-driven-architecture",
  "kind": "post",
  "title": "イベント駆動アーキテクチャ：注文を受け付けたあと、誰が処理するのか？",
  "description": "ネットショップを例に、注文受付と確定の違い、トランザクショナルアウトボックス、重複や順不同のイベントを説明します。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-event-driven-architecture.md",
  "sourceSha256": "b0e7e5683dbab19081a20a7670c2b7532378975383c031a0596365a0fd2a0b0a",
  "draftSha256": "c5355f73f8a17cf46fa8e317360426e6f909696094e0d97568189e9682e79d62",
  "manifestPath": ".pipeline/technical-translations/batch-169/manifest.json",
  "manifestSha256": "48012380bcea345baf0a839511bc6fb5cacf8eaf81806413211ab70284ef9c05",
  "publishedAt": "2026-11-29T05:27:03.064Z",
  "updatedAt": "2026-11-29T05:27:03.064Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 236,
    "approvedAt": "2026-11-29T05:27:03.064Z",
    "basis": "The owner explicitly requested publication of the approved event-driven architecture draft using the established nine-language workflow; PR #236 records the selected article and its seven pinned translations."
  }
}
---

ネットショップで注文を受け付けたら、顧客に通知を送り、運用画面に注文を表示し、統計にも反映します。注文 API がこれらをすべて直接呼び出すと、通知サーバーが遅くなったときに注文の応答まで遅れることがあります。ここでは架空のショップを例に考えます。

イベント駆動アーキテクチャでは、注文サービスが**注文を受け付けたという事実**を発行します。通知サービスと統計サービスは同じイベントを受け取り、それぞれの処理を行います。注文サービスは通知や集計の完了を待たずに受付結果を返せます。その前に、**顧客に伝える「注文受付」がどこまでの完了を意味するのか**を決めます。[Microsoft Azure Architecture Center のイベント駆動アーキテクチャ](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)

## 注文受付と注文確定を分ける

`PlaceOrder` は注文の受付を求める**コマンド**です。注文サービスは無効なリクエストを拒否できます。`OrderPlaced` はサービスが注文を受け付けたあとに発行する**イベント**です。通知サービスは受付通知を送り、統計サービスは受付件数を集計します。あとから運用ダッシュボードが同じイベントを購読する場合も、イベントに必要な情報がそろっていれば注文 API にダッシュボードの呼び出しを追加する必要はありません。

たとえば、在庫の確保と決済の承認が残っている場合、顧客には **注文受付済み・確認中** と表示します。両方の条件が満たされたら注文を確定し、`OrderConfirmed` を発行します。在庫を確保できなければ、失敗状態を記録して必要な後処理を行います。先に決済が承認されていれば、その承認を取り消す必要があるかもしれません。イベント名、注文状態、顧客向け表示の意味をそろえます。

## 注文が保存されてもイベントが失われることがある

DB に注文をコミットした直後、イベントを発行する前にプロセスが停止したとします。注文は DB に残りますが、通知サービスと統計サービスはその注文を知ることができません。先にイベントを発行して DB への書き込みに失敗すると、コンシューマーは存在しない注文を処理する可能性があります。

この問題には**トランザクショナルアウトボックス**を使えます。注文の行と発行するイベントの行を同じ DB トランザクションで保存します。独立した中継処理がコミット済みのイベントを読み、ブローカーに送ります。注文のコミット後に中継処理が止まっても、再起動時には発行すべきレコードが DB に残っています。[AWS のトランザクショナルアウトボックスパターン](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![注文の行とアウトボックスの行を一緒にコミットし、受付応答とブローカーへの発行が独立して進みます。購読側は発行されたイベントを受け、通知、集計、運用画面の更新を個別に行います。](/assets/diagrams/technical/ja-2026-11-29-event-driven-architecture.svg)

コミット後、受付結果の応答と中継処理による発行は独立して進められます。通知、集計、運用画面の更新は、それぞれの購読側が処理した結果です。図は成功時の流れを示しています。

次の注文一件の例を Python 3 で実行します。リストでブローカーを代用し、各購読側の処理結果を出力行で表します。読みやすさのため、例では各処理を決まった順序で呼び出します。実際の構成では、中継処理は応答と独立してコミット済みの行を扱えます。この例は成功時だけを扱い、再試行と重複処理は省いています。

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL);
    CREATE TABLE outbox (order_id TEXT NOT NULL, event_type TEXT NOT NULL);
""")
broker = []

def place_order(order_id):
    with db:
        db.execute("INSERT INTO orders VALUES (?, ?)", (order_id, "received"))
        db.execute("INSERT INTO outbox VALUES (?, ?)", (order_id, "OrderPlaced"))
    return f"Order received: {order_id}"

def relay():
    for event in db.execute("SELECT order_id, event_type FROM outbox"):
        broker.append(event)

def subscribers(event):
    order_id, event_type = event
    if event_type == "OrderPlaced":
        return [f"Notification: {order_id}", "Order count: +1", f"Dashboard: {order_id}"]

print(place_order("order-1"))
relay()
print(*subscribers(broker[0]), sep="\n")
```

この実行例の想定出力は次のとおりです。

```text
Order received: order-1
Notification: order-1
Order count: +1
Dashboard: order-1
```

## 同じイベントが再び届いても業務への反映は一度にする

ブローカーがイベントを受け取ったあと、中継処理がアウトボックスに完了を記録する前に停止することがあります。再起動すると、同じ `eventId` を再発行する可能性があります。統計コンシューマーが受信するたびに件数を一つ増やすと、一件の注文が二重に集計されます。

統計コンシューマーは `eventId` に一意制約を設け、**処理記録の保存と件数の更新を同じ DB トランザクション**にまとめられます。処理済みの ID なら集計をスキップします。外部サービスによるメール送信のように同じトランザクションに入れられない処理には、送信サービスが対応する冪等性キーなど、別の仕組みが必要です。[AWS の重複メッセージに関する考慮事項](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues)

順序が重要な処理もあります。運用画面が同じ注文の `OrderCancelled` を先に受け取り、遅れて `OrderPlaced` を受け取った場合、受付イベントだけに従うとキャンセル済みの注文が復活するおそれがあります。この現在状態の投影では、イベントに注文ごとのバージョンを含めます。投影に注文がまだなくても、キャンセル状態とそのバージョンを保存します。遅れて届いた受付イベントのバージョンが古ければ、その状態を上書きできません。変更を積み上げるコンシューマーでは、それ以前のイベントも必要になる場合があります。

## 応答前に終えるべき処理を先に決める

イベントを導入するなら、注文 API が成功を返す時点で**必ず成り立っていなければならないこと**を先に書き出します。この例では、注文受付とアウトボックスのレコードが保存済みであることです。通知や集計が遅れても受付の意味は変わらないため、イベントに切り出しやすい処理です。

最初は通知だけを切り離すので十分です。注文を受け付けた直後に中継処理を止め、再起動してイベントが届くか確かめます。同じイベントを二度送っても業務結果が重複しないか、注文 ID で発行の記録と消費側の失敗を探せるかも確認します。この三点を確認できたら、同じ基準で他の後続処理も切り離せます。

Kafka で複数のコンシューマーが同じレコードを読み、再処理する方法は既存の実習記事で紹介しています。[Kafka イベントストリーミング：パーティション、コンシューマーグループ、オフセットと再処理](../2026-10-31-kafka-event-streaming/)
