---
{
  "title": "GitHubで読むZword — AIによるバイナリの説明は何に基づくのか",
  "description": "ZwordのC風疑似コードとMCP応答を元のバイト列に照らす方法と、解析やベンチマークの範囲を見ていきます。",
  "language": "ja",
  "translationKey": "2026-12-09-zword-binary-analysis-evidence",
  "routeSlug": "2026-12-09-zword-binary-analysis-evidence",
  "kind": "post",
  "publishedAt": "2026-12-09T14:39:07+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "zword",
    "binary-analysis",
    "mcp",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "sai2fast/zword のコミット 13399e6 で、公式文書、MCPサーバーのソースとテスト、ベンチマークの方法を照合しました。ツールのインストール、バイナリ解析の実行、性能の再測定は行っていません。",
  "reviewSources": [
    "https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md"
  ]
}
---

ソースコードが手元になく、実行ファイルだけを渡されたとき、AIは「この関数は二つの値を比較します」と答えるかもしれません。その答えを確認するには、どの命令から比較を読み取ったか、関数名はファイルに記録されていたのか、それともツールが推定したのかを知る必要があります。**Zword**はこうした問いに答えるためにRustで作られたオープンソースのバイナリ解析エンジンです。端末で使うCLIとAIエージェント向けのMCPサーバーを提供し、解析結果を元のバイト列やファイルオフセットと照合できるように設計されています。 [Zword公式リポジトリ](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## 実行ファイルからC風の疑似コードができるまで

ZwordはELF、PE、Mach-Oなどの実行ファイル形式を読み、ファイル内のバイトとメモリ上のアドレスの対応を調べます。次に関数や分岐を見つけ、CPUごとに異なる命令を共通の中間表現に変換します。デコンパイラはそれを使って変数、型、制御フローを復元し、C風の疑似コードを出力します。プロジェクトの文書でいうバイナリ全体の解析は、**選んだ解析プロファイルで見つかった関数**を対象とします。未探索の実行可能領域や、境界が不確かな関数は別途報告する設計です。 [Zwordのアーキテクチャ](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

チームがビルドした小さなユーティリティのリリース版を確認するとします。疑似コードにある `if` から分岐の構造をすぐに読み取れます。その分岐がファイル内のどこにあるかを確かめるには、命令と元のバイト列を見ます。変数名や型はコンパイル時に失われることがあるため、疑似コードが自然に読めても、その名前や型が元のソースにあったとは断定できません。疑似コードの仕様には、復元できなかった値や動作を `unknown` や `partial` などで示す方法が記されています。 [疑似コードの仕様](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## MCP応答で観察と推定を区別する

MCPサーバーのソースでは、ファイルのシンボルやエクスポートテーブルから読んだ名前に `named_by`、ツールが推定した名前に `name_inferred_from` が付きます。簡略化した応答にも元のバイト列が根拠として残ることを確認するテストがあります。応答が途中で切れた場合、ツールに応じて `next_offset` や `next_call` が続きの位置を示します。こうした仕組みにより、AIの説明を確認する際に **ファイルに記録された事実、解析エンジンが復元した結果、AIの解釈**を区別できます。とくに `partial` 応答に項目が見当たらないだけでは、ファイルにも存在しないと判断する根拠にはなりません。 [MCPサーバーの実装](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

図と疑似コードは、チームでビルドしたファイルに関する主張を読み取り専用で確認する際の判断をまとめたものです。応答に含まれる根拠を元のファイルの該当バイトと照合します。文字列は判断の例で、実際のMCP出力とは別です。

![元のバイト列が主張を裏づける場合は、確認した範囲で根拠ありと判断します。裏づけが得られなければ、partial応答では判断を保留し、それ以外では未確認とします。](/assets/img/architecture/zword-evidence-review-ja.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## ベンチマークでわかる範囲

リポジトリには、Ghidra 12.2の固定出力を基準に、**五つのバイナリから選んだ105関数**を対象として疑似コードを比較した記録があります。このうち一つはGhidraでタイムアウトし、採点対象から外れました。行数、入れ子の深さ、キャスト数といった読みやすさに関わる指標を数え、動作の検証は別項目で扱います。入力と比較用の固定出力はリポジトリの外に用意し、エージェント経路の項目ではモデルを使わずに記録済みのツール呼び出しを再生します。数値が示すのは、この標本における出力と確認範囲です。実際のAIエージェントの回答精度や、他のバイナリでの性能を判断するには、別途測定が必要です。 [ベンチマーク結果](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [比較方法と入力条件](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

Zwordで注目したいのは、AIの説明を **どこまで確認できるか示す応答の構造**です。チームがビルドした小さなユーティリティでも、主張を元のバイト列までたどり、確かめられなかった部分が分かれば、レビューで具体的な根拠をもとに判断できます。

*確認範囲 · `sai2fast/zword` のコミット `13399e6` で、公式文書、MCPサーバーのソースとテスト、ベンチマークの方法を照合しました。ツールのインストール、バイナリ解析の実行、性能の再測定は行っていません。*
