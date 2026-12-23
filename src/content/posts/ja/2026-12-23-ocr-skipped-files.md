---
{
  "language": "ja",
  "translationKey": "2026-12-23-ocr-skipped-files",
  "routeSlug": "2026-12-23-ocr-skipped-files",
  "title": "AI コードレビューが飛ばしたファイルを見つける：ocr delegate preview で Spring PR を点検",
  "description": "Open Code Review 1.15.0 が Spring PR の変更 12 ファイルから何を除外するかを Git の一覧と照合し、漏れを見つけるスクリプトと rule.json の設定を実測します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "code-review",
    "ai-agent",
    "spring-boot",
    "git"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T11:48:42+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）、Git 2.42.0、Node.js 22.17.0、Python 3.13.0 で Open Code Review 1.15.0 を実行し、ファイルの選択、include と exclude、ネットワークの使用、1.14.5・1.14.6 との違いを確認しました。レビューの品質は検証していません。",
  "reviewSources": [
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/cmd/opencodereview/delegate_cmd.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/diff/git.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/en/review-rules.md",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/scripts/update.js",
    "https://github.com/alibaba/open-code-review/issues/1804",
    "https://github.com/alibaba/open-code-review/pull/1805"
  ]
}
---

AI コードレビューが「完了」と表示しても、どのファイルを読まなかったのかは別に確認する必要があります。Alibaba のオープンソースレビューツール Open Code Review（以下 OCR）v1.15.0 に、12 ファイルを変更した Spring 風の PR を渡したところ、**レビュー対象は 4 ファイルで、`vendor` という名前のパッケージにある本番コードも除外されました。** 除外された 8 ファイルにはすべて理由が付いていました。一方、`target/` にある未コミットの新規ファイルは、一覧にも集計にも現れませんでした。

`ocr delegate preview` は、この選択結果を LLM なしで表示します。この記事では Git の変更一覧と突き合わせるスクリプトを加え、理由のある除外と、完全に消えたファイルを区別します。検証するのは**ファイルの選択だけ**で、レビューの品質は扱いません。

以下は、2026 年 12 月 23 日に macOS 27.2.1（Apple M2）、Git 2.42.0、Node.js 22.17.0、Python 3.13.0 で実際に実行した結果です。ドキュメントやソースだけで確認した内容は、その旨を記しています。[README](https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md) によると、OCR には Git 2.41 以上が必要です。

## バージョンを固定してローカルにインストールする

コマンドは macOS または Linux の bash・zsh を前提としています。グローバルには入れず、実習用ディレクトリの中だけにインストールします。

```sh
mkdir ocr-skip-lab && cd ocr-skip-lab
npm init -y
npm install --ignore-scripts @alibaba-group/open-code-review@1.15.0
export OCR_NO_UPDATE=1
export PATH="$PWD/node_modules/.bin:$PATH"
ocr version
```

