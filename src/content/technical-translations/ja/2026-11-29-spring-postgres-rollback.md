---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ja",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "PostgreSQL のスキーマ変更後に Spring Boot のロールバックを検証する方法",
  "description": "移行済みの PostgreSQL に実際のロールバック用ビルドをつなぎ、新版が書いた行を旧版で読み取って更新し、派生値も確認します。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "5e16592d3c6056486db8a4d9e5ff551d8c42926db1f5371bd2653de10f085801",
  "draftSha256": "562aa963478f80a21f1baa9d1c6150999cf9d84f853afb8e77a600b550a3c418",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "2cf1ff1827caecf1db111635b7a9571743442fd6b86c437f096d11bcc2e625a3",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-12-01T01:10:36.493Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic. The original publication approval remains on record. The owner-requested editorial revision and its revised hashes are subject to a separate PR review."
  }
}
---

移行済みのデータベースに旧版アプリをつなぎ、ロールバック時の互換性を確認します。Spring Boot アプリを旧ビルドに戻しても、PostgreSQL にはコミット済みのスキーマが残ります。リリース前に新版で行を書き込み、実際にロールバックで使うビルドで同じ行を読み取って更新します。更新後は保存値と派生値を確認します。 [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

生成列を追加した場合、旧版アプリの読み取りと書き込みは HTTP 200 を返しました。どちらの版も `name` に書き込み、PostgreSQL が `display_name` を計算して保存しました。新版アプリで行を書き込んだ後、旧版アプリを再起動すると、その行を読み取って更新できました。 生成列を使う例では、ロールバック可能な期間中、両方のアプリが `name` に書き込む必要があります。PostgreSQL は `display_name` を計算し、この列に直接指定した値を拒否します。新版が `display_name` に直接書き込む必要がある場合、このマイグレーションでは対応できません。 [PostgreSQL 17 の生成列](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![列名を直接変更すると旧版の GET と PUT は HTTP 500 を返します。name を残して生成列を追加すると、旧版アプリは新版が書き込んだ行を読み取って更新できます。](/assets/diagrams/technical/ja-2026-11-29-spring-postgres-rollback.svg)

どちらの分岐も元のスキーマから始まります。生成列を追加する分岐では、新版アプリが行を書き込み、再起動した旧版アプリが同じ行を読み取って更新するまでを追います。

## リリース前に確認すること

1. テスト用データベースに予定のマイグレーションを適用し、コミットします。ロールバック用のビルド成果物を起動したときに、どのスキーマ初期化設定が適用され、どのマイグレーションツールが実行されるかを確認します。 [Spring Boot 3.5 のデータベース初期化](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. 新版アプリで行を書き込みます。移行済みの同じデータベースにつなぎ、実際にロールバックで使うビルド成果物を起動します。
3. 旧版の API でその行を読み取って更新します。想定した HTTP レスポンスを確認したら、行を再取得して保存値と派生値を検証します。

生成列を使う場合の動作は、空のテスト用データベースで以下の SQL を実行して確認できます。更新後に期待する行は `42 | after | after` です。この SQL は PostgreSQL の動作を単独で確認します。前述の HTTP の結果は Spring Boot の実験で得たものです。PGlite 上の PostgreSQL 17.5 で SQL を実行し、この行が返ることを確認しました。

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
INSERT INTO items (id, name) VALUES (42, 'before');
UPDATE items SET name = 'after' WHERE id = 42;
SELECT id, name, display_name FROM items WHERE id = 42;
ROLLBACK;
```

この実験で確認したのは、これらの操作がローカル環境で互換性を保つことです。本番環境でのロックやテーブル書き換えの影響、大規模テーブル、バックアップからの復元、無停止はテスト対象外でした。
