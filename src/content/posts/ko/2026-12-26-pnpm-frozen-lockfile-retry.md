---
{
  "language": "ko",
  "translationKey": "2026-12-26-pnpm-frozen-lockfile-retry",
  "routeSlug": "2026-12-26-pnpm-frozen-lockfile-retry",
  "title": "설치를 재시도했더니 통과했다: pnpm --frozen-lockfile과 사라진 락파일",
  "description": "pnpm 12.30.1은 락파일이 없으면 frozen 설치에 실패하면서도 pnpm-lock.yaml을 만들어, 재시도가 통과합니다. 다섯 버전을 비교하고 영향받는 CI 구성과 락파일 누락을 잡는 검사를 시험합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2)과 Node.js 24.13.0에서 pnpm 10.34.10, 11.29.1, 12.30.1, 12.31.0, 13.0.0-alpha.0을 실행했습니다. CI 상황은 로컬 Git 저장소로 재현했습니다. Linux, Windows, 실제 CI 서비스, 여러 패키지가 있는 워크스페이스는 시험하지 않았습니다.",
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

CI의 의존성 설치가 락파일이 없다는 오류로 실패했습니다. 아무것도 고치지 않고 `pnpm install --frozen-lockfile`을 한 번 더 실행했더니 통과했습니다. pnpm 12.30.1에서는 **실패한 첫 실행이 `pnpm-lock.yaml`을 만들어 놓기 때문**에 이런 일이 생깁니다. 저장소에는 여전히 락파일이 없습니다.

`pnpm-lock.yaml`은 없고 예전에 설치한 `node_modules`만 남은 폴더에서, 같은 명령을 두 번씩 실행한 결과입니다.

| pnpm | 첫 실행 | 두 번째 실행 | 락파일이 생기나 |
| --- | --- | --- | --- |
| 10.34.10 | 실패 | 실패 | 아니요 |
| 11.29.1 | **통과** | 통과 | **예** |
| 12.30.1 | 실패 | **통과** | **예** |
| 12.31.0 | 실패 | 실패 | 아니요 |
| 13.0.0-alpha.0 | 실패 | **통과** | **예** |

**12 계열은 12.31.0으로 올리면 해결됩니다.** 11.29.1은 첫 실행부터 통과해 재시도 없이도 문제를 놓칩니다. 반대로 `node_modules`가 없는 새 러너에서는 다섯 버전 모두 매번 실패했습니다. 매번 새 러너에서 시작하고 pnpm 스토어만 캐시하는 CI라면 이 문제를 겪지 않습니다.

이 동작은 2026년 12월 23일 [pnpm 이슈 #19315](https://github.com/pnpm/pnpm/issues/19315)로 제보됐고, 수정은 12월 25일에 나온 [12.31.0](https://github.com/pnpm/pnpm/releases/tag/v12.31.0)에 들어갔습니다. 12월 26일에 확인했을 때 11 계열과 13 알파에는 수정이 담긴 새 버전이 없었습니다. 아래 결과는 같은 날 macOS 27.2.1(Apple M2), Node.js 24.13.0에서 직접 실행한 것입니다.

## 원인: 검사가 파일을 만든다

![락파일이 없고 node_modules가 남아 있을 때의 버전별 흐름. 11.29.1은 반복 설치 검사가 락파일을 복원하고 바로 종료 코드 0으로 끝난다. 12.30.1과 13.0.0-alpha.0은 검사가 락파일을 복원한 뒤 락파일 없음 오류로 실패하지만, 다시 실행하면 복원된 파일로 통과한다. 12.31.0은 락파일이 없으면 검사를 건너뛰어 파일을 만들지 않고 매번 실패한다.](/assets/img/architecture/2026-12-26-pnpm-frozen-lockfile-retry-ko.svg)

빨간 칸은 락파일이 없는데도 통과한 결과이고, 초록 칸은 제대로 막은 결과입니다.

pnpm은 설치할 때 쓴 락파일의 사본을 `node_modules/.pnpm/lock.yaml`에 둡니다. 그리고 본격적인 설치 전에 바뀐 것이 있는지 빠르게 확인합니다. 이 검사는 `node_modules`가 `package.json`과 맞는데 `pnpm-lock.yaml`만 없으면 사본으로 파일을 복원합니다. 일반 `pnpm install`이라면 편리한 동작이지만, `--frozen-lockfile`에서도 실행된 것이 문제였습니다. [공식 문서](https://pnpm.io/cli/install)는 이 옵션을 켜면 락파일을 만들지 않고, 락파일이 없으면 실패한다고 설명합니다.

- **12.30.1**: [`repeat_install_verdict()`](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/install/run/fast_path.rs#L62)의 검사가 [파일을 복원](https://github.com/pnpm/pnpm/blob/v12.30.1/pnpm/crates/package-manager/src/optimistic_repeat_install/settle.rs#L31)합니다. frozen 설치는 여기서 끝나지 않고 다음 단계로 넘어가 `ERR_PNPM_NO_LOCKFILE`로 실패합니다. 파일은 이미 만들어진 뒤입니다.
- **11.29.1**: [`reportAlreadyUpToDate()`](https://github.com/pnpm/pnpm/blob/v11.29.1/pnpm11/installing/commands/src/installDeps.ts#L226)가 파일을 복원하고 `Already up to date`로 끝냅니다. frozen인지는 보지 않습니다.
- **12.31.0**: [수정 PR #19316](https://github.com/pnpm/pnpm/pull/19316)이 frozen 설치에 락파일이 없으면 [이 검사를 건너뛰게](https://github.com/pnpm/pnpm/blob/v12.31.0/pnpm/crates/package-manager/src/install/run/fast_path.rs#L50) 했습니다.
- **10.34.10**: 이 검사를 켜는 `optimisticRepeatInstall`의 기본값이 `false`입니다. 11과 12에서는 `true`입니다.

## 다섯 버전 비교하기

Node.js 22.13 이상, npm, Git이 필요합니다. 아래 파일을 한 폴더에 모으세요. `lab.sh`는 각 pnpm과 스토어, 캐시, 설정을 모두 `/tmp/pnpm-lock-lab-post` 안에 두므로 평소 쓰는 pnpm은 바뀌지 않습니다. 다섯 버전을 받으면 약 330MB를 씁니다.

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

`compare.sh`는 조건마다 새 폴더를 만들고 같은 명령을 두 번 실행합니다.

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

12.30.1의 출력입니다. 처음 두 줄이 대조군이고, 그다음 두 줄이 문제의 동작입니다.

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

다른 버전까지 비교하면 다음과 같습니다.

- **`package.json`과 맞지 않는 락파일**은 다섯 버전 모두 두 번 다 `ERR_PNPM_OUTDATED_LOCKFILE`로 거부했고, 재시도로 통과하지 않았습니다.
- **`package.json`에 의존성을 추가한 뒤**에는 옛 `node_modules`에서 락파일을 복원하지 않았습니다. 다섯 버전 모두 매번 실패했습니다.
- **프로젝트 폴더를 옮기면** 복원되지 않았습니다. pnpm이 설치 상태에 프로젝트의 절대 경로를 기록하기 때문입니다.
- **`optimisticRepeatInstall: false`로 빠른 검사를 끄면** 11.29.1, 12.30.1, 13.0.0-alpha.0도 매번 실패했습니다. 반대로 10.34.10에서 `true`로 켜면 파일을 만들지 않고 통과했습니다.
- 10.34.10은 `node_modules`가 남아 있을 때 `ERR_PNPM_` 코드 없이 `Headless installation requires a pnpm-lock.yaml file`만 출력했습니다. 로그에서 코드로 찾는다면 놓칠 수 있습니다.

<a id="ci"></a>

## 어떤 CI에서 일어나나

`ci.sh`는 로컬 Git 저장소로 CI 작업을 흉내 냅니다. `package.json`의 범위는 계속 `^2.0.0`이고, 커밋 1은 ms 2.1.2를, 커밋 2는 2.1.3을 고정합니다. 커밋 3에서 락파일이 삭제됩니다. 캐시에는 커밋 1의 `node_modules`가 들어 있습니다.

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

`bash ci.sh 12.30.1`의 출력입니다.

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

락파일이 없는 `[1]`~`[6]` 중 12.30.1에서 통과한 것은 `[2]`와 `[6]`뿐입니다. 공통점은 **`node_modules`가 같은 경로에 있고, 첫 실행이 만든 락파일이 다음 실행까지 남았다**는 것입니다.

| 구성 | 12.30.1 | 11.29.1 |
| --- | --- | --- |
| 스토어만 캐시한 새 러너 | 매번 실패 | 매번 실패 |
| `node_modules` 복원 + 작업 안에서 재시도 | **재시도에서 통과** | **처음부터 통과** |
| `node_modules` 복원 + 새 러너에서 작업 전체 재실행 | 매번 실패 | **처음부터 통과** |
| `node_modules`를 다른 경로에 복원 | 매번 실패 | 매번 실패 |
| 작업 폴더 유지 + 작업마다 `git clean -ffdx` | 매번 실패 | 매번 실패 |
| 작업 폴더 유지 + 정리 안 함 | **다음 작업에서 통과** | **처음부터 통과** |

12.31.0은 여섯 구성 모두 매번 실패했습니다. GitHub가 제공하는 러너에서 작업을 다시 실행하면 새 가상 머신을 받습니다. `node_modules`를 캐시했다면 세 번째 줄, 스토어만 캐시했다면 첫 번째 줄에 해당합니다. [`actions/checkout`](https://github.com/actions/checkout#usage)은 기본으로 `git clean -ffdx`를 실행하니, 자체 호스팅 러너라도 `clean: false`로 바꾸지 않았다면 다섯 번째 줄에 가깝습니다.

통과했다고 해서 올바른 버전이 설치된 것도 아니었습니다. 마지막으로 커밋된 락파일은 ms 2.1.3을 가리키지만, `[2]`는 **옛 캐시의 2.1.2를 그대로 쓰고 통과**했습니다. 복원된 `pnpm-lock.yaml`은 `node_modules/.pnpm/lock.yaml`과 바이트까지 같았습니다. 13.0.0-alpha.0은 새 형식으로 바꿔 쓰기 때문에 바이트는 다르지만 고정한 버전은 같았습니다.

<a id="fixes"></a>

## 대책

### 락파일이 커밋됐는지 확인하기

12.31.0으로 올릴 수 있다면 먼저 올립니다. 11에 머물러야 하거나 버전과 무관하게 막고 싶다면 설치 앞뒤에 검사를 둡니다.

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

`guard.sh`로 어떤 검사가 무엇을 잡는지 확인합니다.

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

`bash guard.sh 12.30.1`의 출력입니다.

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

- **`git diff`만으로는 부족합니다.** 새로 생긴 락파일은 Git이 추적하지 않는 파일이라 `git diff --exit-code`가 0으로 끝납니다.
- **`git ls-files`만으로도 부족합니다.** 커밋된 파일을 작업 폴더에서 지운 경우를 놓칩니다. 그래서 `before`는 파일이 있는지도 봅니다.
- **`after`는 `git status --porcelain --ignored`를 씁니다.** `.gitignore`에 적힌 락파일도 나옵니다. 다만 락파일이 아예 없으면 통과하므로 `before`를 대신하지 못합니다.

`before`를 먼저 실행하자 두 번 모두 설치 전에 멈췄고 파일도 생기지 않았습니다. 11.29.1에서도 결과가 같았습니다. GitHub Actions라면 다음처럼 넣습니다. `check-lockfile.sh`를 저장소 루트에 먼저 커밋해 두어야 합니다. 이 조각은 실제 워크플로로 실행해 보지 않았습니다.

```yaml
- run: sh check-lockfile.sh before
- run: pnpm install --frozen-lockfile
- run: sh check-lockfile.sh after
```

재시도를 쓴다면 `before`까지 함께 재시도되게 묶어야 합니다. 락파일이 여러 개인 워크스페이스라면 폴더마다 스크립트의 경로를 지정해 실행하세요.

### node_modules 대신 스토어 캐시하기

스토어만 캐시한 `[1]`은 매번 실패했습니다. [`actions/setup-node`의 `cache: 'pnpm'`](https://github.com/actions/setup-node/blob/main/docs/advanced-usage.md)도 `node_modules`가 아닌 스토어를 캐시합니다. [소스](https://github.com/actions/setup-node/blob/main/src/cache-restore.ts)를 보면 `cache-dependency-path`를 따로 지정하지 않았고 저장소 루트에 락파일이 없을 때 오류로 끝나므로, 설치 전에 문제가 드러납니다.

### 당장 버전을 올릴 수 없다면

11.29.1과 12.30.1에서는 두 방법 모두 매번 실패하게 만들었습니다.

- `pnpm-workspace.yaml`에 `optimisticRepeatInstall: false`를 적습니다. 바뀐 것이 없을 때도 빠른 검사를 쓰지 않아 반복 설치가 느려질 수 있습니다.
- CI에서 `pnpm ci`를 씁니다. [문서](https://pnpm.io/cli/ci)에 따르면 락파일을 먼저 확인하고 `node_modules`를 지운 뒤 frozen 설치를 합니다. 10.34.10에는 구현돼 있지 않아 `ERR_PNPM_CI_NOT_IMPLEMENTED`로 끝났습니다.

<a id="still-passes"></a>

## 12.31.0에서도 통과하는 두 경우

**CI에서 `--frozen-lockfile`을 생략한 경우.** CI에서는 frozen이 기본이라 옵션을 빼도 된다고 생각하기 쉽습니다. 하지만 [문서](https://pnpm.io/cli/install)의 기본값은 "락파일이 있으면 `true`"입니다. `CI=true`로 락파일 없이 `pnpm install`을 실행하자 다섯 버전 모두 락파일을 만들고 통과했습니다. 락파일이 없을 때 실패하게 하려면 옵션을 직접 적어야 합니다.

**의존성이 하나도 없는 프로젝트.** `--frozen-lockfile`을 붙여도 다섯 버전 모두 락파일을 만들고 종료 코드 0으로 끝났습니다. 수정 PR은 이것이 의도된 기존 동작이라고 설명합니다. 두 경우 모두 앞의 `before` 검사로 막을 수 있습니다.

## 정리

1. `pnpm --version`을 확인하고, 12 계열이면 12.31.0 이상으로 올립니다.
2. `git ls-files pnpm-lock.yaml`이 아무것도 출력하지 않으면 락파일이 커밋되지 않은 것입니다. `.gitignore`도 함께 봅니다.
3. CI가 `node_modules`를 캐시한다면 스토어 캐시로 바꿉니다. 작업 폴더를 재사용한다면 작업마다 `git clean -ffdx`로 정리합니다. 어느 쪽이든 설치 앞에 `check-lockfile.sh before`를 두면 막을 수 있습니다.

실패를 성공으로 보고하는 도구를 배포 단계에서 가려내는 방법은 [Quarkus 마이그레이션의 종료 코드 0을 다룬 글](/ko/posts/2026-12-25-quarkus-flyway-init-exit-code/)에도 정리했습니다.

시험은 macOS에서만 했습니다. 이슈의 제보 환경은 Debian 12였고, 저는 Linux와 Windows, 실제 CI 서비스에서는 실행하지 않았습니다. 의존성 하나짜리 프로젝트여서 여러 패키지가 있는 워크스페이스도 확인하지 않았습니다. 실험이 끝나면 `rm -rf /tmp/pnpm-lock-lab-post`로 정리합니다.
