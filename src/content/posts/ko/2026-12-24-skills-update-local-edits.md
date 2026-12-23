---
{
  "language": "ko",
  "translationKey": "2026-12-24-skills-update-local-edits",
  "routeSlug": "2026-12-24-skills-update-local-edits",
  "title": "팀에서 고친 SKILL.md가 사라졌다: skills update 전에 로컬 수정 확인하기",
  "description": "skills CLI 1.12.2의 update는 원본이 바뀌면 로컬에서 고친 SKILL.md를 경고 없이 덮어씁니다. update와 install의 동작을 네 조합으로 비교하고, 수정이 있으면 멈추는 스크립트와 Git으로 복구하는 방법, 포크로 팀 수정본을 유지하는 방법을 정리했습니다.",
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
  "reviewScope": "macOS 27.2.1, Node.js 24.13.0, Git 2.42.0, skills 1.12.2에서 로컬 Git 저장소를 원본으로 실행했습니다. GitHub 원본, well-known·npm 원본, Windows와 Linux는 시험하지 않았습니다.",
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

저장소에 설치한 `SKILL.md`를 팀 규칙에 맞게 고쳐 쓰고 있다면, `skills update` 한 번에 수정한 내용이 사라질 수 있습니다. 실습에서는 오류도 경고도 없었고 종료 코드는 0이었습니다.

skills CLI 1.12.2에서 직접 확인한 결과는 이렇습니다.

- **`update`는 원본이 바뀌었을 때만 덮어씁니다.** 원본이 그대로면 수정본이 남으므로, 한동안 문제없다가 어느 날 갑자기 사라집니다.
- **`install`은 원본 변경과 관계없이 잠금 파일에 기록된 커밋의 버전으로 되돌립니다.**
- 업데이트 전에 `skills check --json`으로 로컬 수정을 알 수 있습니다. 다만 놓치는 경우가 있어서, 그중 가장 겪기 쉬운 한 가지를 보완한 스크립트를 아래에 준비했습니다.

## skills CLI가 하는 일

[skills](https://github.com/vercel-labs/skills)는 Claude Code나 Codex 같은 코딩 에이전트의 스킬을 Git 저장소에서 받아 설치하는 도구입니다. 프로젝트에 설치하면 `.agents/skills/`에 파일을 두고, Claude Code용으로는 `.claude/skills/`에 심볼릭 링크를 만듭니다. 원본 주소, 커밋, 파일 내용의 해시는 `skills-lock.json`에 기록합니다. 스킬을 직접 복사해 설치하는 방법은 [Codex에 Ponytail 설치하기](/ko/posts/2026-12-19-codex-ponytail-install/)에서 다뤘습니다.

![로컬에서 고친 스킬에 세 명령을 실행했을 때의 흐름. skills update는 원본 저장소가 바뀌었는지 보고, 아니면 수정본을 유지하며, 바뀌었으면 경고 없이 새 원본으로 덮어쓰고 종료 코드 0으로 끝난다. skills install은 파일이 잠금 해시와 다른지 보고, 같으면 그대로 두며, 다르면 경고만 하고 잠긴 버전으로 덮어쓴 뒤 종료 코드 0으로 끝난다. safe-update.mjs는 로컬 수정이나 확인 실패, 모르는 상태가 있는지 보고, 없으면 바뀐 스킬만 업데이트하며, 있으면 파일을 그대로 두고 종료 코드 2로 멈춘다.](/assets/img/architecture/2026-12-24-skills-update-local-edits-ko.svg)

`safe-update.mjs`는 이 글에서 만드는 스크립트입니다.

## 실습 준비

Node.js 22.20 이상, Git, Bash가 필요합니다. 스크립트는 `perl`, `shasum`, `diff`도 사용합니다. 전역 설치는 하지 않습니다.

```sh
mkdir skills-edit-lab && cd skills-edit-lab
npm init -y >/dev/null
npm install --save-exact skills@1.12.2
node_modules/.bin/skills --version # 1.12.2
```

같은 폴더에 파일 두 개를 만듭니다. `env.sh`는 `HOME`을 실습 폴더 안으로 바꿔 실제 스킬과 설정을 건드리지 않게 합니다.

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

`git.example`은 실제로 없는 주소입니다. Git의 `insteadOf` 설정이 이 주소를 로컬 저장소로 바꿔 주며, 네트워크를 막고 실행해도 결과가 같았습니다(CLI 설치 이후). `file://` 주소를 바로 쓰면 `add`와 `update`는 되지만, `install`은 커밋을 붙인 주소를 복제하지 못해 종료 코드 1로 실패했습니다.

`case.sh`는 매번 저장소를 새로 만들어 한 가지 조합을 실행합니다.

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

## 네 가지 조합 비교하기

먼저 로컬에서도 고치고 원본도 바뀐 경우입니다. 로컬에서는 `5 lines`를 `3 lines`로 바꿨고, 원본에는 마지막 줄이 추가됐습니다.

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

`.agents`와 `.claude`는 각 `SKILL.md`의 SHA-256 앞 8자리, `lock`은 잠금 파일의 내용 해시와 커밋입니다. `3 lines`가 `5 lines`로 돌아갔습니다. `check`는 `modified=true`로 수정 사실을 알고 있었지만, `update`는 이를 언급하지 않았습니다.

나머지 조합도 실행합니다.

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

| 로컬 수정 | 원본 변경 | `check` 상태(종료 코드) | `update` 후 파일 | `install` 후 파일 |
| --- | --- | --- | --- | --- |
| 없음 | 없음 | `up_to_date` (0) | `fd01599d` 그대로 | `fd01599d` 그대로 |
| 없음 | 있음 | `outdated` (1) | `e944c396` 새 원본 | `fd01599d` 그대로 |
| 있음 | 없음 | `modified` (1) | `6dd28b5e` **수정본 유지** | `fd01599d` **수정 내용 사라짐** |
| 있음 | 있음 | `outdated`, `modified: true` (1) | `e944c396` **수정 내용 사라짐** | `fd01599d` **수정 내용 사라짐** |

- `update`와 `install`의 종료 코드는 모두 0이었습니다. 종료 코드로는 수정본이 지워졌는지 알 수 없습니다.
- 잠금 파일은 원본이 바뀐 상태에서 `update`를 실행했을 때만 `4dff9716@b87e68d`에서 `5b7e3b3b@1e4a682`로 바뀌었습니다.

[소스](https://github.com/vercel-labs/skills/blob/v1.12.2/src/commands/update/update.ts#L1910-L1943)를 보면 이유가 드러납니다. `update`는 새로 받은 원본의 해시를 잠금 파일의 해시와 비교합니다. 디스크에 있는 파일이 수정됐는지는 이 판단에 들어가지 않습니다.

`install`이 되돌리는 것은 문서에 적힌 동작입니다. [명령 문서](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-install)는 잠금 해시와 다른 스킬을 원본에서 복원한다고 설명합니다. 잠금 파일과 똑같은 상태를 만드는 명령이므로 버그로 볼 일은 아닙니다.

다만 잠금 파일에 `commit`이 있어야 합니다. 1.9.0 이전에 만든 항목에는 없을 수 있습니다. `commit`을 지우고 실행해 보니, `install`은 잠긴 버전으로 되돌린다고 출력하면서 실제로는 최신 원본을 설치하고 잠금 파일도 바꿨습니다.

## 덮어쓰기 전에 물어보지 않을까

`update`는 묻지 않았습니다.

- **비대화형 실행**: `-y`가 있든 없든 결과가 같았습니다.
- **터미널에서 직접 실행**: 업데이트할 범위(프로젝트, 전역)만 물었고, `-p`를 붙이면 그 질문도 없었습니다. 로컬 수정에 관한 안내는 없었습니다.
- **Claude Code 환경 변수를 넣은 실행**: 마찬가지로 덮어썼습니다.

`install`은 다음 한 줄을 출력하고 확인 없이 바로 되돌립니다. `-y` 옵션은 없으며 붙이면 오류가 납니다.

```text
▲  review-note does not match skills-lock.json; restoring the locked version
```

`install --dry-run`을 쓰면 파일을 바꾸지 않고 되돌릴 스킬을 미리 볼 수 있습니다.

`check`의 안내 문구도 주의해서 읽어야 합니다. 수정된 스킬이 있으면 이렇게 나옵니다.

```text
✎ review-note has local changes

1 skill(s) differ from skills-lock.json; run npx skills install --force to restore them
```

여기서 restore는 수정본을 살린다는 뜻이 아니라 **수정을 버리고 잠긴 버전으로 되돌린다**는 뜻입니다.

## check가 놓치는 수정

`check`에 `modified`가 없다고 해서 안전한 것은 아닙니다. 세 가지 경우를 확인했습니다.

**1. `--copy`로 설치한 뒤 `.claude/skills/`를 고친 경우.** 기본값인 심볼릭 링크 방식에서는 두 경로가 같은 파일이라 어느 쪽을 고쳐도 감지됩니다. `--copy`는 파일을 따로 두는데, 이 실습에서 `check`는 `.agents/skills/`만 검사했습니다.

```sh
./case.sh .claude yes update --copy
```

```text
before .agents=fd01599d .claude=6dd28b5e lock=4dff9716@b87e68d
check  exit=1 outdated
update exit=0
after  .agents=e944c396 .claude=e944c396 lock=5b7e3b3b@1e4a682
```

`.claude`의 해시가 다른데도 `modified`가 없고, `update`는 두 복사본을 모두 새 원본으로 바꿨습니다. 원본이 그대로였다면 `check`는 `up_to_date`와 종료 코드 0을 반환합니다. 이때 `install`은 `.agents`가 잠금 파일과 같다고 보고 `.claude`의 수정본을 그대로 뒀습니다.

**2. 전역 스킬.** `-g`로 설치한 스킬을 고치고 `check -g --json`을 실행하자 `up_to_date`가 나왔습니다. 원본이 바뀐 뒤 `update -g -y`를 실행하면 역시 덮어썼습니다. [문서](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-check)에도 `modified`는 프로젝트 스킬에 붙는다고 적혀 있습니다.

**3. `metadata.json`.** 내용 해시를 계산할 때 [제외하는 파일](https://github.com/vercel-labs/skills/blob/v1.12.2/README.md#lock-file-content-hash)입니다. 스킬 폴더에 이 파일을 추가해도 `check`는 알리지 않았고, 원본이 바뀐 뒤 업데이트하자 삭제됐습니다. 이름을 `notes.txt`로 하면 감지됩니다.

## 수정이 있으면 멈추는 업데이트 스크립트

`check`의 종료 코드 1은 업데이트 있음, 폴더 없음, 로컬 수정, 확인 실패를 모두 뜻합니다. 그래서 JSON을 읽어 **안전하다고 아는 상태만 통과**시킵니다. 1번 사례를 막기 위해 에이전트별 복사본도 비교합니다.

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

앞의 두 경우에는 종료 코드 2로 멈췄고 스킬 파일과 잠금 파일이 바뀌지 않았습니다. 다음 상황에서도 업데이트하지 않고 멈추는지 확인했습니다.

- 원본 저장소에 접근할 수 없음, 설치 폴더가 없음, 잠금 파일이 없거나 깨짐
- `check`가 빈 배열, JSON이 아닌 출력, 모르는 상태 값을 반환함(가짜 CLI로 시험)
- 스킬 이름을 잘못 입력함
- `check --json`이 없는 1.12.1을 사용함

실제 프로젝트에서는 `SKILLS_BIN` 없이 프로젝트 루트에서 실행하면 `npx`로 1.12.2를 받아 씁니다. 스킬이 여러 개면 하나만 수정돼도 전체가 멈춥니다. 수정하지 않은 스킬만 올리려면 `node safe-update.mjs 스킬이름`처럼 지정합니다.

한계도 있습니다. 전역 스킬은 다루지 않고, `metadata.json`은 감지하지 못하며, 루트의 `.이름/skills/` 형태가 아닌 폴더의 복사본은 비교하지 않습니다. `Review Note`처럼 스킬 이름과 폴더 이름이 다르면 수정하지 않았어도 멈춥니다. **업데이트 전에 스킬 폴더를 커밋해 두는 것이 가장 확실한 안전장치입니다.**

## 이미 덮어썼다면

수정본을 Git에 남겼는지에 따라 갈립니다.

| 덮어쓰기 전 상태 | `git restore` 결과 |
| --- | --- |
| 커밋함 | 수정본 복구 |
| `git add`만 함 | 수정본 복구(스테이징한 내용) |
| 둘 다 안 함 | 설치 당시 내용으로 돌아감, **수정본은 복구 못 함** |

마지막 경우 Git에는 수정본이 저장된 적이 없습니다. 편집기의 로컬 기록이나 백업을 찾아봐야 하며, 이 방법은 시험하지 않았습니다. `.agents/skills/`를 `.gitignore`에 넣고 잠금 파일만 커밋하는 팀도 Git으로는 수정본을 복구할 수 없습니다.

커밋해 둔 경우를 재현합니다.

```sh
cd "$LAB" && ./case.sh .agents no "check -p" && cd project
F=.agents/skills/review-note/SKILL.md
git commit -qam 'Limit notes to 3 lines' # skip this line to try the uncommitted case
echo 'Mention the tests you ran.' >>../upstream/skills/review-note/SKILL.md
git -C ../upstream commit -qam v2
skills update -p -y
git diff -- "$F"
```

`git restore "$F"`만 실행하면 수정본은 돌아오지만 원본의 새 내용은 빠집니다. 둘 다 필요하면 [`git merge-file`](https://git-scm.com/docs/git-merge-file)로 합칩니다. 기준은 이전 잠금 파일에 적힌 커밋의 원본입니다.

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

실제 프로젝트에서는 `../upstream` 대신 원본 저장소를 복제한 경로를 씁니다. 업데이트 결과까지 이미 커밋했다면 `HEAD`를 그 직전 커밋으로 바꿉니다. `git add`만 했다면 `"HEAD:$F"`를 `":$F"`로 바꾸면 됩니다. `SKILL.md` 외의 파일도 고쳤다면 `git diff`와 복구 대상을 스킬 폴더 전체로 넓히세요. 같은 줄을 양쪽에서 고쳤다면 충돌 표시가 `../ours.md`에 남고 복사는 실행되지 않으므로 직접 정리해야 합니다.

복구한 파일은 여전히 잠금 파일과 다릅니다. `check`는 `modified`를 표시하고, 다음 원본 변경 때 같은 일이 반복됩니다.

## 팀 수정본을 계속 쓰려면

수정본을 원본으로 만들면 됩니다. 원본 저장소를 포크해 팀의 수정을 커밋하고, 프로젝트는 포크에서 스킬을 받습니다.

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

`add`를 실행하자 잠금 파일의 원본 주소가 포크로 바뀌었습니다. 원본의 v2를 포크에 병합한 뒤 업데이트하니 위의 병합 결과와 같은 내용이 설치됐고, `check`도 `up_to_date`를 반환했습니다. 이제 팀의 수정은 프로젝트가 아니라 포크에서 합니다. 원본 변경을 언제 받을지도 병합할 때 정할 수 있습니다.

## 1.12.2에서 달라진 것과 정리

`check --json`은 [1.12.2](https://github.com/vercel-labs/skills/releases/tag/v1.12.2)에 추가됐습니다. 로컬 수정 감지에서 새로 생긴 것은 JSON 출력뿐입니다. 1.11.0과 1.12.1을 같은 조건으로 실행해 보니 `check`는 이미 `has local changes`를 출력했고, `update`도 똑같이 덮어썼습니다. 전역 스킬의 로컬 수정을 보존하는 모드는 [이슈 #455](https://github.com/vercel-labs/skills/issues/455)로 요청돼 있고, 2026년 12월 24일 기준 열려 있습니다.

- 스킬을 고쳤다면 바로 커밋합니다.
- 업데이트는 `safe-update.mjs`처럼 로컬 수정을 먼저 확인한 뒤 실행합니다.
- 계속 유지할 수정은 포크에 둡니다.

이 결과는 skills CLI 1.12.2에서 Git 원본을 썼을 때의 동작입니다. 릴리스가 잦으니 버전을 올릴 때 `case.sh`를 다시 실행해 보세요. 실습이 끝나면 폴더를 지우고, `HOME`을 바꾼 터미널을 닫습니다.

```sh
cd "$LAB/.." && rm -rf skills-edit-lab
exit
```
