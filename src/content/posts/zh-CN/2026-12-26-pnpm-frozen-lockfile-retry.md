---
{
  "language": "zh-CN",
  "translationKey": "2026-12-26-pnpm-frozen-lockfile-retry",
  "routeSlug": "2026-12-26-pnpm-frozen-lockfile-retry",
  "title": "重试一次安装就通过了：pnpm --frozen-lockfile 与丢失的锁文件",
  "description": "缺少锁文件时，pnpm 12.30.1 的 frozen 安装虽然失败，却会写出 pnpm-lock.yaml，于是重试就能通过。本文比较五个版本，说明哪些 CI 配置受影响，并测试能发现锁文件缺失的检查。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）和 Node.js 24.13.0 上运行了 pnpm 10.34.10、11.29.1、12.30.1、12.31.0 和 13.0.0-alpha.0。CI 场景用本地 Git 仓库模拟。没有测试 Linux、Windows、真实的 CI 服务和包含多个包的工作区。",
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

CI 安装依赖时因为缺少锁文件而失败。什么都没改，再执行一次 `pnpm install --frozen-lockfile`，却通过了。在 pnpm 12.30.1 中，原因是**失败的第一次运行留下了一个 `pnpm-lock.yaml`**。仓库里仍然没有锁文件。

下面是在没有 `pnpm-lock.yaml`、只剩以前安装的 `node_modules` 的文件夹里，把同一条命令执行两次的结果。

| pnpm | 第一次 | 第二次 | 是否生成锁文件 |
| --- | --- | --- | --- |
| 10.34.10 | 失败 | 失败 | 否 |
| 11.29.1 | **通过** | 通过 | **是** |
| 12.30.1 | 失败 | **通过** | **是** |
| 12.31.0 | 失败 | 失败 | 否 |
| 13.0.0-alpha.0 | 失败 | **通过** | **是** |

**使用 12.x 时，升级到 12.31.0 即可解决。** 11.29.1 第一次就通过，即使不重试也会漏掉问题。相反，在没有 `node_modules` 的新运行器上，五个版本每次都失败。每次都从新运行器开始、并且只缓存 pnpm store 的 CI 不会遇到这个问题。

这个行为于 2026 年 12 月 23 日以 [pnpm issue #19315](https://github.com/pnpm/pnpm/issues/19315) 报告，修复包含在 12 月 25 日发布的 [12.31.0](https://github.com/pnpm/pnpm/releases/tag/v12.31.0) 中。我在 12 月 26 日查看时，11.x 和 13 alpha 都还没有包含修复的新版本。下面的结果是我当天在 macOS 27.2.1（Apple M2）和 Node.js 24.13.0 上实际运行得到的。

## 原因：检查步骤写出了文件

![锁文件缺失而 node_modules 仍在时各版本的流程。11.29.1 的重复安装检查会恢复锁文件，并立即以退出码 0 结束。12.30.1 和 13.0.0-alpha.0 的检查恢复锁文件后，本次运行因缺少锁文件而失败，但再次运行时会用恢复的文件通过。12.31.0 在锁文件缺失时跳过检查，不写文件，每次都失败。](/assets/img/architecture/2026-12-26-pnpm-frozen-lockfile-retry-zh-CN.svg)

红色方框表示没有锁文件却通过了，绿色方框表示被正确拦下。

pnpm 会把安装时所用锁文件的副本放在 `node_modules/.pnpm/lock.yaml`，并在正式安装之前快速检查有没有变化。如果 `node_modules` 与 `package.json` 一致，只缺 `pnpm-lock.yaml`，这个检查就会用副本恢复该文件。对普通的 `pnpm install` 来说这很方便，问题在于使用 `--frozen-lockfile` 时它也会执行。[官方文档](https://pnpm.io/cli/install)说明，启用该选项后 pnpm 不会生成锁文件，没有锁文件时会失败。

- **12.30.1**：[`repeat_install_verdict()`](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/install/run/fast_path.rs#L62) 中的检查会[恢复文件](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/optimistic_repeat_install/settle.rs#L31)。frozen 安装不会在这里结束，而是进入下一阶段，以 `ERR_PNPM_NO_LOCKFILE` 失败。这时文件已经写好了。
- **11.29.1**：[`reportAlreadyUpToDate()`](https://github.com/pnpm/pnpm/blob/v11.29.1/pnpm11/installing/commands/src/installDeps.ts#L226) 恢复文件后以 `Already up to date` 结束，并不判断是否为 frozen 安装。
- **12.31.0**：[修复 PR #19316](https://github.com/pnpm/pnpm/pull/19316) 让 frozen 安装在缺少锁文件时[跳过这个检查](https://github.com/pnpm/pnpm/blob/v12.31.0/pnpm/crates/package-manager/src/install/run/fast_path.rs#L50)。
- **10.34.10**：启用该检查的 `optimisticRepeatInstall` 默认为 `false`，在 11 和 12 中默认为 `true`。

## 比较五个版本

需要 Node.js 22.13 或更高版本、npm 和 Git。把下面的文件放在同一个文件夹里。`lab.sh` 把每个 pnpm 及其 store、缓存和设置都放在 `/tmp/pnpm-lock-lab-post` 中，不会改动你平时使用的 pnpm。五个版本共占用约 330 MB。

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

`compare.sh` 为每种条件新建一个文件夹，并把同一条命令执行两次。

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

这是 12.30.1 的输出。前两行是对照组，接下来两行就是有问题的行为。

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

再看其他版本：

- **锁文件与 `package.json` 不一致**时，五个版本两次都以 `ERR_PNPM_OUTDATED_LOCKFILE` 拒绝，重试也不会通过。
- **在 `package.json` 中新增依赖后**，pnpm 没有从旧的 `node_modules` 恢复锁文件，五个版本每次都失败。
- **移动项目文件夹后**没有恢复，因为 pnpm 会在安装状态中记录项目的绝对路径。
- **用 `optimisticRepeatInstall: false`** 关闭快速检查后，11.29.1、12.30.1 和 13.0.0-alpha.0 也每次都失败。反过来，在 10.34.10 中设为 `true` 后，安装会直接通过，但不生成文件。
- `node_modules` 还在时，10.34.10 只输出 `Headless installation requires a pnpm-lock.yaml file`，没有 `ERR_PNPM_` 错误码。如果按错误码搜索日志，可能会漏掉。

<a id="ci"></a>

## 哪些 CI 会受影响

`ci.sh` 用本地 Git 仓库模拟 CI 作业。`package.json` 中的范围始终是 `^2.0.0`，提交 1 锁定 ms 2.1.2，提交 2 锁定 2.1.3，提交 3 删除锁文件。缓存中存放的是提交 1 的 `node_modules`。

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

这是 `bash ci.sh 12.30.1` 的输出。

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

在没有锁文件的 `[1]` 到 `[6]` 中，12.30.1 最后通过的只有 `[2]` 和 `[6]`。它们的共同点是：**`node_modules` 位于同一路径，而且第一次运行写出的锁文件保留到了下一次运行**。

| 配置 | 12.30.1 | 11.29.1 |
| --- | --- | --- |
| 只缓存 store 的新运行器 | 每次失败 | 每次失败 |
| 恢复 `node_modules`，在作业内重试 | **重试时通过** | **第一次就通过** |
| 恢复 `node_modules`，在新运行器上重跑整个作业 | 每次失败 | **第一次就通过** |
| 把 `node_modules` 恢复到其他路径 | 每次失败 | 每次失败 |
| 保留工作目录，每个作业前执行 `git clean -ffdx` | 每次失败 | 每次失败 |
| 保留工作目录，不做清理 | **下一个作业通过** | **第一次就通过** |

12.31.0 在六种配置下每次都失败。在 GitHub 托管的运行器上重跑作业会得到新的虚拟机。如果缓存了 `node_modules`，对应第三行；如果只缓存 store，对应第一行。[`actions/checkout`](https://github.com/actions/checkout#usage) 默认执行 `git clean -ffdx`，所以即使是自托管运行器，只要没有设置 `clean: false`，就更接近第五行。

安装通过也不代表装对了。最后一次提交的锁文件指向 ms 2.1.3，而 `[2]` **仍然使用旧缓存里的 2.1.2 并通过**。恢复出的 `pnpm-lock.yaml` 与 `node_modules/.pnpm/lock.yaml` 逐字节相同。13.0.0-alpha.0 会改用新格式写入，所以字节不同，但锁定的版本相同。

<a id="fixes"></a>

## 对策

### 确认锁文件已经提交

如果能升级到 12.31.0，请先升级。如果必须留在 11，或者希望不依赖版本来防止这个问题，就在安装前后各加一次检查。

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

用 `guard.sh` 确认每种检查能发现什么。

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

这是 `bash guard.sh 12.30.1` 的输出。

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

- **只用 `git diff` 不够。** 新生成的锁文件没有被 Git 跟踪，所以 `git diff --exit-code` 的退出码仍为 0。
- **只用 `git ls-files` 也不够。** 它发现不了已提交的文件在工作区被删除的情况，所以 `before` 还会检查文件是否存在。
- **`after` 使用 `git status --porcelain --ignored`。** 写在 `.gitignore` 中的锁文件也会列出。不过完全没有锁文件时它会通过，因此不能代替 `before`。

先执行 `before` 后，两次都在安装前停止，也没有生成文件。11.29.1 的结果相同。在 GitHub Actions 中可以这样写。需要先把 `check-lockfile.sh` 提交到仓库根目录。这个片段没有在真实的工作流中运行过。

```yaml
- run: sh check-lockfile.sh before
- run: pnpm install --frozen-lockfile
- run: sh check-lockfile.sh after
```

如果使用重试，要让 `before` 也包含在重试范围内。如果工作区中有多个锁文件，请在每个文件夹中用脚本的路径来执行。

### 缓存 store，而不是 node_modules

只缓存 store 的 `[1]` 每次都失败。[`actions/setup-node` 的 `cache: 'pnpm'`](https://github.com/actions/setup-node/blob/main/docs/advanced-usage.md) 缓存的也是 store，而不是 `node_modules`。从[源码](https://github.com/actions/setup-node/blob/main/src/cache-restore.ts)看，在没有设置 `cache-dependency-path` 且仓库根目录没有锁文件时，它会报错退出，因此问题在安装之前就会暴露。

### 暂时无法升级时

在 11.29.1 和 12.30.1 中，下面两种方法都能让安装每次失败。

- 在 `pnpm-workspace.yaml` 中设置 `optimisticRepeatInstall: false`。没有变化时也不再使用快速检查，因此重复安装可能变慢。
- 在 CI 中使用 `pnpm ci`。根据[文档](https://pnpm.io/cli/ci)，它先检查锁文件，再删除 `node_modules`，然后执行 frozen 安装。10.34.10 没有实现这个命令，以 `ERR_PNPM_CI_NOT_IMPLEMENTED` 结束。

<a id="still-passes"></a>

## 在 12.31.0 中仍会通过的两种情况

**在 CI 中省略 `--frozen-lockfile`。** CI 中默认就是 frozen，所以容易觉得可以省略这个选项。但[文档](https://pnpm.io/cli/install)中的默认值是“存在锁文件时为 `true`”。在 `CI=true` 且没有锁文件的情况下执行 `pnpm install`，五个版本都生成了锁文件并通过。想让缺少锁文件时失败，就必须明确写上这个选项。

**完全没有依赖的项目。** 即使加上 `--frozen-lockfile`，五个版本也都生成了锁文件，并以退出码 0 结束。修复 PR 说明这是有意保留的原有行为。这两种情况都可以用前面的 `before` 检查拦住。

## 小结

1. 查看 `pnpm --version`，如果是 12.x，就升级到 12.31.0 或更高版本。
2. 如果 `git ls-files pnpm-lock.yaml` 没有任何输出，说明锁文件没有提交。同时检查 `.gitignore`。
3. 如果 CI 缓存 `node_modules`，请改为缓存 store。如果复用工作目录，请在每个作业前执行 `git clean -ffdx`。无论哪种情况，在安装前执行 `check-lockfile.sh before` 也能拦住。

关于在部署阶段识别把失败报告为成功的工具，也可以参考[讨论 Quarkus 迁移退出码 0 的文章](/zh-CN/posts/2026-12-25-quarkus-flyway-init-exit-code/)。

我只在 macOS 上做了测试。issue 的报告环境是 Debian 12，但我没有在 Linux、Windows 和真实的 CI 服务上运行。测试项目只有一个依赖，也没有验证包含多个包的工作区。实验结束后，用 `rm -rf /tmp/pnpm-lock-lab-post` 清理。
