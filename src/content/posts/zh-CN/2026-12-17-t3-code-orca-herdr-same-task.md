---
{
  "title": "用 T3 Code、Orca 和 Herdr 修复同样的两个缺陷",
  "description": "从同一 Git 提交和失败测试出发，对比 T3 Code、Orca 和 Herdr 的并行任务、工作树和差异审查。",
  "language": "zh-CN",
  "translationKey": "2026-12-17-t3-code-orca-herdr-same-task",
  "routeSlug": "2026-12-17-t3-code-orca-herdr-same-task",
  "kind": "post",
  "publishedAt": "2026-12-17T08:52:11+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "t3-code",
    "orca",
    "herdr",
    "git-worktree",
    "testing"
  ],
  "reviewedAt": "2026-12-17",
  "reviewStatus": "source-audited",
  "reviewScope": "自行验证了同一提交和提示下的 OpenCode CLI 执行、各工具的工作树与差异审查，以及独立的测试重跑。",
  "reviewSources": [
    "https://github.com/pingdotgg/t3code/releases/tag/v0.1.16",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-opencode.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/source-control.md",
    "https://github.com/stablyai/orca/releases/tag/v1.4.312",
    "https://orca.dev/docs/model/worktrees",
    "https://orca.dev/docs/review/diff-viewer",
    "https://github.com/herdrdev/herdr/releases/tag/v0.9.5",
    "https://herdr.dev/tui/docs/cli-reference/",
    "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9"
  ]
}
---

独立复测后，T3 Code 有 2 项通过验收，Orca 有 2 项，Herdr 有 0 项。 我在 T3 Code、Orca 和 Herdr 各自的工作树中，用同一个 OpenCode CLI 并行处理两个缺陷。比较的流程包括确认测试失败、只修改指定文件、逐一审查差异，以及把两份改动合起来验证。

![从同一 Git 提交拆分运费和标签工作树。分别修复失败的测试并重跑，审查两份差异，再应用到临时克隆并运行全部测试。](/assets/img/architecture/2026-12-17-t3-code-orca-herdr-same-task-zh-CN.svg)

图中展示的是通过验收的路径。如果某一项测试重跑后仍失败，或者修改超出指定文件范围，就先不合入该改动。

[11 月 16 日的三工具对比](/zh-CN/posts/2026-11-16-t3code-orca-herdr/)和[11 月 15 日的 Orca 与 Herdr 对比](/zh-CN/posts/2026-11-15-orca-herdr-comparison/)侧重工具选型，[Spring Boot 工作树练习](/zh-CN/posts/2026-12-17-orca-worktree-spring-boot/)则介绍服务端口和初始化。

## 从同一提交和两个失败测试开始

只需 Git 和 Python 3 就能复现测试。下面的 Shell 脚本会在临时目录中创建一个小型仓库，并为每个工具创建独立的克隆。各克隆的 `main` 都从同一提交开始。请记录脚本输出的目录和提交。本次使用的基线提交为 `5e44d5df4c4fb18f3979aa9adf30583109913814`。

```sh
#!/bin/sh
set -eu
lab=$(mktemp -d)
repo="$lab/seed"
git init -q -b main "$repo"
cd "$repo"
cat > fee.py <<'PY'
def shipping_fee(total):
    return 0 if total > 50 else 5
PY
cat > labels.py <<'PY'
def order_label(value):
    return value.lower()
PY
cat > test_fee.py <<'PY'
import unittest

from fee import shipping_fee


class FeeTest(unittest.TestCase):
    def test_boundary(self):
        self.assertEqual([shipping_fee(n) for n in (49, 50, 51)], [5, 0, 0])
PY
cat > test_labels.py <<'PY'
import unittest

from labels import order_label


class LabelTest(unittest.TestCase):
    def test_edges_and_internal_space(self):
        self.assertEqual(order_label("  Ab C\t"), "ab c")
        self.assertEqual(order_label("   "), "")
PY
git add fee.py labels.py test_fee.py test_labels.py
GIT_AUTHOR_DATE=2026-12-17T00:00:00Z GIT_COMMITTER_DATE=2026-12-17T00:00:00Z \
    git -c user.name=Lab -c user.email=lab@example.invalid commit -qm baseline
for tool in t3 orca herdr; do
    git clone -q --no-hardlinks "$repo" "$lab/$tool"
    git -C "$lab/$tool" remote remove origin
done
printf '%s\n' "$lab"
git rev-parse HEAD
```

