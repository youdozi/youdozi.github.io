---
{
  "language": "zh-CN",
  "translationKey": "2026-12-25-betterleaks-missed-secrets",
  "routeSlug": "2026-12-25-betterleaks-missed-secrets",
  "title": "密钥扫描通过了，密钥却还在：worktree、二进制判定和 UTF-16 为何会漏报",
  "description": "复现 Betterleaks 2.0.3 没有报告任何发现、密钥却仍在仓库中的三种情况：分离 HEAD 的 worktree、被 Git 当作二进制的暂存文件和 UTF-16 文件。说明原因和经过验证的应对方法，并提供检查自己仓库的脚本。",
  "categories": [
    "security"
  ],
  "tags": [
    "git",
    "git-worktree",
    "secret-scanning",
    "betterleaks",
    "pre-commit"
  ],
  "kind": "post",
  "publishedAt": "2026-12-25T15:30:49+09:00",
  "reviewedAt": "2026-12-25",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1（arm64）和 Git 2.50.1 上，用假密钥运行了 Betterleaks 2.0.3 和 Gitleaks 8.30.1，并验证了 pre-commit 4.3.0 的 betterleaks-system 钩子。未在 Linux、Windows 或 Docker 版钩子中测试。",
  "reviewSources": [
    "https://github.com/betterleaks/betterleaks/issues/734",
    "https://github.com/betterleaks/betterleaks/issues/744",
    "https://github.com/betterleaks/betterleaks/issues/737",
    "https://github.com/betterleaks/betterleaks/releases/tag/v2.0.3",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml",
    "https://github.com/gitleaks/gitleaks/issues/2337",
    "https://github.com/gitleaks/gitleaks/pull/2353",
    "https://git-scm.com/docs/git-rev-list",
    "https://git-scm.com/docs/gitattributes"
  ]
}
---

