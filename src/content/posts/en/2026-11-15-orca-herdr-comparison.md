---
kind: post
publishedAt: 2026-11-17T06:00:28.591Z
updatedAt: "2026-12-25T02:37:40Z"
reviewedAt: "2026-12-25"
reviewStatus: source-audited
reviewScope: "Orca 1.4.322, Herdr app 0.1.21, herdr-core 0.1.23 and Herdr TUI 0.9.5 checked against official documentation and repositories on December 25, 2026. Results of two earlier exercises quoted from this blog. No new product run."
reviewSources:
  - https://orca.dev/docs/review/annotate-ai-diff
  - https://orca.dev/docs/review/commit-push
  - https://orca.dev/docs/model/agents-sessions
  - https://orca.dev/docs/ssh
  - https://orca.dev/docs/mobile
  - https://herdr.dev/tui/docs/connecting-machines/
  - https://herdr.dev/
  - https://herdr.dev/mobile
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md
  - https://orca.dev/
  - https://orca.dev/docs/ways-to-run
  - https://orca.dev/docs/model/worktrees
  - https://orca.dev/docs/review/diff-viewer
  - https://orca.dev/docs/install
  - https://orca.dev/docs/telemetry
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js
  - https://herdr.dev/tui/docs/install/
  - https://orca.dev/docs/plugins/overview
  - https://orca.dev/docs/cli/automations
  - https://herdr.dev/tui/docs/plugins/
  - https://orca.dev/docs/first-session
  - https://herdr.dev/guide/
  - https://herdr.dev/tui/docs/cli-reference/
  - https://orca.dev/docs/review/github
  - https://orca.dev/docs/remote-servers
  - https://orca.dev/docs/model/session-restore
  - https://orca.dev/docs/settings
  - https://herdr.dev/core/
  - https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md
  - https://herdr.dev/tui/docs/session-state/
language: en
translationKey: 2026-11-15-orca-herdr-comparison
routeSlug: 2026-11-15-orca-herdr-comparison
title: "Orca vs Herdr: managing AI coding agents and their work"
description: Compare Orca and Herdr worktrees, code review, session persistence,
  remote work, and extensions, with strengths, tradeoffs, and a Git example.
categories:
  - ai
tags:
  - orca
  - herdr
  - ai-agent
  - git-worktree
  - developer-tools
---
**Choose Orca if you want to review each agent's changes on screen and take them through to a pull request. Choose Herdr if you work mainly in terminals or want to reshape the interface yourself.** Both run several coding agents and can create Git worktrees, so the deciding questions are where you review the results and how you return to running work.

<div style="overflow-wrap: normal">

| Your situation | Start with | Why | Watch out for |
| --- | --- | --- | --- |
| Review code changes on screen and take them to a PR | Orca | Every worktree has a diff. You can send line comments to the agent in one batch, then commit, push, and open a PR in the same app | Supported agents start with approval prompts turned off by default |
| Run agents for a long time without leaving the terminal, locally or over SSH | Herdr TUI | It runs inside the terminal you already use. Agents keep running after you detach, and one window can list several SSH machines | Its agents do not appear in Herdr's desktop or phone app. Herdr's desktop app and Orca also keep agents running on SSH hosts, so consider them if you prefer a window |
| Check on agents from a phone | Either | Orca's app shows chats and changed files and can commit. Herdr's app opens the agent's real terminal over SSH without an account | Orca's app is in beta, and its Relay connection requires sign-in. Herdr's app needs SSH access and herdr-core; for the TUI, use an SSH client |
| Rearrange the interface or add your own panels | Herdr desktop app | Layouts, keys, and panels are files that your agent can edit | Mods, the scripts that add features to the app, run with your access and do not ask permission for each program or network request |
| Make one short change | Neither | Your current terminal and Git may be enough | Either tool adds worktrees and sessions to manage |

</div>