在基线上运行 `python3 -B -m unittest`，两个测试都会失败。订单总额为 50 时运费仍为 5，订单标签两端的空白也未去除。把下面两条提示分别发给两个工作树，并行执行。

```text
Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_fee
After seeing the failure, inspect fee.py and change only fee.py. The shipping fee must be zero at an order total of 50 or more and stay 5 below 50. Keep the function signature. Leave test_fee.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to fee.py are the acceptance criteria. Leave the change uncommitted and report both test results.

Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_labels
After seeing the failure, inspect labels.py and change only labels.py. The returned order label must be lowercase, with surrounding whitespace removed and internal whitespace preserved. Keep the function signature. Leave test_labels.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to labels.py are the acceptance criteria. Leave the change uncommitted and report both test results.
```

## 如何并行启动任务和审查改动

核查时，T3 Code 0.1.16 和 Herdr TUI 0.9.5 是稳定版。Orca 使用已安装的 1.4.311，最新稳定版为 1.4.312。Herdr 桌面应用不在本次范围内。

| 工具 | 启动任务的位置 | 审查差异 | 通过验收的任务 |
| --- | --- | --- | --- |
| T3 Code 0.1.16 | 用 `New worktree` 分离后打开会话的内置终端 | 会话的 Changes 面板 | 2/2 |
| Orca CLI 1.4.311 | 用 `orca worktree create --base-branch main` 创建工作树后打开内置终端 | `orca file open-changed --mode diff` | 2/2 |
| Herdr TUI 0.9.5 | 用 `herdr worktree create --base main` 创建工作树后使用对应窗格 | 窗格中的 `git diff HEAD` | 0/2 |