`OCR_NO_UPDATE=1` は、ランチャーがバックグラウンドでグローバルのアップグレードを試みるのを防ぎます。詳しくは[後半の実測](#network)で説明します。macOS arm64 では、`--ignore-scripts` を付けても、プラットフォーム別パッケージに含まれる実行ファイルで動作しました。

## 12 ファイルを変更したリポジトリを作る

次の内容を `make-repo.sh` として保存します。本番コード、テスト、設定、ドキュメント、ダミーの `.env` を変更し、名前の変更と削除も 1 件ずつ含めます。`config/local/pricing.yml` は `.gitignore` に一致しますが、`git add -f` で追加済みの追跡対象ファイルです。

```bash
set -eu
mkdir repo && cd repo
git init -q -b main
git config user.name lab
git config user.email lab@example.invalid
git config commit.gpgsign false

main=src/main/java/com/example
test=src/test/java/com/example
mkdir -p "$main/order" "$main/vendor" "$test/order" src/main/resources scripts docs config/local

printf 'config/local/\n' > .gitignore
printf 'class OrderService { int total(int n) { return n; } }\n' > "$main/order/OrderService.java"
printf 'class OrderMapper {\n  String id;\n  String name;\n  int price;\n  int count;\n}\n' > "$main/order/OrderMapper.java"
printf 'class LegacyClient {}\n' > "$main/order/LegacyClient.java"
printf 'class VendorClient { int retry = 1; }\n' > "$main/vendor/VendorClient.java"
printf 'class OrderServiceTest {}\n' > "$test/order/OrderServiceTest.java"
printf 'limit: 10\n' > src/main/resources/application-prod.yml
printf 'RETRY = 1\n' > scripts/sync_orders.py
printf 'def test_retry(): pass\n' > scripts/test_sync_orders.py
printf '# Runbook\n' > docs/runbook.md
printf 'requests==2.32.0\n' > requirements.txt
printf 'rate: 1\n' > config/local/pricing.yml
git add .
git add -f config/local/pricing.yml
git commit -qm "base"

git switch -qc feature
printf 'class OrderService { int total(int n) { return n * 2; } }\n' > "$main/order/OrderService.java"
git mv "$main/order/OrderMapper.java" "$main/order/OrderConverter.java"
printf 'class OrderConverter {\n  String id;\n  String name;\n  int price;\n  int count;\n}\n' > "$main/order/OrderConverter.java"
git rm -q "$main/order/LegacyClient.java"
printf 'class VendorClient { int retry = 5; }\n' > "$main/vendor/VendorClient.java"
printf 'class OrderServiceTest { void total() {} }\n' > "$test/order/OrderServiceTest.java"
printf 'limit: 500\n' > src/main/resources/application-prod.yml
printf 'RETRY = 5\n' > scripts/sync_orders.py
printf 'def test_retry(): assert True\n' > scripts/test_sync_orders.py
printf '# Runbook v2\n' > docs/runbook.md
printf 'requests==2.32.3\n' > requirements.txt
printf 'rate: 9\n' > config/local/pricing.yml
printf 'TOKEN=dummy\n' > .env
git add -A
git add -f .env
git commit -qm "change"
```

リポジトリを作り、プレビューを実行します。

```sh
bash make-repo.sh
cd repo
git diff --name-status main...feature
ocr delegate preview --from main --to feature
```

`git diff` には 12 ファイルが表示されました。次は `ocr` の出力からモードとコミットの情報を省いたものです。`~~` で囲まれた行が除外されたファイルです。

```text
# Files (4 reviewable / 12 total)

~~- `.env` [added] +1/-0 (excluded: secret_exclude)~~
~~- `config/local/pricing.yml` [modified] +1/-1 (excluded: gitignore)~~
~~- `docs/runbook.md` [modified] +1/-1 (excluded: unsupported_ext)~~
~~- `requirements.txt` [modified] +1/-1 (excluded: unsupported_ext)~~
  - `scripts/sync_orders.py` [modified] +1/-1
~~- `scripts/test_sync_orders.py` [modified] +1/-1 (excluded: default_path)~~
~~- `src/main/java/com/example/order/LegacyClient.java` [deleted] +0/-1 (excluded: deleted)~~
  - `src/main/java/com/example/order/OrderConverter.java` [renamed] +1/-1
  - `src/main/java/com/example/order/OrderService.java` [modified] +1/-1
~~- `src/main/java/com/example/vendor/VendorClient.java` [modified] +1/-1 (excluded: default_path)~~
  - `src/main/resources/application-prod.yml` [modified] +1/-1
~~- `src/test/java/com/example/order/OrderServiceTest.java` [modified] +1/-1 (excluded: default_path)~~
```

ドキュメントによると、[委任モード](https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/ja/integrations/delegate.md)では OCR がファイルとルールを選び、Claude Code などのホストエージェントが実際のレビューを行います。このリポジトリでは、OCR 自身がレビューする `ocr review` の `--preview` でも同じ 4 ファイルが選ばれました。

ただし、2 つのコマンドの結果が常に一致するとは限りません。6 万行の新しい Python ファイルは、`delegate preview` では対象でしたが、`ocr review --preview` では `too_large` として除外されました。実際に使うコマンドのプレビューを確認してください。

## 除外理由を読む

テストやビルド成果物を既定で外せば、レビューのコストとノイズを減らせます。そのため、既定の除外自体が間違いというわけではありません。問題になるのは、リポジトリの慣習と食い違うときです。`**/vendor/**` は外部の依存関係を除くためのパターンですが、取引先との連携コードを `com.example.vendor` に置くチームでは、本番コードが外れてしまいます。[既定の除外リスト](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json)には `**/target/**` と `**/dist/**` もあります。

次の図は、コミット範囲を比較する場合の[選択処理のソース](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go)の判定順をまとめたものです。`ocr review` のサイズ制限は省いています。

![変更ファイルは、リポジトリ直下の vendor などの固定ディレクトリにあるか .gitignore に一致すると、最初に除外される。続いてバイナリ、機密ファイル、チームの exclude に一致するファイルが順に除外される。チームの include に一致すると、拡張子と既定パスの検査を飛ばす。最後に削除済みファイルを除き、残ったファイルがレビュー対象になる。](/assets/img/architecture/2026-12-23-ocr-skipped-files-ja.svg)

順番が重要なのは、`include` で戻せる除外理由が限られているためです。すべてのファイルに一致する `"include": ["**/*"]` で確認しました。

| 理由 | 実習で該当したファイル | `include` で戻せるか |
| --- | --- | --- |
| `default_path` | テスト、`com/example/vendor/` | 戻せる |
| `unsupported_ext` | `.md`、`.txt` | 戻せる |
| `gitignore` | 追跡中の `config/local/pricing.yml` | 戻せない |
| `provider_directory` | リポジトリ直下の `vendor/` | 戻せない |
| `secret_exclude` | `.env` | 戻せない |
| `binary`、`deleted` | バイナリ、削除済みファイル | 戻せない |

`provider_directory` と `binary` は別のリポジトリで確認しました。削除済みファイルは `deleted` として外れるため、削除してよいかどうかは、人が呼び出し元を見て判断する必要があります。

## 消えたファイルを見つける照合スクリプト

出力に理由があれば、読んで判断できます。より危険なのは、出力に現れないファイルです。次の内容を `ocr-skip-lab/check_skipped.py` として保存します。引数が 2 つならコミット範囲を、引数がなければ未コミットの作業ツリーを照合します。

```python
import json
import subprocess
import sys


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def parse_name_status(raw):
    fields = iter(raw.split("\0")[:-1])
    changes = {}
    for status in fields:
        old = next(fields)
        new = next(fields) if status[0] in "RC" else old
        changes[new] = (status[0], old)
    return changes


refs = sys.argv[1:]
if len(refs) not in (0, 2):
    sys.exit("usage: check_skipped.py [<from> <to>]")

diff = ["git", "diff", "--name-status", "-z", "--find-renames"]
if refs:
    changes = parse_name_status(run(*diff, f"{refs[0]}...{refs[1]}", "--"))
    scope = ["--from", refs[0], "--to", refs[1]]
else:
    changes = parse_name_status(run(*diff, "HEAD", "--"))
    untracked = run("git", "ls-files", "-z", "--others", "--exclude-standard")
    changes.update({path: ("?", path) for path in untracked.split("\0")[:-1]})
    scope = []

preview = json.loads(run("ocr", "delegate", "preview", *scope, "--format", "json"))
listed = {f["path"]: "REVIEW" for f in preview["reviewable_files"]}
listed.update({f["path"]: f["exclude_reason"] for f in preview["excluded_files"]})

for path, (status, old) in sorted(changes.items()):
    name = f"{old} -> {path}" if status in "RC" else path
    print(f"{listed.get(path, 'MISSING'):18} {status} {name}")

missing = changes.keys() - listed.keys()
extra = listed.keys() - changes.keys()
review = sum(result == "REVIEW" for result in listed.values())
print(f"git={len(changes)} review={review} excluded={len(listed) - review} "
      f"missing={len(missing)} extra={len(extra)}")
sys.exit(1 if missing or extra else 0)
```

名前を変更したファイルは新しいパスで照合し、古いパスも一緒に表示します。出力にないファイルは `MISSING` と表示し、終了コード 1 を返します。

```sh
python3 ../check_skipped.py main feature
```

次は最後の 2 行です。v1.15.0 のコミット範囲の比較では消えたファイルはなく、終了コードは 0 でした。

```text
default_path       M src/test/java/com/example/order/OrderServiceTest.java
git=12 review=4 excluded=8 missing=0 extra=0
```

### 1.14.5 では追跡中のファイルが消えていた

同じリポジトリを npm の以前のバージョンで調べると、結果が変わります。

| バージョン | `config/local/pricing.yml` | 集計 |
| --- | --- | --- |
| 1.14.5 | `MISSING` | `excluded=7 missing=1` |
| 1.14.6、1.15.0 | `gitignore` | `excluded=8 missing=0` |

1.14.5 は全体を 11 ファイルと表示するだけで、抜けたファイルがあることを示す手がかりはありませんでした。これは [issue #1804](https://github.com/alibaba/open-code-review/issues/1804) で報告された問題で、12 月 1 日に [PR #1805](https://github.com/alibaba/open-code-review/pull/1805) がマージされた後は、理由付きで表示されます。ただし表示されるだけで、1.15.0 でもレビュー対象にはなりません。

### 作業ツリーでは今も消えることがある

今度は未コミットの変更を 3 つ作り、引数なしで実行します。

```sh
mkdir target
printf 'class Report {}\n' > target/Report.java
printf 'class OrderFilter {}\n' > src/main/java/com/example/order/OrderFilter.java
printf 'rate: 12\n' > config/local/pricing.yml
python3 ../check_skipped.py; echo "exit=$?"
```

```text
REVIEW             M config/local/pricing.yml
REVIEW             ? src/main/java/com/example/order/OrderFilter.java
MISSING            ? target/Report.java
git=3 review=2 excluded=0 missing=1 extra=0
exit=1
```

`ocr` 自体の表示は `2 reviewable / 2 total` でした。[ソースのコメント](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go)によると、`target/`、`vendor/`、`node_modules/` などにある未追跡ファイルは、diff を作る前に捨てられるため、集計にも入りません。巨大な依存関係のディレクトリを毎回読まないための、意図された動作です。

`pricing.yml` の結果が逆になっている点にも注目してください。同じファイルが、コミット範囲では `gitignore` として除外され、作業ツリーではレビュー対象になります。つまり、コミット前にレビューされたファイルが、PR のレビューでは外れることがあります。

## テストと vendor パッケージを対象に戻す

作業ツリーの変更を元に戻し、リポジトリに `.opencodereview/rule.json` を作ります。

```sh
git restore config/local/pricing.yml
rm target/Report.java src/main/java/com/example/order/OrderFilter.java
mkdir .opencodereview
```

```json
{
  "include": [
    "src/test/java/**/*.java",
    "**/test_*.py",
    "src/main/java/**/vendor/**"
  ],
  "exclude": ["docs/**"]
}
```

```sh
python3 ../check_skipped.py main feature
```

| ファイル | ルールなし | ルール適用後 |
| --- | --- | --- |
| `OrderServiceTest.java` | `default_path` | `REVIEW` |
| `test_sync_orders.py` | `default_path` | `REVIEW` |
| `vendor/VendorClient.java` | `default_path` | `REVIEW` |
| `docs/runbook.md` | `unsupported_ext` | `user_exclude` |
| 合計 | レビュー 4、除外 8 | レビュー 7、除外 5 |

`include` は「このファイルだけをレビューする」という指定ではありません。どのパターンにも一致しない `OrderService.java` と `application-prod.yml` も、引き続き対象でした。既定の除外を回避する例外リストと考えるとわかりやすいでしょう。同じファイルが `include` と `exclude` の両方に一致した場合は、`exclude` が優先されました。

`gitignore` として除外された追跡中のファイルは、`rule.json` では戻せません。`.gitignore` を `config/local/*` と `!config/local/pricing.yml` に書き換えてコミットすると、対象になりました。コミットせずに書き換えただけでは、コミット範囲の比較に反映されませんでした。

<a id="network"></a>

## LLM のキーもネットワークもなしで動くか

API キーも OCR の設定もない、空のホームディレクトリで実行しました。macOS の `sandbox-exec` で、ネットワークを使った時点でプロセスを強制終了させたところ、比較用の `curl` は強制終了され、`OCR_NO_UPDATE=1` を設定した `ocr delegate preview` は正常に完了しました。この実習の条件では、ネットワークを使っていないことになります。

npm 版のランチャーは事情が異なります。この変数がないと、バックグラウンドで npm レジストリの最新バージョンを確認します。ソースによると、既定の確認間隔は 18 分です。`npm` を引数だけを記録する偽のコマンドに差し替えて 1.14.5 を実行すると、次の呼び出しが記録されました。

```text
i -g @alibaba-group/open-code-review@1.15.0
```

プロジェクトのローカルにインストールしたにもかかわらず、**グローバルのアップグレードを試みた**ことになります。変数を設定すると、この呼び出しはありませんでした。CI のように再現性が必要な環境では、バージョンの固定と `OCR_NO_UPDATE=1` を併用してください。

## チームで使うとき

1. **まず代表的な PR をいくつか照合します。** `default_path` と `unsupported_ext` に、本番コードや重要なドキュメントが含まれていないかを見ます。
2. **意図して外すものと、対象に戻すものを決めます。** テストまで AI に見せるべきかは、コストとチームのレビュー方法によって変わります。戻したいファイルだけを `include` に書きます。
3. **CI では `missing` と除外リストを一緒に残します。** このスクリプトは、理由のある除外を失敗として扱いません。「レビュー完了」の横に「12 ファイル中 4 ファイル」と書けば、人が見るべきファイルがはっきりします。
4. **`rule.json` の変更は人がレビューします。** コミットしていない `rule.json` もすぐに適用されました。PR ブランチをチェックアウトする CI では、PR が自身のレビュー範囲を変えられる可能性があります。

AI レビューから外れた Java ファイルも、テストと静的解析で確認できます。各ツールの役割は [AIが書いたJavaコードの品質を上げる](/ja/posts/2026-12-04-ai-java-code-quality/)で扱いました。

Linux と Windows、実際の LLM によるレビュー結果は確認していません。特に、対象に選ばれたからといって、エージェントが最後まで読んだとは限りません。
