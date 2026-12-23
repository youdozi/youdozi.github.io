---
{
  "language": "ja",
  "translationKey": "2026-12-24-skills-update-local-edits",
  "routeSlug": "2026-12-24-skills-update-local-edits",
  "title": "チームで直した SKILL.md が消えた：skills update の前にローカルの変更を確認する",
  "description": "skills CLI 1.12.2 の update は、配布元が変わると、ローカルで編集した SKILL.md を警告なしに上書きします。update と install の動作を 4 通りで比べ、変更があれば止まるスクリプト、Git での復旧方法、フォークでチームの変更を残す方法を紹介します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "agent-skills",
    "skills-cli",
    "claude-code",
    "codex",
    "git"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T07:08:14+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1、Node.js 24.13.0、Git 2.42.0、skills 1.12.2 で、ローカルの Git リポジトリを配布元にして実行しました。GitHub・well-known・npm の配布元、Windows、Linux は試していません。",
  "reviewSources": [
    "https://github.com/vercel-labs/skills/releases/tag/v1.12.2",
    "https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md",
    "https://github.com/vercel-labs/skills/blob/v1.12.2/README.md",
    "https://github.com/vercel-labs/skills/blob/v1.12.2/src/commands/update/update.ts",
    "https://github.com/vercel-labs/skills/blob/v1.12.2/src/commands/install.ts",
    "https://github.com/vercel-labs/skills/blob/v1.12.2/src/skills/hash.ts",
    "https://git-scm.com/docs/git-merge-file"
  ]
}
---

インストール済みの `SKILL.md` をチームのルールに合わせて編集していると、`skills update` を一度実行しただけで変更が消えることがあります。検証ではエラーも警告もなく、終了コードは 0 でした。

skills CLI 1.12.2 を実際に動かして確認した結果は次のとおりです。

- **`update` が上書きするのは、配布元が変わったときだけです。** 配布元が同じなら変更は残るため、しばらく問題がなくても、ある日突然消えます。
- **`install` は、配布元の変更に関係なく、ロックファイルに記録されたコミットのバージョンに戻します。**
- 更新前に `skills check --json` でローカルの変更を検出できます。ただし見逃す場合もあるため、特に起こりやすいケースを補うスクリプトを後半で用意しました。

## skills CLI の役割

