---
{
  "language": "ja",
  "translationKey": "2026-12-20-python-cache-ttl-tests",
  "routeSlug": "2026-12-20-python-cache-ttl-tests",
  "title": "キャッシュをリファクタリングしたらテストが壊れた。Python で本当の期限切れバグを見つける",
  "description": "Python の標準ライブラリだけで時計を注入し、TTL の満了直前・ちょうど・直後を再現します。内部の保存形式に依存するテストと、期限切れのバグを検出するテストを比べます。",
  "categories": [
    "architecture"
  ],
  "tags": [
    "python",
    "testing",
    "tdd",
    "cache",
    "refactoring"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T13:14:03+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "コミットを固定した指針と Python の文書を確認し、Python 3.13.0 でリファクタリングと期限切れの境界を検証しました。",
  "reviewSources": [
    "https://docs.python.org/3.13/library/time.html#time.monotonic_ns",
    "https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md",
    "https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888"
  ]
}
---

キャッシュの保存形式をタプルからデータクラスのレコードに変えると、内部の保存形式を確認するテストが失敗しました。同じ `put()` と `get()` を使う TTL のテストは 3 件とも通りました。その後、期限切れの条件を `>=` から `>` に変えると、期限ちょうどで古い値が返り、その時点を調べる公開動作のテストが失敗しました。

前の記事では Java と JUnit で Red → Green → Refactor を紹介しました。今回は Python のキャッシュを使い、保存形式が変わった場合と戻り値を誤った場合とで、テスト結果がどう変わるかを比べます。[AI 支援 TDD](/ja/posts/2026-11-02-ai-assisted-tdd/)

## `put()` と `get()` の有効期限の仕様

`put(key, value, ttl_ns)` は文字列を保存し、現在の時計の値に TTL（有効期間）を加えて期限を決めます。`get(key)` は期限より前なら値を返します。キーが存在しないか、時計が期限に達していれば `None` を返します。読み取り時に期限切れと分かった項目は、その場で削除します。

既定の時計である `time.monotonic_ns()` は、逆行しない単調時計の値を整数のナノ秒で返します。この例では同じ時計の値同士を比較します。テストでは `clock` に関数を渡し、書き込み時の値を `100 ns`、読み取り時の値を `109`、`110`、`111 ns` のいずれかに設定します。TTL は `10 ns`、期限は `110 ns` です。時計の値をテストから指定するので、`sleep()` なしで再現できます。 [Python の `time.monotonic_ns()` のドキュメント](https://docs.python.org/3.13/library/time.html#time.monotonic_ns)

![put は値と、時計の値に TTL を足した期限を保存する。get はキーがなければ None を返す。キーがあり、時計の値が期限以上なら項目を削除して None を返す。期限前なら値を返す。](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-ja.svg)

`put()` は期限を記録します。`get()` はキーがある場合にだけ時計を読み、期限切れなら項目を削除してから `None` を返します。

## 同じテストを二つの実装で実行する

Python 3.7 以降が使える環境で、空のディレクトリに次のコードを `cache_ttl.py` として保存します。標準ライブラリだけで実行できます。`PrivateLayout` は `_entries` に所定のタプルがあるかを調べます。`PublicBehavior` は時計を注入し、`put()` と `get()` だけを呼びます。境界ごとに新しいキャッシュを用意するので、`110 ns` の読み取りでその項目が削除されても、`111 ns` のテストは独立して期限切れの条件を確認できます。

```python
import sys
import unittest
from dataclasses import dataclass
from time import monotonic_ns


class TupleCache:
    def __init__(self, clock=monotonic_ns):
        self._clock = clock
        self._entries = {}

    def put(self, key, value, ttl_ns):
        self._entries[key] = (value, self._clock() + ttl_ns)

    def get(self, key):
        entry = self._entries.get(key)
        if entry is None:
            return None
        value, deadline = entry
        if deadline <= self._clock():
            del self._entries[key]
            return None
        return value


@dataclass(frozen=True)
class Entry:
    value: str
    deadline: int


class RecordCache:
    def __init__(self, clock=monotonic_ns):
        self._clock = clock
        self._records = {}

    def put(self, key, value, ttl_ns):
        self._records[key] = Entry(value, self._clock() + ttl_ns)

    def get(self, key):
        entry = self._records.get(key)
        if entry is None:
            return None
        if self._clock() >= entry.deadline:
            del self._records[key]
            return None
        return entry.value


class PrivateLayout(unittest.TestCase):
    def test_stores_tuple(self):
        cache = self.cache_type(clock=lambda: 100)
        cache.put("sku", "tea", ttl_ns=10)
        entries = getattr(cache, "_entries", {})
        self.assertEqual(entries.get("sku"), ("tea", 110))


class PublicBehavior(unittest.TestCase):
    def check_at(self, read_at, expected):
        now = 100
        cache = self.cache_type(clock=lambda: now)
        cache.put("sku", "tea", ttl_ns=10)
        now = read_at
        self.assertEqual(cache.get("sku"), expected)

    def test_just_before_deadline(self):
        self.check_at(109, "tea")

    def test_at_deadline(self):
        self.check_at(110, None)

    def test_just_after_deadline(self):
        self.check_at(111, None)


if __name__ == "__main__":
    variant, suite = sys.argv[1:]
    case = {"private": PrivateLayout, "public": PublicBehavior}[suite]
    case.cache_type = {"tuple": TupleCache, "record": RecordCache}[variant]
    tests = unittest.defaultTestLoader.loadTestsFromTestCase(case)
    result = unittest.TextTestRunner(verbosity=2).run(tests)
    sys.exit(0 if result.wasSuccessful() else 1)
```

まず、二つのテスト群をそれぞれの実装で実行します。この比較では `record private` が終了コード `1` を返すのが想定どおりです。コマンドは一行ずつ実行してください。

```bash
python3 -B cache_ttl.py tuple private
python3 -B cache_ttl.py tuple public
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

`RecordCache.get()` の次の行を変更します。等号を外すと、`110 ns` の項目を有効と誤って判断します。

```diff
-        if self._clock() >= entry.deadline:
+        if self._clock() > entry.deadline:
```

次の二つのコマンドを実行します。その後、比較演算子を `>=` に戻し、同じ二つのコマンドをもう一度実行します。

```bash
python3 -B cache_ttl.py record private
python3 -B cache_ttl.py record public
```

## 実行で確認した結果

macOS 27.2.1（arm64）で Python 3.13.0 を使って実行しました。三つの時刻の列は、公開動作のテストで実際に得た `get("sku")` の戻り値です。テストの通過数の分母は、各テスト群で実行した件数です。

| 実装と状態 | 内部構造のテスト | 公開動作のテスト | 109 ns | 110 ns | 111 ns |
| --- | ---: | ---: | --- | --- | --- |
| タプル版の基準実装 | 1/1 | 3/3 | `'tea'` | `None` | `None` |
| レコード版へのリファクタリング | 0/1 | 3/3 | `'tea'` | `None` | `None` |
| レコード版の `>` のバグ | 0/1 | 2/3 | `'tea'` | `'tea'` | `None` |
| レコード版を `>=` に復旧 | 0/1 | 3/3 | `'tea'` | `None` | `None` |

![実行出力の抜粋。レコード版の内部構造テストは None とタプルが一致せず失敗した。等号を外すと、公開動作のテストは期限ちょうどに tea を受け取って失敗した。等号を戻すと、公開動作のテストは 3 件とも通った。](/assets/img/architecture/2026-12-20-python-cache-ttl-tests-terminal.png)

レコード版を対象に実行したテストの出力の一部です。

リファクタリング後の内部構造テストは `_entries` を見つけられず、レコード版では毎回失敗しました。この失敗から、正常なリファクタリングと期限切れのバグを区別することはできません。公開動作の `test_at_deadline` は、バグを入れたときだけ失敗しました。`>` に変えても `109 ns` と `111 ns` の結果は同じで、`110 ns` ちょうどで `None` の代わりに `'tea'` が返ります。

この例で確認したのは、単一プロセスで一つの文字列キーを読み取るときの期限切れの動作です。TTL の入力検証、バックグラウンドでの削除、並行アクセス、分散キャッシュ、本番環境の時計の実際の分解能は検証の対象外です。

## 実験で参考にした TDD の指針

2026-12-20 KST の GitHub Trending の日次一覧で見つけた `mattpocock/skills` の `tdd` は、公開インターフェースを通じて動作を確かめ、期待値は仕様など実装から独立した根拠で決めるように説明しています。前の記事は Red → Green → Refactor を紹介していますが、この版の指針ではリファクタリングを別のレビュー工程に置いています。ファイルにバージョン番号がないため、2026-12-11 21:10:06 KST にこのファイルを変更したコミット `5bcbabacf49c8158152a05ce361e0b5b846dd888` を参照しました。上の表はこの記事の Python コードを実行した結果です。 [コミットを固定した `SKILL.md`](https://github.com/mattpocock/skills/blob/5bcbabacf49c8158152a05ce361e0b5b846dd888/skills/engineering/tdd/SKILL.md) · [GitHub のコミット履歴](https://github.com/mattpocock/skills/commit/5bcbabacf49c8158152a05ce361e0b5b846dd888)
