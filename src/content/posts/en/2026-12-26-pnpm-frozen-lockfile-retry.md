---
{
  "language": "en",
  "translationKey": "2026-12-26-pnpm-frozen-lockfile-retry",
  "routeSlug": "2026-12-26-pnpm-frozen-lockfile-retry",
  "title": "Retry the Install and It Passes: pnpm --frozen-lockfile Without a Lockfile",
  "description": "When the lockfile is missing, a frozen install in pnpm 12.30.1 fails but still writes pnpm-lock.yaml, so a retry passes. Compare five versions, see which CI setups are affected, and test checks that catch it.",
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
  "reviewScope": "Ran pnpm 10.34.10, 11.29.1, 12.30.1, 12.31.0 and 13.0.0-alpha.0 on macOS 27.2.1 (Apple M2) with Node.js 24.13.0. CI jobs were simulated with a local Git repository. Linux, Windows, real CI services and workspaces with several packages were not tested.",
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

A CI install failed because the lockfile was missing. Nobody changed anything, `pnpm install --frozen-lockfile` ran a second time, and it passed. With pnpm 12.30.1 this happens because **the failed first run leaves a `pnpm-lock.yaml` behind**. The repository still has no lockfile.

Here is what happened when I ran the same command twice in a folder with no `pnpm-lock.yaml` but with `node_modules` left over from an earlier install.

| pnpm | First run | Second run | Creates a lockfile? |
| --- | --- | --- | --- |
| 10.34.10 | fails | fails | no |
| 11.29.1 | **passes** | passes | **yes** |
| 12.30.1 | fails | **passes** | **yes** |
| 12.31.0 | fails | fails | no |
| 13.0.0-alpha.0 | fails | **passes** | **yes** |

**On pnpm 12, upgrading to 12.31.0 fixes it.** 11.29.1 passes on the first run, so it hides the problem even without a retry. On a new runner with no `node_modules`, on the other hand, all five versions failed every time. CI that starts on a new runner every time and caches only the pnpm store does not have this problem.

The behavior was reported on December 23, 2026 as [pnpm issue #19315](https://github.com/pnpm/pnpm/issues/19315), and the fix shipped in [12.31.0](https://github.com/pnpm/pnpm/releases/tag/v12.31.0) on December 25. When I checked on December 26, neither pnpm 11 nor the 13 alpha had a new release with the fix. I ran everything below that same day on macOS 27.2.1 (Apple M2) with Node.js 24.13.0.

## The cause: a check that writes a file

![What each version does when the lockfile is missing and node_modules is still there. In 11.29.1 the repeat-install check restores the lockfile and exits with code 0 right away. In 12.30.1 and 13.0.0-alpha.0 the check restores the lockfile and the run then fails with a missing lockfile error, but the next run passes with the restored file. 12.31.0 skips the check when the lockfile is missing, so it writes nothing and fails every time.](/assets/img/architecture/2026-12-26-pnpm-frozen-lockfile-retry-en.svg)

Red boxes are installs that passed without a lockfile. The green box is the install that was correctly stopped.

pnpm keeps a copy of the lockfile it installed from in `node_modules/.pnpm/lock.yaml`. Before the full install, it quickly checks whether anything has changed. If `node_modules` matches `package.json` and only `pnpm-lock.yaml` is missing, that check restores the file from the copy. This is convenient for a plain `pnpm install`, but the check also ran under `--frozen-lockfile`. The [documentation](https://pnpm.io/cli/install) says that with this option pnpm does not generate a lockfile and fails if there is none.

- **12.30.1**: the check in [`repeat_install_verdict()`](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/install/run/fast_path.rs#L62) [restores the file](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/optimistic_repeat_install/settle.rs#L31). A frozen install does not stop there. It moves on to the next stage and fails with `ERR_PNPM_NO_LOCKFILE`, after the file has already been written.
- **11.29.1**: [`reportAlreadyUpToDate()`](https://github.com/pnpm/pnpm/blob/v11.29.1/pnpm11/installing/commands/src/installDeps.ts#L226) restores the file and finishes with `Already up to date`. It does not look at whether the install is frozen.
- **12.31.0**: [the fix, PR #19316](https://github.com/pnpm/pnpm/pull/19316), makes a frozen install [skip this check](https://github.com/pnpm/pnpm/blob/v12.31.0/pnpm/crates/package-manager/src/install/run/fast_path.rs#L50) when the lockfile is missing.
- **10.34.10**: `optimisticRepeatInstall`, the setting that turns this check on, defaults to `false`. In 11 and 12 it defaults to `true`.

## Comparing the five versions

You need Node.js 22.13 or later, npm and Git. Put the files below in one folder. `lab.sh` keeps each pnpm and its store, cache and settings inside `/tmp/pnpm-lock-lab-post`, so your usual pnpm is not touched. All five versions take about 330 MB.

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

`compare.sh` creates a new folder for each condition and runs the same command twice.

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

This is the output for 12.30.1. The first two lines are the control, and the next two show the problem.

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

Across all the versions:

- **A lockfile that does not match `package.json`** was rejected with `ERR_PNPM_OUTDATED_LOCKFILE` on both runs in all five versions. Retrying did not make it pass.
- **After I added a dependency to `package.json`**, pnpm did not restore a lockfile from the old `node_modules`. All five versions failed every time.
- **After I moved the project folder**, nothing was restored. pnpm records the absolute path of the project in its install state.
- **With `optimisticRepeatInstall: false`**, which turns the quick check off, 11.29.1, 12.30.1 and 13.0.0-alpha.0 also failed every time. Setting it to `true` in 10.34.10 made the install pass without creating a file.
- With `node_modules` left in place, 10.34.10 printed only `Headless installation requires a pnpm-lock.yaml file`, with no `ERR_PNPM_` code. You can miss it if you search logs by code.

<a id="ci"></a>

## Which CI setups are affected

`ci.sh` simulates CI jobs with a local Git repository. The range in `package.json` stays at `^2.0.0`. Commit 1 locks ms 2.1.2, commit 2 locks 2.1.3, and commit 3 deletes the lockfile. The cache holds `node_modules` from commit 1.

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

This is the output of `bash ci.sh 12.30.1`.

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

Of the six setups without a lockfile, `[1]` to `[6]`, only `[2]` and `[6]` ended up passing with 12.30.1. In both, **`node_modules` was at the same path, and the lockfile written by the first run was still there for the next one**.

| Setup | 12.30.1 | 11.29.1 |
| --- | --- | --- |
| New runner, only the store is cached | fails every time | fails every time |
| `node_modules` restored, retry inside the job | **passes on retry** | **passes on the first run** |
| `node_modules` restored, whole job re-run on a new runner | fails every time | **passes on the first run** |
| `node_modules` restored to a different path | fails every time | fails every time |
| Workspace kept, `git clean -ffdx` before each job | fails every time | fails every time |
| Workspace kept, no cleaning | **passes in the next job** | **passes on the first run** |

12.31.0 failed every time in all six setups. Re-running a job on a GitHub-hosted runner gives you a new virtual machine. That is the third row if you cache `node_modules` and the first row if you cache only the store. [`actions/checkout`](https://github.com/actions/checkout#usage) runs `git clean -ffdx` by default, so a self-hosted runner is closer to the fifth row unless you set `clean: false`.

Passing did not mean the right versions were installed, either. The last committed lockfile points to ms 2.1.3, but `[2]` **passed while still using 2.1.2 from the old cache**. The restored `pnpm-lock.yaml` was identical to `node_modules/.pnpm/lock.yaml`, byte for byte. 13.0.0-alpha.0 writes the file in a new format, so the bytes differ, but the locked version was the same.

<a id="fixes"></a>

## Fixes

### Check that the lockfile is committed

If you can upgrade to 12.31.0, do that first. If you have to stay on 11, or want protection that does not depend on the version, add a check before and after the install.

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

`guard.sh` shows which check catches what.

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

This is the output of `bash guard.sh 12.30.1`.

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

- **`git diff` is not enough.** Git does not track the newly created lockfile, so `git diff --exit-code` ends with 0.
- **`git ls-files` is not enough either.** It misses a committed file that was deleted from the working tree, so `before` also checks that the file exists.
- **`after` uses `git status --porcelain --ignored`.** That also reports a lockfile listed in `.gitignore`. It passes when there is no lockfile at all, though, so it cannot replace `before`.

With `before` in front, both attempts stopped before the install and no file was created. The results were the same with 11.29.1. In GitHub Actions, it would look like this, with `check-lockfile.sh` committed at the repository root first. I have not run this snippet in a real workflow.

```yaml
- run: sh check-lockfile.sh before
- run: pnpm install --frozen-lockfile
- run: sh check-lockfile.sh after
```

If you retry the install, make `before` part of what gets retried. In a workspace with several lockfiles, run the check in each folder, calling the script by its path.

### Cache the store instead of node_modules

`[1]`, which caches only the store, failed every time. [`cache: 'pnpm'` in `actions/setup-node`](https://github.com/actions/setup-node/blob/main/docs/advanced-usage.md) also caches the store, not `node_modules`. According to [its source](https://github.com/actions/setup-node/blob/main/src/cache-restore.ts), it stops with an error when the repository root has no lockfile and `cache-dependency-path` is not set, so the problem shows up before the install.

### If you cannot upgrade yet

With 11.29.1 and 12.30.1, both of these made the install fail every time.

- Set `optimisticRepeatInstall: false` in `pnpm-workspace.yaml`. pnpm then no longer uses the quick check when nothing has changed, so repeat installs can be slower.
- Use `pnpm ci` in CI. According to [its documentation](https://pnpm.io/cli/ci), it checks the lockfile first, removes `node_modules` and then runs a frozen install. 10.34.10 does not implement it and ended with `ERR_PNPM_CI_NOT_IMPLEMENTED`.

<a id="still-passes"></a>

## Two cases that still pass in 12.31.0

**Leaving out `--frozen-lockfile` in CI.** Frozen is the default in CI, so the option looks redundant. But the default in the [documentation](https://pnpm.io/cli/install) is "`true`, if a lockfile is present". When I ran `pnpm install` with `CI=true` and no lockfile, all five versions created one and passed. If you want a missing lockfile to fail, you have to write the option out.

**A project with no dependencies at all.** Even with `--frozen-lockfile`, all five versions created a lockfile and exited with code 0. The fix PR describes this as existing, deliberate behavior. The `before` check above stops both cases.

## Summary

1. Check `pnpm --version`. On pnpm 12, upgrade to 12.31.0 or later.
2. If `git ls-files pnpm-lock.yaml` prints nothing, the lockfile is not committed. Look at `.gitignore` too.
3. If your CI caches `node_modules`, cache the store instead. If it reuses the workspace, run `git clean -ffdx` before each job. In either case, `check-lockfile.sh before` ahead of the install also stops it.

For another tool that reports a failure as success during deployment, see [the post on exit code 0 from Quarkus migrations](/en/posts/2026-12-25-quarkus-flyway-init-exit-code/).

I tested only on macOS. The issue was reported from Debian 12, but I did not run this on Linux, Windows or a real CI service. The project had a single dependency, and I did not check a workspace with several packages. When you are done, clean up with `rm -rf /tmp/pnpm-lock-lab-post`.
