---
{
  "language": "ja",
  "translationKey": "2026-12-20-gemini-python-sdk-examples",
  "routeSlug": "2026-12-20-gemini-python-sdk-examples",
  "title": "generate_content() があれば旧 SDK？ Gemini の Python サンプル3種類を見分ける",
  "description": "Gemini の Python サンプルで使うパッケージ、呼び出し先、入力と応答を比べ、文字列検索の誤判定を標準ライブラリで再現します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "gemini",
    "python",
    "sdk",
    "ast"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T15:21:14+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Google の移行ガイドを照合し、Python 3.13.0 で4例のオフライン分類を確認しました。",
  "reviewSources": [
    "https://aistudio.google.com/docs/migrate#text",
    "https://aistudio.google.com/docs/migrate-to-interactions#basic-input-output",
    "https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/skills/gemini-api-dev/SKILL.md#quick-start",
    "https://aistudio.google.com/docs/interactions-overview",
    "https://pypi.org/project/google-genai/3.12.0/",
    "https://aistudio.google.com/docs/libraries#previous-sdks",
    "https://docs.python.org/3/library/ast.html#ast.unparse",
    "https://github.com/google-gemini/gemini-skills/commit/f4f25e3c8b55af599231b0a00f97dfd56d031cb2",
    "https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/plugin.json",
    "https://pypi.org/project/google-generativeai/0.8.6/",
    "https://pypi.org/project/google-genai/3.12.0/"
  ]
}
---

