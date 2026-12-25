---
{
  "language": "ja",
  "translationKey": "2026-12-25-betterleaks-missed-secrets",
  "routeSlug": "2026-12-25-betterleaks-missed-secrets",
  "title": "シークレットスキャンは通ったのにキーが残っている：worktree・バイナリ扱い・UTF-16 で見落とす理由",
  "description": "Betterleaks 2.0.3 が検出 0 件で終わってもキーが残っていた3つのケースを再現します。detached HEAD の worktree、バイナリ扱いのステージ済みファイル、UTF-16 ファイルの原因と回避策、自分のリポジトリを点検するスクリプトを紹介します。",
  "categories": [
    "security"
  ],
  "tags": [
    "git",
    "git-worktree",
    "secret-scanning",
    "betterleaks",
    "pre-commit"
  ],
  "kind": "post",
  "publishedAt": "2026-12-25T15:30:49+09:00",
  "reviewedAt": "2026-12-25",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（arm64）、Git 2.50.1 で偽のキーを使い、Betterleaks 2.0.3 と Gitleaks 8.30.1 を実行しました。pre-commit 4.3.0 の betterleaks-system フックも確認しました。Linux、Windows、Docker 用フックでは試していません。",
  "reviewSources": [
    "https://github.com/betterleaks/betterleaks/issues/734",
    "https://github.com/betterleaks/betterleaks/issues/744",
    "https://github.com/betterleaks/betterleaks/issues/737",
    "https://github.com/betterleaks/betterleaks/releases/tag/v2.0.3",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml",
    "https://github.com/gitleaks/gitleaks/issues/2337",
    "https://github.com/gitleaks/gitleaks/pull/2353",
    "https://git-scm.com/docs/git-rev-list",
    "https://git-scm.com/docs/gitattributes"
  ]
}
---

