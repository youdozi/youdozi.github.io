---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

## データフローに合わせてモデルを選ぶ

Python の Web アプリで、表示用のテキストを HTML 向けにエスケープする関数と、リダイレクト先を許可リストで照合する関数を使うとします。前者には `barrierModel` を使い、対象クエリで処理後の戻り値をモデル化します。後者には `barrierGuardModel` を使い、元の引数を検証済みとみなす分岐を指定します。

| 入力例 | 期待される動作とモデルの範囲 |
| --- | --- |
| 表示テキスト `A & B` | 関数は `A &amp; B` を返し、画面には元の文字列が表示されます。対象の HTML クエリでは戻り値のフローを止めます。未処理の引数や別種のクエリでのフローは追跡を続けます。 |
| 許可されたパス `/help` | `true` 側ではアプリが元のパスを使ってリダイレクトできます。リダイレクトを調べるクエリで引数を検証済みとみなすのは、この分岐だけです。 |
| 許可されていないパス `/other` | `false` 側ではアプリがリダイレクトする前にリクエストを拒否します。解析上、この分岐の引数は信頼できないままです。 |

GitHub が 2026 年 4 月 21 日に発表した時点の最小バージョンは、4 月 15 日公開の CodeQL 2.25.2 です。対象は C/C++、C#、Go、Java/Kotlin、JavaScript/TypeScript、Python、Ruby、Rust です。10 月 20 日の 2.27.3 からは、データ拡張で YAML に加えて JSON も使えます。言語別ガイドで引数と戻り値の指定位置、対象となるクエリの種類を確認してください。解析ログではジョブが使用した CLI のバージョンと読み込んだモデルパックを確認します。例は公式文書に基づく想定フローです。アプリの実行や CodeQL 解析は行っていません。

[Python のモデル化ガイド](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/) · [4 月 21 日の発表](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [CodeQL 2.25.2](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [CodeQL 2.27.3](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[5 月 6 日の CodeQL 記事（韓国語）](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