The table draws on Orca's [line comments](https://orca.dev/docs/review/annotate-ai-diff), [commit and PR](https://orca.dev/docs/review/commit-push), [agent launch defaults](https://orca.dev/docs/model/agents-sessions), [SSH](https://orca.dev/docs/ssh), and [mobile](https://orca.dev/docs/mobile) documentation, and on Herdr's [SSH machines](https://herdr.dev/tui/docs/connecting-machines/), [interface files](https://herdr.dev/), [phone app](https://herdr.dev/mobile), and [mod security](https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md) documentation.

This comparison covers [Orca](https://orca.dev/) and [Herdr](https://herdr.dev/). Herdr consists of a desktop app, the terminal-based **Herdr TUI**, and the separate **herdr-core** terminal runtime. I checked the official documentation and repositories on December 25, 2026. The versions were Orca 1.4.322, Herdr app 0.1.21, herdr-core 0.1.23, and Herdr TUI 0.9.5. The choices above are my reading of those sources, not a performance test.

## Differences at a glance

<div style="overflow-wrap: normal">

| Criterion | Orca | Herdr |
| --- | --- | --- |
| Main interface | Desktop development environment combining agents, editor, diffs, and browser | Desktop app and separate TUI; herdr-core runs terminals without drawing an interface |
| Work separation | Creates a Git worktree per task and connects branches, terminals, and browser | The app and the TUI can create worktrees. An ordinary terminal pane does not necessarily have its own worktree |
| Code review | Worktree diffs, line comments, file staging, and PR screens | The app's Changes panel shows uncommitted diffs and commits all of them together. I found no line comments or PR step in the app documentation. In the TUI, use terminal tools or plugins |
| After you close the window | Agents keep running while the background daemon is alive; choosing Quit Completely stops them | Agents keep running in herdr-core (app) or the TUI's own server |
| Desktop platforms | macOS on Apple silicon and Intel, Windows, Linux | App: macOS on Apple silicon, Windows x86_64, Linux. TUI: also Intel Macs |
| Extensions | CLI, skills, schedules, and plugins | App layouts and mods, TUI plugins, herdr-core CLI and API |
| Usage data | The desktop app collects product usage data; you can turn it off in settings | The desktop app sends a daily usage report by default; you can turn it off in settings |
| License and price | MIT, free app | Apache 2.0, free apps |

</div>

Neither price includes the models or remote machines you use. Orca does not sell hosting, and its remote modes use machines or cloud accounts you control. [Ways to run Orca](https://orca.dev/docs/ways-to-run)

The table follows Orca's [worktree](https://orca.dev/docs/model/worktrees), [diff](https://orca.dev/docs/review/diff-viewer), [installation](https://orca.dev/docs/install), and [telemetry](https://orca.dev/docs/telemetry) pages, and Herdr's [official site](https://herdr.dev/), [Changes panel source](https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js), [usage report details](https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md), and [TUI installation guide](https://herdr.dev/tui/docs/install/). The extension row uses the [Orca plugin](https://orca.dev/docs/plugins/overview), [Orca automation](https://orca.dev/docs/cli/automations), and [Herdr TUI plugin](https://herdr.dev/tui/docs/plugins/) pages. I did not test every feature listed.

## How the same task changes the workflow

Suppose you delegate an API change and test improvements in the same repository at the same time. If the tasks might touch the same files, separate them into worktrees first. Set the read and write scope for each agent, then review each change before integrating the results.

In Orca, you open a worktree for each task, then run agents and review the diff there. The [first-session guide](https://orca.dev/docs/first-session) describes running agents in multiple independent worktrees and reviewing their individual diffs.

Herdr's desktop app guide gives examples of requesting a worktree per task and starting an agent. The TUI manages workspaces, tabs, and panes and also offers dedicated worktree features. Do not assume multiple panes have different working directories; check the paths and branches before starting. [App guide](https://herdr.dev/guide/) · [TUI worktree commands](https://herdr.dev/tui/docs/cli-reference/)

![Create worktrees A and B from a base commit, write different values, then compare their files and change lists with the base file](/assets/img/architecture/orca-herdr-workflow-en.svg)

The diagram shows the file flow in the Git example below. It does not include running agents or automatically merging results.

## Verify worktree separation yourself

Run this example in a macOS or Linux shell with Git installed. It creates a temporary repository and two worktrees, so it does not modify an existing project. It does not replace Orca or Herdr installation and setup instructions.

```sh
#!/bin/sh
set -eu
case_dir=$(mktemp -d)
git init -q "$case_dir/repo"
git -C "$case_dir/repo" config user.name 'Example Author'
git -C "$case_dir/repo" config user.email 'example@example.invalid'
printf 'base\n' > "$case_dir/repo/app.txt"
git -C "$case_dir/repo" add app.txt
git -C "$case_dir/repo" commit -qm 'Initial commit'
git -C "$case_dir/repo" worktree add -qb task-a "$case_dir/task-a" HEAD
git -C "$case_dir/repo" worktree add -qb task-b "$case_dir/task-b" HEAD
printf 'task A\n' > "$case_dir/task-a/app.txt"
printf 'task B\n' > "$case_dir/task-b/app.txt"
printf 'A: '; cat "$case_dir/task-a/app.txt"
printf 'B: '; cat "$case_dir/task-b/app.txt"
printf 'base: '; cat "$case_dir/repo/app.txt"
printf 'A 변경 파일: '; git -C "$case_dir/task-a" diff --name-only
printf 'B 변경 파일: '; git -C "$case_dir/task-b" diff --name-only
```

The output observed in a local shell was:

```text
A: task A
B: task B
base: base
A 변경 파일: app.txt
B 변경 파일: app.txt
```

Each worktree preserves independent file content, but both tasks modified `app.txt`. Integrating the results in a real project can therefore produce conflicts or semantic contradictions. Worktrees separate file changes; they do not automatically isolate databases, ports, external services, or credentials, or resolve code conflicts. The example does not automatically delete its temporary directory.

When cleaning up actual worktrees, also check each tool's deletion scope. Orca can remove the worktree and branch after confirmation, while Herdr TUI's removal command is documented to remove the checkout without deleting the branch. Check uncommitted changes and unmerged commits before cleanup. [Orca worktrees](https://orca.dev/docs/model/worktrees) · [Herdr TUI CLI](https://herdr.dev/tui/docs/cli-reference/)

## Orca's strengths and tradeoffs

Orca's strength is **an interface connecting work with result review**. The [diff viewer](https://orca.dev/docs/review/diff-viewer) displays changed files and lines and offers conflict resolution and staging by file. You can open a PR and follow its checks without leaving the worktree. [PRs and checks](https://orca.dev/docs/review/github) Keeping a browser and editor in the same workspace makes it useful for changing a web UI and checking it directly.

The [remote execution guide](https://orca.dev/docs/ways-to-run) also explains selecting SSH hosts or servers you manage. Remote Orca Servers, which let several devices share one running Orca, are still in [beta](https://orca.dev/docs/remote-servers). Remote execution does not mean every environment is safely isolated with the same permissions by default. Manage accounts, secrets, and network access on remote machines separately.

According to the [session restoration guide](https://orca.dev/docs/model/session-restore), agents continue after app exit while the background daemon remains alive. Quit Completely, a host reboot, or a daemon crash ends agents running in terminals, and you start them again yourself.

Check the permission settings before your first task. Orca launches supported agents with flags that skip approval prompts, on the reasoning that the worktree acts as the sandbox. For Codex, the flag also turns off Codex's own sandbox. A worktree separates files in the repository, but it does not restrict access to the rest of the machine or the network. Under **Settings → Agents**, you can choose Manual, Auto, or Yolo, or edit one agent's launch arguments. [Launch defaults](https://orca.dev/docs/model/agents-sessions) · [Permission settings](https://orca.dev/docs/settings)

Orca is a poor fit if you want to stay inside your existing terminal or do not want a desktop environment to learn. For a single terminal task, multiple screens and workspaces may be unnecessary. Running several agents can increase model usage, and each independent result needs review. Orca does not guarantee model response accuracy.

## Herdr's strengths and tradeoffs

Herdr's strength is **the flexibility to configure workspaces while retaining running terminals and agents**. The [herdr-core guide](https://herdr.dev/core/) describes retaining terminals after a window closes and interfaces for starting other tasks and reading results. The [official guide](https://herdr.dev/guide/) also introduces modifying app layouts and mods.

Distinguish Herdr's app from its TUI. According to the official site, the desktop app uses herdr-core, but **Herdr TUI uses a separate server and the two environments do not share agent lists.** Closing the app also differs from restarting the computer or runtime. Desktop processes remain alive after closing or updating the app while core is alive, but rebooting the machine or stopping core ends them. The [FAQ](https://herdr.dev/) says panes then return with a shell in the same folder and you start the agent again yourself. The [herdr-core 0.1.23 changelog](https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md) adds an exception for programs that tell the terminal how to resume them, such as pi. I did not test this.

The TUI has its own restoration rules. Detaching and reconnecting retain the original processes while the server is alive. A server restart ends them; layout restoration and resuming supported agent sessions are separate features. [TUI session restoration](https://herdr.dev/tui/docs/session-state/)

Herdr is a poor fit if you expect line-by-line review and PR handling in one built-in screen, or need the desktop app on an Intel Mac. More customization also means more responsibility for checking which permissions and external connections each mod uses. Herdr app status indicators depend on programs reporting [OSC 7501](https://herdr.dev/core/). Unsupported programs can still run but may not display status. Do not assume TUI agent detection and app status reporting are the same feature.

## Which should you choose?

Pick a starting point from the first table, then try it on a small task. Two exercises on this blog show what to check.

On December 17, I gave [T3 Code, Orca, and Herdr the same two bugs](/en/posts/2026-12-17-t3-code-orca-herdr-same-task/). OpenCode CLI ran with a small local model, Qwen3-4B, inside worktrees created by Orca 1.4.311 and Herdr TUI 0.9.5 on one Apple M2 Mac. After independent reruns, both fixes passed in Orca and neither passed in Herdr. In Herdr, the model supplied incorrect absolute paths, so its reads or edits were denied. Checkout paths differed between the tools, so this does not show that either product edits code better.

On December 18, I ran [a different pair of fixes with Codex CLI](/en/posts/2026-12-18-orca-herdr-parallel-development/) and checked the actual worktree path before calling the model. Both fixes passed in Orca 1.4.313 and Herdr TUI 0.9.5. The model and agent had also changed, so the two results are not directly comparable. Neither exercise measured speed or tested Herdr's desktop app.

Whichever tool you try, confirm the worktree path and permissions first. Then use the same repository, task, and model to compare how you inspect changes, resume after an interruption, and integrate the result. .
