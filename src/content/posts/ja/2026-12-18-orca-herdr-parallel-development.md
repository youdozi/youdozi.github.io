---
{
  "title": "Orca vs Herdr 実践 — 並列開発とタスク管理",
  "description": "同じ Git コミットから割引と SKU の作業を分け、Orca と Herdr でパス、権限、差分、統合テスト、後片付けを確認します。",
  "language": "ja",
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
  "reviewScope": "同じ基準コミットと Codex CLI で、パスと権限、変更範囲、統合テスト、作業ツリーの削除を確認しました。",
  "reviewSources": [
    "https://github.com/stablyai/orca/releases/tag/v1.4.313",
    "https://github.com/herdrdev/herdr/releases/tag/v0.9.5",
    "https://orca.dev/docs/cli/reference",
    "https://herdr.dev/tui/docs/cli-reference/",
    "https://learn.chatgpt.com/docs/sandboxing"
  ]
}
---

Orca と Herdr で同じコミットから割引計算と SKU 正規化の作業を分けました。どちらも Codex CLI で二つの修正を終え、統合したコードでテスト二件に合格しました。前回は誤ったパスで Herdr の編集が止まりました。今回は pane の実際の Git ルートを確認してから Codex の `--cd` に渡し、編集対象は相対パスで指定しました。Herdr の二つのパスには空白を残しました。

![同じコミットから割引と SKU の作業を分け、パスと書き込みを確認する。差分を確認して統合テストを実行し、作業ツリーを削除する。](/assets/img/architecture/2026-12-18-orca-herdr-parallel-development-ja.svg)

パスや書き込みの確認に失敗したら、実際の作業ツリーと権限を確認します。スクリプトは編集前後のテストと変更ファイルも確認してからパッチを統合します。

ツールの選定基準は [11 月の Orca と Herdr の比較](/ja/posts/2026-11-15-orca-herdr-comparison/)、前回のパスの問題は [三つのツールで同じ修正を試した記事](/ja/posts/2026-12-17-t3-code-orca-herdr-same-task/)、ポート衝突と初期化は [Orca と Spring Boot の作業ツリー実習](/ja/posts/2026-12-17-orca-worktree-spring-boot/)で扱っています。T3 Code も候補に入れて選んでいる場合は、先に [T3 Code・Orca・Herdr の比較](/ja/posts/2026-11-16-t3code-orca-herdr/)をご覧ください。

## 同じコミットから二つの作業を始める

macOS 27.2.1 arm64、Git 2.42.0、Orca 1.4.313、Herdr TUI 0.9.5、Codex CLI 0.177.4、推論強度 medium の `gpt-6.2-sol` を使用しました。Orca と Herdr TUI は 2026 年 12 月 18 日に確認した最新の安定版です。Orca を起動し、Herdr TUI をインストールして Codex にサインインします。Git、Python 3、jq も必要です。両方の端末で同じ実行ファイルを使える状態にし、同じ POSIX シェルでコードブロックを順に実行します。実習用にホームの下へ新規ディレクトリを作り、セッションと設定のパスを個別に指定します。

[Orca のリリース](https://github.com/stablyai/orca/releases/tag/v1.4.313) · [Herdr TUI のリリース](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Orca CLI](https://orca.dev/docs/cli/reference) · [Herdr CLI](https://herdr.dev/tui/docs/cli-reference/)

基準コミットは `90f8d4661e52498a0bfdab5ef548db28fc05b387` です。割引は 2,000 セントから 15% を引き、SKU は前後の空白を削って大文字にします。基準コミットには失敗するテストを含めています。Orca では登録したリポジトリから作業ツリーごとの端末を開き、Herdr では作業ツリー作成の応答から最初の pane ID を取得します。Herdr のパスには意図的に空白を入れます。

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

## モデルを呼ぶ前にパスと権限を確認する

`pwd -P`、`git rev-parse --show-toplevel`、作成時の応答に含まれるパスが一致することを確認し、続けてコミット、ブランチ、作業ツリーの状態を確認します。権限確認には Codex の `:workspace` を別に実行します。各作業ツリー内の一時ファイルは作成と削除ができました。ホームの下に作った実習ディレクトリのうち作業ツリー外への書き込みは、四回とも `Operation not permitted` でした。編集時は `workspace-write`、承認設定 `never` を使い、ツールコマンドのネットワークアクセスを無効にしました。Codex 本体はサインインしたサービスにモデルを呼び出します。書き込みを拒否されたら、まず作業ディレクトリを確認します。Git worktree がチェックアウトを分け、Codex がコマンドの実行権限を制御します。 [Codex のサンドボックス](https://learn.chatgpt.com/docs/sandboxing)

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

最初に、実際の作業ツリーの代わりに親リポジトリのパスを Herdr の pane に渡します。二件ともモデルを呼ぶ前に終了コード 1 で停止しました。正しいパスで起動したコマンドは、起動要求が戻った後も端末で続きます。最終結果の `.exit` ファイルが四つ揃ってから次へ進みます。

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

## 差分を確認して統合テストを実行する

初回の失敗は割引が `-28000 != 1700`、SKU が `'  AB-12  ' != 'AB-12'` でした。最終的な四回の実行では、それぞれ指定ファイル一つだけを変更し、対象テストの独立した再実行にも合格しました。先に試した別モデルはアカウントでサポートされず、両ツールとも編集前に終了しました。以降は `gpt-6.2-sol` の実行結果を使います。

```sh
for task in discount sku; do
  test "$(cat "$lab/herdr-$task-mismatch.exit")" = 1
  for tool in orca herdr; do
    test "$(cat "$lab/$tool-$task.exit")" = 0
    cat "$lab/$tool-$task.log"
  done
done
```

各ログで指定ファイルの差分を確認します。Orca では Git diff を基準にし、Herdr でも pane と作業ツリーを対応させて同じ出力を確認します。ツールごとに別のクローンで二つのパッチを適用します。両方のクローンでテスト二件に合格し、同じタスクのパッチはツール間で一致しました。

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

## 変更を保存して作業ツリーを閉じる

パッチの保存後、一時ブランチにコミットして作業ツリーをクリーンにします。削除後は各リポジトリの `git worktree list` に `main` のチェックアウトだけが残り、タスクのブランチは両ツールで保持されました。Herdr の実習サーバーを停止し、Orca では一時プロジェクトを非表示にします。パッチとログも破棄する場合は、実習ディレクトリを確認してから削除します。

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

実習で見えた違いは、各タスクに戻るときの指定方法です。Orca は登録済みプロジェクト内の作業ツリーパスで端末を指定し、Herdr は作業ツリーを開いた後に pane ID でコマンドを送りました。macOS で同じ例を二回試し、二回目はこの記事のシェルコードを順に実行しました。所要時間、GUI でのタスク追跡、チーム権限、他の OS は比較していません。
