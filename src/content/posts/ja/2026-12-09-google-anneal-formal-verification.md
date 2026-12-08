---
{
  "title": "AIが書いたRustコードはどう信頼できるか — Google Annealによる形式検証",
  "description": "Google AnnealがRustコードとLean 4の証明を結び付ける仕組み、仕様をレビューする理由、アルファ版の対応範囲を紹介します。",
  "language": "ja",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Google公式リポジトリのコミット874f2bbを基準に、README、アルファガイド、検証の仕組み、検証原則、脅威モデルを照合しました。zero()の結果は公式ガイドに記載されたもので、個別に実行していません。",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

2つの数を受け取り、大きい方を返す関数をAIに書いてもらったとします。テストに使った入力ではすべて合格しました。考えられるすべての入力に対して要件を満たすと確かめるには、何が必要でしょうか。

Googleがオープンソースのアルファ版として公開した**Anneal**なら、Rustコードに対してこの問いを立てられます。検証対象の関数が未定義動作を起こさず、開発者が明示した条件を満たすことをLean 4で確認します。AIは証明の作成を支援でき、その証明が成り立つかをLeanのカーネルが検査します。 [Google Anneal公式リポジトリ](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## 証明を変えずに関数を変えるとどうなるか

公式ガイドには、`zero()`が`0`を返すことを証明する例があります。次のRust関数がその例に含まれています。

```rust
pub fn zero() -> u64 {
    0
}
```

公式ガイドでは、x86-64 Linux上でバージョンを固定したツールを使って例を検証し、次に戻り値を`1`に変えて、同じ仕様と証明を再び検査します。ガイドによると、変更前は関数単位の検証に合格し、変更後は`[FAIL]`（終了コード`1`）になります。証明する命題に、実際のソースから取得した関数の動作が含まれるためです。 [公式アルファガイドの例](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![zero()のRustソースからMIRを取得し、Lean 4で同じ仕様と証明を検査する。戻り値が0なら合格し、1に変えると失敗する。](/assets/img/architecture/google-anneal-verification-ja.svg)

AnnealはRustコンパイラの中間表現である**MIR**を取得し、Leanで扱える形式に変換します。コンパイラが解釈した分岐や演算をもとに、指定の仕様を満たすという証明を検査します。カーネルが証明を受理するには、その証明が対象の命題を示す必要があります。AIがもっともらしい説明を付けたり、検証に合格したと報告したりするだけでは、検証には合格できません。 [Annealの検証の仕組み](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## 証明が通っても仕様は人が読む

最初の最大値を返す関数に戻りましょう。仕様に**「結果は2つの入力のいずれかである」**とだけ書くと、常に第1引数を返す関数も条件を満たします。意図どおりの動作を表すには、**「結果はそれぞれの入力以上である」**という条件も必要です。実装も仕様もAIに任せた場合、証明が通るかに加え、仕様が元の要件を捉えているかをレビューします。 [Annealの脅威モデルにおける弱い仕様](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

証明は検証ツール側の前提にも依存します。MIRを取得するコードは正確でなければならず、Leanで使うRustの動作モデルも検証対象に合っている必要があります。Annealは、正しさを信頼する構成要素と前提を**信頼できるコンピューティング基盤（TCB）**の監査ログに記録します。検証結果から、対象の関数とビルド設定、依存した前提を確認できます。公式文書によると、人がレビューすべき項目を漏れなく自動報告する機能はまだ開発中です。 [プロジェクトの検証原則](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [アルファガイド](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## 試すなら小さな関数から

2026年12月9日に確認したアルファ版の既定プロファイルは、**x86-64 Linux上のポインタを使わないスカラーRustコード**の一部を検証します。整数や真偽値を扱う小さな関数から始められます。借用スライスや生ポインタは実験的なプロファイルが一部を扱い、非対応の構文は検証時に拒否されます。プロジェクトは信頼基盤に対する独立したセキュリティ監査をまだ終えておらず、本番環境の安全性の保証にアルファ版の結果を使わないよう案内しています。 [アルファ版の対応範囲](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

既存のCIでテストと静的解析を実行しているなら、**外せない条件を一文で書ける関数**がAnnealを試す対象になります。その条件を仕様に定め、実装を変えても証明が通るかを確認すれば、AIが変更したコードについて何を確かめたのかをレビューで具体的に説明できます。 [関連記事 · AIが書いたJavaコードの品質を高める](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*確認範囲 · Google公式リポジトリのコミット`874f2bb`を基準に、README、アルファガイド、検証の仕組み、検証原則、脅威モデルを照合しました。`zero()`の結果は公式ガイドに記載されたもので、個別に実行していません。*
