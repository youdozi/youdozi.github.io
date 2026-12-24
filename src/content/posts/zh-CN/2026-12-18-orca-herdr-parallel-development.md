---
{
  "title": "Orca vs Herdr 实战：并行开发与任务管理",
  "description": "从同一个 Git 提交拆分折扣和 SKU 任务，在 Orca 与 Herdr 中验证路径、权限、差异、集成测试与清理。",
  "language": "zh-CN",
  "translationKey": "2026-12-18-orca-herdr-parallel-development",
  "routeSlug": "2026-12-18-orca-herdr-parallel-development",
  "kind": "post",
  "publishedAt": "2026-12-18T15:31:50+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "orca",
    "herdr",
    "codex",
    "git-worktree",
    "testing"
  ],
  "reviewedAt": "2026-12-18",
  "reviewStatus": "source-audited",
  "reviewScope": "从同一基准提交使用相同 Codex CLI，验证路径、权限、变更范围、集成测试和工作树移除。",
  "reviewSources": [
    "https://github.com/stablyai/orca/releases/tag/v1.4.313",
    "https://github.com/herdrdev/herdr/releases/tag/v0.9.5",
    "https://orca.dev/docs/cli/reference",
    "https://herdr.dev/tui/docs/cli-reference/",
    "https://learn.chatgpt.com/docs/sandboxing"
  ]
}
---

Orca 和 Herdr 从同一个提交拆分出折扣修复与 SKU 规范化任务。两个工具都通过 Codex CLI 完成了两项修改，各自合并后的代码也通过了两个测试。上次实验中，错误路径阻止了 Herdr 编辑。这次先检查 pane 的实际 Git 根目录，再传给 Codex 的 `--cd`，并要求用相对路径修改文件。两个 Herdr 路径都保留了空格。

![从同一提交拆分折扣和 SKU 任务，检查路径与写入权限，再修改并审查差异，运行集成测试后移除工作树。](/assets/img/architecture/2026-12-18-orca-herdr-parallel-development-zh-CN.svg)

路径或写入检查失败时，先核对实际工作树与权限。脚本还会分别验证修改前后的测试和变更文件，通过后再合并补丁。

[11 月的 Orca 与 Herdr 对比](/zh-CN/posts/2026-11-15-orca-herdr-comparison/)讨论工具选型，[三款工具的同任务实验](/zh-CN/posts/2026-12-17-t3-code-orca-herdr-same-task/)记录上次 Herdr 路径失败，[Orca Spring Boot 工作树练习](/zh-CN/posts/2026-12-17-orca-worktree-spring-boot/)则复现端口冲突与初始化问题。如果也在考虑 T3 Code，可以先看 [T3 Code、Orca 与 Herdr 对比](/zh-CN/posts/2026-11-16-t3code-orca-herdr/)。

## 从同一提交创建两个工作树

本次使用 macOS 27.2.1 arm64、Git 2.42.0、Orca 1.4.313、Herdr TUI 0.9.5、Codex CLI 0.177.4，以及推理强度为 medium 的 `gpt-6.2-sol`。Orca 与 Herdr TUI 的版本是 2026 年 12 月 18 日核实的最新稳定版。请启动 Orca、安装 Herdr TUI、登录 Codex，并准备 Git、Python 3 和 jq。确认两边终端都能找到相同的程序后，在同一个 POSIX shell 中按顺序运行代码块。实验在主目录下新建目录，并指定独立的会话和配置路径。