[skills](https://github.com/vercel-labs/skills) は、Claude Code や Codex などのコーディングエージェント向けスキルを、Git リポジトリから取得してインストールするツールです。プロジェクトに入れると `.agents/skills/` にファイルを置き、Claude Code 用に `.claude/skills/` へシンボリックリンクを作ります。配布元の URL、コミット、ファイル内容のハッシュは `skills-lock.json` に記録します。スキルを手作業でコピーする方法は、[Codex に Ponytail をインストールする記事](/ja/posts/2026-12-19-codex-ponytail-install/)で扱いました。

![ローカルで編集したスキルに 3 つのコマンドを実行したときの流れ。skills update は配布元のリポジトリが変わったかを見て、変わっていなければ変更を残し、変わっていれば警告なしに新しい内容で上書きして終了コード 0 で終わる。skills install はファイルがロックのハッシュと違うかを見て、同じならそのままにし、違えば警告だけを出してロックされたバージョンで上書きし、終了コード 0 で終わる。safe-update.mjs はローカルの変更、確認の失敗、未知の状態があるかを見て、なければ配布元が変わったスキルだけを更新し、あればファイルに触れず終了コード 2 で止まる。](/assets/img/architecture/2026-12-24-skills-update-local-edits-ja.svg)

`safe-update.mjs` は、この記事で作るスクリプトです。

## 検証環境の準備

Node.js 22.20 以降、Git、Bash が必要です。スクリプトでは `perl`、`shasum`、`diff` も使います。グローバルインストールはしません。

```sh
mkdir skills-edit-lab && cd skills-edit-lab
npm init -y >/dev/null
npm install --save-exact skills@1.12.2
node_modules/.bin/skills --version # 1.12.2
```

同じフォルダーにファイルを 2 つ作ります。`env.sh` は `HOME` を検証用フォルダーの中に変更し、普段使っているスキルや設定に影響しないようにします。

`env.sh`

```sh
# Load this in a terminal you use only for this lab: . ./env.sh
export LAB="$PWD" HOME="$PWD/home" DISABLE_TELEMETRY=1 PATH="$PWD/node_modules/.bin:$PATH"
export XDG_CONFIG_HOME="$HOME/.config" XDG_STATE_HOME="$HOME/.local/state"
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.com GIT_AUTHOR_DATE=2026-12-24T00:00:00Z
export GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.com GIT_COMMITTER_DATE=2026-12-24T00:00:00Z
mkdir -p "$HOME"
# In this HOME only, Git opens a local repository when the CLI asks for these URLs.
git config --file "$HOME/.gitconfig" "url.file://$LAB/upstream.insteadOf" https://git.example/team/skills.git
git config --file "$HOME/.gitconfig" "url.file://$LAB/fork.insteadOf" https://git.example/ours/skills.git
```

`git.example` は実在しないホストです。Git の `insteadOf` 設定がこの URL をローカルのリポジトリに置き換えます。CLI のインストール後は、ネットワークを遮断しても結果は同じでした。`file://` の URL を直接使うと、`add` と `update` は動きますが、`install` はコミットを付けた URL をクローンできず、終了コード 1 で失敗しました。

`case.sh` は毎回リポジトリを作り直し、1 つの組み合わせを実行します。

`case.sh`

```bash
#!/usr/bin/env bash
# Usage: ./case.sh <local edit: no|.agents|.claude> <upstream change: no|yes> <skills command> [options for skills add]
set -euo pipefail
EDIT=$1 UPSTREAM=$2 CMD=$3
shift 3
. ./env.sh
SKILL=skills/review-note/SKILL.md
rm -rf upstream fork project

# The original skill lives in its own Git repository.
git init -q -b main upstream
mkdir -p upstream/skills/review-note
cat >"upstream/$SKILL" <<'MD'
---
name: review-note
description: Write a short review note.
---

Keep the note under 5 lines.

List risky files first.
MD
git -C upstream add .
git -C upstream commit -qm v1

# The team project installs the skill and commits it.
git init -q -b main project
cd project
skills add https://git.example/team/skills.git -s review-note -a claude-code codex -y "$@" >/dev/null
git add .
git commit -qm 'Add review-note'

if [ "$EDIT" != no ]; then perl -pi -e 's/5 lines/3 lines/' "$EDIT/$SKILL"; fi
if [ "$UPSTREAM" = yes ]; then
  echo 'Mention the tests you ran.' >>"$LAB/upstream/$SKILL"
  git -C "$LAB/upstream" commit -qam v2
fi

hash8() { shasum -a 256 "$1" | cut -c1-8; }
state() { # state <label>: hash of both SKILL.md files, then the locked hash and commit
  echo "$1 .agents=$(hash8 ".agents/$SKILL") .claude=$(hash8 ".claude/$SKILL") lock=$(node -p '
    const e = JSON.parse(fs.readFileSync("skills-lock.json")).skills["review-note"]
    e.computedHash.slice(0, 8) + "@" + e.commit.slice(0, 7)')"
}
state "before"
STATUS=0
skills check -p --json >../check.json 2>/dev/null || STATUS=$?
echo "check  exit=$STATUS $(node -p 'JSON.parse(fs.readFileSync("../check.json")).map(s => s.status + (s.modified ? " modified=true" : "")).join()')"
STATUS=0
skills $CMD </dev/null >../run.log 2>&1 || STATUS=$?
echo "$CMD exit=$STATUS"
state "after "
```

## 4 つの組み合わせを比べる

まず、ローカルで編集し、配布元も変わった場合です。ローカルでは `5 lines` を `3 lines` に変え、配布元では末尾に 1 行追加しました。

```sh
chmod +x case.sh
./case.sh .agents yes update
cat run.log
tail -n +6 project/.agents/skills/review-note/SKILL.md
```

```text
before .agents=6dd28b5e .claude=6dd28b5e lock=4dff9716@b87e68d
check  exit=1 outdated modified=true
update exit=0
after  .agents=e944c396 .claude=e944c396 lock=5b7e3b3b@1e4a682

Checking for skill updates…

Updating for: Universal, Claude Code
Checking 1 skill(s)…

Fetching 1 source…
Updating review-note…
  ✓ Updated review-note

✓ Updated 1 skill(s)

Keep the note under 5 lines.

List risky files first.
Mention the tests you ran.
```

`.agents` と `.claude` は、それぞれの `SKILL.md` の SHA-256 の先頭 8 桁です。`lock` はロックファイルにある内容のハッシュとコミットです。`3 lines` が `5 lines` に戻りました。`check` は `modified=true` で変更を示していましたが、`update` の出力には変更についての記載がありませんでした。

残りの組み合わせも実行します。

```sh
for edit in no .agents; do
  for upstream in no yes; do
    for cmd in update install; do
      echo "== edit=$edit upstream=$upstream"
      ./case.sh "$edit" "$upstream" "$cmd"
    done
  done
done
```

| ローカルの変更 | 配布元の変更 | `check` の状態（終了コード） | `update` 後のファイル | `install` 後のファイル |
| --- | --- | --- | --- | --- |
| なし | なし | `up_to_date` (0) | `fd01599d` そのまま | `fd01599d` そのまま |
| なし | あり | `outdated` (1) | `e944c396` 新しい内容 | `fd01599d` そのまま |
| あり | なし | `modified` (1) | `6dd28b5e` **変更が残る** | `fd01599d` **変更が消える** |
| あり | あり | `outdated`, `modified: true` (1) | `e944c396` **変更が消える** | `fd01599d` **変更が消える** |

- `update` と `install` の終了コードはすべて 0 でした。変更が消えたかどうかは終了コードではわかりません。
- ロックファイルが `4dff9716@b87e68d` から `5b7e3b3b@1e4a682` に変わったのは、配布元が変わった状態で `update` を実行したときだけです。

[ソース](https://github.com/vercel-labs/skills/blob/v1.12.2/src/commands/update/update.ts#L1910-L1943)を見ると理由がわかります。`update` は、取得し直した配布元のハッシュとロックファイルのハッシュを比べます。ディスク上のファイルが編集されたかどうかは、この判断に含まれません。

`install` が元に戻すのは、ドキュメントに書かれた動作です。[コマンドの説明](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-install)によると、ロックのハッシュと一致しないスキルは配布元から復元されます。ロックファイルどおりの状態を作るコマンドなので、バグと見なすものではありません。

ただし、ロックファイルに `commit` があることが前提です。1.9.0 より前に作られた項目にはない場合があります。`commit` を消して `install` を実行すると、ロックされたバージョンに戻すと表示しながら、実際には配布元の最新版を入れ、ロックファイルも書き換えました。

## 上書き前に確認されるか

`update` は確認しませんでした。

- **非対話での実行**：`-y` の有無で結果は変わりませんでした。
- **ターミナルでの実行**：更新する範囲（プロジェクトかグローバルか）だけを聞かれ、`-p` を付けるとその質問もありませんでした。ローカルの変更についての案内はありませんでした。
- **Claude Code の環境変数を設定した実行**：同じく上書きされました。

`install` は次の 1 行を出し、確認なしですぐに元へ戻します。`-y` オプションはなく、付けるとエラーになります。

```text
▲  review-note does not match skills-lock.json; restoring the locked version
```

`install --dry-run` を使えば、ファイルを変えずに、元に戻されるスキルを事前に確認できます。

`check` の案内文も注意して読む必要があります。編集されたスキルがあると、次のように表示されます。

```text
✎ review-note has local changes

1 skill(s) differ from skills-lock.json; run npx skills install --force to restore them
```

ここでの restore は、編集内容を取り戻すという意味ではありません。**変更を捨てて、ロックされたバージョンに戻す**という意味です。

## check が見逃す変更

`check` の結果に `modified` がなくても、安全とは限りません。3 つのケースを確認しました。

**1. `--copy` でインストールし、`.claude/skills/` を編集した場合。** 既定のシンボリックリンクでは両方のパスが同じファイルを指すため、どちらから編集しても検出されます。`--copy` はファイルを別々に置きますが、この検証で `check` が調べたのは `.agents/skills/` だけでした。

```sh
./case.sh .claude yes update --copy
```

```text
before .agents=fd01599d .claude=6dd28b5e lock=4dff9716@b87e68d
check  exit=1 outdated
update exit=0
after  .agents=e944c396 .claude=e944c396 lock=5b7e3b3b@1e4a682
```

`.claude` のハッシュが違うのに `modified` はなく、`update` は両方のコピーを新しい内容に置き換えました。配布元が変わっていなければ、`check` は `up_to_date` と終了コード 0 を返します。このとき `install` は、`.agents` がロックファイルと一致すると判断し、`.claude` の変更をそのまま残しました。

**2. グローバルのスキル。** `-g` で入れたスキルを編集して `check -g --json` を実行すると、`up_to_date` になりました。配布元が変わった後に `update -g -y` を実行すると、やはり上書きされました。[ドキュメント](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-check)にも、`modified` はプロジェクトのスキルに付くと書かれています。

**3. `metadata.json`。** [内容のハッシュから除外される](https://github.com/vercel-labs/skills/blob/v1.12.2/README.md#lock-file-content-hash)ファイルです。スキルのフォルダーに追加しても `check` は知らせず、配布元が変わった後に更新すると削除されました。`notes.txt` という名前なら検出されます。

## 変更があれば止まる更新スクリプト

`check` の終了コード 1 は、更新あり、フォルダーなし、ローカルの変更、確認の失敗のいずれでも返ります。そこで JSON を読み、**安全だとわかっている状態だけを通します**。1 のケースを防ぐため、エージェントごとのコピーも比較します。

`safe-update.mjs`

```js
// Usage: node safe-update.mjs [skill...]   (run it in the project root)
// Exit codes: 0 = updated or nothing to do, 1 = update failed, 2 = stopped before updating
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

const CLI = process.env.SKILLS_BIN ? [process.env.SKILLS_BIN] : ['npx', '--yes', 'skills@1.12.2']
const names = process.argv.slice(2)

function skills(args, stdout) {
  return spawnSync(CLI[0], [...CLI.slice(1), ...args], { stdio: ['ignore', stdout, 'inherit'], encoding: 'utf8' })
}

function stop(reasons) {
  console.error(`STOP  ${reasons.join('\n      ')}\nNothing was updated.`)
  process.exit(2)
}

// skills check reads one installed copy. Find the others, following symlinks.
function copies(name) {
  const dirs = readdirSync('.')
    .filter((dir) => dir.startsWith('.'))
    .map((dir) => join(dir, 'skills', name))
    .filter((dir) => existsSync(dir))
  return [...new Set(dirs.map((dir) => realpathSync(dir)))]
}

// Returns why a skill must not be updated, or undefined if it is safe.
function problem({ name, status, modified, error }) {
  if (modified) return `${name}: local changes`
  if (status !== 'up_to_date' && status !== 'outdated') return `${name ?? 'skills check'}: ${error ?? status}`
  const [first, ...others] = copies(name)
  if (!first) return `${name}: installed folder not found`
  if (others.some((dir) => spawnSync('diff', ['-rq', first, dir]).status !== 0)) return `${name}: agent copies differ`
}

// 1. Exit code 1 has several meanings, so read the JSON instead.
const check = skills(['check', '-p', '--json', ...names], 'pipe')
let report
try {
  report = JSON.parse(check.stdout)
} catch {
  stop([`skills check did not return JSON (exit ${check.status})`])
}
if (!Array.isArray(report) || report.length === 0) stop(['no skills were checked'])
const unchecked = names.filter((name) => !report.some((skill) => skill.name === name))
if (unchecked.length > 0) stop([`not in the report: ${unchecked.join(', ')}`])

// 2. One unsafe or unknown skill stops the whole run.
const problems = report.map(problem).filter(Boolean)
if (problems.length > 0) stop(problems)

// 3. Update exactly the skills that passed.
const outdated = report.filter((skill) => skill.status === 'outdated').map((skill) => skill.name)
if (outdated.length === 0) {
  console.log('OK    nothing to update')
  process.exit(0)
}
console.log(`OK    no local changes, updating ${outdated.join(', ')}`)
process.exit(skills(['update', '-p', '-y', ...outdated], 'inherit').status === 0 ? 0 : 1)
```

```sh
. ./env.sh
export SKILLS_BIN="$LAB/node_modules/.bin/skills"
try() { ./case.sh "$@" >/dev/null; (cd project && node ../safe-update.mjs 2>&1 | grep -E 'STOP|OK|Updated 1'); }
try .agents yes "check -p"        # edited, upstream changed
try .claude yes "check -p" --copy # only the .claude copy edited
try no no "check -p"              # clean, nothing new
try no yes "check -p"             # clean, upstream changed
```

```text
STOP  review-note: local changes
STOP  review-note: agent copies differ
OK    nothing to update
OK    no local changes, updating review-note
✓ Updated 1 skill(s)
```

最初の 2 つでは終了コード 2 で止まり、スキルのファイルもロックファイルも変わりませんでした。次の場合も、更新せずに止まることを確認しました。

- 配布元のリポジトリにアクセスできない、インストール先のフォルダーがない、ロックファイルがないか壊れている
- `check` が空の配列、JSON ではない出力、未知の状態を返す（偽の CLI で検証）
- スキル名の入力ミス
- `check --json` がない 1.12.1 を使う

実際のプロジェクトでは、`SKILLS_BIN` を設定せずにプロジェクトのルートで実行すると、`npx` で 1.12.2 を使います。スキルが複数ある場合、1 つでも編集されていれば全体が止まります。編集していないスキルだけを更新するには、`node safe-update.mjs スキル名` のように指定します。

限界もあります。グローバルのスキルは対象外で、`metadata.json` は検出できません。プロジェクトのルートにある `.名前/skills/` 以外の場所のコピーも比較しません。`Review Note` のようにスキル名とフォルダー名が違う場合は、編集していなくても止まります。**更新前にスキルのフォルダーをコミットしておくことが、最も確実な備えです。**

## すでに上書きされた場合

復旧できるかどうかは、変更が Git に残っているかで決まります。

| 上書き前の状態 | `git restore` の結果 |
| --- | --- |
| コミット済み | 変更を復旧できる |
| `git add` だけ実行 | 変更を復旧できる（ステージした内容） |
| どちらもなし | 最初にインストールした内容に戻り、**変更は復旧できない** |

最後の場合、変更は一度も Git に保存されていません。エディターのローカル履歴やバックアップを探すことになりますが、これらの方法は試していません。`.agents/skills/` を `.gitignore` に入れ、ロックファイルだけをコミットしているチームも、Git では変更を復旧できません。

コミット済みの場合を再現します。

```sh
cd "$LAB" && ./case.sh .agents no "check -p" && cd project
F=.agents/skills/review-note/SKILL.md
git commit -qam 'Limit notes to 3 lines' # skip this line to try the uncommitted case
echo 'Mention the tests you ran.' >>../upstream/skills/review-note/SKILL.md
git -C ../upstream commit -qam v2
skills update -p -y
git diff -- "$F"
```

`git restore "$F"` だけを実行すると、変更は戻りますが、配布元の新しい内容は失われます。両方必要なら [`git merge-file`](https://git-scm.com/docs/git-merge-file) でマージします。共通の基準は、以前のロックファイルに記録されたコミットにある配布元のファイルです。

```sh
OLD=$(git show HEAD:skills-lock.json | node -p 'JSON.parse(fs.readFileSync(0)).skills["review-note"].commit')
git show "HEAD:$F" >../ours.md
git -C ../upstream show "$OLD:skills/review-note/SKILL.md" >../base.md
git merge-file ../ours.md ../base.md "$F" && cp ../ours.md "$F"
tail -n +6 "$F"
```

```text
Keep the note under 3 lines.

List risky files first.
Mention the tests you ran.
```

実際のプロジェクトでは、`../upstream` を配布元リポジトリのクローンのパスに置き換えます。更新結果もコミット済みなら、`HEAD` をその直前のコミットに変えます。`git add` だけを実行していた場合は、`"HEAD:$F"` を `":$F"` に変えます。`SKILL.md` 以外も編集していたなら、`git diff` と復旧の対象をスキルのフォルダー全体に広げてください。両方で同じ行を変更していた場合は、`../ours.md` に競合マーカーが残り、コピーは実行されないため、手作業で解消してください。

復旧したファイルは、まだロックファイルと一致しません。`check` は `modified` を示し、次に配布元が変わると同じことが起こります。

## チームの変更を残し続けるには

編集した版を配布元にします。元のリポジトリをフォークしてチームの変更をコミットし、プロジェクトではフォークからスキルをインストールします。

```sh
cd "$LAB" && ./case.sh .agents yes "check -p"
S=skills/review-note/SKILL.md
git clone -q upstream fork
git -C fork reset -q --hard HEAD~1 # start the fork from v1, before the upstream change
cp "project/.agents/$S" "fork/$S"
git -C fork commit -qam 'Limit notes to 3 lines'

cd project
skills add https://git.example/ours/skills.git -s review-note -a claude-code codex -y
git add . && git commit -qm 'Use our fork'

git -C ../fork pull -q --no-rebase --no-edit ../upstream main # merge v2 into the fork
node ../safe-update.mjs
tail -n +6 ".agents/$S"
```

`add` を実行すると、ロックファイルの配布元がフォークの URL に変わりました。元のリポジトリの v2 をフォークにマージしてから更新すると、上のマージ結果と同じ内容が入り、`check` も `up_to_date` を返しました。以後、チームの変更はプロジェクトではなくフォークで行います。元の変更をいつ取り込むかも、マージのタイミングで決められます。

## 1.12.2 での変更点とまとめ

`check --json` は [1.12.2](https://github.com/vercel-labs/skills/releases/tag/v1.12.2) で追加されました。ローカルの変更の検出で新しいのは、JSON 出力だけです。同じ条件で 1.11.0 と 1.12.1 を動かすと、`check` はすでに `has local changes` を出力し、`update` も同じように上書きしました。グローバルのスキルでローカルの変更を残すモードは [issue #455](https://github.com/vercel-labs/skills/issues/455) で要望が出ており、2026 年 12 月 24 日時点でオープンのままです。

- スキルを編集したら、すぐにコミットします。
- 更新は `safe-update.mjs` のように、ローカルの変更を確認してから実行します。
- 残し続けたい変更はフォークに置きます。

これは skills CLI 1.12.2 で Git の配布元を使った場合の結果です。リリースが頻繁なので、バージョンを上げるときは `case.sh` を実行し直してください。終わったらフォルダーを削除し、`HOME` を変更したターミナルを閉じます。

```sh
cd "$LAB/.." && rm -rf skills-edit-lab
exit
```