シークレットスキャンが `no leaks found`、終了コード 0 で終わっても、リポジトリにキーが残っていることがあります。[Betterleaks](https://github.com/betterleaks/betterleaks) 2.0.3 で同じ形式の偽のキーを使って試したところ、次の3つのケースでは検出 0 件、状態 `complete` で終わりました。

| キーの場所 | 見落としたスキャン | 検出できた方法 |
| --- | --- | --- |
| 別の worktree の detached HEAD だけにあるコミット | メインの worktree から実行した履歴スキャン | `git rev-list --all` のコミット一覧を渡す |
| Git がバイナリとして扱うステージ済みファイル | pre-commit フック | `git diff` に `--text` を付ける |
| UTF-16 のファイル | フック、履歴、ファイルのすべて | UTF-8 に変換したコピーをスキャンする |

3つとも issue（[#734](https://github.com/betterleaks/betterleaks/issues/734)、[#744](https://github.com/betterleaks/betterleaks/issues/744)、[#737](https://github.com/betterleaks/betterleaks/issues/737)）として報告済みで、2026年12月25日の時点ではオープンのままです。同じ形式のキーを通常のブランチや普通の UTF-8 ファイルに置くと、すべて検出できました。ツールがいつも見落とすわけではなく、特定の条件で内容がスキャナーに届かないか、届いても認識できないという問題です。

記事の後半に、自分のリポジトリでこうしたコミットやファイルを探す読み取り専用のスクリプトがあります。

## どこで抜け落ちるのか

![3つの経路。1: 別の worktree の detached HEAD だけにあるコミットは、スキャンの開始点に含まれず読まれない。2: -diff 属性や NUL バイトのあるステージ済みファイルは、git diff が Binary files differ の1行だけを出力し、内容が渡らない。3: UTF-16 のファイルは文字の間に NUL バイトがあり、ファイルスキャンで読んでもキーのパターンに一致しない。3つとも検出 0 件、complete、終了コード 0 で終わる。](/assets/img/architecture/2026-12-25-betterleaks-missed-secrets-ja.svg)

図の3番は、ファイルを直接読むスキャンの場合です。フックと履歴スキャンでは UTF-16 のファイルもバイナリに分類されるため、2番と同じくもっと手前で抜け落ちます。

`complete` は、決められた範囲を最後まで処理したという意味です。その範囲にすべてのコミットとファイルが入っていたという意味ではありません。

## 実験の準備

本物のキーは使いません。スクリプトは実行のたびに GitHub トークンの形をした乱数を作り、新しく作ったリポジトリだけをスキャンします。出力では値を伏せます。

Betterleaks には、見つけたキーをサービス側に送って有効かどうか確かめる機能があります。[ドキュメント](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md#provider-requests-are-opt-in)によると既定ではオフですが、環境変数 `BETTERLEAKS_VALIDATE` や `BETTERLEAKS_ANALYZE` でオンになることがあります。そのため、スクリプトのすべてのスキャンに `--analyze=false --validate=false` を付けました。**v1 で詳細出力を意味した `-v` は、v2 ではこの確認機能をオンにします。** Gitleaks や v1 で使っていたコマンドをそのまま持ち込まないでください。

macOS 27.2.1（Apple Silicon）、Git 2.50.1、Bash 3.2、jq 1.7.1、Python 3.9.6 で実行しました。公式リリースのファイルをダウンロードし、チェックサムを確認します。Linux ではコメントのファイル名に置き換えてください。Linux での実行は確認していません。次の内容を `setup.sh` として保存します。

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir leak-lab && cd leak-lab && mkdir bin downloads
bl=betterleaks_2.0.3_darwin_arm64.tar.gz  # Linux x64: betterleaks_2.0.3_linux_x64.tar.gz
gl=gitleaks_8.30.1_darwin_arm64.tar.gz    # Linux x64: gitleaks_8.30.1_linux_x64.tar.gz
(
  cd downloads
  curl -fsSL --remote-name-all \
    "https://github.com/betterleaks/betterleaks/releases/download/v2.0.3/{$bl,checksums.txt}" \
    "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/{$gl,gitleaks_8.30.1_checksums.txt}"
  shasum -a 256 --ignore-missing -c checksums.txt
  shasum -a 256 --ignore-missing -c gitleaks_8.30.1_checksums.txt
)
tar -xzf "downloads/$bl" -C bin betterleaks
tar -xzf "downloads/$gl" -C bin gitleaks
```

```sh
bash setup.sh && cd leak-lab
```

2行とも `OK` と表示されることを確認します。これ以降のスクリプトはすべて `leak-lab` フォルダーに保存します。まず共通の関数を `lib.sh` として保存します。

```bash
# Shared helpers for the lab scripts. They source this file from its own folder.
set -euo pipefail
lab=$PWD
report=$lab/report-$(basename "$0" .sh).json
export PATH="$lab/bin:$PATH"
# Ignore personal Git settings and hooks inside the lab.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.invalid
export GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.invalid

# A made-up value with the shape of a GitHub token. It is random on every run.
fake() { printf 'gh%s_%s' p "$(openssl rand -hex 18)"; }

new_repo() {
  rm -rf "$1" && mkdir -p "$1" && cd "$1"
  git init -q -b main . && echo base > base.txt && git add . && git commit -qm base
}

# Run a scanner, then print one line from its JSON report.
run() {
  local label=$1 code=0
  shift
  rm -f "$report"
  "$@" || code=$?
  jq -r --arg label "$label" --arg code "$code" '
    if type == "array" then "\($label) | exit=\($code) findings=\(length)"
    else "\($label) | exit=\($code) findings=\(.scan.num_findings) state=\(.scan.state) bytes=\(.scan.bytes_scanned)" end
  ' "$report"
}
bl() { run "betterleaks $1" betterleaks "${@:2}" --analyze=false --validate=false --redact --silent --log-level error -o "$report"; }
gl() { run "gitleaks $1" gitleaks "${@:2}" --redact --no-banner --log-level error -f json -r "$report"; }
```

出力の `bytes` は、ツールがスキャンしたと報告したバイト数です。Gitleaks の JSON レポートには完了状態がないため、終了コードと検出数だけを表示します。

## 1. 別の worktree の detached HEAD にあるコミット

`git worktree add --detach` で作ったディレクトリでコミットすると、そのコミットを指すブランチがありません。複数のエージェントを worktree に分けて動かすときに起こりやすい状態です。`worktree.sh` では、ブランチ上のコミットと detached HEAD のコミットを比べます。

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf wt && new_repo "$lab/wt/repo"

echo '== the key is on a branch checked out in a linked worktree'
git worktree add -q -b feature ../branch
(cd ../branch && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a branch')
bl 'from main worktree' git .
git worktree remove ../branch && git branch -qD feature

echo '== the key is on a detached HEAD in a linked worktree'
git worktree add -q --detach ../linked
(cd ../linked && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a detached HEAD')
echo "git rev-list --all --count: $(git rev-list --all --count)"
bl 'from main worktree' git .
bl 'from linked worktree' git ../linked
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
gl 'from main worktree' git .

echo '== the same commit after its reflog entries are gone'
git reflog expire --expire=now --all
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
```

```sh
bash worktree.sh
```

```text
== the key is on a branch checked out in a linked worktree
betterleaks from main worktree | exit=1 findings=1 state=complete bytes=56
== the key is on a detached HEAD in a linked worktree
git rev-list --all --count: 2
betterleaks from main worktree | exit=0 findings=0 state=complete bytes=5
betterleaks from linked worktree | exit=1 findings=1 state=complete bytes=56
betterleaks with reflogs | exit=1 findings=1 state=complete bytes=130
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
gitleaks from main worktree | exit=1 findings=1
== the same commit after its reflog entries are gone
betterleaks with reflogs | exit=0 findings=0 state=complete bytes=5
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
```

- **ブランチにあるコミットは検出します。** リンクされた worktree で作ったコミットでも、ブランチが指していれば、メインの worktree からのスキャンで見つかりました。
- **detached HEAD だけにあるコミットは見落とします。** Git はコミットを 2 個と数えますが、スキャンした 5 バイトは最初のコミットの `base` という1行だけです。[ドキュメント](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md#git-options)のとおり「HEAD とノート以外のすべての ref」から始まるため、別の worktree の HEAD は含まれません。
- **reflog を使う回避策は、記録があるときしか効きません。** `--include=history,reflogs` はキーを見つけましたが、reflog を期限切れにすると再び 0 件になりました。`core.logAllRefUpdates=false` で記録を残していないリポジトリでも 0 件でした。
- **コミット一覧を渡せば、reflog がなくても検出します。** `git rev-list --all` は既定で[すべての worktree の HEAD を含みます](https://git-scm.com/docs/git-rev-list#Documentation/git-rev-list.txt---single-worktree)。

実際のリポジトリでは次のように実行します。マージコミットで直接加えた変更は既定ではスキャンされないため、`--include=merges` も付けました。

```sh
set -o pipefail
git rev-list --all | betterleaks git . --commit-list-file=- --include=merges --redact --analyze=false --validate=false
```

この問題が起きるのは主に手元のマシンです。プッシュしていないコミットは、CI が新しくクローンしたリポジトリにはありません。リンクされた worktree の中でスキャンすれば、その worktree の HEAD を読むのでキーが見つかります。

worktree を削除すると、さらに見つけにくくなります。`git worktree remove` のあとは `git rev-list --all` が 1 個に減り、reflog のオプションでも 0 件でした。コミットのオブジェクトは Git が整理するまで残っており、保存済みのオブジェクトを調べる `--include=unreachable-objects` では検出できました。**worktree を削除する前にスキャンするほうが確実です。** 未コミットの変更が複数の worktree にある場合の扱いは[「already checked out」を解決する記事](/ja/posts/2026-12-19-git-worktree-branch-already-checked-out/)で、エージェントごとに worktree を分ける方法は [Orca と Herdr の並列開発の記事](/ja/posts/2026-12-18-orca-herdr-parallel-development/)で説明しています。

## 2. Git がバイナリとして扱うステージ済みファイル

v2.0.3 の [`.pre-commit-hooks.yaml`](https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml) が実行するコマンドは次のとおりです。

```sh
git diff --cached --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact
```

Git がファイルをバイナリと判断すると、`git diff` は内容の代わりに `Binary files ... differ` だけを出力します。`.gitattributes` に `-diff` を書くとそうなります。生成ファイルの差分を隠すためによく使われる設定です。先頭付近に NUL バイト（値が 0 のバイト）が1つあるだけでも同じです。この実験では扱いませんが、`core.bigFileThreshold`（既定は 512 MB）を下げたリポジトリでは、その値より大きいテキストファイルも同じ理由で見落としました。`staged.sh` で比べます。

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf staged

# The command from .pre-commit-hooks.yaml in v2.0.3, plus the report options in bl().
hook() {
  git diff --cached "${@:2}" --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ |
    bl "$1" stdin --git-diff
}

for name in plain nodiff nul; do
  new_repo "$lab/staged/$name"
  echo "== $name"
  echo "token = \"$(fake)\"" > key.txt
  if [ "$name" = nodiff ]; then echo 'key.txt -diff' > .gitattributes; fi
  if [ "$name" = nul ]; then printf 'x\0y\n' >> key.txt; fi
  git add .
  hook 'hook'
  hook 'hook with --text' --text
  gl 'hook' git --pre-commit --staged
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs key.txt
  gl 'files' dir key.txt
done
```

```sh
bash staged.sh
```

```text
== plain
betterleaks hook | exit=1 findings=1 state=complete bytes=51
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=51
gitleaks hook | exit=1 findings=1
betterleaks history | exit=1 findings=1 state=complete bytes=56
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nodiff
betterleaks hook | exit=0 findings=0 state=complete bytes=14
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=65
gitleaks hook | exit=0 findings=0
betterleaks history | exit=1 findings=1 state=complete bytes=70
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nul
betterleaks hook | exit=0 findings=0 state=complete bytes=0
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=55
gitleaks hook | exit=0 findings=0
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=55
gitleaks files | exit=1 findings=1
```

`nodiff` と `nul` はどちらもフックを通過し、`--text` を付けると検出されました。コミット後の結果は分かれます。Betterleaks の履歴スキャンは `-diff` 属性の影響を受けずキーを見つけましたが、ファイルの先頭 8,000 バイト以内に NUL バイトがあると履歴でもスキップします。`fs` でファイルを直接読めば、どちらも検出します。

pre-commit 4.3.0 の `betterleaks-system` フックでも確認しました。普通のファイルは `Failed`、`-diff` のファイルは `Passed` でした。フックの `args` は `betterleaks` にしか渡らないため、`--text` を付けるには `.pre-commit-config.yaml` で `entry` 全体を置き換えます。次の設定では `-diff` のファイルも `Failed` になりました。

```yaml
repos:
- repo: https://github.com/betterleaks/betterleaks
  rev: v2.0.3
  hooks:
  - id: betterleaks-system
    entry: bash -o pipefail -c 'git diff --cached --text --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact "$@"' --
```

`rev` を上げるときは、元の `entry` が変わっていないかも確認してください。

`--text` には2つの限界があります。

- **大きなバイナリもすべて読みます。** 200 MB の乱数ファイルを一緒にステージし、手元のマシンで1回ずつ計測したところ、0.7 秒が 14.1 秒に延び、最も大きいプロセスのメモリは約 44 MB から 1 GB に増えました。大きなファイルを頻繁にコミットするなら、フックはそのままにして、後述の点検でバイナリ扱いのファイルだけを選んでスキャンする方法もあります。
- **UTF-16 は見落としたままです。** 次の節で確認します。

## 3. UTF-16 のファイル

UTF-16 では英字1文字が2バイトになり、そのうち1つが NUL です。`ghp_` は `g 0 h 0 p 0 _ 0` と保存されるので、UTF-8 を前提にしたパターンに一致しません。issue #737 によると、Windows PowerShell 5.1 の `>` と `Out-File` は既定で UTF-16LE のファイルを作ります。

`utf16.sh` では、対照用の UTF-8 と4種類の UTF-16 ファイルを比べます。LE と BE はバイトの並び順、BOM はその順序を示すファイル先頭の2バイトです。

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf utf16

check() { # name, encoding, byte-order mark
  new_repo "$lab/utf16/$1"
  echo "== $1"
  { printf "$3"; printf '$token = "%s"\r\n' "$(fake)" | iconv -f UTF-8 -t "$2"; } > deploy.ps1
  git add .
  git diff --cached --text | bl 'hook with --text' stdin --git-diff
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs deploy.ps1
  gl 'files' dir deploy.ps1
  git show HEAD:deploy.ps1 | iconv -f "$2" -t UTF-8 | bl 'UTF-8 copy' stdin
}

check utf8 UTF-8 ''
check utf16le-bom UTF-16LE '\377\376'
check utf16le UTF-16LE ''
check utf16be-bom UTF-16BE '\376\377'
check utf16be UTF-16BE ''
```

```sh
bash utf16.sh
```

```text
== utf8
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=53
betterleaks history | exit=1 findings=1 state=complete bytes=58
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=53
gitleaks files | exit=1 findings=1
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=53
== utf16le-bom
betterleaks hook with --text | exit=0 findings=0 state=complete bytes=108
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=0 findings=0 state=complete bytes=108
gitleaks files | exit=0 findings=0
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=56
```

BOM のない `utf16le` と `utf16be`、BOM のある `utf16be-bom` は、検出数と終了コードが `utf16le-bom` と同じなので出力を省きました。`--text` を付けると 108 バイトをすべて読みますが、それでも見つかりません。変換したコピーでは5つのケースすべてで検出しました。元のファイルを変更したり一時ファイルを作ったりする必要はなく、`git show` の出力を変換して渡すだけです。

これから追加する `.ps1` を UTF-16 のまま保つ必要があるなら、Git にエンコーディングを伝えられます。

```sh
echo '*.ps1 text working-tree-encoding=UTF-16LE-BOM eol=crlf' >> .gitattributes
```

この設定では、作業ディレクトリのファイルは UTF-16 のまま、[Git には UTF-8 で保存されます](https://git-scm.com/docs/gitattributes#_working_tree_encoding)。BOM 付きの UTF-16LE ファイルで確認すると、元のフックと履歴スキャンの両方がキーを見つけました。作業ディレクトリを読む `fs` は見落としたままです。コミット済みの内容は変わらず、この属性に対応していない Git クライアントもあるため、先にチームのツールを確認してください。

## Gitleaks 8.30.1 との比較

Gitleaks の最新の正式版にも同じ入力を与えました。この3つの条件だけの結果で、ツール全体の検出能力を比べた表ではありません。

| 入力 | スキャン | Betterleaks 2.0.3 | Gitleaks 8.30.1 |
| --- | --- | --- | --- |
| detached HEAD のコミット | メインの worktree からの履歴 | 見落とし | 検出 |
| `-diff` のファイル | フック | 見落とし | 見落とし |
| `-diff` のファイル | 履歴 | 検出 | 見落とし |
| NUL バイトのあるファイル | フック、履歴 | 見落とし | 見落とし |
| NUL バイトのあるファイル | ファイル | 検出 | 検出 |
| UTF-16 のファイル | フック、履歴、ファイル | 見落とし | 見落とし |

Gitleaks は `git log --all` と `git diff` を実行し、その出力を読みます。そのため別の worktree のコミットは見えますが、`-diff` の影響は履歴スキャンでも受けます。フックの問題は [gitleaks#2337](https://github.com/gitleaks/gitleaks/issues/2337) で報告されており、[修正の PR #2353](https://github.com/gitleaks/gitleaks/pull/2353) はまだマージされていません。

## 自分のリポジトリを点検する

`audit.sh` は、別の worktree の HEAD だけにあるコミット、detached HEAD の worktree、バイナリ扱いのステージ済みファイルを表示します。リポジトリは変更しません。**コミットはすべての worktree をまとめて確認しますが、ステージングエリアは実行した worktree のものだけを見ます。** 複数の worktree を使っているなら、それぞれで両方のスクリプトを実行してください。

```bash
#!/usr/bin/env bash
# Read-only. Run it inside the repository you want to check.
set -euo pipefail

echo "commits Git lists: $(git rev-list --all --count)"
echo "without other worktrees' HEADs: $(git rev-list --single-worktree --all --count)"

echo '-- commits only another worktree HEAD reaches'
comm -13 <(git rev-list --single-worktree --all | sort) <(git rev-list --all | sort) |
  while read -r id; do git log -1 --format='%h %s' "$id"; done

echo '-- worktrees with a detached HEAD'
git worktree list --porcelain | awk '/^worktree /{path = substr($0, 10)} /^detached$/{print path}'

echo '-- staged files Git shows as binary'
git diff --cached --numstat --no-renames --diff-filter=d | awk -F '\t' '$1 == "-" {print $3}'
```

`scan_utf16.py` は、Git が列挙するすべてのコミットとステージングエリアから UTF-16 らしいファイルを探し、メモリ上で UTF-8 に変換したコピーをスキャンします。特定のファイル名にだけ適用されるルールがあるため、パスも一緒に渡します。Git 2.36 以降が必要です。

```python
#!/usr/bin/env python3
"""Find UTF-16 blobs in the index and in all commits Git lists, and scan UTF-8 copies.

Read-only: the copies exist only in memory and are piped to betterleaks.
"""
import json
import subprocess
import sys

LIMIT = 64 * 1024 * 1024  # skip larger blobs, but say so


def git(*args):
    return subprocess.run(["git", *args], stdout=subprocess.PIPE, check=True).stdout


def utf16_codec(data):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "utf-16"
    # Without a byte-order mark, guess: ASCII text in UTF-16 has a zero in every other byte.
    head = data[:4096]
    pairs = len(head) // 2
    even, odd = head[0::2].count(0), head[1::2].count(0)
    if odd > pairs * 0.4 and even < pairs * 0.05:
        return "utf-16-le"
    if even > pairs * 0.4 and odd < pairs * 0.05:
        return "utf-16-be"
    return None


def scan(text, path):
    out = subprocess.run(
        # Some rules apply only to certain file names, so pass the path too.
        ["betterleaks", "stdin", "--set-attr", f"path={path}",
         "--analyze=false", "--validate=false", "--redact", "--silent", "--log-level", "error", "-o", "-"],
        input=text.encode("utf-8"), stdout=subprocess.PIPE).stdout
    result = json.loads(out)  # no report means the scan failed, so stop here
    if result["scan"]["state"] != "complete":
        sys.exit("betterleaks did not finish")
    return [finding["rule_id"] for finding in result["findings"]]


paths = {}
for line in git("rev-list", "--all", "--objects").splitlines():
    oid, _, path = line.partition(b" ")
    paths.setdefault(oid, set()).add(path)
for entry in git("ls-files", "--stage", "-z", ":/").split(b"\0")[:-1]:
    info, path = entry.split(b"\t", 1)
    if not info.startswith(b"160000"):  # a submodule commit is not in this repository
        paths.setdefault(info.split()[1], set()).add(path)

checked = leaks = skipped = 0
reader = subprocess.Popen(["git", "cat-file", "--batch-command"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def ask(command, oid):
    reader.stdin.write(command + b" " + oid + b"\n")
    reader.stdin.flush()
    return reader.stdout.readline().split()


for oid, names in paths.items():
    _, kind, size = ask(b"info", oid)
    if kind != b"blob":
        continue
    names = sorted(name.decode("utf-8", "replace") for name in names)
    if int(size) > LIMIT:
        skipped += 1
        print(f"skipped, too large: {oid[:8].decode()} {names[0]}")
        continue
    ask(b"contents", oid)
    data = reader.stdout.read(int(size) + 1)[:-1]
    codec = utf16_codec(data)
    if codec:
        checked += 1
        for name in names:
            rules = scan(data.decode(codec, "replace"), name)
            leaks += len(rules)
            print(f"{codec}: {oid[:8].decode()} {name}: {', '.join(rules) or 'no findings'}")
print(f"UTF-16 blobs: {checked}, findings: {leaks}, skipped: {skipped}")
sys.exit(1 if leaks else 2 if skipped else 0)
```

先ほど作った3つのリポジトリで実行します。

```sh
lab=$PWD
export PATH="$lab/bin:$PATH"

(cd wt/repo && bash "$lab/audit.sh")

echo changed >> staged/nodiff/key.txt
git -C staged/nodiff add key.txt
(cd staged/nodiff && bash "$lab/audit.sh")

(cd utf16/utf16le && python3 "$lab/scan_utf16.py")
```

```text
commits Git lists: 2
without other worktrees' HEADs: 1
-- commits only another worktree HEAD reaches
efb627c key on a detached HEAD
-- worktrees with a detached HEAD
/path/to/leak-lab/wt/linked
-- staged files Git shows as binary
commits Git lists: 2
without other worktrees' HEADs: 2
-- commits only another worktree HEAD reaches
-- worktrees with a detached HEAD
-- staged files Git shows as binary
key.txt
utf-16-le: 27f3da45 deploy.ps1: github-pat
UTF-16 blobs: 1, findings: 1, skipped: 0
```

コミットハッシュとパスは実行のたびに変わります。自分のリポジトリでは次のように読みます。

1. **2つのコミット数が違う場合、** 一覧に出たコミットは履歴スキャンから漏れています。1節のコミット一覧を渡すコマンドでスキャンします。
2. **バイナリと表示されたステージ済みファイル**には、画像など本物のバイナリも含まれます。テキストのはずのファイルがあれば、`git show` で取り出してスキャンします。`key.txt` なら次のとおりです。パスを間違えると空の入力をスキャンして `no leaks found` と表示されるので、Git の `fatal` エラーが出ていないかも確認してください。

```sh
set -o pipefail
git show :key.txt | betterleaks stdin --set-attr path=key.txt --redact --analyze=false --validate=false
```

3. **UTF-16 の結果**にルール名が出たら、そのファイルにキーらしい値があるという意味です。このとき終了コードは 1 です。キーがなくても、64 MiB を超えてスキップしたファイルがあれば 2 になります。

スキャナーが表示するコミット数を、そのまま `git rev-list --all --count` と比べないでください。Betterleaks 2.0.3 のレポートにはコミット数がありません。Gitleaks は表示しますが、テキストの追加がないコミットは数えませんでした。マージ、空のコミット、削除、名前の変更、権限の変更、バイナリの追加が混ざったリポジトリで、Git は 9 個、Gitleaks は 3 個でした。そのため `audit.sh` は Git が出す2つの一覧どうしを比べます。

この点検にも見落としはあります。未追跡のファイルと、すでに削除した worktree のコミットは見ません。同じ内容のファイルが履歴の複数のパスにある場合は、Git が示す1つのパスでだけスキャンします。一部のオブジェクトだけを取得した部分クローンでは、Git が不足分をダウンロードすることがあります。BOM のない UTF-16 は NUL バイトの位置から推定するので、日本語など英字以外の文字が大半のファイルは見落とすことがあります。

## キーが見つかったら

**コミットを消す前に、まずキーを失効させて新しく発行してください。** 履歴を書き換えても、すでにあるクローン、フォーク、ログに残った値は消えません。新しいキーでサービスが正常に動くことを確かめてから、ファイルと履歴の整理が必要か判断します。

## 確認していないこと

Linux と Windows、Docker 用のフックでは実行していません。UTF-16 のファイルは PowerShell ではなく `iconv` で作りました。修正版が出たら、`lib.sh` はそのままで `bin/betterleaks` だけを差し替え、3つのスクリプトを再実行してください。#744 の修正ではフックのコマンドが変わる可能性があるため、新しい版の `entry` にある `git diff` コマンドも `staged.sh` の `hook()` に写してください。`exit=0` だった Betterleaks の行が `exit=1` になれば修正されています。

終わったらフォルダーを削除します。

```sh
cd .. && rm -rf leak-lab
```
