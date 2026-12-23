---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-skills-update-local-edits",
  "routeSlug": "2026-12-24-skills-update-local-edits",
  "title": "团队改过的 SKILL.md 不见了：运行 skills update 前先检查本地修改",
  "description": "在 skills CLI 1.12.2 中，一旦上游有更新，update 就会直接覆盖本地改过的 SKILL.md，且没有任何警告。本文对比 update 和 install 在四种组合下的行为，提供发现修改就停止的脚本，并介绍如何用 Git 恢复、用 fork 保留团队修改。",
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
  "reviewScope": "在 macOS 27.2.1、Node.js 24.13.0、Git 2.42.0、skills 1.12.2 上以本地 Git 仓库为来源运行。未测试 GitHub、well-known 和 npm 来源，也未测试 Windows 和 Linux。",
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

如果团队按自己的规范改过已安装的 `SKILL.md`，只要运行一次 `skills update`，改动就可能消失。在实验中，没有报错，没有警告，退出码还是 0。

在 skills CLI 1.12.2 上实际运行后，确认的结果如下：

- **`update` 只在上游有变化时才会覆盖。** 上游不变，本地修改就会保留，所以平时一切正常，直到某天突然丢失。
- **`install` 会恢复成锁文件所记录提交对应的版本，与上游是否变化无关。**
- 更新前可以用 `skills check --json` 发现本地修改。不过它也有漏掉的情况，下文的脚本补上了其中最容易遇到的一种。

## skills CLI 做了什么

