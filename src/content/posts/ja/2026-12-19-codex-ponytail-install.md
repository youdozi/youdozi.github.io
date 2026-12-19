---
{
  "title": "CodexにPonytailをインストールする — スキルの認識確認とPython実習",
  "description": "CodexのリポジトリにPonytailスキルを置いて認識を確認し、プラグインとの違いとPythonを1行修正する前後のテスト結果を確認します。",
  "language": "ja",
  "translationKey": "2026-12-19-codex-ponytail-install",
  "routeSlug": "2026-12-19-codex-ponytail-install",
  "kind": "post",
  "publishedAt": "2026-12-19T20:23:00+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "codex",
    "ponytail",
    "agent-skills",
    "python",
    "testing"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "CodexとPonytailの資料を照合し、隔離した環境でスキルの検出、プラグインのインストール、Pythonの回帰テストを確認しました。",
  "reviewSources": [
    "https://learn.chatgpt.com/docs/build-skills",
    "https://learn.chatgpt.com/docs/app-server",
    "https://learn.chatgpt.com/docs/plugins",
    "https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex",
    "https://github.com/DietrichGebert/ponytail#commands",
    "https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md"
  ]
}
---
Codex CLIでPonytailの基本スキルを使うには、作者が公開しているファイルをリポジトリ直下の `.agents/skills/ponytail/SKILL.md` にコピーし、`/skills` で `ponytail` を探します。隔離したCodex CLI 0.177.4では、コピー前は一覧になく、コピー後に有効になりました。プラグインには複数のスキルとセッションフックが含まれます。 [Codexのスキル文書](https://learn.chatgpt.com/docs/build-skills) · [PonytailのCodex向けインストール手順](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex)

## リポジトリにスキルを置いて認識を確認する

GitとCodex CLIを用意します。次のコマンドは一時ディレクトリに配布元をクローンし、練習用のGitリポジトリを別に作ります。

```bash
lab_dir=$(mktemp -d)
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$lab_dir/upstream"
mkdir -p "$lab_dir/project/.agents/skills/ponytail"
cd "$lab_dir/project"
git init -q
cp ../upstream/skills/ponytail/SKILL.md .agents/skills/ponytail/
```

練習用リポジトリで `codex` を起動し、`/skills` または `$` の候補から `ponytail` を探します。作業を依頼するには、入力欄で `$ponytail` を選び、その後に依頼内容を書きます。表示されない場合は、Codexを起動したディレクトリ、`SKILL.md` の大文字と小文字、ファイル先頭の `name` と `description` を確認します。ファイルを追加しても一覧が更新されない場合は、Codexを再起動します。 複数のリポジトリで使う場合は、ユーザーパスの `~/.agents/skills/ponytail/SKILL.md` に配置します。 [Codexのスキルの配置先と呼び出し方](https://learn.chatgpt.com/docs/build-skills)

実習ではユーザーのホームディレクトリとCodexの設定ディレクトリに一時パスを使いました。コピー前後に同じ練習用リポジトリをCodex App Serverの `skills/list` に渡しました。コピー前は `ponytail` がなく、コピー後は配置したファイルに対して `enabled: true` が返りました。 隔離実行で `CODEX_HOME` を指定する場合は、そのディレクトリを先に作成します。このバージョンではパスが存在しないと、スキルの確認前にサーバーが終了します。 [Codex App Serverのスキル一覧API](https://learn.chatgpt.com/docs/app-server) · [確認に使用したPonytailのソース](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md)

## プラグインを入れる場合

Ponytailの補助スキルやセッションフックも使うなら、作者のマーケットプレイスからプラグインを追加します。次の2つのコマンドで、別の隔離環境にバージョン5.4.0をインストールできました。

```bash
codex plugin marketplace add DietrichGebert/ponytail
codex plugin add ponytail@ponytail
```

インストール後は作者の手順に沿ってCLIで `/hooks` を開き、一覧に表示されたフックの実行内容を確認します。フックを使う場合は信頼を設定した後に新しいスレッドを開き、フックの実行環境で `PATH` に `node` があることを確認します。プラグインに含まれるスキルは `$ponytail:ponytail-review` のように名前空間を付けて呼び出します。単体で基本ファイルだけを配置した場合は、そのファイルの指示を利用できます。 [Codexのプラグイン文書](https://learn.chatgpt.com/docs/plugins) · [Ponytailのインストール手順](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex) · [Ponytailのコマンド一覧](https://github.com/DietrichGebert/ponytail#commands)

## 1行の修正でTSVに対応する

CSVファイルを見分ける関数で `REPORT.TSV` のようなTSVファイルも受け入れ、CSVとTXTの判定は維持します。この例で確認するのはファイル名の拡張子です。

![CodexでPonytailの認識を確認してテストを実行します。TSVのテストが失敗したら既存の集合に .tsv を追加し、同じテストを再実行します。](/assets/img/architecture/2026-12-19-codex-ponytail-install-ja.svg)

練習用リポジトリに `table_files.py` を作ります。

```python
from pathlib import Path

TABLE_SUFFIXES = {".csv"}

def is_table_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in TABLE_SUFFIXES
```

同じディレクトリに `test_table_files.py` を作ります。

```python
import unittest

from table_files import is_table_file

class TableFilesTest(unittest.TestCase):
    def test_accepts_csv(self):
        self.assertTrue(is_table_file("report.csv"))

    def test_accepts_uppercase_tsv(self):
        self.assertTrue(is_table_file("REPORT.TSV"))

    def test_rejects_text(self):
        self.assertFalse(is_table_file("notes.txt"))
```

Python 3で次のコマンドを実行します。初期状態では `test_accepts_uppercase_tsv` だけが失敗します。

```bash
python3 -m unittest -v
```

Codexに修正を依頼する場合は、スキルを選んで変更内容とテストコマンドを渡します。

```text
$ponytail full
Run python3 -m unittest -v first. Make is_table_file accept .tsv, including
uppercase .TSV. Keep accepting .csv and rejecting .txt. Use the existing
suffix set, then run the same tests again.
```

手元で再現する場合は、既存の拡張子の集合に `.tsv` を追加して同じコマンドを再実行します。

```diff
-TABLE_SUFFIXES = {".csv"}
+TABLE_SUFFIXES = {".csv", ".tsv"}
```

Python 3.13.0で1行を直接修正すると、テスト3件がすべて通りました。画像にはスキル一覧の確認結果とテストの集計を抜粋しています。別途モデルを呼び出さず、スキルの検出と手動修正の結果を確認しました。対話でのモデルの応答とプラグインのフックの実行は検証の範囲外です。

![コピー前にはPonytailが見つからず、コピー後は有効になった実習結果。Pythonのテストは修正前に3件中1件が失敗し、修正後に3件とも成功。](/assets/img/architecture/2026-12-19-codex-ponytail-install-terminal.png)

Lite、Full、Ultraの使い分けや、既存の関数を再利用する例は [Ponytailスキルの使い方](/ja/posts/2026-11-20-ponytail-skill-guide/) にあります。
