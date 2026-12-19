---
{
  "title": "Git worktree: Fix “branch is already checked out” and keep your edits",
  "description": "Reproduce Git's already checked out error, find the worktree that holds the branch, and resume uncommitted work or start a separate branch in parallel.",
  "language": "en",
  "translationKey": "2026-12-19-git-worktree-branch-already-checked-out",
  "routeSlug": "2026-12-19-git-worktree-branch-already-checked-out",
  "kind": "post",
  "publishedAt": "2026-12-19T23:10:55+09:00",
  "categories": [
    "util"
  ],
  "tags": [
    "git",
    "git-worktree",
    "troubleshooting"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "Self-reviewed the duplicate checkout refusal, per-path status, staged and unstaged diffs, and untracked file bytes before and after branching in an isolated temporary repository with Git 2.42.0 on macOS (arm64).",
  "reviewSources": [
    "https://git-scm.com/docs/git-worktree/2.42.0",
    "https://git-scm.com/docs/git-status#_short_format"
  ]
}
---
When `git worktree add` fails with `already checked out at`, use the path in the error to find the branch. **Reopen that worktree to continue your uncommitted work. For a separate task, create a branch with a new name from the commit you need.** Worktrees share branch refs, and each has its own working directory and index. [Git 2.42.0 worktree documentation](https://git-scm.com/docs/git-worktree/2.42.0)

The [Orca Worktree guide](/en/posts/2026-11-12-orca-worktree-guide/) covers opening and verifying a workspace. The [Spring Boot parallel worktree lab](/en/posts/2026-12-17-orca-worktree-spring-boot/) handles an app port collision across two worktrees that are already open. Here, Git refuses to check out the same branch twice before any app starts.

![After Git refuses a duplicate checkout, find the existing branch path and check each status. Resume its edits or create a new branch from the same commit and check both worktrees.](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-en.svg)

The diagram starts with the path reported by Git. Once you check that worktree's status, you can decide whether to resume the existing edits or start a separate task.

## Reproduce the error in a temporary repository

The lab ran on macOS (arm64) with Git 2.42.0 and a POSIX shell. Run the blocks in order in the same fresh shell. The first block creates a lab repository under `/tmp` and skips global and system Git configuration in that shell. It creates a staged edit and an unstaged edit to the same file in `report`, plus an untracked note.

```sh
lab=$(mktemp -d /tmp/git-worktree-lab.XXXXXX) || exit 1
export LC_ALL=C GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
git --version
git init -q -b main "$lab/main"
printf 'base\n' > "$lab/main/feature.txt"
git -C "$lab/main" add feature.txt
git -C "$lab/main" -c user.name='Lab' -c user.email='lab@example.invalid' \
  commit -qm 'Add feature file'
git -C "$lab/main" worktree add -b feature/report "$lab/report"
printf 'staged edit\n' >> "$lab/report/feature.txt"
git -C "$lab/report" add feature.txt
printf 'unstaged edit\n' >> "$lab/report/feature.txt"
printf 'draft note\n' > "$lab/report/notes.txt"
```

Try to check out the same `feature/report` branch in `parallel`. The first command is expected to fail in this lab. Then read the worktree list and check the status at each path.

```sh
git -C "$lab/main" worktree add "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

In `worktree list --porcelain`, the `worktree` line in the same record as `branch refs/heads/feature/report` gives the existing path. `HEAD` shows the checked-out commit. Check each path's `status` for uncommitted changes. In the lab, `main` was clean, and `report` showed `MM feature.txt` for changes in both the index and working directory, and `?? notes.txt` for an untracked file. Files excluded by ignore rules stay hidden with `--untracked-files=all`. [Git status short format](https://git-scm.com/docs/git-status#_short_format)

![Git 2.42.0 terminal output. Git refused a duplicate checkout of feature/report. The new branch was clean and the original path still showed MM feature.txt and ?? notes.txt.](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-terminal.png)

This excerpt shows the actual terminal output. The duplicate add returned exit code 128 and left no `parallel` path. If Git lists a path you cannot open, or reports `locked` or `prunable`, first confirm the worktree's location and whether anyone is using it. A clean worktree can still have the branch checked out.

## Resume the existing edits

If you're continuing the same task, check whether another shell or editor is using the path, then open `report`. Read the staged diff, unstaged diff, and untracked file separately to confirm that these are the edits you want to resume.

```sh
cd "$lab/report" || exit 1
git status --short --branch --untracked-files=all
git --no-pager diff --cached
git --no-pager diff
cat notes.txt
```

In the run, `git diff --cached` showed `staged edit`, `git diff` showed `unstaged edit`, and `cat` printed `draft note`.

## Start parallel work on a separate branch

For a separate task, pick a fresh path and an unused branch name. This example starts from the current commit of `feature/report`. To start from `main`, pass `main` as the last argument.

```sh
git -C "$lab/main" worktree add -b feature/report-followup \
  "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/parallel" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

To compare the original edits, rerun the earlier diff and note commands. Both feature worktrees had the same `HEAD` in the run. The new `parallel` had only the committed `base` line and was clean. The status, both diffs, and the contents of `notes.txt` in `report` matched byte for byte before and after creating the branch. Return to `report` if you need those uncommitted edits for your next step.
