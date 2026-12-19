---
{
  "title": "Git worktree 提示分支已检出时，如何保留未提交改动",
  "description": "复现 Git 的 already checked out 错误，找到检出了该分支的工作树，并继续未提交的工作或从新分支并行开始。",
  "language": "zh-CN",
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
  "reviewScope": "在 macOS（arm64）上使用 Git 2.42.0 和独立临时仓库，自行核对了重复检出被拒绝的结果、各路径的状态，以及新建分支前后的已暂存和未暂存差异、未跟踪文件的字节内容。",
  "reviewSources": [
    "https://git-scm.com/docs/git-worktree/2.42.0",
    "https://git-scm.com/docs/git-status#_short_format"
  ]
}
---
如果 `git worktree add` 报出 `already checked out at`，就按错误中的路径找到该分支。**要继续未提交的工作，重新打开原工作树。要开始另一项任务，从所需的提交创建一个新分支。** 各工作树共享分支引用，同时各自拥有工作目录和索引。[Git 2.42.0 worktree 文档](https://git-scm.com/docs/git-worktree/2.42.0)

[Orca 工作树入门（英文）](/en/posts/2026-11-12-orca-worktree-guide/)介绍如何打开并验证工作区，[Spring Boot 并行工作树实战](/zh-CN/posts/2026-12-17-orca-worktree-spring-boot/)介绍两个已打开的工作树如何处理应用端口冲突。这里的错误发生在应用启动前，Git 拒绝重复检出同一分支。

![Git 拒绝重复检出后，找到现有分支的路径并检查各路径的状态。可以继续现有改动，也可以从同一提交创建新分支并检查两个工作树。](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-zh-CN.svg)

图中先根据报错定位工作树并检查状态，再判断是继续现有改动，还是另开一项工作。

## 在临时仓库中复现错误

实测使用 macOS（arm64）、Git 2.42.0 和 POSIX shell。请在同一个新 shell 中依次运行各段命令。第一段在 `/tmp` 下创建实验仓库，并在该 shell 中跳过全局和系统级 Git 配置。它在 `report` 的同一个文件中分别写入已暂存和未暂存的改动，再创建一份未跟踪的笔记。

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

尝试在 `parallel` 中检出同一个 `feature/report` 分支。实验中第一条命令应当失败。接下来查看工作树列表，并检查各路径的状态。

```sh
git -C "$lab/main" worktree add "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

在 `worktree list --porcelain` 中，找到 `branch refs/heads/feature/report` 所在的记录。同一条记录里的 `worktree` 行就是现有路径。`HEAD` 显示检出的提交，未提交改动则要通过各路径的 `status` 查看。实验中 `main` 的状态干净，`report` 中的 `MM feature.txt` 表示索引和工作目录均有改动，`?? notes.txt` 表示文件未被跟踪。`--untracked-files=all` 仍会隐藏忽略规则排除的文件。[Git status 短格式说明](https://git-scm.com/docs/git-status#_short_format)

![Git 2.42.0 终端输出。Git 拒绝重复检出 feature/report。新分支状态干净，原路径仍显示 MM feature.txt 和 ?? notes.txt。](/assets/img/architecture/2026-12-19-git-worktree-branch-already-checked-out-terminal.png)

图中是实际终端输出的节选。重复添加返回退出码 128，未创建 `parallel` 路径。若路径无法打开，或列表标记了 `locked`、`prunable`，先确认工作树的位置以及是否有人使用。即使工作树状态干净，分支也可能已经在其中检出。

## 继续现有改动

如果要继续同一项工作，先确认是否有其他 shell 或编辑器正在使用该路径，再打开 `report`。分别查看已暂存差异、未暂存差异和未跟踪文件，确认这些是要接着处理的改动。

```sh
cd "$lab/report" || exit 1
git status --short --branch --untracked-files=all
git --no-pager diff --cached
git --no-pager diff
cat notes.txt
```

实测中，`git diff --cached` 显示 `staged edit`，`git diff` 显示 `unstaged edit`，`cat` 输出 `draft note`。

## 从另一个分支开始并行工作

要开始另一项任务，选择一个新路径和未使用的分支名。示例以 `feature/report` 当前的提交为起点。如果希望从 `main` 开始，就将最后一个参数改为 `main`。

```sh
git -C "$lab/main" worktree add -b feature/report-followup \
  "$lab/parallel" feature/report
git -C "$lab/main" worktree list --porcelain
git -C "$lab/main" status --short --branch --untracked-files=all
git -C "$lab/parallel" status --short --branch --untracked-files=all
git -C "$lab/report" status --short --branch --untracked-files=all
```

如需对照原有改动，可以重新运行上面的差异和笔记检查命令。实测中，两个功能工作树的 `HEAD` 相同。新的 `parallel` 只有已提交的 `base` 行，状态干净。创建分支前后，`report` 的状态、两份差异及 `notes.txt` 的内容逐字节一致。接下来的工作若需要这些未提交改动，请回到 `report`。