`model.generate_content()` が旧 SDK の呼び出しになるのは、`model` が旧版の `google-generativeai` の `GenerativeModel` インスタンスである場合です。変数名は自由に付けられ、別の SDK や自作クラスにも `generate_content()` というメソッドを定義できます。呼び出し先を見分けるには、インポートとオブジェクトを生成するコードを確認します。現在の `google-genai` では `client.models.generate_content()` を使えます。同じパッケージで Interactions API を使う場合は `client.interactions.create()` を呼び出します。[Google SDK の移行ガイド](https://aistudio.google.com/docs/migrate#text) · [Interactions API の移行ガイド](https://aistudio.google.com/docs/migrate-to-interactions#basic-input-output)

2026-12-20（KST）の GitHub Trending の日間・週間リストに掲載された `google-gemini/gemini-skills` では、`gemini-api-dev` のクイックスタートに3番目の書き方が登場します。Google は新規プロジェクトに Interactions API を推奨し、既存の `generateContent` API も引き続きサポートしています。パッケージを `google-genai` に切り替えることと、Interactions API に移行することは別々の変更です。[日間](https://github.com/trending?since=daily) · [週間](https://github.com/trending?since=weekly) · [コミットを固定したスキルのクイックスタート](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/skills/gemini-api-dev/SKILL.md#quick-start) · [Interactions API の概要](https://aistudio.google.com/docs/interactions-overview)

## 同じプロンプトを送る3種類の書き方

| パッケージ | インポート | 呼び出しと入力 | テキストの取得 |
| --- | --- | --- | --- |
| `google-generativeai` | `import google.generativeai as genai` | `model.generate_content(prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.models.generate_content(model=..., contents=prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.interactions.create(model=..., input=prompt)` | `interaction.output_text` |

以下の3つは呼び出し方を比較するためのサンプルです。実際に呼び出すには、表にある対応パッケージと `GEMINI_API_KEY` が必要です。`GEMINI_MODEL` には、その API で利用できるモデル ID を設定します。`google-genai` 3.12.0 のインストールには Python 3.11 以上が必要です。ローカルの実習ではサンプルファイルをソーステキストとして読み込みます。[PyPI の google-genai 3.12.0](https://pypi.org/project/google-genai/3.12.0/)

### 1. 旧 SDK のモデルオブジェクト — `legacy.py`

モデル ID は `GenerativeModel` を作る際に指定します。プロンプトはモデルオブジェクトのメソッドに渡します。Google のドキュメントでは、2025-11-30 から旧ライブラリを非推奨としています。[Google のライブラリサポート情報](https://aistudio.google.com/docs/libraries#previous-sdks)

```python
import os

import google.generativeai as genai

genai.configure(api_key=os.environ["GEMINI_API_KEY"])
model = genai.GenerativeModel(os.environ["GEMINI_MODEL"])
response = model.generate_content("Write a one-line greeting.")
print(response.text)
```

### 2. 現在の SDK の GenerateContent — `models.py`

`Client` を作成し、`client.models` から呼び出します。モデル ID は呼び出しの引数に移り、プロンプトは `contents` に渡します。単純なテキスト応答は引き続き `response.text` で取得します。

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
response = client.models.generate_content(
    model=os.environ["GEMINI_MODEL"], contents="Write a one-line greeting."
)
print(response.text)
```

### 3. 現在の SDK の Interactions API — `interactions.py`

パッケージとインポートは例2と同じです。呼び出し時にプロンプトを `input` に指定し、結果の `output_text` を読み取ります。このプロパティを使うとテキストを手軽に取得できます。実際のアプリでは応答の種類に応じて処理してください。

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
interaction = client.interactions.create(
    model=os.environ["GEMINI_MODEL"], input="Write a one-line greeting."
)
print(interaction.output_text)
```

## 文字列検索の誤判定をローカルで再現する

上の3つのコードを見出しにあるファイル名で保存します。同じフォルダーに、以下のコードを `custom.py` として保存してください。このクラスの `generate_content()` は文字列を大文字にする独自のメソッドです。

```python
class Preview:
    def generate_content(self, prompt):
        return prompt.upper()


preview = Preview()
print(preview.generate_content("hello"))
```

![Python ソースのインポート、オブジェクトの生成、メソッド呼び出しを確認します。一致する種類が1つならその種類を、0件または複数なら unknown を返します。](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-ja.svg)

次のコードを `classify.py` として保存します。単純な文字列検索では、まず `generate_content(` を探します。AST（抽象構文木）を使う判定では、インポート、オブジェクトを生成するトップレベルの代入文、実際のメソッド呼び出しを照合します。この判定は上のサンプルの書き方を前提としています。別名の変更、ラッパー、変数の再代入、動的な呼び出しがある場合は定義をたどって確認してください。

```python
import ast
import sys
from pathlib import Path


def classify(source):
    tree = ast.parse(source)
    imports = {
        ast.unparse(node)
        for node in tree.body
        if isinstance(node, (ast.Import, ast.ImportFrom))
    }
    bindings = {
        node.targets[0].id: ast.unparse(node.value.func)
        for node in tree.body
        if isinstance(node, ast.Assign)
        and len(node.targets) == 1
        and isinstance(node.targets[0], ast.Name)
        and isinstance(node.value, ast.Call)
    }
    patterns = {
        ("import google.generativeai as genai", "genai.GenerativeModel", "generate_content"): "legacy",
        ("from google import genai", "genai.Client", "models.generate_content"): "models",
        ("from google import genai", "genai.Client", "interactions.create"): "interactions",
    }
    matches = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            receiver, _, method = ast.unparse(node.func).partition(".")
            for (import_line, constructor, suffix), label in patterns.items():
                if (
                    import_line in imports
                    and bindings.get(receiver) == constructor
                    and method == suffix
                ):
                    matches.add(label)

    return next(iter(matches)) if len(matches) == 1 else "unknown"


for name in sys.argv[1:]:
    path = Path(name)
    source = path.read_text(encoding="utf-8")
    if "generate_content(" in source:
        naive = "legacy"
    elif "interactions.create(" in source:
        naive = "interactions"
    else:
        naive = "unknown"
    print(f"{path.name}: text={naive}, ast={classify(source)}")
```

同じフォルダーで判定スクリプトを実行します。スクリプトは Python 3.9 で追加された `ast.unparse()` を使うため、Python 3.9 以上が必要です。標準ライブラリで動くので、SDK のインストールや API キーの設定は不要です。[Python の ast.unparse ドキュメント](https://docs.python.org/3/library/ast.html#ast.unparse)

```sh
python3 classify.py legacy.py models.py interactions.py custom.py
```

macOS ARM64 の Python 3.13.0 で確認した出力です。

```text
legacy.py: text=legacy, ast=legacy
models.py: text=legacy, ast=models
interactions.py: text=interactions, ast=interactions
custom.py: text=legacy, ast=unknown
```

![Python ファイル4件の文字列検索と AST による分類結果](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-terminal.png)

文字列検索では `models.py` の現在の SDK を旧版と判定し、`custom.py` の Gemini と無関係なメソッドも旧版と判定します。AST での判定結果はそれぞれ `models` と `unknown` です。実際のリポジトリでは、依存関係の宣言やロックファイルでパッケージとバージョンを調べ、呼び出し先の生成方法、入力引数名、テキストを取得するプロパティを確認してください。

## 参照バージョンと確認範囲

Google の2つの移行ガイドは 2026-12-20（KST）に確認しました。スキルは 2026-12-18（UTC）のコミット `f4f25e3` に固定しています。このコミットの `plugin.json` に記載されている `gemini-skills` のバージョンは 2.16.0 です。Python パッケージの参照バージョンは `google-generativeai` 0.8.6 と `google-genai` 3.12.0 です。ローカルではサンプルのソース分類を確認しました。SDK のインストール、認証、モデル呼び出し、実際の応答は確認範囲外です。[スキルのコミット](https://github.com/google-gemini/gemini-skills/commit/f4f25e3c8b55af599231b0a00f97dfd56d031cb2) · [プラグインのマニフェスト](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/plugin.json) · [PyPI の旧パッケージ](https://pypi.org/project/google-generativeai/0.8.6/) · [PyPI の現行パッケージ](https://pypi.org/project/google-genai/3.12.0/)

関連記事は [AI エージェントでコードをリファクタリングする](/ja/posts/2026-10-31-ai-agent-refactoring/) です。
