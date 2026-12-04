---
{
  "title": "DeclareでAIが作ったUIをコンパイラはどこまで検査できるか",
  "description": "クリック数を数える例でDeclareの制約式を読み解き、コンパイル後にdeclare-verifyで確認できる動作と表示を整理する。",
  "language": "ja",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "コミット91a0be6の言語ガイド、コンパイラとランタイムのソース、カレンダーの例、検証ツールのドキュメントを照合した。例の実行、性能やアクセシビリティの測定は行っていない。",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

AIでボタンや画面をすばやく作れても、状態が変わるとどの要素が一緒に更新されるかは確認する必要がある。David Temkinが開発したDeclareは、UIの構造、状態、その状態に依存するプロパティを表すための専用言語だ。画面は `.declare` ファイルに記述し、イベント処理や計算にはTypeScriptを使う。コンパイラがUIに定義された関係を検査し、別の検証ツールが実行中のアプリを操作して状態や表示を確かめる。 [Declareのリポジトリ](https://github.com/davidtemkin/declarelang)

## ボタンを押すと何が更新されるか

このカウンターはDeclareの言語ガイドにある例をもとにしている。`App` は画面のルート要素で、`count: number = 0` は0で始まる数値の状態を宣言する。角括弧 `[...]` はプロパティ、ハンドラー、子要素をまとめる。`View` はボタンとテキストを縦に並べる。`onClick() { ... }` の波括弧にはクリック時に実行するTypeScriptを書く。`text = { ... }` の波括弧には `app.count` を読み取って表示文を作る式を書く。 [言語ガイドのカウンター例](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "もう一回",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `クリック数：${app.count}` }
        ]
    ]
]
```

![ボタンをクリックするとonClickがcountを1増やし、ランタイムがText.textを再計算して新しい回数を表示する。](/assets/img/architecture/declare-counter-ja.svg)

最初のクリックで `count` は0から1になる。ランタイムはこの値に依存する `Text.text` を再計算するため、表示は「クリック数：1」になると予想できる。`text = { ... }` の式は、ランタイムが維持する制約式（constraint）だ。ボタンが有効かどうかや案内文が同じ値を参照していれば、その値が変わるたびに再計算される。依存関係を扱う経路には、コンパイラが事前に結び付けた関係を使うものと、実行中に式が読み取った値を追跡するものがある。 [コンパイラのソース](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [リアクティブなランタイムのソース](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

公式カレンダーにも同じ仕組みが使われている。日・週・月・年の各ビューは一つの表示面を共有し、見える範囲を連続的に移動したり拡大したりできる。カウンターでは状態が表示文を変え、カレンダーではドラッグの状態とズームの値がビューの位置や表示範囲を変える。 [カレンダーのデモ](https://davidtemkin.github.io/declarelang/apps/calendar/), [カレンダーのソース](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## コンパイルを通過した後に何を確かめるか

`declare-verify` は負荷の小さい検査から実行し、最初の失敗で止まる。構文と型を確認してからアプリを起動する。スクリプトを用意すれば、実際の入力に対する動作や画面の状態も確認できる。 [declare-verifyのドキュメント](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| 段階 | 確認事項 |
| --- | --- |
| 1–3 構造・名前解決・解析 | 構文エラー、解決できない名前、型エラーなど |
| 4 起動 | 初期画面が開くか、見えているテキストがはみ出したり切れたりしていないか、タッチ操作の対象がタッチモードで小さすぎないか |
| 5 動作 | スクリプトでクリックやドラッグをすると期待した状態になるか |
| 6 画像比較 | 指定した画面状態が基準画像と一致するか |

アプリが起動しても、予定を別の日にドラッグしたとき保存済みの日付も変わるかは動作確認用のスクリプトで確かめる必要がある。起動直後に見えない画面は、テストで開いて検査する。実行中のInspectorを使えば、値の元になった式と入力をたどれる。見つかった問題を検証スクリプトに残せば、再発を検知できる。 [Declare公式サイト](https://davidtemkin.github.io/declarelang/)

## どんなプロジェクトで試すとよいか

複数のUIプロパティが同じ状態に連動する小さな設定画面や、操作できるプロトタイプから試すとよい。一つのパネルに状態遷移、キーボード操作、狭い画面でのレイアウトを含め、AIによる変更後も同じスクリプトで三つを確認できるか試す。実際のアプリに採用する際は、対象のレンダラーでフォーカスやスクリーンリーダーの動作も確認する。DOMとCanvasのレンダリングが用意されており、WebGPUとネイティブmacOSは実験的な経路とされている。リポジトリはMITライセンスで公開されている。 [Declareのリポジトリ](https://github.com/davidtemkin/declarelang), [アクセシビリティガイド](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [MITライセンス](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

公式サイトには、同じチケット購入要件をDeclareとReactで実装した事例がある。プロジェクトが公開した比較は1件なので、数値はその課題で得られた結果として読む。チームで評価するときは、どの要件を検査項目にできたか、AIが変更した後にどの動作を再確認できたかを判断材料にする。 [Declare公式サイト](https://davidtemkin.github.io/declarelang/)

コミット91a0be6の言語ガイド、コンパイラとランタイムのソース、カレンダーの例、検証ツールのドキュメントを照合した。例の実行、性能やアクセシビリティの測定は行っていない。

関連記事 — [AIが生成したJavaコードの品質を高める](/ja/posts/2026-12-04-ai-java-code-quality/)