[skills](https://github.com/vercel-labs/skills) 从 Git 仓库下载并安装 Claude Code、Codex 等编程智能体使用的技能。安装到项目时，文件放在 `.agents/skills/`，并在 `.claude/skills/` 中为 Claude Code 创建符号链接。来源地址、提交和文件内容的哈希记录在 `skills-lock.json` 中。如果想手动复制安装技能，可参阅[在 Codex 中安装 Ponytail](/zh-CN/posts/2026-12-19-codex-ponytail-install/)。

![对本地改过的技能运行三个命令时的流程。skills update 判断上游仓库是否有变化：没有就保留修改；有就在没有警告的情况下用上游新版本覆盖，退出码为 0。skills install 判断文件是否与锁定哈希不同：相同就不动；不同则只给出警告，随后用锁定版本覆盖，退出码为 0。safe-update.mjs 判断是否存在本地修改、检查失败或未知状态：没有就只更新有变化的技能；有就不动文件，以退出码 2 停止。](/assets/img/architecture/2026-12-24-skills-update-local-edits-zh-CN.svg)

`safe-update.mjs` 是本文要编写的脚本。

## 准备实验环境

需要 Node.js 22.20 或更高版本、Git 和 Bash。脚本还会用到 `perl`、`shasum` 和 `diff`。不做全局安装。

```sh
mkdir skills-edit-lab && cd skills-edit-lab
npm init -y >/dev/null
npm install --save-exact skills@1.12.2
node_modules/.bin/skills --version # 1.12.2
```

在同一目录下创建两个文件。`env.sh` 把 `HOME` 改到实验目录内，避免影响真实的技能和设置。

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

`git.example` 并不是真实存在的主机。Git 的 `insteadOf` 设置会把它指向本地仓库；CLI 安装完成后，断开网络运行的结果也相同。直接使用 `file://` 地址时，`add` 和 `update` 可以运行，但 `install` 无法克隆附加了提交的地址，以退出码 1 失败。

`case.sh` 每次都重新创建仓库，并运行一种组合。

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

## 比较四种组合

先看本地改过、上游也有变化的情况。本地把 `5 lines` 改成 `3 lines`，上游则在末尾加了一行。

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

`.agents` 和 `.claude` 是各自 `SKILL.md` 的 SHA-256 前 8 位，`lock` 是锁文件中的内容哈希和提交。`3 lines` 变回了 `5 lines`。`check` 用 `modified=true` 指出了修改，`update` 却只字未提。

接着运行其余组合。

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

| 本地修改 | 上游变化 | `check` 状态（退出码） | `update` 后的文件 | `install` 后的文件 |
| --- | --- | --- | --- | --- |
| 无 | 无 | `up_to_date` (0) | `fd01599d` 不变 | `fd01599d` 不变 |
| 无 | 有 | `outdated` (1) | `e944c396` 上游新版本 | `fd01599d` 不变 |
| 有 | 无 | `modified` (1) | `6dd28b5e` **修改保留** | `fd01599d` **修改丢失** |
| 有 | 有 | `outdated`, `modified: true` (1) | `e944c396` **修改丢失** | `fd01599d` **修改丢失** |

- `update` 和 `install` 的退出码全部是 0，无法靠退出码判断修改是否被抹掉。
- 只有在上游有变化时运行 `update`，锁文件才会从 `4dff9716@b87e68d` 变为 `5b7e3b3b@1e4a682`。

[源码](https://github.com/vercel-labs/skills/blob/v1.12.2/src/commands/update/update.ts#L1910-L1943)说明了原因。`update` 比较的是刚下载的上游内容的哈希与锁文件中的哈希，磁盘上的文件是否改过并不参与这一判断。

`install` 的恢复则是文档写明的行为。[命令文档](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-install)说明，与锁定哈希不一致的技能会从来源恢复。这个命令的目的就是还原锁文件记录的状态，因此不应视为 bug。

不过，前提是锁文件条目中有 `commit`，而 1.9.0 之前生成的条目可能没有。我删掉 `commit` 后运行 `install`，它虽然提示正在恢复锁定版本，实际安装的却是上游最新版本，还改写了锁文件。

## 覆盖前会询问吗

`update` 没有询问。

- **非交互运行**：加不加 `-y`，结果都一样。
- **在终端中直接运行**：只询问更新范围（项目或全局），加上 `-p` 后连这个问题也没有。没有任何关于本地修改的提示。
- **设置了 Claude Code 环境变量的运行**：同样会覆盖。

`install` 会输出下面这一行，然后不经确认直接恢复。它没有 `-y` 选项，加上会报错。

```text
▲  review-note does not match skills-lock.json; restoring the locked version
```

使用 `install --dry-run` 可以在不改动文件的情况下，预先查看哪些技能会被恢复。

`check` 的提示也要仔细看。存在改过的技能时，会显示：

```text
✎ review-note has local changes

1 skill(s) differ from skills-lock.json; run npx skills install --force to restore them
```

这里的 restore 不是找回你的修改，而是**丢弃修改，恢复到锁定版本**。

## check 会漏掉的修改

`check` 的结果里没有 `modified`，并不代表一定安全。我确认了三种情况。

**1. 用 `--copy` 安装后修改了 `.claude/skills/`。** 默认的符号链接方式下，两个路径指向同一个文件，从哪边改都能检测到。`--copy` 会分别保存文件，而在本实验中，`check` 只检查了 `.agents/skills/`。

```sh
./case.sh .claude yes update --copy
```

```text
before .agents=fd01599d .claude=6dd28b5e lock=4dff9716@b87e68d
check  exit=1 outdated
update exit=0
after  .agents=e944c396 .claude=e944c396 lock=5b7e3b3b@1e4a682
```

`.claude` 的哈希明明不同，却没有 `modified`，`update` 也把两份副本都换成了上游新版本。如果上游没有变化，`check` 会返回 `up_to_date` 和退出码 0。此时 `install` 认为 `.agents` 与锁文件一致，保留了 `.claude` 中的修改。

**2. 全局技能。** 修改用 `-g` 安装的技能后运行 `check -g --json`，结果是 `up_to_date`。上游变化后运行 `update -g -y`，同样被覆盖。[文档](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-check)也写明 `modified` 只用于项目技能。

**3. `metadata.json`。** 这个文件[不计入内容哈希](https://github.com/vercel-labs/skills/blob/v1.12.2/README.md#lock-file-content-hash)。在技能目录中添加它，`check` 没有提示；上游变化后再更新，它就被删除了。换成 `notes.txt` 这个文件名则能检测到。

## 发现修改就停止的更新脚本

`check` 的退出码 1 可能表示有更新、目录缺失、本地修改或检查失败。因此脚本读取 JSON，**只放行已知安全的状态**。为了堵住第 1 种情况，它还会比较各智能体目录中的副本。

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

前两种情况都以退出码 2 停止，技能文件和锁文件没有变化。我还确认了在以下情况下，它也会停止而不更新：

- 无法访问上游仓库、安装目录缺失、锁文件缺失或损坏
- `check` 返回空数组、非 JSON 输出或未知状态（用模拟 CLI 测试）
- 技能名输入错误
- 使用没有 `check --json` 的 1.12.1

在实际项目中，不设置 `SKILLS_BIN`，直接在项目根目录运行，脚本就会通过 `npx` 使用 1.12.2。如果有多个技能，只要有一个改过，整个更新就会停止。只想更新没改过的技能时，请指定名称：`node safe-update.mjs 技能名`。

脚本也有局限：不处理全局技能，检测不到 `metadata.json`，也不比较项目根目录下 `.名称/skills/` 以外位置的副本。如果技能名与目录名不同（例如 `Review Note`），即使没有改过也会停止。**更新前先提交技能目录，仍是最可靠的保障。**

## 如果已经被覆盖

能否恢复，取决于 Git 是否保存过这份修改。

| 覆盖前的状态 | `git restore` 的结果 |
| --- | --- |
| 已提交 | 可恢复修改 |
| 只执行过 `git add` | 可恢复修改（暂存的内容） |
| 两者都没有 | 回到最初安装的内容，**修改无法恢复** |

最后一种情况下，Git 从未保存过这份修改。只能去找编辑器的本地历史或备份，这些方法我没有测试。把 `.agents/skills/` 写入 `.gitignore`、只提交锁文件的团队，同样无法用 Git 恢复修改。

下面重现已提交的情况。

```sh
cd "$LAB" && ./case.sh .agents no "check -p" && cd project
F=.agents/skills/review-note/SKILL.md
git commit -qam 'Limit notes to 3 lines' # skip this line to try the uncommitted case
echo 'Mention the tests you ran.' >>../upstream/skills/review-note/SKILL.md
git -C ../upstream commit -qam v2
skills update -p -y
git diff -- "$F"
```

只运行 `git restore "$F"` 可以找回修改，但会丢掉上游的新内容。两者都要保留时，用 [`git merge-file`](https://git-scm.com/docs/git-merge-file) 合并。共同基准是旧锁文件所记录提交中的上游文件。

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

在实际项目中，请把 `../upstream` 换成上游仓库的克隆路径。如果更新结果也已提交，就把 `HEAD` 换成更新前的那个提交。如果只执行过 `git add`，就把 `"HEAD:$F"` 换成 `":$F"`。如果还改过 `SKILL.md` 以外的文件，请把 `git diff` 和恢复范围扩大到整个技能目录。如果两边改了同一行，冲突标记会留在 `../ours.md` 中，复制步骤不会执行，需要手动解决。

恢复后的文件仍与锁文件不同。`check` 会显示 `modified`，下次上游变化时还会再丢一次。

## 长期保留团队的修改

把改过的版本变成来源即可。fork 上游仓库，在其中提交团队的修改，然后让项目从 fork 安装技能。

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

运行 `add` 后，锁文件中的来源地址变成了 fork。把上游的 v2 合并到 fork 再更新，安装的内容与上面的合并结果相同，`check` 也返回 `up_to_date`。今后团队在 fork 中修改，而不是在项目里改。何时接收上游变化，也可以在合并时决定。

## 1.12.2 的变化与小结

`check --json` 是 [1.12.2](https://github.com/vercel-labs/skills/releases/tag/v1.12.2) 新增的。就检测本地修改而言，新增的只是 JSON 输出。在相同条件下运行 1.11.0 和 1.12.1，`check` 已经会输出 `has local changes`，`update` 也同样会覆盖。为全局技能保留本地修改的模式已在 [issue #455](https://github.com/vercel-labs/skills/issues/455) 中提出，截至 2026 年 12 月 24 日仍未关闭。

- 改完技能立即提交。
- 更新前像 `safe-update.mjs` 那样先检查本地修改。
- 需要长期保留的修改放在 fork 中。

以上是 skills CLI 1.12.2 使用 Git 来源时的行为。它发布频繁，升级版本时请重新运行 `case.sh`。实验结束后删除目录，并关闭改过 `HOME` 的终端。

```sh
cd "$LAB/.." && rm -rf skills-edit-lab
exit
```