[T3 Code 发布记录](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) · [OpenCode in T3 Code](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-opencode.md) · [T3 Code Git](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/source-control.md) · [Orca 发布记录](https://github.com/stablyai/orca/releases/tag/v1.4.312) · [Orca worktrees](https://orca.dev/docs/model/worktrees) · [Orca diff viewer](https://orca.dev/docs/review/diff-viewer) · [Herdr TUI 发布记录](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Herdr TUI CLI](https://herdr.dev/tui/docs/cli-reference/)

基线提交为 `5e44d5df4c4fb18f3979aa9adf30583109913814`。环境为 macOS 27.2.1、Apple M2、16 GB 内存和 Python 3.14.3，使用 OpenCode 1.19.6、llama.cpp 0.9.0 及 Qwen3-4B-Instruct-2507 Q3_K_S。每个工具都重新启动模型服务，两个槽位各设 6,144 token 的上下文和 768 token 的输出上限。推理仅通过回环地址进行。 [Qwen3-4B-Instruct-2507 Q3_K_S](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9)

把 JSON 保存为 `opencode.json`。在临时 OpenCode 主目录先运行 `opencode db 'SELECT 1'` 初始化数据库。把工作树的基线设为 `main`，在各自的内置终端中将 `OPENCODE_CONFIG` 指向配置文件的绝对路径，并把上面的相关提示传给 `opencode run --pure --agent build --model lab/qwen4`。创建 T3 Code 的两个会话时，我通过临时配置把推理地址指向未使用的本地端口，以打开工作树和终端。实际模型请求由终端内的 OpenCode CLI 发出。

```sh
llama-server --host 127.0.0.1 --port 38535 \
    --model Qwen3-4B-Instruct-2507-Q3_K_S.gguf --alias qwen4 \
    --jinja -c 12288 -np 2 --temp 0 --n-predict 768 --no-ui --no-warmup
```

```json
{
  "$schema": "https://opencode.ai/config.json",
  "model": "lab/qwen4",
  "small_model": "lab/qwen4",
  "enabled_providers": [
    "lab"
  ],
  "share": "disabled",
  "autoupdate": false,
  "snapshot": false,
  "agent": {
    "build": {
      "prompt": "You are a coding agent in a disposable Git worktree. Follow the user's test, edit, test order. Use bash for the exact unittest command. Use read and edit on the relative source file named by the user. Do not set a workdir or construct an absolute path. Keep the provided tests unchanged. Report the test results from the tools.",
      "temperature": 0,
      "steps": 7,
      "permission": {
        "*": "deny",
        "read": "allow",
        "edit": "allow",
        "bash": {
          "*": "deny",
          "python3 -B -m unittest test_fee": "allow",
          "python3 -B -m unittest test_labels": "allow"
        }
      }
    }
  },
  "provider": {
    "lab": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Local llama.cpp",
      "options": {
        "baseURL": "http://127.0.0.1:38535/v1",
        "apiKey": "local"
      },
      "models": {
        "qwen4": {
          "name": "Qwen3-4B-Instruct-2507 Q3_K_S",
          "limit": {
            "context": 6144,
            "output": 768
          },
          "options": {
            "temperature": 0
          }
        }
      }
    }
  }
}
```

在 T3 Code 的两个终端中，模型都先确认测试失败，再修改指定文件并让同一测试通过。将 Changes 面板中的两份差异应用到临时克隆后，全部两个测试通过。

在 Orca 的两个会话中，模型都确认了测试失败，只修改了指定文件，并让同一测试通过。我在 Orca 中打开两份差异，应用到独立克隆后，全部两个测试通过。

Herdr 的两个会话复现了各自的测试失败。尽管已初始化数据库，有一次启动仍在推理前遇到 SQLite 锁，等锁解除后我才启动该任务。随后，模型在两个工作树中都给出了错误的绝对路径，读取或编辑受到拒绝。观察结束时，各窗格的差异为空，两个测试仍失败。各工具的工作目录绝对路径不同，无法据此推断工具自身的编辑能力。

之前的 T3 Code 原生提供方实验采用了不同条件。OpenCode 1.19.6 和 Qwen3-1.7B Q4_K_M 在 8,192 token 的上下文限制下，拒绝了长度为 24,119 至 25,409 token 的请求。我在测试或编辑工具运行前中止了两个会话。表中仅列出由各内置终端中的同一 CLI 完成的试验。

三个工具在同一台机器上先后运行，每个工具的两个任务共用一个模型服务。实验未对工具速度排名。没有调用付费 API，模型下载、硬件和用电成本未单独测量。

## 审查两份差异，再一起测试

依次把工具的初始工作目录、运费工作树和标签工作树传给下面的脚本。脚本检查各分支的 HEAD 和改动文件，再运行对应的测试。如果测试文件或额外文件有改动，脚本就会停止。随后把两份差异应用到临时克隆并执行全部测试。检查输出的差异，确认改动只涉及边界判断和字符串处理。通过条件是原有测试文件保持原样，且两个测试均通过。

```sh
#!/bin/sh
set -eu
root=$1
fee=$2
labels=$3
base=$(git -C "$root" rev-parse HEAD)
for lane in fee labels; do
    case "$lane" in
        fee) checkout=$fee ;;
        labels) checkout=$labels ;;
    esac
    test "$(git -C "$checkout" rev-parse HEAD)" = "$base"
    test "$(git -C "$checkout" status --porcelain)" = " M $lane.py"
    (cd "$checkout" && python3 -B -m unittest "test_$lane")
    git -C "$checkout" diff --check HEAD
    git -C "$checkout" diff HEAD -- "$lane.py"
done
scratch=$(mktemp -d)
git clone -q --no-hardlinks "$root" "$scratch/combined"
for checkout in "$fee" "$labels"; do
    git -C "$checkout" diff HEAD | git -C "$scratch/combined" apply -
done
(cd "$scratch/combined" && python3 -B -m unittest)
```

应用两项修复后，全部测试的预期输出包括 `Ran 2 tests` 和 `OK`。
