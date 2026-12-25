---
kind: post
publishedAt: 2026-11-17T06:00:28.593Z
updatedAt: "2026-12-25T02:37:40Z"
reviewedAt: "2026-12-25"
reviewStatus: source-audited
reviewScope: "T3 Code 0.1.17, Orca 1.4.322, Herdr app 0.1.21, herdr-core 0.1.23 and Herdr TUI 0.9.5 checked against official documentation and repositories on December 25, 2026. Results of two earlier exercises quoted from this blog. No new product run."
reviewSources:
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/diffs.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/source-control.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/permission-modes.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/remote-access.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/subagents.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/README.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/faq.md
  - https://orca.dev/docs/review/annotate-ai-diff
  - https://orca.dev/docs/model/agents-sessions
  - https://orca.dev/docs/ssh
  - https://orca.dev/docs/agents/native-chat
  - https://orca.dev/docs/mobile
  - https://herdr.dev/tui/docs/connecting-machines/
  - https://herdr.dev/
  - https://herdr.dev/core/
  - https://herdr.dev/mobile
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md
  - https://github.com/pingdotgg/t3code/tree/v0.1.17
  - https://orca.dev/
  - https://orca.dev/docs/model/worktrees
  - https://herdr.dev/guide/
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/install.md
  - https://orca.dev/docs/install
  - https://herdr.dev/tui/docs/install/
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/background-service.md
  - https://orca.dev/docs/review/diff-viewer
  - https://orca.dev/docs/review/commit-push
  - https://orca.dev/docs/cli/overview
  - https://orca.dev/docs/settings
  - https://orca.dev/docs/model/session-restore
  - https://orca.dev/docs/ways-to-run
  - https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md
  - https://herdr.dev/tui/docs/session-state/
language: en
translationKey: 2026-11-16-t3code-orca-herdr
routeSlug: 2026-11-16-t3code-orca-herdr
title: "T3 Code vs Orca vs Herdr: choosing an AI coding workspace"
description: Compare task management, worktrees, code review, permissions, and
  session persistence in T3 Code, Orca, and Herdr.
categories:
  - ai
tags:
  - t3-code
  - orca
  - herdr
  - ai-agent
  - git-worktree
---
**Start with T3 Code if you want to follow requests, approvals, and changes as conversation threads on desktop, web, and phone. Choose Orca if you want an editor, browser, and diff for each worktree, or Herdr if you work mainly in terminals or want to reshape the interface yourself.** All three run several agents and can create worktrees, so compare how you start work, review it, and return to it.

<div style="overflow-wrap: normal">

| Your situation | Start with | Why | Watch out for |
| --- | --- | --- | --- |
| Review code changes on screen and take them to a PR | Orca or T3 Code | Both let you comment on diff lines, send the comments to the agent, and open a PR. Orca organizes this by worktree, T3 Code by thread | Both start agents without approval prompts by default. In T3 Code, turn on Git actions first, because web and desktop hide them by default, and remember that one turn's diff is not the whole branch |
| Run agents for a long time without leaving the terminal, locally or over SSH | Herdr TUI | It runs inside the terminal you already use. Agents keep running after you detach, and one window can list several SSH machines | Its agents do not appear in Herdr's desktop or phone app. Herdr's desktop app and Orca also keep agents running on SSH hosts; T3 Code needs its background service for unattended work |
| Check on agents from a phone | T3 Code | Its released iOS and Android apps show the same threads as desktop and web, including approvals and PRs | Orca's app also handles approvals and PR comments but is in beta; Herdr's opens the real terminal over SSH. With any of them, the computer running the agents must stay awake |
| Switch models during a chat or hand work to another agent | T3 Code or Orca | A T3 Code thread can change models or delegate a task to a different agent. Orca's chat screen can change models and hand the chat to another agent | T3 Code needs a supported agent or one that speaks ACP, and its FAQ says local models are not supported. In Orca, the choices depend on the agent. Herdr has commands for running helper agents |
| Rearrange the interface or add your own panels | Herdr desktop app | Layouts, keys, and panels are files that your agent can edit | Mods, the scripts that add features to the app, run with your access and do not ask permission for each program or network request |
| Make one short change | None | Your current terminal and Git may be enough | Each tool adds sessions and settings to manage |

</div>

