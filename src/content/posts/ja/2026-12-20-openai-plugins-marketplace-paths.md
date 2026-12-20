---
{
  "language": "ja",
  "translationKey": "2026-12-20-openai-plugins-marketplace-paths",
  "routeSlug": "2026-12-20-openai-plugins-marketplace-paths",
  "title": "Codex プラグインが62件とも見つからない？ Python で openai/plugins のパスを検証する",
  "description": "相対パスの起点を変えると、見つからないファイルが62件から0件になります。Linear のパスだけを除き、欠落を検出できるか確かめます。",
  "categories": [
    "ai"
  ],
  "tags": [
    "codex",
    "python",
    "plugins",
    "github"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:14:40+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "公式カタログと Git ツリーを照合し、Python 3.13.0 でパスの誤りと欠落を再現しました。",
  "reviewSources": [
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json",
    "https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4",
    "https://docs.github.com/en/rest/git/trees#get-a-tree"
  ]
}
---

[openai/plugins](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md) の標準マーケットプレイスにはローカルのプラグインが62件ありました。最初の検査では全件でマニフェストが見つかりませんでした。ファイル一覧はそのままに、相対パスの起点だけを変えると、欠落は0件になりました。

## Linear の例で起点を特定する

[標準カタログ](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json)の場所は `.agents/plugins/marketplace.json` です。Linear の `source.path` は `./plugins/linear` です。JSON と同じディレクトリを起点にすると `.agents/plugins/plugins/linear` になります。[実際のマニフェスト](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json)はリポジトリのルートから見て `plugins/linear/.codex-plugin/plugin.json` にあります。

![65件からローカルの62件を選び、2つの起点を比較してから Linear のパスを除外する流れ](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-ja.svg)

## 同じコミットのカタログとファイルツリーを取得する

空のディレクトリで curl と Python 3.9 以降を使います。対象は UTC で2026年12月18日の[コミット](https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4)に固定しました。カタログと [Git Trees API](https://docs.github.com/en/rest/git/trees#get-a-tree) の応答を保存するだけで、プラグインのインストールや実行は不要です。

```sh
rev=9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4
curl -fsSL "https://raw.githubusercontent.com/openai/plugins/$rev/.agents/plugins/marketplace.json" -o market.json
curl -fsSL "https://api.github.com/repos/openai/plugins/git/trees/$rev?recursive=1" -o tree.json
```

次のコードを audit.py に保存して `python3 audit.py` を実行します。ツリーが途中で切れていたら検査を中止します。不完全な一覧では、存在するファイルまで欠落と判定するおそれがあります。

```python
import json
from pathlib import Path
from posixpath import normpath

entries = json.loads(Path("market.json").read_text(encoding="utf-8"))["plugins"]
tree = json.loads(Path("tree.json").read_text(encoding="utf-8"))
if tree["truncated"]:
    raise SystemExit("incomplete tree")
files = {x["path"] for x in tree["tree"] if x["type"] == "blob"}
local = [x for x in entries if x["source"]["source"] == "local"]
print("total", len(entries), "local", len(local), "external", len(entries) - len(local))


def missing(paths, base):
    result = []
    for item in local:
        folder = item["source"]["path"]
        name = normpath(f"{base}/{folder}/.codex-plugin/plugin.json")
        if name not in paths:
            result.append(item["name"])
    return result


print("catalog directory", len(missing(files, ".agents/plugins")))
print("repository root", len(missing(files, ".")))
target = "plugins/linear/.codex-plugin/plugin.json"
print("without Linear", missing(files - {target}, "."))
```

### Python 3.13.0 での実行結果

```text
total 65 local 62 external 3
catalog directory 62
repository root 0
without Linear ['linear']
```

![65件中62件がローカルで、起点を直すと欠落は0件、Linear を除くと1件だけ検出](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-terminal.png)

## 欠落0件という結果を確かめるには

パスの集合から Linear のマニフェストだけを除いたコピーで再検査しました。今度は linear だけが表示されました。リポジトリにも取得したファイルにも変更はありません。この対照実験で、常に空のリストを返す実装ミスを見つけられます。

残りの3件は URL が2件、git-subdir が1件です。別の場所を参照するためローカルの検査から除きました。欠落0件は62件のパスがすべて存在したという意味です。マニフェストの内容、認証、インストールの成否は検証していません。

自分のプロジェクトで全件が失敗したら、まず1件だけ計算したパスと実際の場所を並べてみてください。一部だけなら、名前の変更や大文字と小文字の違いを確認します。この例は対象コミットの構成を前提としているので、別の形式を検査する場合は先に対象ファイル名を合わせます。

[関連実習 · Codex で Ponytail をインストールして認識を確かめる](/ja/posts/2026-12-19-codex-ponytail-install/)