密钥扫描显示 `no leaks found`、退出码为 0，仓库里仍可能留着密钥。我用 [Betterleaks](https://github.com/betterleaks/betterleaks) 2.0.3 扫描了格式相同的假密钥，在下面三种情况下，扫描都没有发现密钥，状态也都是 `complete`。

| 密钥所在位置 | 漏掉它的扫描 | 能找到它的方法 |
| --- | --- | --- |
| 只存在于另一个 worktree 的分离 HEAD 上的提交 | 在主 worktree 中运行的历史扫描 | 传入 `git rev-list --all` 的提交列表 |
| 被 Git 当作二进制的暂存文件 | pre-commit 钩子 | 给 `git diff` 加上 `--text` |
| UTF-16 文件 | 钩子、历史和文件扫描全部漏掉 | 扫描转换成 UTF-8 的副本 |

三种情况都已有人提交 issue（[#734](https://github.com/betterleaks/betterleaks/issues/734)、[#744](https://github.com/betterleaks/betterleaks/issues/744)、[#737](https://github.com/betterleaks/betterleaks/issues/737)），截至 2026 年 12 月 25 日仍未关闭。把同样格式的密钥放在普通分支或普通 UTF-8 文件里，每种扫描都能找到。所以工具并不是总会漏报，而是在特定条件下，内容没有送到扫描器，或者送到了却无法识别。

文章后半部分提供只读脚本，可以在你自己的仓库里查找这类提交和文件。

## 密钥在哪一步漏掉

![三条路径。1：只存在于另一个 worktree 的分离 HEAD 上的提交不在扫描起点中，因此不会被读取。2：带有 -diff 属性或含有 NUL 字节的暂存文件，git diff 只输出一行 Binary files differ，内容没有传过去。3：UTF-16 文件的字母之间夹着 NUL 字节，即使文件扫描读到了内容，也匹配不上密钥规则。三条路径的结果都是 0 个发现、complete、退出码 0。](/assets/img/architecture/2026-12-25-betterleaks-missed-secrets-zh-CN.svg)

图中第 3 条是直接读取文件的扫描。在钩子和历史扫描中，UTF-16 文件也会被归为二进制，像第 2 条那样更早就漏掉了。

`complete` 表示扫描器处理完了既定范围，并不表示所有提交和文件都在这个范围内。

## 准备实验

实验不使用真实密钥。脚本每次运行都会生成形似 GitHub 令牌的随机值，只扫描刚创建的仓库，并在输出中遮盖这些值。

Betterleaks 还能把找到的密钥发送给对应的服务，检查是否有效。[文档](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md#provider-requests-are-opt-in)说明该功能默认关闭，但环境变量 `BETTERLEAKS_VALIDATE` 或 `BETTERLEAKS_ANALYZE` 可以将它打开。因此脚本中的每次扫描都加了 `--analyze=false --validate=false`。**`-v` 在 v1 中表示详细输出，在 v2 中则会打开这个验证功能。** 不要把 Gitleaks 或 v1 的命令直接搬过来。

实验环境为 macOS 27.2.1（Apple Silicon）、Git 2.50.1、Bash 3.2、jq 1.7.1 和 Python 3.9.6。先下载官方发布文件并核对校验和。在 Linux 上请换成注释里的文件名，我没有在 Linux 上实际运行。将以下内容保存为 `setup.sh`。

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir leak-lab && cd leak-lab && mkdir bin downloads
bl=betterleaks_2.0.3_darwin_arm64.tar.gz  # Linux x64: betterleaks_2.0.3_linux_x64.tar.gz
gl=gitleaks_8.30.1_darwin_arm64.tar.gz    # Linux x64: gitleaks_8.30.1_linux_x64.tar.gz
(
  cd downloads
  curl -fsSL --remote-name-all \
    "https://github.com/betterleaks/betterleaks/releases/download/v2.0.3/{$bl,checksums.txt}" \
    "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/{$gl,gitleaks_8.30.1_checksums.txt}"
  shasum -a 256 --ignore-missing -c checksums.txt
  shasum -a 256 --ignore-missing -c gitleaks_8.30.1_checksums.txt
)
tar -xzf "downloads/$bl" -C bin betterleaks
tar -xzf "downloads/$gl" -C bin gitleaks
```

```sh
bash setup.sh && cd leak-lab
```

两行都应显示 `OK`。此后的脚本都保存在 `leak-lab` 目录中。先把公用函数保存为 `lib.sh`。

```bash
# Shared helpers for the lab scripts. They source this file from its own folder.
set -euo pipefail
lab=$PWD
report=$lab/report-$(basename "$0" .sh).json
export PATH="$lab/bin:$PATH"
# Ignore personal Git settings and hooks inside the lab.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.invalid
export GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.invalid

# A made-up value with the shape of a GitHub token. It is random on every run.
fake() { printf 'gh%s_%s' p "$(openssl rand -hex 18)"; }

new_repo() {
  rm -rf "$1" && mkdir -p "$1" && cd "$1"
  git init -q -b main . && echo base > base.txt && git add . && git commit -qm base
}

# Run a scanner, then print one line from its JSON report.
run() {
  local label=$1 code=0
  shift
  rm -f "$report"
  "$@" || code=$?
  jq -r --arg label "$label" --arg code "$code" '
    if type == "array" then "\($label) | exit=\($code) findings=\(length)"
    else "\($label) | exit=\($code) findings=\(.scan.num_findings) state=\(.scan.state) bytes=\(.scan.bytes_scanned)" end
  ' "$report"
}
bl() { run "betterleaks $1" betterleaks "${@:2}" --analyze=false --validate=false --redact --silent --log-level error -o "$report"; }
gl() { run "gitleaks $1" gitleaks "${@:2}" --redact --no-banner --log-level error -f json -r "$report"; }
```

输出中的 `bytes` 是工具报告的已扫描字节数。Gitleaks 的 JSON 报告没有完成状态，所以只显示退出码和发现数。

## 1. 另一个 worktree 的分离 HEAD 上的提交

在用 `git worktree add --detach` 创建的目录里提交时，没有分支指向这个提交。用多个 worktree 分别运行多个智能体时，很容易出现这种状态。`worktree.sh` 对比分支上的提交和分离 HEAD 上的提交。

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf wt && new_repo "$lab/wt/repo"

echo '== the key is on a branch checked out in a linked worktree'
git worktree add -q -b feature ../branch
(cd ../branch && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a branch')
bl 'from main worktree' git .
git worktree remove ../branch && git branch -qD feature

echo '== the key is on a detached HEAD in a linked worktree'
git worktree add -q --detach ../linked
(cd ../linked && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a detached HEAD')
echo "git rev-list --all --count: $(git rev-list --all --count)"
bl 'from main worktree' git .
bl 'from linked worktree' git ../linked
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
gl 'from main worktree' git .

echo '== the same commit after its reflog entries are gone'
git reflog expire --expire=now --all
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
```

```sh
bash worktree.sh
```

```text
== the key is on a branch checked out in a linked worktree
betterleaks from main worktree | exit=1 findings=1 state=complete bytes=56
== the key is on a detached HEAD in a linked worktree
git rev-list --all --count: 2
betterleaks from main worktree | exit=0 findings=0 state=complete bytes=5
betterleaks from linked worktree | exit=1 findings=1 state=complete bytes=56
betterleaks with reflogs | exit=1 findings=1 state=complete bytes=130
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
gitleaks from main worktree | exit=1 findings=1
== the same commit after its reflog entries are gone
betterleaks with reflogs | exit=0 findings=0 state=complete bytes=5
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
```

- **分支上的提交能找到。** 即使提交是在链接的 worktree 中创建的，只要有分支指向它，从主 worktree 扫描也能找到。
- **只在分离 HEAD 上的提交会漏掉。** Git 统计到 2 个提交，但扫描的 5 个字节只是第一个提交里的 `base` 那一行。正如[文档](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md#git-options)所说，扫描从“HEAD 和所有非 notes 的 ref”开始，不包括其他 worktree 的 HEAD。
- **借助 reflog 的办法只在有记录时有效。** `--include=history,reflogs` 找到了密钥，但让 reflog 过期后又变回 0 个。在因 `core.logAllRefUpdates=false` 而没有记录的仓库里，结果也是 0 个。
- **传入提交列表则不依赖 reflog。** `git rev-list --all` 默认[包含所有 worktree 的 HEAD](https://git-scm.com/docs/git-rev-list#Documentation/git-rev-list.txt---single-worktree)。

在实际仓库中可以这样运行。默认不扫描直接在合并提交中所做的修改，所以这里还加了 `--include=merges`。

```sh
set -o pipefail
git rev-list --all | betterleaks git . --commit-list-file=- --include=merges --redact --analyze=false --validate=false
```

这个问题主要出现在你自己的电脑上，因为没有推送的提交不会出现在 CI 新克隆的仓库里。如果在链接的 worktree 里扫描，读取的就是该 worktree 的 HEAD，能够找到密钥。

删除 worktree 之后会更难找。执行 `git worktree remove` 后，`git rev-list --all` 只剩 1 个提交，使用 reflog 选项也是 0 个。提交对象在 Git 清理之前仍然存在，用 `--include=unreachable-objects` 扫描已存储的对象仍能找到它。**最好在删除 worktree 之前扫描。** 多个 worktree 中有未提交修改时如何处理，见[解决“already checked out”的文章](/zh-CN/posts/2026-12-19-git-worktree-branch-already-checked-out/)；如何为每个智能体分配 worktree，见 [Orca 与 Herdr 并行开发](/zh-CN/posts/2026-12-18-orca-herdr-parallel-development/)。

## 2. 被 Git 当作二进制的暂存文件

v2.0.3 的 [`.pre-commit-hooks.yaml`](https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml) 执行的命令如下。

```sh
git diff --cached --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact
```

Git 认为文件是二进制时，`git diff` 不输出内容，只输出 `Binary files ... differ`。在 `.gitattributes` 中写上 `-diff` 就会这样，这是隐藏生成文件差异的常见做法。文件开头附近只要有一个 NUL 字节（值为 0 的字节），效果也一样。本实验没有包含另一种情况：在调低了 `core.bigFileThreshold`（默认 512 MB）的仓库里，超过该值的文本文件也会因同样的原因漏掉。用 `staged.sh` 对比。

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf staged

# The command from .pre-commit-hooks.yaml in v2.0.3, plus the report options in bl().
hook() {
  git diff --cached "${@:2}" --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ |
    bl "$1" stdin --git-diff
}

for name in plain nodiff nul; do
  new_repo "$lab/staged/$name"
  echo "== $name"
  echo "token = \"$(fake)\"" > key.txt
  if [ "$name" = nodiff ]; then echo 'key.txt -diff' > .gitattributes; fi
  if [ "$name" = nul ]; then printf 'x\0y\n' >> key.txt; fi
  git add .
  hook 'hook'
  hook 'hook with --text' --text
  gl 'hook' git --pre-commit --staged
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs key.txt
  gl 'files' dir key.txt
done
```

```sh
bash staged.sh
```

```text
== plain
betterleaks hook | exit=1 findings=1 state=complete bytes=51
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=51
gitleaks hook | exit=1 findings=1
betterleaks history | exit=1 findings=1 state=complete bytes=56
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nodiff
betterleaks hook | exit=0 findings=0 state=complete bytes=14
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=65
gitleaks hook | exit=0 findings=0
betterleaks history | exit=1 findings=1 state=complete bytes=70
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nul
betterleaks hook | exit=0 findings=0 state=complete bytes=0
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=55
gitleaks hook | exit=0 findings=0
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=55
gitleaks files | exit=1 findings=1
```

`nodiff` 和 `nul` 都通过了钩子，加上 `--text` 后两个都能找到。提交之后，两者结果不同。Betterleaks 的历史扫描不受 `-diff` 属性影响，找到了密钥；但如果文件前 8,000 字节内有 NUL 字节，历史扫描也会跳过。用 `fs` 直接读取文件则两个都能找到。

我还用 pre-commit 4.3.0 的 `betterleaks-system` 钩子确认过：普通文件是 `Failed`，`-diff` 文件是 `Passed`。钩子的 `args` 只会传给 `betterleaks`，所以要加 `--text`，就得在 `.pre-commit-config.yaml` 中替换整个 `entry`。使用下面的配置后，`-diff` 文件也变成了 `Failed`。

```yaml
repos:
- repo: https://github.com/betterleaks/betterleaks
  rev: v2.0.3
  hooks:
  - id: betterleaks-system
    entry: bash -o pipefail -c 'git diff --cached --text --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact "$@"' --
```

升级 `rev` 时，也要检查原来的 `entry` 是否有变化。

`--text` 有两个局限。

- **大型二进制文件也会被完整读取。** 我把一个 200 MB 的随机数据文件一起暂存，在我的电脑上两种方式各测了一次：耗时从 0.7 秒增加到 14.1 秒，占用内存最多的进程从约 44 MB 增加到 1 GB。如果经常提交大文件，可以保持钩子不变，用后面的检查脚本找出被当作二进制的文件，再单独扫描。
- **仍会漏掉 UTF-16。** 下一节会验证。

## 3. UTF-16 文件

在 UTF-16 中，一个英文字母占两个字节，其中一个是 NUL。`ghp_` 会存成 `g 0 h 0 p 0 _ 0`，与按 UTF-8 编写的规则对不上。issue #737 提到，Windows PowerShell 5.1 的 `>` 和 `Out-File` 默认生成 UTF-16LE 文件。

`utf16.sh` 对比一个 UTF-8 对照文件和四种 UTF-16 文件。LE 和 BE 是字节顺序，BOM 是文件开头标明该顺序的两个字节。

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf utf16

check() { # name, encoding, byte-order mark
  new_repo "$lab/utf16/$1"
  echo "== $1"
  { printf "$3"; printf '$token = "%s"\r\n' "$(fake)" | iconv -f UTF-8 -t "$2"; } > deploy.ps1
  git add .
  git diff --cached --text | bl 'hook with --text' stdin --git-diff
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs deploy.ps1
  gl 'files' dir deploy.ps1
  git show HEAD:deploy.ps1 | iconv -f "$2" -t UTF-8 | bl 'UTF-8 copy' stdin
}

check utf8 UTF-8 ''
check utf16le-bom UTF-16LE '\377\376'
check utf16le UTF-16LE ''
check utf16be-bom UTF-16BE '\376\377'
check utf16be UTF-16BE ''
```

```sh
bash utf16.sh
```

```text
== utf8
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=53
betterleaks history | exit=1 findings=1 state=complete bytes=58
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=53
gitleaks files | exit=1 findings=1
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=53
== utf16le-bom
betterleaks hook with --text | exit=0 findings=0 state=complete bytes=108
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=0 findings=0 state=complete bytes=108
gitleaks files | exit=0 findings=0
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=56
```

没有 BOM 的 `utf16le`、`utf16be` 和带 BOM 的 `utf16be-bom`，发现数和退出码都与 `utf16le-bom` 相同，因此省略了输出。加上 `--text` 后，扫描器读完了 108 个字节，仍然没有找到。扫描转换后的副本时，五种情况全部找到。不需要修改原文件，也不用创建临时文件，把 `git show` 的输出转换后传入即可。

如果以后新增的 `.ps1` 必须保持 UTF-16，可以把编码告诉 Git。

```sh
echo '*.ps1 text working-tree-encoding=UTF-16LE-BOM eol=crlf' >> .gitattributes
```

使用这项设置后，工作目录里的文件仍是 UTF-16，但 [Git 以 UTF-8 存储](https://git-scm.com/docs/gitattributes#_working_tree_encoding)。我用带 BOM 的 UTF-16LE 文件测试，原来的钩子和历史扫描都找到了密钥。读取工作目录的 `fs` 仍会漏掉。已经提交的内容不会改变，也有 Git 客户端不支持这个属性，请先确认团队使用的工具。

## 与 Gitleaks 8.30.1 对比

我把同样的输入交给了 Gitleaks 的最新正式版。下表只反映这三种条件，不代表两个工具的整体检测能力。

| 输入 | 扫描方式 | Betterleaks 2.0.3 | Gitleaks 8.30.1 |
| --- | --- | --- | --- |
| 分离 HEAD 上的提交 | 从主 worktree 扫描历史 | 漏掉 | 找到 |
| `-diff` 文件 | 钩子 | 漏掉 | 漏掉 |
| `-diff` 文件 | 历史 | 找到 | 漏掉 |
| 含 NUL 字节的文件 | 钩子、历史 | 漏掉 | 漏掉 |
| 含 NUL 字节的文件 | 文件 | 找到 | 找到 |
| UTF-16 文件 | 钩子、历史、文件 | 漏掉 | 漏掉 |

Gitleaks 运行 `git log --all` 和 `git diff` 并读取输出。因此它能看到其他 worktree 的提交，但历史扫描也会受 `-diff` 影响。钩子的问题已报告为 [gitleaks#2337](https://github.com/gitleaks/gitleaks/issues/2337)，[修复 PR #2353](https://github.com/gitleaks/gitleaks/pull/2353) 尚未合并。

## 检查自己的仓库

`audit.sh` 会列出只存在于其他 worktree HEAD 上的提交、处于分离 HEAD 的 worktree，以及被当作二进制的暂存文件。它不会修改仓库。**提交会覆盖所有 worktree，暂存区则只检查运行脚本的那个 worktree。** 如果使用多个 worktree，请在每个 worktree 中都运行这两个脚本。

```bash
#!/usr/bin/env bash
# Read-only. Run it inside the repository you want to check.
set -euo pipefail

echo "commits Git lists: $(git rev-list --all --count)"
echo "without other worktrees' HEADs: $(git rev-list --single-worktree --all --count)"

echo '-- commits only another worktree HEAD reaches'
comm -13 <(git rev-list --single-worktree --all | sort) <(git rev-list --all | sort) |
  while read -r id; do git log -1 --format='%h %s' "$id"; done

echo '-- worktrees with a detached HEAD'
git worktree list --porcelain | awk '/^worktree /{path = substr($0, 10)} /^detached$/{print path}'

echo '-- staged files Git shows as binary'
git diff --cached --numstat --no-renames --diff-filter=d | awk -F '\t' '$1 == "-" {print $3}'
```

`scan_utf16.py` 在暂存区和 Git 列出的所有提交中查找疑似 UTF-16 的文件，在内存中转换成 UTF-8 后扫描副本。有些规则只适用于特定文件名，所以会同时传入路径。需要 Git 2.36 或更高版本。

```python
#!/usr/bin/env python3
"""Find UTF-16 blobs in the index and in all commits Git lists, and scan UTF-8 copies.

Read-only: the copies exist only in memory and are piped to betterleaks.
"""
import json
import subprocess
import sys

LIMIT = 64 * 1024 * 1024  # skip larger blobs, but say so


def git(*args):
    return subprocess.run(["git", *args], stdout=subprocess.PIPE, check=True).stdout


def utf16_codec(data):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "utf-16"
    # Without a byte-order mark, guess: ASCII text in UTF-16 has a zero in every other byte.
    head = data[:4096]
    pairs = len(head) // 2
    even, odd = head[0::2].count(0), head[1::2].count(0)
    if odd > pairs * 0.4 and even < pairs * 0.05:
        return "utf-16-le"
    if even > pairs * 0.4 and odd < pairs * 0.05:
        return "utf-16-be"
    return None


def scan(text, path):
    out = subprocess.run(
        # Some rules apply only to certain file names, so pass the path too.
        ["betterleaks", "stdin", "--set-attr", f"path={path}",
         "--analyze=false", "--validate=false", "--redact", "--silent", "--log-level", "error", "-o", "-"],
        input=text.encode("utf-8"), stdout=subprocess.PIPE).stdout
    result = json.loads(out)  # no report means the scan failed, so stop here
    if result["scan"]["state"] != "complete":
        sys.exit("betterleaks did not finish")
    return [finding["rule_id"] for finding in result["findings"]]


paths = {}
for line in git("rev-list", "--all", "--objects").splitlines():
    oid, _, path = line.partition(b" ")
    paths.setdefault(oid, set()).add(path)
for entry in git("ls-files", "--stage", "-z", ":/").split(b"\0")[:-1]:
    info, path = entry.split(b"\t", 1)
    if not info.startswith(b"160000"):  # a submodule commit is not in this repository
        paths.setdefault(info.split()[1], set()).add(path)

checked = leaks = skipped = 0
reader = subprocess.Popen(["git", "cat-file", "--batch-command"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def ask(command, oid):
    reader.stdin.write(command + b" " + oid + b"\n")
    reader.stdin.flush()
    return reader.stdout.readline().split()


for oid, names in paths.items():
    _, kind, size = ask(b"info", oid)
    if kind != b"blob":
        continue
    names = sorted(name.decode("utf-8", "replace") for name in names)
    if int(size) > LIMIT:
        skipped += 1
        print(f"skipped, too large: {oid[:8].decode()} {names[0]}")
        continue
    ask(b"contents", oid)
    data = reader.stdout.read(int(size) + 1)[:-1]
    codec = utf16_codec(data)
    if codec:
        checked += 1
        for name in names:
            rules = scan(data.decode(codec, "replace"), name)
            leaks += len(rules)
            print(f"{codec}: {oid[:8].decode()} {name}: {', '.join(rules) or 'no findings'}")
print(f"UTF-16 blobs: {checked}, findings: {leaks}, skipped: {skipped}")
sys.exit(1 if leaks else 2 if skipped else 0)
```

在前面创建的三个仓库中运行。

```sh
lab=$PWD
export PATH="$lab/bin:$PATH"

(cd wt/repo && bash "$lab/audit.sh")

echo changed >> staged/nodiff/key.txt
git -C staged/nodiff add key.txt
(cd staged/nodiff && bash "$lab/audit.sh")

(cd utf16/utf16le && python3 "$lab/scan_utf16.py")
```

```text
commits Git lists: 2
without other worktrees' HEADs: 1
-- commits only another worktree HEAD reaches
efb627c key on a detached HEAD
-- worktrees with a detached HEAD
/path/to/leak-lab/wt/linked
-- staged files Git shows as binary
commits Git lists: 2
without other worktrees' HEADs: 2
-- commits only another worktree HEAD reaches
-- worktrees with a detached HEAD
-- staged files Git shows as binary
key.txt
utf-16-le: 27f3da45 deploy.ps1: github-pat
UTF-16 blobs: 1, findings: 1, skipped: 0
```

提交哈希和路径每次运行都不同。在自己的仓库里，可以这样解读结果。

1. **如果两个提交数不同，** 列出的提交就没有进入历史扫描。用第 1 节中传入提交列表的命令扫描它们。
2. **显示为二进制的暂存文件**里也有图片等真正的二进制文件。如果其中有本应是文本的文件，就用 `git show` 取出内容再扫描。下面以 `key.txt` 为例。如果路径写错，扫描的就是空输入，会显示 `no leaks found`，所以还要确认 Git 没有报 `fatal` 错误。

```sh
set -o pipefail
git show :key.txt | betterleaks stdin --set-attr path=key.txt --redact --analyze=false --validate=false
```

3. **如果 UTF-16 结果中出现规则名称，** 说明该文件中有疑似密钥的值，此时退出码为 1。如果没有发现密钥，但有超过 64 MiB 的文件被跳过，退出码为 2。

不要直接拿扫描工具显示的提交数与 `git rev-list --all --count` 对比。Betterleaks 2.0.3 的报告没有提交数。Gitleaks 会显示，但没有统计未新增文本的提交。在一个包含合并、空提交、删除、重命名、权限变更和新增二进制文件的仓库中，Git 统计到 9 个，Gitleaks 是 3 个。所以 `audit.sh` 对比的是两份都由 Git 给出的列表。

这项检查也有盲区。它不看未跟踪的文件，也不看已删除的 worktree 留下的提交。如果历史中多个路径的文件内容相同，只会按 Git 给出的一个路径扫描。在只下载了部分对象的部分克隆中，Git 可能会下载缺少的对象。没有 BOM 的 UTF-16 是根据 NUL 字节的位置推测的，如果文件大部分是中文等非英文字符，可能会漏掉。

## 找到密钥之后

**先吊销密钥并签发新的，再考虑删除提交。** 改写历史并不能清除已有克隆、fork 和日志中的值。确认服务使用新密钥后运行正常，再决定是否需要清理文件和历史。

## 没有验证的部分

我没有在 Linux、Windows 上运行，也没有测试 Docker 版钩子。UTF-16 文件是用 `iconv` 生成的，不是 PowerShell 的实际输出。修复版本发布后，保留 `lib.sh`，只替换 `bin/betterleaks`，再运行三个脚本。修复 #744 可能需要改动钩子命令，所以还要把新版本 `entry` 中的 `git diff` 命令抄到 `staged.sh` 的 `hook()` 里。如果 Betterleaks 那几行原来的 `exit=0` 变成 `exit=1`，就说明已经修复。

实验结束后删除目录。

```sh
cd .. && rm -rf leak-lab
```
