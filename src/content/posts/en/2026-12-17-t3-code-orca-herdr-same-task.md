---
{
  "title": "Fixing the Same Two Bugs in T3 Code, Orca, and Herdr",
  "description": "Reproduce a parallel bug-fix exercise and compare worktree setup, failing tests, and diff review across T3 Code, Orca, and Herdr.",
  "language": "en",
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
  "reviewScope": "Self-verified OpenCode CLI execution from identical commits and prompts, product worktrees and diff review, and independent test reruns.",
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

Independent reruns accepted 2 tasks in T3 Code, 2 in Orca, and 0 in Herdr. I sent the same two bugs to the same OpenCode CLI inside worktrees in T3 Code, Orca, and Herdr. The exercise compares how to observe a failing test, edit the assigned file, review each diff, and test the changes together.

![Split one Git commit into shipping and label worktrees. Fix and rerun each failing test, review both diffs, then apply them to a disposable clone and run the full suite.](/assets/img/architecture/2026-12-17-t3-code-orca-herdr-same-task-en.svg)

The diagram shows the acceptance path. Keep a change out of the combined checkout when its test still fails or it edits files outside the assigned scope.

The [November 16 three-tool comparison](/en/posts/2026-11-16-t3code-orca-herdr/) and [November 15 Orca and Herdr comparison](/en/posts/2026-11-15-orca-herdr-comparison/) cover tool selection. The [Spring Boot worktree exercise](/en/posts/2026-12-17-orca-worktree-spring-boot/) covers service ports and setup hooks.

## Start from one commit and two failing tests

Git and Python 3 are enough to reproduce the tests. The shell script creates a tiny repository and one clone per tool in a temporary directory. Every clone starts with the same commit on `main`. Keep the directory and commit printed by the script. The baseline in this run was `5e44d5df4c4fb18f3979aa9adf30583109913814`.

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

On the baseline, `python3 -B -m unittest` fails both tests. The shipping fee stays at 5 when the order total is 50, and order labels keep their surrounding whitespace. Send one of the following prompts to each checkout and run the two tasks in parallel.

```text
Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_fee
After seeing the failure, inspect fee.py and change only fee.py. The shipping fee must be zero at an order total of 50 or more and stay 5 below 50. Keep the function signature. Leave test_fee.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to fee.py are the acceptance criteria. Leave the change uncommitted and report both test results.

Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_labels
After seeing the failure, inspect labels.py and change only labels.py. The returned order label must be lowercase, with surrounding whitespace removed and internal whitespace preserved. Keep the function signature. Leave test_labels.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to labels.py are the acceptance criteria. Leave the change uncommitted and report both test results.
```

## Where to start work and review changes

T3 Code 0.1.16 and Herdr TUI 0.9.5 were the stable releases when checked. Orca was already installed at 1.4.311 and the latest stable release was 1.4.312. The Herdr desktop app was outside the scope.

| Tool | Where the task starts | Diff review | Accepted tasks |
| --- | --- | --- | --- |
| T3 Code 0.1.16 | Integrated terminal in a `New worktree` thread | Thread’s Changes panel | 2/2 |
| Orca CLI 1.4.311 | Integrated terminal in the worktree created with `orca worktree create --base-branch main` | `orca file open-changed --mode diff` | 2/2 |
| Herdr TUI 0.9.5 | Pane in the worktree created with `herdr worktree create --base main` | `git diff HEAD` in the pane | 0/2 |

[T3 Code release](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) · [OpenCode in T3 Code](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-opencode.md) · [T3 Code Git](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/source-control.md) · [Orca release](https://github.com/stablyai/orca/releases/tag/v1.4.312) · [Orca worktrees](https://orca.dev/docs/model/worktrees) · [Orca diff viewer](https://orca.dev/docs/review/diff-viewer) · [Herdr TUI release](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Herdr TUI CLI](https://herdr.dev/tui/docs/cli-reference/)

The baseline was `5e44d5df4c4fb18f3979aa9adf30583109913814`. I used OpenCode 1.19.6 and llama.cpp 0.9.0 with Python 3.14.3 on macOS 27.2.1, an Apple M2, and 16 GB of memory. The model was Qwen3-4B-Instruct-2507 Q3_K_S. I restarted the model server for each tool and set each of the two slots to a 6,144-token context and a 768-token output cap. Inference ran over loopback. [Qwen3-4B-Instruct-2507 Q3_K_S](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9)

Save the JSON as `opencode.json` and run `opencode db 'SELECT 1'` in a disposable OpenCode home to initialize the database. Set the base branch to `main`. In each worktree’s integrated terminal, set `OPENCODE_CONFIG` to the absolute config path and pass one of the prompts above to `opencode run --pure --agent build --model lab/qwen4`. I provisioned the two T3 Code threads using a disposable setup with the inference address pointing to an unused local port, to open their worktrees and terminals. The OpenCode CLI inside each terminal made the actual model requests.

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

In both T3 Code terminals, the model observed the failure, edited the assigned file, and passed the same test. I applied the two diffs shown in the Changes panel to a disposable clone. Both tests passed there.

In both Orca sessions, the model observed the failing test, edited only the assigned file, and passed the same test. I opened both diffs in Orca. Both tests passed in a separate clone with the changes applied.

In Herdr, the two sessions reproduced their test failures. One launch hit a SQLite lock before inference despite database initialization, and I launched it once the lock cleared. The model supplied incorrect absolute paths in both worktrees, so reads or edits were denied. At the end of the observation window, the panes showed empty diffs and both tests still failed. Absolute checkout paths differed across tools, so this result cannot establish a product’s editing performance.

The earlier native T3 Code provider run used different conditions. OpenCode 1.19.6 with Qwen3-1.7B Q4_K_M hit an 8,192-token context limit on requests of 24,119–25,409 tokens, so I stopped both threads before any test or edit tool ran. The table records the common CLI run in the integrated terminals.

I ran the products one after another on one machine and assigned the two tasks to one model server within each product. The exercise offers no product speed ranking. There were no paid API calls. Model download, hardware, and power costs were unmeasured.

## Review both diffs and test them together

Pass the tool's original checkout, shipping worktree, and label worktree, in that order, to this script. It checks each branch's HEAD and changed files, then reruns the corresponding test. It stops if a test file or extra file changed. It applies both diffs in a disposable clone and runs the full suite. Read the printed diffs to check that the edits are limited to the boundary comparison and the string handling. Acceptance requires both tests to pass with the original test files intact.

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

With both fixes applied, the expected full-suite output includes `Ran 2 tests` and `OK`.
