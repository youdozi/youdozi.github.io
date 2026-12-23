---
{
  "language": "en",
  "translationKey": "2026-12-24-skills-update-local-edits",
  "routeSlug": "2026-12-24-skills-update-local-edits",
  "title": "Team edits to SKILL.md vanished: check for local changes before running skills update",
  "description": "In skills CLI 1.12.2, update silently overwrites a locally edited SKILL.md once the upstream copy changes. Compare update and install across four cases, use a script that stops when it finds edits, recover with Git, and keep team changes in a fork.",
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
  "reviewScope": "Run on macOS 27.2.1 with Node.js 24.13.0, Git 2.42.0 and skills 1.12.2, using local Git repositories as the source. GitHub, well-known and npm sources, Windows and Linux were not tested.",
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

If your team has edited an installed `SKILL.md` to fit its own rules, a single `skills update` can erase the edit. In my tests there was no error and no warning, and the exit code was 0.

Here is what I confirmed by running skills CLI 1.12.2:

- **`update` overwrites your edit only when the upstream copy has changed.** While upstream stays the same, the edit survives, so everything looks fine until the day it disappears.
- **`install` puts back the version at the commit recorded in the lock file, whether or not upstream has changed.**
- `skills check --json` can report local edits before you update. It misses some cases, so the script below adds a check for the most likely one.

## What the skills CLI does

[skills](https://github.com/vercel-labs/skills) downloads skills for coding agents such as Claude Code and Codex from Git repositories and installs them. In a project, it puts the files in `.agents/skills/` and creates a symlink in `.claude/skills/` for Claude Code. It records the source URL, the commit and a hash of the file contents in `skills-lock.json`. For copying a skill in by hand instead, see [Installing Ponytail in Codex](/en/posts/2026-12-19-codex-ponytail-install/).

![What three commands do to a locally edited skill. skills update asks whether the upstream repository changed: if not, it keeps the edit; if so, it overwrites the edit with the new upstream version, gives no warning and exits with code 0. skills install asks whether the files differ from the locked hash: if not, it leaves them alone; if so, it prints a warning, overwrites them with the locked version and exits with code 0. safe-update.mjs asks whether there is a local edit, a failed check or an unknown state: if not, it updates only the skills that changed; if so, it leaves the files alone and stops with exit code 2.](/assets/img/architecture/2026-12-24-skills-update-local-edits-en.svg)

`safe-update.mjs` is the script we build in this post.

## Set up the lab

You need Node.js 22.20 or later, Git and Bash. The scripts also use `perl`, `shasum` and `diff`. Nothing is installed globally.

```sh
mkdir skills-edit-lab && cd skills-edit-lab
npm init -y >/dev/null
npm install --save-exact skills@1.12.2
node_modules/.bin/skills --version # 1.12.2
```

Create two files in the same folder. `env.sh` points `HOME` inside the lab folder so that your real skills and settings are left alone.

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

`git.example` is not a real host. Git's `insteadOf` setting redirects it to a local repository, and once the CLI was installed, the results were the same with network access blocked. A plain `file://` URL works for `add` and `update`, but `install` failed with exit code 1 because it could not clone the URL with a commit appended.

`case.sh` rebuilds the repositories every time and runs one combination.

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

## Compare the four cases

Start with a skill that was edited locally and also changed upstream. The local edit turns `5 lines` into `3 lines`, and upstream adds a line at the end.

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

`.agents` and `.claude` show the first 8 characters of the SHA-256 of each `SKILL.md`. `lock` shows the content hash and commit from the lock file. `3 lines` is back to `5 lines`. `check` knew about the edit and reported `modified=true`, but `update` never mentioned it.

Now run the other combinations.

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

| Local edit | Upstream change | `check` status (exit code) | File after `update` | File after `install` |
| --- | --- | --- | --- | --- |
| No | No | `up_to_date` (0) | `fd01599d` unchanged | `fd01599d` unchanged |
| No | Yes | `outdated` (1) | `e944c396` new upstream | `fd01599d` unchanged |
| Yes | No | `modified` (1) | `6dd28b5e` **edit kept** | `fd01599d` **edit lost** |
| Yes | Yes | `outdated`, `modified: true` (1) | `e944c396` **edit lost** | `fd01599d` **edit lost** |

- `update` and `install` exited with 0 in every case, so the exit code cannot tell you whether an edit was erased.
- The lock changed from `4dff9716@b87e68d` to `5b7e3b3b@1e4a682` only when `update` ran after an upstream change.

The [source](https://github.com/vercel-labs/skills/blob/v1.12.2/src/commands/update/update.ts#L1910-L1943) shows why. `update` compares the hash of the freshly fetched upstream copy with the hash in the lock file. Whether the files on disk were edited is not part of that decision.

For `install`, restoring is documented behavior. The [command reference](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-install) says that skills whose hash does not match the lock are restored from source. Its job is to reproduce the lock file, so I would not call this a bug.

This does depend on the lock entry having a `commit`, which entries from before 1.9.0 may lack. When I removed `commit` and ran `install`, it said it was restoring the locked version but actually installed the latest upstream version and rewrote the lock file.

## Does it ask before overwriting?

`update` did not.

- **Non-interactive runs**: the result was the same with and without `-y`.
- **Runs in a terminal**: it asked only which scope to update (project or global), and with `-p` it did not ask even that. It said nothing about local edits.
- **Runs with Claude Code's environment variables set**: it overwrote the edit as well.

`install` prints the line below and restores right away without asking. It has no `-y` option, and passing one is an error.

```text
▲  review-note does not match skills-lock.json; restoring the locked version
```

`install --dry-run` lists the skills it would restore without changing any files.

Read the hint from `check` carefully too. When a skill has been edited, it says:

```text
✎ review-note has local changes

1 skill(s) differ from skills-lock.json; run npx skills install --force to restore them
```

"Restore" here does not mean saving your edit. It means **throwing the edit away and going back to the locked version**.

## Edits that check misses

No `modified` in the output does not prove that a skill is safe to update. I confirmed three gaps.

**1. Editing `.claude/skills/` after installing with `--copy`.** With the default symlinks, both paths lead to the same file, so an edit through either one is detected. `--copy` keeps separate files, and in this lab `check` examined only `.agents/skills/`.

```sh
./case.sh .claude yes update --copy
```

```text
before .agents=fd01599d .claude=6dd28b5e lock=4dff9716@b87e68d
check  exit=1 outdated
update exit=0
after  .agents=e944c396 .claude=e944c396 lock=5b7e3b3b@1e4a682
```

The `.claude` hash is different, yet there is no `modified`, and `update` replaced both copies with the new upstream version. Had upstream stayed the same, `check` would have returned `up_to_date` and exit code 0. In that situation `install` saw that `.agents` matched the lock and left the edited `.claude` copy alone.

**2. Global skills.** I edited a skill installed with `-g`, and `check -g --json` reported `up_to_date`. After an upstream change, `update -g -y` overwrote it. The [documentation](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md#skills-check) also says that `modified` is for project skills.

**3. `metadata.json`.** This file is [excluded from the content hash](https://github.com/vercel-labs/skills/blob/v1.12.2/README.md#lock-file-content-hash). When I added one to the skill folder, `check` did not report it, and the next update with an upstream change deleted it. The same file named `notes.txt` was detected.

## An update script that stops on local edits

Exit code 1 from `check` can mean an available update, a missing folder, a local edit or a failed check. The script therefore reads the JSON and **lets through only the states it knows are safe**. It also compares the copies in each agent's folder to cover gap 1.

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

In the first two cases it stopped with exit code 2, and neither the skill files nor the lock file changed. I also confirmed that it stops without updating when:

- the upstream repository cannot be reached, the installed folder is missing, or the lock file is missing or broken
- `check` returns an empty array, something other than JSON, or an unknown status (tested with a fake CLI)
- a skill name is mistyped
- the CLI is 1.12.1, which has no `check --json`

In a real project, run it from the project root without `SKILLS_BIN`, and it uses `npx` to run 1.12.2. If you have several skills, one edited skill stops the whole run. To update only the ones you have not edited, name them: `node safe-update.mjs skill-name`.

It has limits. It does not handle global skills, it cannot detect `metadata.json`, and it does not compare copies stored anywhere other than `.name/skills/` folders in the project root. If a skill's name differs from its folder name, as with `Review Note`, the script stops even when nothing was edited. **Committing the skill folder before you update is still the most reliable safeguard.**

## If your edit is already gone

It depends on whether Git ever stored the edit.

| Before the overwrite | Result of `git restore` |
| --- | --- |
| Committed | Edit recovered |
| Only `git add` | Edit recovered (the staged content) |
| Neither | Back to the content first installed, **edit not recovered** |

In the last case Git never had the edit. Your editor's local history or a backup may have it, but I did not test those. Teams that put `.agents/skills/` in `.gitignore` and commit only the lock file cannot recover the edit from Git either.

This reproduces the committed case:

```sh
cd "$LAB" && ./case.sh .agents no "check -p" && cd project
F=.agents/skills/review-note/SKILL.md
git commit -qam 'Limit notes to 3 lines' # skip this line to try the uncommitted case
echo 'Mention the tests you ran.' >>../upstream/skills/review-note/SKILL.md
git -C ../upstream commit -qam v2
skills update -p -y
git diff -- "$F"
```

`git restore "$F"` alone brings back your edit but drops the new upstream content. To keep both, merge them with [`git merge-file`](https://git-scm.com/docs/git-merge-file). The common base is the upstream file at the commit in the previous lock file.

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

In a real project, replace `../upstream` with a clone of the upstream repository. If you have already committed the update, replace `HEAD` with the commit just before it. If you had only run `git add`, replace `"HEAD:$F"` with `":$F"`. If you edited files other than `SKILL.md`, widen `git diff` and the recovery to the whole skill folder. If both sides changed the same line, conflict markers are left in `../ours.md` and the copy step does not run, so you need to resolve them by hand.

The recovered file still differs from the lock file. `check` reports `modified`, and the next upstream change will cause the same loss.

## Keep the team's changes for good

Make your version the source. Fork the upstream repository, commit the team's change there, and install the skill from the fork.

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

`add` switched the source URL in the lock file to the fork. After I merged v2 into the fork and updated, the installed file matched the merged result above, and `check` returned `up_to_date`. From now on, the team edits the fork, not the project. You also decide when to take upstream changes, because that happens when you merge.

## What changed in 1.12.2, and a summary

`check --json` was added in [1.12.2](https://github.com/vercel-labs/skills/releases/tag/v1.12.2). For detecting local edits, only the JSON output is new. Under the same conditions, `check` in 1.11.0 and 1.12.1 already printed `has local changes`, and `update` overwrote the edit in the same way. A mode that preserves local edits to global skills has been requested in [issue #455](https://github.com/vercel-labs/skills/issues/455), which was still open on December 24, 2026.

- Commit an edited skill right away.
- Check for local edits before updating, as `safe-update.mjs` does.
- Keep long-lived changes in a fork.

These results are for skills CLI 1.12.2 with Git sources. Releases are frequent, so rerun `case.sh` when you move to a new version. When you are done, delete the folder and close the terminal in which you changed `HOME`.

```sh
cd "$LAB/.." && rm -rf skills-edit-lab
exit
```
