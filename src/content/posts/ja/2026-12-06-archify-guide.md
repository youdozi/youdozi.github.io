---
{
  "title": "Archifyの使い方 — 根拠となるコードをたどれるアーキテクチャ図を作る",
  "description": "Archify v3.3.5でコードを根拠に構成図を作る流れを、注文作成API向けのプロンプト例とレビュー時の確認点とともに紹介します。",
  "language": "ja",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "確認範囲。2026年12月6日公開のv3.3.5について、文書、サンプルJSON、生成済みHTMLのソースを照合しました。上のプロンプトは使用例です。Archifyのインストール、新規の図の生成、ブラウザー上でのインタラクションの確認は行っていません。",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

注文APIの構造をチームに説明する図を描くとき、まずコントローラーとデータベースの間に矢印を引くかもしれません。レビューで大事な問いはそのあとに出てきます。注文はどこで保存されるのか。決済に失敗するとどの分岐に進むのか。**Archifyは、AIコーディングエージェントが読み取ったコードと設定をもとに、コンポーネントとそのつながりを確認できるインタラクティブなHTMLを作るオープンソースのスキルです。** コードをもとにした図には、根拠となったコミットやファイルも記録できます。[Archifyのリポジトリ](https://github.com/tt-a1i/archify) · [リポジトリの根拠を記録するガイド](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## エージェントが構造を読み取り、レンダラーが図を作る

ArchifyはClaude Code、Codex CLI、Cursor、OpenCodeなどと組み合わせて使えます。エージェントは要件やリポジトリを読み取り、コンポーネントとつながりを**JSONの中間表現（IR）**で記述します。レンダラーはそのJSONからHTMLを作ります。`finalize`はスキーマの検証、HTMLの生成、成果物の検査、ブラウザーでの検査を経て結果を渡します。[Archifyのスキル定義](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [成果物の検証仕様](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![検査に合格して成果物を渡すまでの流れ. 要件またはリポジトリ → エージェントがJSON IRを作成 → スキーマを検証 → HTMLを生成 → 成果物を検査 → ブラウザーで検査 → インタラクティブなHTMLを渡す.](/assets/img/architecture/archify-guide-ja.svg)

公式サンプルには、Archify自体を説明するJSONと、そこからレンダリングされたHTMLが用意されています。`v3.3.5`のサンプルJSONには、`components`が11件、`connections`が10件ありました。対応するHTMLのスクリプトはファイル内にあり、外部の`src`を指定したスクリプトタグはありませんでした。公式文書によると、閲覧者はArchifyをインストールせずにブラウザーでHTMLを開けます。外部文書へのリンクを開くにはネットワーク接続が必要です。[サンプルJSON](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [対応するHTML](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [公式デモ](https://archify.si/)

## 図が答える問いを先に決める

Archifyは10種類の図に対応しています。同じ注文機能でも、読み手が知りたいことに応じて図の種類が変わります。[図の種類とスキーマ](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| 知りたいこと | 適した図 | 図に含める内容 |
|---|---|---|
| 注文機能はどのサービスにあり、何に依存するのか？ | アーキテクチャ図 | 注文API、サービス、リポジトリ、外部連携、境界 |
| 注文を1件受けると、どの順序で呼び出すのか？ | シーケンス図 | 呼び出し順序、成功レスポンス、失敗時の分岐 |
| どんな条件で注文がキャンセル状態に変わるのか？ | 状態遷移図 | 遷移条件、リトライ、終了状態 |
| 注文と注文明細はどう関連するのか？ | ERD | 主キーと外部キー、関係のカーディナリティ |

複数の問いにまとめて答えるなら、**Explainer**で結論、表、コード、図を1つのHTMLにまとめられます。リポジトリの循環依存や結合度を調べるには**Architecture Diagnosis**、PRレビューで変更された呼び出し経路を説明するには**PR walkthrough**が適しています。[Archifyの公式README](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## 練習例 · 注文作成APIの経路を1つ描く

公式のインストール手順に沿って、使っているエージェントにArchifyを追加します。まず1つのプロジェクトで試すなら、インストール範囲をそのプロジェクトに限定できます。インストール後はリポジトリ全体を一度に描く前に、注文作成のようなレビューしやすい入口を1つ指定します。次はSpring Bootのリポジトリで使えるプロンプトの例です。[公式インストール手順](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
Archifyで、このリポジトリの注文作成APIのシーケンス図を作成してください。

現在のコミットを基準に、注文作成エンドポイントから注文の保存箇所を経て
HTTPレスポンスまでたどってください。正常系と、コードで確認できる
失敗時の分岐を1つ含めてください。

主な呼び出しと分岐ごとに、根拠となるファイルと行範囲をリンクしてください。
外部の決済サービスへの呼び出しがあれば、実際に呼び出すコードまで確認してください。
設定しか見つからない場合や実装を確認できない場合は、その旨を記してください。

アプリケーションコードは読み取りだけにとどめ、図のJSONとHTMLを渡してください。
```

図を受け取ったら、**まず2本の矢印をソースと照らし合わせます**。注文を保存する矢印が、実際の書き込みメソッドやSQLまでつながっているかを確認します。次に、失敗経路の条件と戻り値がコードと一致するかを確認します。Archifyのガイドでは根拠を特定のコミットにひも付けます。未コミットの変更を説明する場合は、作業ツリー上のコードに対応する箇所も別途確認します。[リポジトリの根拠を記録するガイド](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## 検査で確認できることとレビューで確かめること

検査に合格すれば、成果物がスキーマとレンダリングの要件を満たしたと分かります。チームで設計の根拠にするには、引用したコードが実際の設定で呼ばれるか、保存処理と失敗時の分岐が漏れなく描かれているかをレビューします。たとえば設定に決済クライアントが登録されていても、注文作成の経路で実際に使うかどうかは呼び出し箇所を開いて確認します。[成果物の検証仕様](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [呼び出し経路の根拠を記録するガイド](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*確認範囲。2026年12月6日公開の`v3.3.5`について、文書、サンプルJSON、生成済みHTMLのソースを照合しました。上のプロンプトは使用例です。Archifyのインストール、新規の図の生成、ブラウザー上でのインタラクションの確認は行っていません。* [v3.3.5のリリース](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