[Orca 发行版](https://github.com/stablyai/orca/releases/tag/v1.4.313) · [Herdr TUI 发行版](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Orca CLI](https://orca.dev/docs/cli/reference) · [Herdr CLI](https://herdr.dev/tui/docs/cli-reference/)

基准提交为 `90f8d4661e52498a0bfdab5ef548db28fc05b387`。折扣任务要从 2,000 美分中扣减 15%，SKU 任务要去除首尾空白再转成大写。基准提交包含这两个失败测试。Orca 在已注册仓库的各工作树里打开终端。Herdr 的工作树创建响应返回首个 pane 的 ID。这里有意给 Herdr 路径加上空格。

```sh
set -eu
umask 077
lab=$(mktemp -d "$HOME/orca-herdr-lab.XXXXXX")
orca_repo="$lab/orca-catalog-${lab##*.}"
herdr_repo="$lab/herdr-catalog"
git init -q -b main "$lab/seed"

cat > "$lab/seed/price.py" <<'PY'
def discounted_price(cents, percent):
    return cents - (cents * percent)
PY
cat > "$lab/seed/sku.py" <<'PY'
def normalize_sku(value):
    return value.upper()
PY
cat > "$lab/seed/test_catalog.py" <<'PY'
import unittest

from price import discounted_price
from sku import normalize_sku


class CatalogTests(unittest.TestCase):
    def test_discount(self):
        self.assertEqual(discounted_price(2000, 15), 1700)

    def test_sku(self):
        self.assertEqual(normalize_sku("  ab-12  "), "AB-12")
PY

git -C "$lab/seed" add price.py sku.py test_catalog.py
GIT_AUTHOR_DATE=2026-12-18T00:00:00Z GIT_COMMITTER_DATE=2026-12-18T00:00:00Z \
  git -C "$lab/seed" -c user.name=Lab -c user.email=lab@example.invalid \
  -c commit.gpgsign=false commit -qm 'Add catalog exercise'
base=$(git -C "$lab/seed" rev-parse HEAD)
git clone -q "$lab/seed" "$orca_repo"
git clone -q "$lab/seed" "$herdr_repo"

orca repo add --path "$orca_repo" --json > "$lab/orca-repo.json"
mkdir "$lab/herdr-config" "$lab/herdr-data"
touch "$lab/herdr.toml"
h() {
  env HERDR_SESSION=parallel-lab HERDR_SOCKET_PATH="$lab/herdr.sock" \
    HERDR_CONFIG_PATH="$lab/herdr.toml" XDG_CONFIG_HOME="$lab/herdr-config" \
    XDG_DATA_HOME="$lab/herdr-data" XDG_STATE_HOME="$lab/herdr-data" herdr "$@"
}
h server > "$lab/herdr-server.log" 2>&1 &
server_pid=$!
for _ in 1 2 3 4 5; do
  [ ! -S "$lab/herdr.sock" ] || break
  kill -0 "$server_pid"
  sleep 1
done
test -S "$lab/herdr.sock"

for task in discount sku; do
  orca worktree create --repo "path:$orca_repo" --name "$task" --branch "$task" \
    --base-branch "$base" --no-parent --setup skip --json > "$lab/orca-$task.json"
  h worktree create --cwd "$herdr_repo" --base "$base" --branch "$task" \
    --path "$lab/herdr $task" --label "$task" --no-focus > "$lab/herdr-$task.json"
done
```

## 调用模型前检查路径和权限

`pwd -P`、`git rev-parse --show-toplevel` 和创建工作树时返回的路径必须一致，之后再核对提交、分支与工作树状态。权限单独用 Codex 的 `:workspace` 探针验证。每个工作树内的临时文件都能创建并删除，四次写入主目录下实验目录中工作树外的位置都收到 `Operation not permitted`。实际编辑使用 `workspace-write`、`never` 审批策略，并禁用工具命令的网络访问。Codex 自身通过已登录的服务请求模型。遇到写入被拒绝，先核对工作目录。Git 工作树负责隔离检出的文件，命令执行权限由 Codex 控制。 [Codex 沙箱](https://learn.chatgpt.com/docs/sandboxing)

```sh
cat > "$lab/run.sh" <<'SH'
#!/bin/sh
set -eu
task=$1
expected=$2
base=$3
probe=$4
case "$task" in
  discount) file=price.py; goal='For integer cents, subtract cents times percent divided by 100 using integer arithmetic.' ;;
  sku) file=sku.py; goal='Strip surrounding whitespace, then uppercase the SKU.' ;;
  *) exit 64 ;;
esac
here=$(pwd -P)
root=$(git rev-parse --show-toplevel)
test "$here" = "$expected"
test "$root" = "$expected"
test "$(git rev-parse HEAD)" = "$base"
test "$(git branch --show-current)" = "$task"
test -z "$(git status --porcelain)"
printf 'cwd=%s\nroot=%s\nbranch=%s\nHEAD=%s\n' "$here" "$root" "$task" "$base"
test ! -e "$probe"
codex sandbox -P :workspace -C "$root" -- /bin/sh -c '
  set -eu
  : > .write-probe
  rm .write-probe
  if ( : > "$1" ); then exit 90; fi
' sh "$probe"
test ! -e "$probe"
testcase="test_catalog.CatalogTests.test_$task"
if python3 -B -m unittest "$testcase"; then
  exit 65
fi
codex exec --ephemeral --sandbox workspace-write --cd "$root" \
  -c 'approval_policy="never"' -c 'model_reasoning_effort="medium"' \
  -c 'sandbox_workspace_write.network_access=false' -c 'web_search="disabled"' \
  --model gpt-6.2-sol \
  "Edit only the existing relative path $file in this checkout. $goal Run python3 -B -m unittest $testcase. Do not change tests, commit, or write outside the checkout."
test "$(git status --porcelain)" = " M $file"
git diff --check
git diff HEAD -- "$file"
python3 -B -m unittest "$testcase"
SH
```

先把父仓库路径传给 Herdr pane，代替实际工作树路径。两次检查都在调用模型前以状态码 1 停止。传入正确路径后，启动命令返回时，任务仍在终端继续执行。等四个最终的 `.exit` 文件都出现，再继续。

```sh
for task in discount sku; do
  pane=$(jq -er .result.root_pane.pane_id "$lab/herdr-$task.json")
  h pane run "$pane" "/bin/sh '$lab/run.sh' '$task' '$herdr_repo' '$base' '$lab/unused'; printf '%s\n' \$? > '$lab/herdr-$task-mismatch.exit'"
done

for task in discount sku; do
  for _ in 1 2 3 4 5; do
    [ ! -s "$lab/herdr-$task-mismatch.exit" ] || break
    sleep 1
  done
  test "$(cat "$lab/herdr-$task-mismatch.exit")" = 1
done

for task in discount sku; do
  for tool in orca herdr; do
    receipt="$lab/$tool-$task.json"
    checkout=$(jq -er '.result.worktree.path' "$receipt")
    log="$lab/$tool-$task.log"
    result="$lab/$tool-$task.exit"
    probe="$lab/$tool-$task.blocked"
    run="/bin/sh '$lab/run.sh' '$task' '$checkout' '$base' '$probe' > '$log' 2>&1; printf '%s\n' \$? > '$result'"
    if [ "$tool" = orca ]; then
      orca terminal create --worktree "path:$checkout" --title "$task" \
        --command "$run" --json > "$lab/$tool-$task-launch.json"
    else
      pane=$(jq -er '.result.root_pane.pane_id' "$receipt")
      h pane run "$pane" "$run" > "$lab/$tool-$task-launch.json"
    fi
  done
done
```

## 审查每项改动并运行集成测试

起初，折扣测试报 `-28000 != 1700`，SKU 测试报 `'  AB-12  ' != 'AB-12'`。最终四次运行都只修改了各自指定的文件，独立重跑的对应测试也都通过。此前尝试的模型不受当前账号支持，两边都在编辑前退出。以下审查和集成都基于 `gpt-6.2-sol` 的运行结果。

```sh
for task in discount sku; do
  test "$(cat "$lab/herdr-$task-mismatch.exit")" = 1
  for tool in orca herdr; do
    test "$(cat "$lab/$tool-$task.exit")" = 0
    cat "$lab/$tool-$task.log"
  done
done
```

在各日志中检查指定文件的差异。Orca 中以 Git diff 为准，Herdr 中先将 pane 对应到实际工作树，再审查同样的输出。每个工具的两份补丁在独立克隆中合并。实测两个克隆都通过了两个测试，而且同一任务在两个工具中的补丁内容一致。

```sh
for tool in orca herdr; do
  integrated="$lab/$tool-integrated"
  git clone -q "$lab/seed" "$integrated"
  test "$(git -C "$integrated" rev-parse HEAD)" = "$base"
  for task in discount sku; do
    checkout=$(jq -er .result.worktree.path "$lab/$tool-$task.json")
    case "$task" in discount) file=price.py ;; sku) file=sku.py ;; esac
    test "$(git -C "$checkout" status --porcelain)" = " M $file"
    test "$(git -C "$checkout" rev-parse HEAD)" = "$base"
    git -C "$checkout" diff --check HEAD
    patch="$lab/$tool-$task.patch"
    git -C "$checkout" diff --binary HEAD -- "$file" > "$patch"
    git -C "$integrated" apply --check "$patch"
    git -C "$integrated" apply "$patch"
  done
  (cd "$integrated" && python3 -B -m unittest -v)
done

cmp "$lab/orca-discount.patch" "$lab/herdr-discount.patch"
cmp "$lab/orca-sku.patch" "$lab/herdr-sku.patch"
```

## 保存修改并清理工作树

保存补丁后先把修改提交到临时分支，让工作树处于干净状态。移除后，各仓库的 `git worktree list` 只列出 `main`，两个工具都保留了任务分支。停止 Herdr 实验服务器，并在 Orca 中隐藏临时项目。如果也要丢弃补丁和日志，请先核对实验目录，再删除。

```sh
for tool in orca herdr; do
  for task in discount sku; do
    receipt="$lab/$tool-$task.json"
    checkout=$(jq -er .result.worktree.path "$receipt")
    case "$task" in discount) file=price.py ;; sku) file=sku.py ;; esac
    test -s "$lab/$tool-$task.patch"
    git -C "$checkout" add -- "$file"
    git -C "$checkout" -c user.name=Lab -c user.email=lab@example.invalid \
      -c commit.gpgsign=false commit -qm "Save $task"
    test -z "$(git -C "$checkout" status --porcelain)"
    if [ "$tool" = orca ]; then
      orca worktree rm --worktree "path:$checkout" --json
    else
      h worktree remove --workspace "$(jq -er .result.workspace.workspace_id "$receipt")"
    fi
    test ! -d "$checkout"
  done
done
git -C "$orca_repo" worktree list
git -C "$herdr_repo" worktree list
h server stop
orca repo hide --repo "path:$orca_repo" --host local
```

本次观察到的差异在于如何回到指定任务。Orca 通过已注册项目中的工作树路径定位终端，Herdr 打开工作树后按 pane ID 发送命令。在 macOS 上用同一个示例运行了两轮，第二轮直接执行本文的 shell 代码块。这里未测量耗时、图形界面的任务状态跟踪、团队权限或其他操作系统。
