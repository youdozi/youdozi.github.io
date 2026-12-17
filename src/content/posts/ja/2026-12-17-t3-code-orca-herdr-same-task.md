---
{
  "title": "T3 Code・Orca・Herdrで同じ2つの不具合を直す",
  "description": "同じGitコミットと失敗テストから出発し、T3 Code・Orca・Herdrの並行作業と差分レビューを再現して比較します。",
  "language": "ja",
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
  "reviewScope": "同じコミットとプロンプトでのOpenCode CLI実行、各ツールの作業ツリーと差分レビュー、独立した再テストを自己検証しました。",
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

独立した再テストで合格したタスクはT3 Codeが2件、Orcaが2件、Herdrが0件でした。 T3 Code、Orca、Herdrの作業ツリーで、同じOpenCode CLIに2つの不具合を並行して任せました。テストの失敗を確認し、指定したファイルを修正し、差分を個別に確認してからまとめてテストする流れを比較します。

![同じGitコミットから送料とラベルの作業ツリーに分けます。各失敗テストを修正して再実行し、両方の差分を確認後、一時クローンに適用して全テストを実行します。](/assets/img/architecture/2026-12-17-t3-code-orca-herdr-same-task-ja.svg)

図は2つのタスクが合格する流れです。再テストで失敗する場合や、対象外のファイルに変更がある場合は、その差分の統合を保留します。

ツールの選び方は[11月16日の3ツール比較](/ja/posts/2026-11-16-t3code-orca-herdr/)と[11月15日のOrca・Herdr比較](/ja/posts/2026-11-15-orca-herdr-comparison/)に、サービスポートと初期化は[Spring Bootのworktree実習](/ja/posts/2026-12-17-orca-worktree-spring-boot/)にまとめました。

## 同じコミットと2つの失敗テスト

テストの再現に必要なのはGitとPython 3です。下のシェルスクリプトは一時ディレクトリに小さなリポジトリと、ツールごとのクローンを作成します。各クローンの `main` は同じコミットから始まります。スクリプトが出力するディレクトリとコミットを控えます。今回の基準は `5e44d5df4c4fb18f3979aa9adf30583109913814` でした。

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

基準の状態で `python3 -B -m unittest` を実行すると、2つのテストが失敗します。注文額が50でも送料が5のままで、注文ラベルの前後に空白が残ります。次の指示を各作業ツリーに1つずつ送り、並行して実行します。

```text
Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_fee
After seeing the failure, inspect fee.py and change only fee.py. The shipping fee must be zero at an order total of 50 or more and stay 5 below 50. Keep the function signature. Leave test_fee.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to fee.py are the acceptance criteria. Leave the change uncommitted and report both test results.

Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_labels
After seeing the failure, inspect labels.py and change only labels.py. The returned order label must be lowercase, with surrounding whitespace removed and internal whitespace preserved. Keep the function signature. Leave test_labels.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to labels.py are the acceptance criteria. Leave the change uncommitted and report both test results.
```

## 並行作業の始め方と差分の確認場所

確認時の安定版はT3 Code 0.1.16とHerdr TUI 0.9.5でした。Orcaはインストール済みの1.4.311を使用し、最新安定版は1.4.312でした。Herdrのデスクトップアプリは対象外です。

| ツール | 作業を開始した場所 | 差分レビュー | 合格したタスク |
| --- | --- | --- | --- |
| T3 Code 0.1.16 | `New worktree` で分けたスレッドの内蔵端末 | スレッドのChangesパネル | 2/2 |
| Orca CLI 1.4.311 | `orca worktree create --base-branch main` で作った作業ツリーの内蔵端末 | `orca file open-changed --mode diff` | 2/2 |
| Herdr TUI 0.9.5 | `herdr worktree create --base main` で作った作業ツリーのペイン | 各ペインの `git diff HEAD` | 0/2 |

[T3 Code リリース](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) · [OpenCode in T3 Code](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-opencode.md) · [T3 Code Git](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/source-control.md) · [Orca リリース](https://github.com/stablyai/orca/releases/tag/v1.4.312) · [Orca worktrees](https://orca.dev/docs/model/worktrees) · [Orca diff viewer](https://orca.dev/docs/review/diff-viewer) · [Herdr TUI リリース](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Herdr TUI CLI](https://herdr.dev/tui/docs/cli-reference/)

基準コミットは `5e44d5df4c4fb18f3979aa9adf30583109913814` です。macOS 27.2.1、Apple M2、メモリ16 GB、Python 3.14.3でOpenCode 1.19.6とllama.cpp 0.9.0を使いました。モデルはQwen3-4B-Instruct-2507 Q3_K_Sです。ツールごとにモデルサーバーを再起動し、2つのスロットそれぞれにコンテキスト6,144トークンと出力上限768トークンを設定しました。推論はループバック内で実行しました。 [Qwen3-4B-Instruct-2507 Q3_K_S](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9)

JSONを `opencode.json` に保存し、使い捨てのOpenCodeホームで先に `opencode db 'SELECT 1'` を実行してDBを初期化します。作業ツリーの起点を `main` にし、それぞれの内蔵端末で `OPENCODE_CONFIG` に設定ファイルの絶対パスを指定します。上の該当するプロンプトを `opencode run --pure --agent build --model lab/qwen4` に渡します。T3 Codeの2つのスレッドは、推論先を未使用のローカルポートに向けた一時設定で作成し、作業ツリーと端末を用意しました。実際の推論リクエストは端末内のOpenCode CLIから送信しました。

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

T3 Codeの2つの端末では、モデルがそれぞれテストの失敗を確認し、指定ファイルを変更して同じテストに合格しました。Changesパネルの2つの差分を一時クローンに適用すると、全2テストが通りました。

Orcaの2つのセッションでは、モデルがそれぞれ失敗したテストを確認し、指定ファイルのみを変更して同じテストに合格しました。Orcaで両方の差分を開き、別のクローンに適用すると全2テストが通りました。

Herdrの2セッションでは、それぞれの失敗テストを再現しました。DBを事前に初期化しても一方は推論前にSQLiteのロックで終了したため、ロック解除後に起動しました。その後、両方でモデルが誤った絶対パスを指定し、読み取りまたは編集が拒否されました。観察終了時には各ペインの差分が空で、両テストは失敗したままでした。作業ツリーの絶対パスがツールごとに異なるため、ここでの結果を製品自体の編集性能には一般化できません。

先に試したT3 Codeのネイティブプロバイダー経路は条件が異なります。OpenCode 1.19.6とQwen3-1.7B Q4_K_Mでコンテキスト上限を8,192トークンに設定したところ、24,119〜25,409トークンのリクエストが拒否されました。テストや編集のツールを使う前に2つのスレッドを停止しました。表には、各内蔵端末で同じCLIを実行した試行だけを載せています。

各ツールは同じマシンで順番に実行し、各ツールの2つのタスクは1台のモデルサーバーを共有しました。ツールの速度順位は付けていません。有料APIの呼び出しはなく、ダウンロード・ハードウェア・電力の費用は別途測定していません。

## 両方の差分を確認してからまとめてテスト

下のスクリプトには、ツールの元のチェックアウト、送料の作業ツリー、ラベルの作業ツリーの順に渡します。各ブランチのHEADと変更ファイルを確認し、対応するテストを再実行します。テストファイルや余分なファイルに変更があれば停止します。2つの差分を使い捨てのクローンに適用し、全テストを実行します。出力した差分を読み、変更が境界の比較と文字列処理に限られることを確認します。元のテストファイルを保持し、両方のテストが通ることが合格条件です。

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

両方の修正を適用した場合、全テストの出力には `Ran 2 tests` と `OK` が含まれる想定です。
