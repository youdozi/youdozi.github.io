---
{
  "title": "自社ECのアーキテクチャ 第3回：ボトルネックを測り、負荷に応じて拡張する",
  "description": "カタログのカーソル検索から、書き込み主体を一つに保った段階的な読み取り移行まで扱います。",
  "language": "ja",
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
  "reviewScope": "PostgreSQLの順序付きインデックス、EXPLAIN、レプリケーションの文書を参照し、カタログ照会をローカルで実行しました。"
}
---

トラフィックが増えたら、**遅い業務処理と待たされているリソース**を対応づけます。カタログや注文照会に待ちが出たら読み取り負荷から下げます。最後の `TOTE-NVY` の競合は引き続き正本のPostgreSQLで処理します。注文9001はSKU 101が1点、18,000 KRWです。

## ボトルネックから変更箇所を選ぶ

同じ計測区間内で業務ごとのサンプル数、利用者に見えるエラー率、成功リクエストのp95遅延を確認します。DBロック待ち、接続プールの待ちと飽和度、キューで最も古いジョブの滞留時間と突き合わせます。表は診断例です。

| 業務と兆候 | 対応策 | 残る制約 |
|---|---|---|
| カタログのp95と読み取りI/Oが増加 | 取得列、インデックス、カーソルを見直し、画像と公開レスポンスにCDNとキャッシュを使います。 | 価格や在庫表示は遅れる場合があり、注文時に正本で再確認します。 |
| 注文エラーとSKUロック・接続待ちが増加 | トランザクションを短くし、プール予算と同時受付数を見直します。 | 同じSKUの残り1点は、単一の書き込み主体が直列に処理します。 |
| 照合と通知のキュー滞留が増加 | アウトボックスのワーカーを分け、同時実行数とリトライ上限を調整します。 | 決済事業者の上限と重複対策は残ります。キューを広げても待ちが増えることがあります。 |

## カタログ問い合わせを先に改善する

![カタログの初回リクエスト → 公開SKUを日時とIDの降順に → 末尾行の日時とIDを保存 → カーソルより小さい行](/assets/img/architecture/2026-11-30-own-store-architecture-part-3-ja.svg)

PostgreSQL 17で第1回の2つのSKUを使います。公開一覧は `listed` の行を `published_at DESC, id DESC` で読みます。初回はカーソルなしで、次回は直前ページの末尾行にある2値を指定します。例のページサイズは1です。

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

初回はSKU 102 `TOTE-NAT`、次は同時刻のSKU 101 `TOTE-NVY` です。最後のカーソルの先は空になります。同時刻をIDで整列し、ページ境界で行を飛ばさないようにします。カーソルは同じ並び順と条件で使用します。公開日時や一覧の変更をまたいでも一貫した表示が必要なら、別途スナップショットの契約を設けます。

ローカル17.12でインデックスDDL、初回・次・空のページ、`EXPLAIN` を確認しました。2行だけで性能は判断できません。まず推定計画を読み、実際に実行する `EXPLAIN (ANALYZE, BUFFERS)` は代表データを置いた隔離環境で、読み取り専用のクエリにタイムアウトを設けて比較します。インデックス作成と書き込みへの影響も確認します。

## 読み取り経路から切り替える

画像と公開一覧はCDNで配信し、注文時の価格・在庫は正本で確認します。最適化後も負荷が残れば、許容できる遅延を決めた照会からレプリカに振り分けます。注文直後は正本を読み、複製遅延で注文が見えなくなるのを防ぎます。検索要件や読み取り負荷に根拠があれば検索や読み取りモデルを追加します。独立デプロイやリソース分離が必要なら、読み取りモジュールから切り出せます。

| 移行段階 | 完了条件 |
|---|---|
| 拡張 → バックフィル | 既存経路を保ったまま新しい読み取り構造と変更捕捉を追加します。主キー順のバッチで進捗を記録し、バージョン条件付きupsertで再実行します。古い走査で新しい変更や削除を上書きしないようにバージョンと削除マーカーを残します。バッチ反映後にチェックポイントを更新します。その間に障害を起こし、同じバッチの再実行結果が一致することを確認します。 |
| 照合 → 小規模切り替え | 同じ変更地点まで追いついてから、キー、金額、数量、削除を突き合わせます。少量のトラフィックで始め、業務ごとの基準値とエラー率、p95、ロック・プール待ち、キュー滞留、複製遅延を比較します。 |
| 停止または拡大 → 縮小 | 不一致、重複、過剰販売が起きたら直ちに停止します。遅延やエラーが合意済みの予算を超えたら読み取りを正本に戻して容量を確認します。基準を維持して復旧をリハーサルしてから拡大し、呼び出し元と依存関係が消えてから古い項目と経路を廃止します。 |

読み取り切り替え中も注文と在庫の書き込み主体は一つです。書き込みを移す場合、注文の再試行、Webhook、ワーカーを現在の主体へ送り、旧経路の書き込みを遮断して進行中の処理を終わらせます。新しい主体がコミットまたは外部処理を開始した後は、経路だけを戻すと処理が失われたり重複したりします。受付を制限して新しいコミットと外部処理を照合し、逆移行と互換性が検証できた場合に限り書き込み権限を戻します。それ以外は新しい正本で復旧します。

## 関連記事

- [レガシー刷新における書き込み権限の移行](../2026-11-30-legacy-order-modernization-part-5/)

## 公式ドキュメント

- [Indexes Ordering](https://www.postgresql.org/docs/17/indexes-ordering.html)
- [Sql Explain](https://www.postgresql.org/docs/17/sql-explain.html)
- [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html)

前の記事 — [自社ECのアーキテクチャ 第2回：初回本番の在庫引き当てと決済](../2026-11-30-own-store-architecture-part-2/)