The table draws on T3 Code's [diff](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/diffs.md), [Git actions](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/source-control.md), [permission](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/permission-modes.md), [remote access](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/remote-access.md), and [delegation](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/subagents.md) guides, its [README](https://github.com/pingdotgg/t3code/blob/v0.1.17/README.md), and its [FAQ](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/faq.md); Orca's [line comments](https://orca.dev/docs/review/annotate-ai-diff), [agent launch defaults](https://orca.dev/docs/model/agents-sessions), [SSH](https://orca.dev/docs/ssh), [chat screen](https://orca.dev/docs/agents/native-chat), and [mobile](https://orca.dev/docs/mobile) pages; and Herdr's [SSH machines](https://herdr.dev/tui/docs/connecting-machines/), [interface files](https://herdr.dev/), [helper agents](https://herdr.dev/core/), [phone app](https://herdr.dev/mobile), and [mod security](https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md) pages.

The tools compared are [T3 Code](https://github.com/pingdotgg/t3code/tree/v0.1.17), [Orca](https://orca.dev/), and [Herdr](https://herdr.dev/). T3 Code is separate from T3 Stack. I checked the official documentation and repositories on December 25, 2026. The versions were T3 Code 0.1.17, Orca 1.4.322, Herdr app 0.1.21, herdr-core 0.1.23, and Herdr TUI 0.9.5. The choices above are my reading of those sources, not a performance test.

## What organizes the work?

<div style="overflow-wrap: normal">

| Criterion | T3 Code | Orca | Herdr |
| --- | --- | --- | --- |
| Main workflow | Requests, approvals, and changes in projects and threads | Agents, files, browsers, and diffs per worktree | Terminals and agents in the app or TUI, with customizable screens |
| Work separation | You choose a new worktree or the main checkout for each thread | A worktree and branch for each task | Worktrees in app and TUI; a pane is not itself a worktree |
| Change review | Separate views for one turn, uncommitted changes, and the whole branch | Worktree diffs, line comments, file staging | The app's Changes panel shows uncommitted diffs and commits all of them together; in the TUI, use terminal tools or plugins |
| Approval prompts | New threads default to Full access; change the mode per thread | Supported agents launch with flags that skip prompts; choose Manual, Auto, or Yolo in settings | Agents run in real terminals, so set permissions in each agent |
| After you close the window | The desktop app's local server stops with its last window; the background service keeps running | Agents keep running while the background daemon is alive; choosing Quit Completely stops them | Agents keep running in herdr-core (app) or the TUI's own server |
| Remote use | Connect other devices to a server, or add SSH hosts from the desktop app | SSH hosts and remote Orca servers | SSH machines, added separately in the app/core and the TUI |
| Desktop platforms | macOS, Windows, Linux | macOS on Apple silicon and Intel, Windows, Linux | App: macOS on Apple silicon, Windows x86_64, Linux. TUI: also Intel Macs |
| License and price | MIT, free app. T3 Connect is free for up to 3 host machines; a paid T3 Chat plan raises the limit | MIT, free app | Apache 2.0, free apps |

</div>

None of these prices includes the models or remote machines you use. The workflow descriptions come from T3 Code's [source-control documentation](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/source-control.md), Orca's [worktree documentation](https://orca.dev/docs/model/worktrees), and Herdr's [app guide](https://herdr.dev/guide/). Platform details come from the [T3 Code](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/install.md), [Orca](https://orca.dev/docs/install), and [Herdr TUI](https://herdr.dev/tui/docs/install/) installation guides, and the Changes panel description from its [source](https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js). If the table does not mention a feature, that does not mean the product lacks it.

## T3 Code: follow conversations and execution results together

T3 Code connects installed providers to projects and threads. The [v0.1.17 README](https://github.com/pingdotgg/t3code/blob/v0.1.17/README.md) describes mobile, web, and desktop clients and connections to existing providers such as Codex and Claude Code. T3 Code does not provide models, so install and sign in to an agent first.

Its strength is following requests, execution, approvals, and changes in one thread. The source-control documentation distinguishes a turn's own changes from the complete comparison against a base branch. If an agent fetches current code and then edits it, for example, reading only the turn's change list does not complete review of the whole branch.

New threads start in Full access, which runs commands and edits without approval prompts. Permission modes also do not mean exactly the same thing across providers. Choose a mode using the [permission documentation](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/permission-modes.md) and inspect actual approval requests. An approval interface does not itself isolate operating-system file and network access.

Server lifetime also matters remotely. The [remote-access guide](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/remote-access.md) says closing the desktop app's last window stops its local server. For work that must continue, install the separate [background service](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/background-service.md). It runs on Linux, macOS, and Windows. On Windows and macOS it stops when you sign out, and on every platform the computer must stay awake. Prepare provider authentication and the repository on the server as well.

T3 Code is a poor fit if your agent is neither supported nor available over ACP, or if you want each agent's own terminal screen to be the main view.

## Orca: combine task-specific development screens and review

Orca is a development environment for creating a worktree per task and managing agents, editor, browser, and diffs within it. The [diff documentation](https://orca.dev/docs/review/diff-viewer) describes changed lines, staging by file, and conflict resolution. You can also [commit, push, and open a PR](https://orca.dev/docs/review/commit-push) from the same worktree. It suits workflows that change a UI, inspect it in a browser, and review code changes.

Its strength is keeping task files and review screens in the same worktree context. Even with multiple agents, the interface helps connect changes to their branches. CLI and skills also provide ways to control workspaces and terminals. [CLI guide](https://orca.dev/docs/cli/overview)

Check the permission settings before your first task. Orca launches supported agents with flags that skip approval prompts; for Codex, the flag also turns off Codex's own sandbox. A worktree does not restrict access to the rest of the machine or the network. Under **Settings → Agents**, you can choose Manual, Auto, or Yolo, or edit one agent's launch arguments. [Launch defaults](https://orca.dev/docs/model/agents-sessions) · [Permission settings](https://orca.dev/docs/settings)

Orca is a poor fit if you want to stay inside your existing terminal or do not want to learn a desktop environment and its Git workflow. For one short change, managing worktrees and multiple screens may cost more effort than it saves. More agents can mean more results to review and more resource usage. Parallel execution does not guarantee a proportional time saving.

According to the [session-restoration guide](https://orca.dev/docs/model/session-restore), agents keep running after app closure while the daemon remains alive. Quit Completely, a host reboot, or a daemon crash stops them; restoring workspace layout and scrollback differs from restoring running processes. [Remote execution](https://orca.dev/docs/ways-to-run) is also supported, but tools and credentials must be prepared separately on the executing host.

## Herdr: configure terminals and work screens yourself

Distinguish Herdr's **desktop app, herdr-core, and Herdr TUI**. The app runs on herdr-core, while TUI uses a separate server. The official FAQ explicitly says the app and TUI do not share agent lists. [Herdr official site](https://herdr.dev/)

Its strength is that terminals run separately from the interface, so you can change the interface without stopping them. The [core guide](https://herdr.dev/core/) describes running programs, starting other tasks, reading results, and connecting remote machines. The [app guide](https://herdr.dev/guide/) also presents asking an agent to change layouts or features. It is worth considering if you want a custom dashboard while retaining your terminal-centered development setup.

Herdr is a poor fit if you expect line-by-line review and PR handling in one built-in screen, or need the desktop app on an Intel Mac. You also take on more responsibility for understanding its components and extensions. App status depends on OSC 7501 reports from programs; a program can run without displaying status if it does not report it. Do not confuse that with TUI agent-detection rules. Also check which commands and external connections custom mods or plugins use.

Terminals survive app closure while core is alive. Rebooting the device or stopping core ends the processes, and the [FAQ](https://herdr.dev/) says you start the agent again yourself. The [herdr-core 0.1.23 changelog](https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md) adds an exception for programs that tell the terminal how to resume them, such as pi. I did not test this. TUI separately supports restoring layouts and resuming supported agent sessions after a server restart. [TUI restoration guide](https://herdr.dev/tui/docs/session-state/)

## Worktree boundaries shared by all three

When multiple agents change the same files concurrently, task-specific worktrees make changes easier to track. Separate file directories do not automatically separate databases, development-server ports, external accounts, or credentials. This limitation applies to all three tools.

![Create two worktrees from a base repository and write different content. Compare each file and change list with the base; review actual merging separately](/assets/img/architecture/t3code-orca-herdr-en.svg)

The code below checks the file separation shown in the diagram. It creates a temporary repository in a macOS or Linux shell with Git installed and leaves existing projects untouched. It does not run agents or compare product performance.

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

The following output was observed in a local shell.

```text
A: task A
B: task B
base: base
A 변경 파일: app.txt
B 변경 파일: app.txt
```

A and B preserve different content but modify the same file. Review the intent of both changes when integrating them. The example does not automatically delete its temporary directory.

## Which tool should you try first?

Pick a starting point from the first table, then try it on a small task. Two exercises on this blog show what to check.

On December 17, I gave [all three tools the same two bugs](/en/posts/2026-12-17-t3-code-orca-herdr-same-task/) from one starting commit. OpenCode CLI ran with a small local model, Qwen3-4B, in the terminal of each tool's worktree. The versions were T3 Code 0.1.16, Orca 1.4.311, and Herdr TUI 0.9.5 on one Apple M2 Mac. After independent reruns, both fixes passed in T3 Code and Orca, and neither passed in Herdr.

In Herdr, the model supplied incorrect absolute paths, so its reads or edits were denied. Checkout paths differed between the tools, so this does not show that any product edits code better. The exercise did not measure speed, use T3 Code's own chat threads for the edits, or test Herdr's desktop app. On December 18, [a different pair of fixes with Codex CLI](/en/posts/2026-12-18-orca-herdr-parallel-development/) checked the actual worktree path first, and both passed in Orca and in Herdr TUI. The model and agent had also changed, so the two results are not directly comparable.

Whichever tool you try, confirm the worktree path and permissions first. Then use the same repository, task, and model, and treat closing the app window, disconnecting a client, stopping the server, and rebooting the host as separate tests.

Continue with the [T3 Code example](/en/posts/2026-11-12-t3-code-workflow/), [Orca guide](/en/posts/2026-11-12-orca-worktree-guide/), or [detailed Orca and Herdr comparison](/en/posts/2026-11-15-orca-herdr-comparison/). .
