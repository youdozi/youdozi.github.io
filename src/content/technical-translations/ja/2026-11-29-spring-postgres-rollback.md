---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "PostgreSQL のスキーマ変更後に Spring Boot アプリをロールバックできるか？",
  "description": "移行済みの PostgreSQL で Spring Boot のロールバックを試し、新版アプリが書き込んだ行を旧版が読み取って更新できるか確認します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "07bbab3de5c44fd2f2c9f7d5b2fb37fd1f83b154306e2ebb1e465561721d93ea",
  "draftSha256": "bb7f65f205337caa612416bc45f2333384ade65e4cf72fc875cefce97521fe70",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "bd71f12d582f16b42590b0bdf8f11481a79d3f1edb4d4d28ae2ede42426f8c81",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-11-29T13:12:20.818Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic."
  }
}
---

PostgreSQL でスキーマ変更をコミットすると、Spring Boot アプリを旧版に戻しても、移行後のスキーマはそのまま残ります。リリース前に、実際にロールバックで使うビルド成果物を使い、移行済みのデータベースで読み書きを試してください。新版アプリで一行書き込み、旧版でその行を読み取って更新できることを確認します。 [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## 二つのマイグレーションとその結果

macOS arm64 上で Java 21、Docker、Spring Boot 3.5.16、PostgreSQL 17.12 を使い、合成データを用いたローカル実験を行いました。HTTP 統合テストは二件とも成功しました。どちらのケースも `name` 列を持つ `items` テーブルから始め、初期スキーマを個別に用意して、以下のマイグレーションのいずれかを適用してコミットしました。

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

列名を変更しても、保存済みの値は変わりませんでした。旧版アプリの SQL は引き続き `name` を参照していたため、GET と PUT はどちらも HTTP 500 を返しました。 [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

生成列を追加した場合、旧版アプリの読み取りと書き込みは HTTP 200 を返しました。どちらの版も `name` に書き込み、PostgreSQL が `display_name` を計算して保存しました。新版アプリで行を書き込んだ後、旧版アプリを再起動すると、その行を読み取って更新できました。 [PostgreSQL 17 の生成列](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![列名を直接変更すると旧版の GET と PUT は HTTP 500 を返します。name を残して生成列を追加すると、旧版アプリは新版が書き込んだ行を読み取って更新できます。](/assets/diagrams/technical/ja-2026-11-29-spring-postgres-rollback.svg)

どちらの分岐も元のスキーマから始まります。生成列を追加する分岐では、新版アプリが行を書き込み、再起動した旧版アプリが同じ行を読み取って更新するまでを追います。

## リリース前に確認すること

1. テスト用データベースに予定のマイグレーションを適用し、コミットします。ロールバック用のビルド成果物を起動したときに、どのスキーマ初期化設定が適用され、どのマイグレーションツールが実行されるかを確認します。 [Spring Boot 3.5 のデータベース初期化](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. 新版アプリで行を書き込みます。移行済みの同じデータベースにつなぎ、実際にロールバックで使うビルド成果物を起動します。
3. 旧版の API でその行を読み取って更新します。HTTP レスポンスが想定どおりかを確認し、値を再取得して更新が保存されたことを確かめます。

この実験で確認したのは、これらの操作がローカル環境で互換性を保つことです。本番環境でのロックやテーブル書き換えの影響、大規模テーブル、バックアップからの復元、無停止はテスト対象外でした。
