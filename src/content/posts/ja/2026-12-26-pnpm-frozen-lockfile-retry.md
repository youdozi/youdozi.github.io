---
{
  "language": "ja",
  "translationKey": "2026-12-26-pnpm-frozen-lockfile-retry",
  "routeSlug": "2026-12-26-pnpm-frozen-lockfile-retry",
  "title": "インストールを再試行したら通った：pnpm --frozen-lockfileと消えたロックファイル",
  "description": "pnpm 12.30.1はロックファイルがないとfrozenのインストールに失敗しますが、pnpm-lock.yamlを書き出すため再試行が通ります。5つのバージョンを比べ、影響するCI構成と、欠落を見つけるチェックを試します。",
  "categories": [
    "tips"
  ],
  "tags": [
    "pnpm",
    "nodejs",
    "ci",
    "lockfile"
  ],
  "kind": "post",
  "publishedAt": "2026-12-26T15:41:14+09:00",
  "reviewedAt": "2026-12-26",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）とNode.js 24.13.0でpnpm 10.34.10、11.29.1、12.30.1、12.31.0、13.0.0-alpha.0を実行しました。CIの状況はローカルのGitリポジトリで再現しました。Linux、Windows、実際のCIサービス、複数のパッケージがあるワークスペースは試していません。",
  "reviewSources": [
    "https://github.com/pnpm/pnpm/issues/19315",
    "https://github.com/pnpm/pnpm/pull/19316",
    "https://github.com/pnpm/pnpm/releases/tag/v12.31.0",
    "https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/install/run/fast_path.rs",
    "https://github.com/pnpm/pnpm/blob/v11.29.1/pnpm11/installing/commands/src/installDeps.ts",
    "https://pnpm.io/cli/install"
  ]
}
---

CIの依存関係のインストールが、ロックファイルがないというエラーで失敗しました。何も直さずに`pnpm install --frozen-lockfile`をもう一度実行すると、今度は通りました。pnpm 12.30.1でこうなるのは、**失敗した1回目の実行が`pnpm-lock.yaml`を残していくから**です。リポジトリにはロックファイルがないままです。

`pnpm-lock.yaml`がなく、以前インストールした`node_modules`だけが残ったフォルダーで、同じコマンドを2回ずつ実行した結果です。

| pnpm | 1回目 | 2回目 | ロックファイルができるか |
| --- | --- | --- | --- |
| 10.34.10 | 失敗 | 失敗 | いいえ |
| 11.29.1 | **通る** | 通る | **はい** |
| 12.30.1 | 失敗 | **通る** | **はい** |
| 12.31.0 | 失敗 | 失敗 | いいえ |
| 13.0.0-alpha.0 | 失敗 | **通る** | **はい** |

**12系は12.31.0に上げれば解決します。** 11.29.1は1回目から通るため、再試行しなくても問題を見逃します。一方、`node_modules`のない新しいランナーでは、5つのバージョンすべてが毎回失敗しました。毎回新しいランナーで始まり、pnpmのストアだけをキャッシュするCIなら、この問題は起きません。

