---
{
  "title": "Javaはなぜ新しい構文を一度に導入しないのか",
  "description": "Brian GoetzのJavaOne 2026基調講演をもとに、既存APIを生かしたラムダの設計と、パターンマッチングを段階的に導入した理由を考えます。",
  "language": "ja",
  "translationKey": "2026-12-08-javaone-goetz-language-design",
  "routeSlug": "2026-12-08-javaone-goetz-language-design",
  "kind": "post",
  "publishedAt": "2026-12-08T11:04:24+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "lambda",
    "pattern-matching"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "公式のJava言語仕様とJEPを確認しました。説明用のコードを最小限のプログラムに組み込み、ラムダはJDK 8、instanceofの型パターンはJDK 17で実行しました。後者はJDK 21のjavac --release 16でもコンパイルしました。",
  "reviewSources": [
    "https://dev.java/community/javaone-2026/sessions/key1452/",
    "https://www.youtube.com/watch?v=fJP3s1A5jGY",
    "https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3",
    "https://openjdk.org/jeps/394",
    "https://openjdk.org/jeps/440",
    "https://openjdk.org/jeps/441"
  ]
}
---

*Brian GoetzのJavaOne 2026基調講演レビュー*

Javaで`List.sort(...)`にラムダ式を渡すのは、今ではありふれた書き方だ。ラムダの設計当初には、関数そのものを表す新しい型を追加する案もあった。Javaが選んだのは、`Comparator`のような既存のインターフェースにラムダ式を結びつける方法だ。おかげでラムダより前に作られたAPIでも、関数型インターフェースを受け取るものであれば新しい構文を使えた。

OracleのJava言語アーキテクト、Brian Goetzは、2026年3月のJavaOne基調講演で、こうした選択がどう行われるのかを説明する。ラムダ式やパターンマッチングを使ったことがあるJava開発者なら、見慣れたコードがなぜ今の形になったのかを振り返る機会になる。 [JavaOne公式セッション](https://dev.java/community/javaone-2026/sessions/key1452/) · [講演動画](https://www.youtube.com/watch?v=fJP3s1A5jGY)

## 書きたいコードは問題を見つける手がかりになる

講演の序盤でGoetzは、ローカル変数をスコープから外して同じ名前を再利用できるようにする`undeclare`の提案を取り上げる。提案者が目の前の不便を解消したいのは分かる。ただ、長いメソッドで変数名を再利用しにくいという問題を言語の仕様で解決すると、それ以降はすべてのJava開発者が変数のスコープを読み取る際に新しい規則を意識しなければならない。メソッドが多くの仕事を抱えているなら、分割する方が問題に直接対処できる。 [動画 06:51](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=411s)

この考え方はチームの設計レビューにも応用できる。「共通APIを追加しよう」と提案されたら、まずいくつかの呼び出し箇所を並べて、どんな不便が繰り返されているかを見る。同じ規則が何か所にも重複しているなら、共通APIが役に立つ。一か所だけの問題なら、そのコードの責務や境界を見直すだけで解決できることもある。Goetzも、チームでこうした判断を下せるよう、まず問題を具体的に捉えることを強調する。 [動画 17:44](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=1064s)

## ラムダは既存ライブラリの使い方を変えた

Java 8のラムダ式は、`Runnable`や`Comparator`のように、一つの抽象メソッドで振る舞いを表す関数型インターフェースを対象とする。例えば、ソート可能な`List<String>`の`names`には、文字列の長さで並べ替える比較処理を次のように渡せる。

```java
names.sort((left, right) -> Integer.compare(left.length(), right.length()));
```

この呼び出しでは、コンパイラが`sort`の引数の型からラムダ式のターゲット型を決める。Goetzの説明で印象に残るのは、言語仕様とコンパイラの外にも目を向けて、この選択のコストを考えていることだ。Javaのライブラリでは、インターフェースを通じて振る舞いを渡すことがすでに一般的だった。その慣行を生かしたため、ライブラリの作者はラムダ専用のAPIを用意する必要がなく、利用者は慣れたAPIでそのまま新しい構文を使えた。 [動画 40:46](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2446s) · [Java言語仕様のラムダ式のターゲット型](https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3)

## パターンマッチングはよく使う書き方から変えた

Java 16で正式導入された`instanceof`の型パターンは、型を調べてから明示的にキャストする定型コードを短くする。次の例では、`value`の宣言型を`Object`とする。型の検査が成功した経路では`name`を使える。`&&`の右辺もその経路に含まれる。

```java
if (value instanceof String name && !name.isBlank()) {
    System.out.println(name);
}
```

最初の段階で、開発者は使い慣れた`instanceof`を使いながら、パターン変数のスコープを学べた。その後、Java 21ではレコードパターンと`switch`のパターンマッチングが正式に導入された。Goetzによると、講演で取り上げたパターン機能は設計作業の時期がかなり重なっていたが、利用者には段階的に提供された。最初のリリースで学んだ概念が次の機能を理解する助けになった。開発側の設計順と利用者への提供順を分ける理由がここにある。 [動画 46:32](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2792s) · [JEP 394](https://openjdk.org/jeps/394) · [JEP 440](https://openjdk.org/jeps/440) · [JEP 441](https://openjdk.org/jeps/441)

## 見ておきたい理由

この講演で最も説得力があるのはラムダの事例だ。新機能の価値を考えるとき、新たに書けるコードと、今までどおり使い続けられる既存コードの両方を見る意味が伝わる。一方、Goetzのいう「複雑さの予算」は数値で算出する基準ではない。チームでこの視点を使うなら、誰が新しい規則を覚えるのか、既存の呼び出し箇所はどう変わるのか、今後どんな例外を維持するのかを書き出すとよい。時間がなければ、**40:46のラムダ設計**と**46:32のパターンマッチング導入**から見るとよい。 [講演動画](https://www.youtube.com/watch?v=fJP3s1A5jGY)

---

動画の英語字幕と公式セッション資料に基づいて執筆しました。 公式のJava言語仕様とJEPを確認しました。説明用のコードを最小限のプログラムに組み込み、ラムダはJDK 8、instanceofの型パターンはJDK 17で実行しました。後者はJDK 21のjavac --release 16でもコンパイルしました。
