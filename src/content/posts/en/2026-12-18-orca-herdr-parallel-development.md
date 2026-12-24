---
{
  "title": "Orca vs Herdr in Practice — Parallel Development and Task Management",
  "description": "Split discount and SKU work from one Git commit, then verify paths, permissions, diffs, integration tests, and cleanup in Orca and Herdr.",
  "language": "en",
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
  "reviewScope": "Verified path and permission checks, changed-file scope, integration tests, and worktree removal from one base commit with the same Codex CLI.",
  "reviewSources": [
    "https://github.com/stablyai/orca/releases/tag/v1.4.313",
    "https://github.com/herdrdev/herdr/releases/tag/v0.9.5",
    "https://orca.dev/docs/cli/reference",
    "https://herdr.dev/tui/docs/cli-reference/",
    "https://learn.chatgpt.com/docs/sandboxing"
  ]
}
---

Orca and Herdr started a discount fix and a SKU fix from the same commit. Both tools ran both fixes through Codex CLI, and both integrated copies passed two tests. In the earlier experiment, a wrong path blocked Herdr edits. In this run, the launcher verified the pane’s actual Git root before calling Codex, passed it to `--cd`, and asked for edits using relative paths. Both Herdr paths contained a space.

![Split one base commit into discount and SKU tasks. Check paths and writes before editing. Review the diffs, test them together, and remove the worktrees.](/assets/img/architecture/2026-12-18-orca-herdr-parallel-development-en.svg)

Stop at a failed path or write check and inspect the actual checkout and permissions. The script also checks each task’s tests before and after editing and verifies the changed file before combining patches.

The [November Orca and Herdr comparison](/en/posts/2026-11-15-orca-herdr-comparison/) covers tool selection. The [three-tool experiment](/en/posts/2026-12-17-t3-code-orca-herdr-same-task/) records the earlier Herdr path failure, and the [Orca Spring Boot worktree lab](/en/posts/2026-12-17-orca-worktree-spring-boot/) covers port conflicts and setup. If T3 Code is also on your shortlist, start with the [T3 Code, Orca, and Herdr comparison](/en/posts/2026-11-16-t3code-orca-herdr/).

## Open two tasks from the same commit

This run used macOS 27.2.1 arm64, Git 2.42.0, Orca 1.4.313, Herdr TUI 0.9.5, Codex CLI 0.177.4, and `gpt-6.2-sol` with medium reasoning. The Orca and Herdr TUI versions were the latest stable releases checked on December 18, 2026. Have Orca running, Herdr TUI installed, and Codex signed in. You also need Git, Python 3, and jq. Make the same executables available in both terminals, then run the blocks in order in one POSIX shell. The lab starts in a fresh directory under your home with its own session and config paths.

[Orca release](https://github.com/stablyai/orca/releases/tag/v1.4.313) · [Herdr TUI release](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Orca CLI](https://orca.dev/docs/cli/reference) · [Herdr CLI](https://herdr.dev/tui/docs/cli-reference/)

The base commit was `90f8d4661e52498a0bfdab5ef548db28fc05b387`. The discount task takes 15% off 2,000 cents. The SKU task strips surrounding whitespace and uppercases the result. The starting commit contains the failing tests. Orca opens a terminal for each worktree in the registered repo. Herdr returns the first pane ID in the worktree creation response. The Herdr paths deliberately contain spaces.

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

## Check paths and permissions before calling the model

`pwd -P`, `git rev-parse --show-toplevel`, and the path returned by worktree creation must agree. Then check the commit, branch, and working tree status. A separate Codex `:workspace` probe created and deleted a temporary file inside each checkout. All four writes outside the checkout, in the lab directory under home, returned `Operation not permitted`. The editing runs used `workspace-write`, approval policy `never`, and disabled network access for tool commands. Codex itself uses the signed-in service for model requests. If a write is denied, check the working directory first. Git worktrees separate the checked-out files, and Codex enforces command permissions. [Codex sandbox](https://learn.chatgpt.com/docs/sandboxing)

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

First, pass the parent repo path to the Herdr panes in place of the actual worktree path. Both checks stopped with exit code 1 before calling the model. The correct-path commands keep running in their terminals after launch returns. Wait for all four final `.exit` files before continuing.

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

## Review each change and test the integration

The initial failures were `-28000 != 1700` for the discount and `'  AB-12  ' != 'AB-12'` for the SKU. Each of the four final runs changed only the assigned file and passed an independent rerun of its test. An earlier model choice was unsupported on the account and stopped before edits in both tools. The review and integration below use the `gpt-6.2-sol` runs.

```sh
for task in discount sku; do
  test "$(cat "$lab/herdr-$task-mismatch.exit")" = 1
  for tool in orca herdr; do
    test "$(cat "$lab/$tool-$task.exit")" = 0
    cat "$lab/$tool-$task.log"
  done
done
```

Read the diff for the assigned file in each log. The review uses Git diff in Orca and maps Herdr’s pane to its checkout before reviewing the same output. Combine each tool’s two patches in a separate clone. Both clones passed two tests, and the patches for each task matched across the two tools.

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

## Save the changes and close the worktrees

After saving the patches, commit the edits on the temporary branches to leave clean worktrees. After removal, `git worktree list` showed only the `main` checkout in each repo. Both tools kept the task branches. Stop the Herdr lab server and hide the temporary Orca project. If you want to discard the patches and logs as well, confirm the lab directory before removing it.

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

The observed workflow difference was how to return to a task. Orca selected a terminal using the worktree path inside a registered project. Herdr sent commands to a pane ID after opening a worktree. Each tool ran the same example twice on macOS. The second run replayed the shell blocks in this article. It did not measure elapsed time, GUI task tracking, team permissions, or other operating systems.