この動作は2026年12月23日に[pnpmのissue #19315](https://github.com/pnpm/pnpm/issues/19315)として報告され、修正は12月25日公開の[12.31.0](https://github.com/pnpm/pnpm/releases/tag/v12.31.0)に入りました。12月26日に確認した時点で、11系と13アルファには修正を含む新しいバージョンがありませんでした。以下の結果は、同じ日にmacOS 27.2.1（Apple M2）とNode.js 24.13.0で実際に実行したものです。

## 原因：チェックがファイルを書き出す

![ロックファイルがなくnode_modulesが残っているときのバージョン別の流れ。11.29.1は繰り返しの確認がロックファイルを復元し、すぐに終了コード0で終わる。12.30.1と13.0.0-alpha.0はチェックがロックファイルを復元した後、ロックファイルなしのエラーで失敗するが、もう一度実行すると復元されたファイルで通る。12.31.0はロックファイルがなければチェックを飛ばすので、ファイルを作らず毎回失敗する。](/assets/img/architecture/2026-12-26-pnpm-frozen-lockfile-retry-ja.svg)

赤い枠はロックファイルがないのに通った結果、緑の枠は正しく止められた結果です。

pnpmは、インストールに使ったロックファイルの控えを`node_modules/.pnpm/lock.yaml`に置きます。そして本格的なインストールの前に、変更がないかを素早く調べます。`node_modules`が`package.json`と合っていて`pnpm-lock.yaml`だけがない場合、このチェックは控えからファイルを復元します。通常の`pnpm install`なら便利な動作ですが、`--frozen-lockfile`でも実行されていたのが問題でした。[公式ドキュメント](https://pnpm.io/cli/install)によれば、このオプションを付けるとpnpmはロックファイルを生成せず、ロックファイルがなければ失敗します。

- **12.30.1**：[`repeat_install_verdict()`](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/install/run/fast_path.rs#L62)のチェックが[ファイルを復元](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/optimistic_repeat_install/settle.rs#L31)します。frozenのインストールはここで終わらず次の段階に進み、`ERR_PNPM_NO_LOCKFILE`で失敗します。そのときにはもうファイルが書かれています。
- **11.29.1**：[`reportAlreadyUpToDate()`](https://github.com/pnpm/pnpm/blob/v11.29.1/pnpm11/installing/commands/src/installDeps.ts#L226)がファイルを復元し、`Already up to date`で終わります。frozenかどうかは見ていません。
- **12.31.0**：[修正PR #19316](https://github.com/pnpm/pnpm/pull/19316)により、frozenのインストールはロックファイルがなければ[このチェックを飛ばす](https://github.com/pnpm/pnpm/blob/v12.31.0/pnpm/crates/package-manager/src/install/run/fast_path.rs#L50)ようになりました。
- **10.34.10**：このチェックを有効にする`optimisticRepeatInstall`の既定値が`false`です。11と12では`true`です。

## 5つのバージョンを比べる

Node.js 22.13以降、npm、Gitが必要です。以下のファイルを1つのフォルダーにまとめてください。`lab.sh`は各pnpmとそのストア、キャッシュ、設定をすべて`/tmp/pnpm-lock-lab-post`の中に置くので、普段使っているpnpmは変わりません。5つのバージョンで約330MBを使います。

`lab.sh`

```bash
#!/bin/bash
# Shared helpers. pnpm, its store, cache and settings all stay inside $LAB.
set -euo pipefail
LAB="${LAB:-/tmp/pnpm-lock-lab-post}"
NODE_BIN="$(dirname "$(node -p process.execPath)")"
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.com
export GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.com

# Runs a command with an empty environment and a HOME of its own per version.
isolated() { env -i PATH="$NODE_BIN:/usr/bin:/bin" HOME="$LAB/home/$V" ${CI_MODE:+CI=true} "$@"; }
pnpm() { isolated "$LAB/tools/$V/node_modules/.bin/pnpm" "$@"; }

get_pnpm() { # downloads pnpm $V and stops if another version answers
  mkdir -p "$LAB/home/$V" "$LAB/tools/$V"
  [ -d "$LAB/tools/$V/node_modules/pnpm" ] ||
    isolated npm install --loglevel=error --no-update-notifier --no-audit --no-fund --prefix "$LAB/tools/$V" "pnpm@$V" > /dev/null
  [ "$(cd "$LAB" && pnpm --version)" = "$V" ]
}

# Runs pnpm once and prints: exit code, error code, whether pnpm-lock.yaml exists.
try() {
  local out code=0 error lock=no
  out="$(pnpm "$@" 2>&1)" || code=$?
  error="$(grep -o 'ERR_PNPM_[A-Z_]*' <<<"$out" | head -1 || true)"
  if [ -z "$error" ] && [ "$code" != 0 ]; then error='(no error code)'; fi
  if [ -f pnpm-lock.yaml ]; then lock=yes; fi
  printf 'exit %s %-27s lockfile: %s' "$code" "$error" "$lock"
}
```

`compare.sh`は条件ごとに新しいフォルダーを作り、同じコマンドを2回実行します。

```bash
#!/bin/bash
# Usage: bash compare.sh [version ...]
cd "$(dirname "$0")" && source ./lab.sh
[ $# -gt 0 ] || set -- 10.34.10 11.29.1 12.30.1 12.31.0 13.0.0-alpha.0
MS='{"name":"repro","version":"1.0.0","dependencies":{"ms":"^2.0.0"}}'
MORE='{"name":"repro","version":"1.0.0","dependencies":{"ms":"^2.0.0","is-number":"^7.0.0"}}'
EMPTY='{"name":"repro","version":"1.0.0"}'

project() { # a new folder that has been installed once
  local dir="$LAB/work/$V/$1"
  rm -rf "$dir" "$dir-moved" && mkdir -p "$dir" && cd "$dir"
  echo "$MS" > package.json
  if [ -n "${2:-}" ]; then echo "$2" > pnpm-workspace.yaml; fi
  pnpm install > /dev/null 2>&1
}
twice() {
  local label="$1"; shift
  printf '  %-42s 1st %s\n' "$label" "$(try "$@")"
  printf '  %-42s 2nd %s\n' '' "$(try "$@")"
}

all_cases() {
  get_pnpm
  echo "pnpm $(cd "$LAB" && pnpm --version)"
  project a; twice 'lockfile present' install --frozen-lockfile
  project b; rm pnpm-lock.yaml; twice 'no lockfile, node_modules kept' install --frozen-lockfile
  project c; rm -r pnpm-lock.yaml node_modules; twice 'no lockfile, no node_modules' install --frozen-lockfile
  project d; echo "$MORE" > package.json; twice 'lockfile does not match package.json' install --frozen-lockfile
  project e; rm pnpm-lock.yaml; echo "$MORE" > package.json
  twice 'no lockfile, package.json changed' install --frozen-lockfile
  project f; rm pnpm-lock.yaml; mv "$PWD" "$PWD-moved"; cd "$PWD-moved"
  twice 'no lockfile, project folder moved' install --frozen-lockfile
  project g 'optimisticRepeatInstall: false'; rm pnpm-lock.yaml
  twice 'no lockfile, optimisticRepeatInstall false' install --frozen-lockfile
  project h 'optimisticRepeatInstall: true'; rm pnpm-lock.yaml
  twice 'no lockfile, optimisticRepeatInstall true' install --frozen-lockfile
  project i; rm pnpm-lock.yaml; twice 'no lockfile, pnpm ci' ci
  project j; rm pnpm-lock.yaml; CI_MODE=1 twice 'no lockfile, CI=true, no --frozen-lockfile' install
  project k; rm -r pnpm-lock.yaml node_modules; echo "$EMPTY" > package.json
  twice 'no dependencies, nothing installed' install --frozen-lockfile
}

mkdir -p "$LAB/out"
pids=(); failed=0
for V in "$@"; do (all_cases > "$LAB/out/$V.txt" 2>&1) & pids+=($!); done
for pid in "${pids[@]}"; do wait "$pid" || failed=1; done
for V in "$@"; do cat "$LAB/out/$V.txt"; done
exit "$failed"
```

```sh
bash compare.sh
```

12.30.1の出力です。最初の2行が対照群で、次の2行が問題の動作です。

```text
pnpm 12.30.1
  lockfile present                           1st exit 0                             lockfile: yes
                                             2nd exit 0                             lockfile: yes
  no lockfile, node_modules kept             1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: yes
                                             2nd exit 0                             lockfile: yes
  no lockfile, no node_modules               1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
                                             2nd exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  lockfile does not match package.json       1st exit 1 ERR_PNPM_OUTDATED_LOCKFILE  lockfile: yes
                                             2nd exit 1 ERR_PNPM_OUTDATED_LOCKFILE  lockfile: yes
  no lockfile, package.json changed          1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
                                             2nd exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  no lockfile, project folder moved          1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
                                             2nd exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  no lockfile, optimisticRepeatInstall false 1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
                                             2nd exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  no lockfile, optimisticRepeatInstall true  1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: yes
                                             2nd exit 0                             lockfile: yes
  no lockfile, pnpm ci                       1st exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
                                             2nd exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  no lockfile, CI=true, no --frozen-lockfile 1st exit 0                             lockfile: yes
                                             2nd exit 0                             lockfile: yes
  no dependencies, nothing installed         1st exit 0                             lockfile: yes
                                             2nd exit 0                             lockfile: yes
```

ほかのバージョンも含めて比べると、次のとおりです。

- **`package.json`と合わないロックファイル**は、5つのバージョンすべてが2回とも`ERR_PNPM_OUTDATED_LOCKFILE`で拒否しました。再試行しても通りません。
- **`package.json`に依存関係を追加した後**は、古い`node_modules`からロックファイルを復元しませんでした。5つのバージョンすべてが毎回失敗しました。
- **プロジェクトのフォルダーを移動すると**復元されませんでした。pnpmがインストールの状態にプロジェクトの絶対パスを記録しているためです。
- **`optimisticRepeatInstall: false`でこの簡易チェックを無効にすると**、11.29.1、12.30.1、13.0.0-alpha.0も毎回失敗しました。逆に10.34.10で`true`にすると、ファイルを作らずに通りました。
- `node_modules`が残っているとき、10.34.10は`ERR_PNPM_`のコードなしで`Headless installation requires a pnpm-lock.yaml file`とだけ出力しました。ログをコードで検索していると見逃すかもしれません。

<a id="ci"></a>

## どんなCIで起きるか

`ci.sh`はローカルのGitリポジトリでCIジョブをまねます。`package.json`の範囲はずっと`^2.0.0`で、コミット1はms 2.1.2を、コミット2は2.1.3を固定します。コミット3でロックファイルが削除されます。キャッシュにはコミット1の`node_modules`が入っています。

```bash
#!/bin/bash
# Usage: bash ci.sh [version]   Simulates CI jobs with a local Git repository.
cd "$(dirname "$0")" && source ./lab.sh
V="${1:-12.30.1}"
get_pnpm
ROOT="$LAB/ci/$V"; REPO="$ROOT/repo"; CACHE="$ROOT/cache"; WS="$ROOT/workspace"
rm -rf "$ROOT" && mkdir -p "$REPO" "$CACHE"
manifest() { echo "{\"name\":\"app\",\"version\":\"1.0.0\",\"dependencies\":{\"ms\":\"$1\"}}" > package.json; }
commit() { git add -A && git commit -qm "$1"; }

# package.json keeps ^2.0.0. Commit 1 locks ms 2.1.2, commit 2 locks 2.1.3,
# commit 3 deletes the lockfile.
cd "$REPO" && git init -q -b main && echo node_modules > .gitignore
manifest 2.1.2; pnpm install > /dev/null 2>&1
manifest '^2.0.0'; pnpm install > /dev/null 2>&1; commit 'lock ms 2.1.2'
pnpm update --no-save ms@2.1.3 > /dev/null 2>&1; commit 'lock ms 2.1.3'
git rm -q pnpm-lock.yaml; commit 'delete the lockfile'

clone() { cd "$ROOT"; rm -rf "$WS" "$WS-other"; git clone -q "$REPO" "${1:-$WS}"; cd "${1:-$WS}"; }
restore() { cp -Rp "$CACHE/node_modules" .; }
install() {
  printf '  %-6s %s' "$1" "$(try install --frozen-lockfile)"
  if [ -d node_modules/ms ]; then printf '  ms %s' "$(node -p 'require("./node_modules/ms/package.json").version')"; fi
  echo
}

echo "pnpm $V"
clone; git checkout -q HEAD~2
echo '[0] build of commit 1; its node_modules goes into the cache'; install 'try 1'
cp -Rp node_modules "$CACHE/"

echo '[1] commit 3, new machine, only the pnpm store is cached'
clone; install 'try 1'; install 'try 2'
echo '[2] commit 3, new machine, node_modules restored, retry inside the job'
clone; restore; install 'try 1'
if cmp -s pnpm-lock.yaml node_modules/.pnpm/lock.yaml; then echo '  new pnpm-lock.yaml = node_modules/.pnpm/lock.yaml'; fi
echo "  last committed lockfile: $(git show HEAD~1:pnpm-lock.yaml | grep -o 'ms@[0-9.]*' | head -1)"
install 'try 2'
echo '[3] same as 2, but the job is re-run on another new machine'
clone; restore; install 'job 1'; clone; restore; install 'job 2'
echo '[4] same as 2, but the checkout path differs from the cached one'
clone "$WS-other"; restore; install 'try 1'; install 'try 2'
echo '[5] kept workspace, git clean -ffdx before each job'
clone; restore; git clean -qffdx; install 'job 1'; git clean -qffdx; install 'job 2'
echo '[6] kept workspace, no cleaning between jobs'
clone; restore; install 'job 1'; install 'job 2'
```

`bash ci.sh 12.30.1`の出力です。

```text
pnpm 12.30.1
[0] build of commit 1; its node_modules goes into the cache
  try 1  exit 0                             lockfile: yes  ms 2.1.2
[1] commit 3, new machine, only the pnpm store is cached
  try 1  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  try 2  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
[2] commit 3, new machine, node_modules restored, retry inside the job
  try 1  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: yes  ms 2.1.2
  new pnpm-lock.yaml = node_modules/.pnpm/lock.yaml
  last committed lockfile: ms@2.1.3
  try 2  exit 0                             lockfile: yes  ms 2.1.2
[3] same as 2, but the job is re-run on another new machine
  job 1  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: yes  ms 2.1.2
  job 2  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: yes  ms 2.1.2
[4] same as 2, but the checkout path differs from the cached one
  try 1  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no  ms 2.1.2
  try 2  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no  ms 2.1.2
[5] kept workspace, git clean -ffdx before each job
  job 1  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
  job 2  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: no
[6] kept workspace, no cleaning between jobs
  job 1  exit 1 ERR_PNPM_NO_LOCKFILE        lockfile: yes  ms 2.1.2
  job 2  exit 0                             lockfile: yes  ms 2.1.2
```

ロックファイルのない`[1]`〜`[6]`のうち、12.30.1で最終的に通ったのは`[2]`と`[6]`だけです。共通するのは、**`node_modules`が同じパスにあり、1回目の実行が書いたロックファイルが次の実行まで残っていた**ことです。

| 構成 | 12.30.1 | 11.29.1 |
| --- | --- | --- |
| ストアだけをキャッシュした新しいランナー | 毎回失敗 | 毎回失敗 |
| `node_modules`を復元し、ジョブの中で再試行 | **再試行で通る** | **最初から通る** |
| `node_modules`を復元し、新しいランナーでジョブ全体を再実行 | 毎回失敗 | **最初から通る** |
| `node_modules`を別のパスに復元 | 毎回失敗 | 毎回失敗 |
| 作業フォルダーを維持し、ジョブごとに`git clean -ffdx` | 毎回失敗 | 毎回失敗 |
| 作業フォルダーを維持し、クリーンアップしない | **次のジョブで通る** | **最初から通る** |

12.31.0は6つの構成すべてで毎回失敗しました。GitHubが提供するランナーでジョブを再実行すると新しい仮想マシンになります。`node_modules`をキャッシュしていれば3行目、ストアだけなら1行目に当たります。[`actions/checkout`](https://github.com/actions/checkout#usage)は既定で`git clean -ffdx`を実行するため、セルフホストランナーでも`clean: false`にしていなければ5行目に近い動きです。

通ったインストールが正しいわけでもありません。最後にコミットされたロックファイルはms 2.1.3を指しているのに、`[2]`は**古いキャッシュの2.1.2を使ったまま通りました**。復元された`pnpm-lock.yaml`は、`node_modules/.pnpm/lock.yaml`とバイト単位で同じでした。13.0.0-alpha.0は新しい形式で書くためバイト列は異なりますが、固定したバージョンは同じでした。

<a id="fixes"></a>

## 対策

### ロックファイルがコミットされているか確かめる

12.31.0に上げられるなら、まず上げます。11にとどまる必要がある場合や、バージョンに関係なく防ぎたい場合は、インストールの前後にチェックを置きます。

`check-lockfile.sh`

```sh
#!/bin/sh
# Usage: sh check-lockfile.sh before|after   Run it next to pnpm-lock.yaml.
f=pnpm-lock.yaml
case "$1" in
before)
  git rev-parse --git-dir > /dev/null || exit 1 # Git prints its own error
  git ls-files --error-unmatch "$f" > /dev/null 2>&1 || { echo "$f is not tracked by Git" >&2; exit 1; }
  [ -f "$f" ] || { echo "$f is missing from the working tree" >&2; exit 1; } ;;
after)
  # --ignored also reports the file when .gitignore hides it.
  changed="$(git status --porcelain --ignored -- "$f")" || exit 1
  [ -z "$changed" ] || { echo "the install left a change: $changed" >&2; exit 1; } ;;
*) echo 'usage: check-lockfile.sh before|after' >&2; exit 2 ;;
esac
```

`guard.sh`で、どのチェックが何を見つけるかを確かめます。

```bash
#!/bin/bash
# Usage: bash guard.sh [version]   Which check notices which state?
HERE="$(cd "$(dirname "$0")" && pwd)"
source "$HERE/lab.sh"
V="${1:-12.30.1}"
get_pnpm
repo() { # a committed project; $1 = extra .gitignore line
  rm -rf "$LAB/guard/$V" && mkdir -p "$LAB/guard/$V" && cd "$LAB/guard/$V" && git init -q -b main
  printf 'node_modules\n%s\n' "${1:-}" > .gitignore
  echo '{"name":"app","version":"1.0.0","dependencies":{"ms":"^2.0.0"}}' > package.json
  pnpm install > /dev/null 2>&1
  git add -A && git commit -qm init
}
code() { local c=0; "$@" > /dev/null 2>&1 || c=$?; echo "$c"; }
row() {
  printf '%-42s %-9s %-9s %-7s %s\n' "$1" "$(code git ls-files --error-unmatch pnpm-lock.yaml)" \
    "$(code git diff --exit-code)" "$(code sh "$HERE/check-lockfile.sh" before)" \
    "$(code sh "$HERE/check-lockfile.sh" after)"
}

echo "pnpm $V, exit codes (0 = nothing noticed)"
printf '%-42s %-9s %-9s %-7s %s\n' state ls-files 'git diff' before after
repo; row 'committed and unchanged'
repo; git rm -q pnpm-lock.yaml; git commit -qm 'delete it'
row 'not committed, before the install'
pnpm install --frozen-lockfile > /dev/null 2>&1 || true
row 'not committed, after the failed install'
repo pnpm-lock.yaml; pnpm install --frozen-lockfile > /dev/null 2>&1 || true
rm pnpm-lock.yaml; pnpm install --frozen-lockfile > /dev/null 2>&1 || true
row 'listed in .gitignore, after the install'
repo; rm pnpm-lock.yaml; row 'committed, deleted from the working tree'
repo; echo '# edited' >> pnpm-lock.yaml; row 'committed, then modified'

echo 'check first, then install, twice'
repo; git rm -q pnpm-lock.yaml; git commit -qm 'delete it'
for n in 1 2; do
  c=0; { sh "$HERE/check-lockfile.sh" before && pnpm install --frozen-lockfile; } || c=$?
  echo "  try $n: exit $c, files: $(ls | xargs)"
done
```

`bash guard.sh 12.30.1`の出力です。

```text
pnpm 12.30.1, exit codes (0 = nothing noticed)
state                                      ls-files  git diff  before  after
committed and unchanged                    0         0         0       0
not committed, before the install          1         0         1       0
not committed, after the failed install    1         0         1       1
listed in .gitignore, after the install    1         0         1       1
committed, deleted from the working tree   0         1         1       1
committed, then modified                   0         1         0       1
check first, then install, twice
pnpm-lock.yaml is not tracked by Git
  try 1: exit 1, files: node_modules package.json
pnpm-lock.yaml is not tracked by Git
  try 2: exit 1, files: node_modules package.json
```

- **`git diff`だけでは足りません。** 新しくできたロックファイルはGitの追跡対象ではないため、`git diff --exit-code`は0で終わります。
- **`git ls-files`だけでも足りません。** コミット済みのファイルを作業ツリーから消した場合を見逃します。そのため`before`はファイルがあるかどうかも調べます。
- **`after`は`git status --porcelain --ignored`を使います。** `.gitignore`に書かれたロックファイルも表示されます。ただし、ロックファイルがまったくなければ通るので、`before`の代わりにはなりません。

`before`を先に実行すると、2回ともインストールの前で止まり、ファイルもできませんでした。11.29.1でも結果は同じでした。GitHub Actionsなら次のように書きます。先に`check-lockfile.sh`をリポジトリのルートにコミットしておきます。この断片は実際のワークフローでは実行していません。

```yaml
- run: sh check-lockfile.sh before
- run: pnpm install --frozen-lockfile
- run: sh check-lockfile.sh after
```

再試行を使うなら、`before`も一緒に再試行されるようにまとめてください。ロックファイルが複数あるワークスペースでは、フォルダーごとにスクリプトのパスを指定して実行します。

### node_modulesではなくストアをキャッシュする

ストアだけをキャッシュした`[1]`は毎回失敗しました。[`actions/setup-node`の`cache: 'pnpm'`](https://github.com/actions/setup-node/blob/main/docs/advanced-usage.md)も、`node_modules`ではなくストアをキャッシュします。[ソース](https://github.com/actions/setup-node/blob/main/src/cache-restore.ts)を見ると、`cache-dependency-path`を指定しておらず、リポジトリのルートにロックファイルがなければエラーで終わるので、インストールの前に問題が表面化します。

### すぐにバージョンを上げられない場合

11.29.1と12.30.1では、次のどちらの方法でも毎回失敗するようになりました。

- `pnpm-workspace.yaml`に`optimisticRepeatInstall: false`と書きます。変更がないときも簡易チェックを使わなくなるので、繰り返しのインストールは遅くなる可能性があります。
- CIで`pnpm ci`を使います。[ドキュメント](https://pnpm.io/cli/ci)によれば、先にロックファイルを確認し、`node_modules`を消してからfrozenのインストールを行います。10.34.10には実装されておらず、`ERR_PNPM_CI_NOT_IMPLEMENTED`で終わりました。

<a id="still-passes"></a>

## 12.31.0でも通る2つのケース

**CIで`--frozen-lockfile`を省略した場合。** CIではfrozenが既定なので、オプションは要らないと思いがちです。しかし[ドキュメント](https://pnpm.io/cli/install)の既定値は「ロックファイルがあれば`true`」です。`CI=true`でロックファイルなしに`pnpm install`を実行すると、5つのバージョンすべてがロックファイルを作って通りました。ロックファイルがないときに失敗させたいなら、オプションを明記する必要があります。

**依存関係が1つもないプロジェクト。** `--frozen-lockfile`を付けても、5つのバージョンすべてがロックファイルを作り、終了コード0で終わりました。修正PRは、これを意図した既存の動作だと説明しています。どちらのケースも、先ほどの`before`のチェックで止められます。

## まとめ

1. `pnpm --version`を確認し、12系なら12.31.0以降に上げます。
2. `git ls-files pnpm-lock.yaml`が何も出力しなければ、ロックファイルはコミットされていません。`.gitignore`も確認します。
3. CIが`node_modules`をキャッシュしているなら、ストアのキャッシュに変えます。作業フォルダーを使い回しているなら、ジョブごとに`git clean -ffdx`を実行します。どちらの場合も、インストールの前に`check-lockfile.sh before`を置けば止められます。

失敗を成功として報告するツールをデプロイの段階で見分ける方法は、[Quarkusのマイグレーションが返す終了コード0の記事](/ja/posts/2026-12-25-quarkus-flyway-init-exit-code/)でも扱っています。

試したのはmacOSだけです。issueの報告環境はDebian 12でしたが、私はLinux、Windows、実際のCIサービスでは実行していません。依存関係が1つだけのプロジェクトなので、複数のパッケージがあるワークスペースも確認していません。実験が終わったら`rm -rf /tmp/pnpm-lock-lab-post`で片付けます。
