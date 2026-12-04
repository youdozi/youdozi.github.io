---
{
  "title": "AIが書いたJavaコードの品質を上げる — Checkstyle、Qodana、SonarQubeを開発フローに組み込む",
  "description": "送料無料の境界をテストで守り、PRではCheckstyle・PMD・Qodana、メインブランチではSonarQubeを使って品質を確認します。",
  "language": "ja",
  "translationKey": "2026-12-04-ai-java-code-quality",
  "routeSlug": "2026-12-04-ai-java-code-quality",
  "kind": "post",
  "publishedAt": "2026-12-04T10:47:43+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Java 21.0.1で送料の境界値と比較演算子の変更による失敗を再現し、コマンド・ライセンス・機能を公式文書で確認しました。",
  "reviewSources": [
    "https://github.com/checkstyle/checkstyle/blob/master/LICENSE",
    "https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html",
    "https://pmd.github.io/pmd/license.html",
    "https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/",
    "https://www.jetbrains.com/help/qodana/baseline.html",
    "https://www.jetbrains.com/help/qodana/docker-image-configuration.html",
    "https://www.jetbrains.com/help/qodana/quality-gate.html",
    "https://www.sonarsource.com/license/",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage"
  ]
}
---

AIに送料計算のリファクタリングを頼んだところ、`>= 50_000`が`> 50_000`に変わったとします。どちらもコンパイルでき、スタイルチェックにも通るかもしれません。しかし、注文金額がちょうど50,000ウォンの場合に送料無料のルールが崩れます。業務ルールはテストで守り、リンターと静的解析はレビューで見落としやすい問題の検出に使います。AIに修正を頼むときは、失敗したチェックと守るべき条件を一緒に渡します。

## ツールごとに確認する項目を決める

| ツール | 確認する項目 | 実行するタイミング |
| --- | --- | --- |
| Checkstyle | importや命名など、チームで決めたJavaのコーディング規約 | ローカルとPR |
| PMD | 不要な分岐や未使用コードなど、選択したJavaの静的解析ルール | ローカルとPR |
| Qodana | JetBrainsのインスペクションプロファイルによるコードスメルや潜在的な不具合 | ローカルとPR。ベースラインと比較して新しい指摘を確認 |
| SonarQube Community Build | 保守性・重複・カバレッジなどの分析と品質ゲート | メインブランチの分析 |
| JUnit・JaCoCo | JUnitで業務ルールを検証し、JaCoCoでテストが実行したコードの範囲を記録 | ローカルとPR。JaCoCoのXMLはSonarQubeに取り込める |

CheckstyleとPMDはオープンソースです。Qodana CommunityのリンターにはJetBrains独自の利用規約が適用されます。SonarQube Community Buildの本体はLGPLv3、同梱アナライザーはSonar Source-Available License v1.0です。オープンソースライセンスが導入条件なら、Checkstyle・PMD・JUnit・JaCoCoの組み合わせから始められます。[Checkstyleのライセンス](https://github.com/checkstyle/checkstyle/blob/master/LICENSE)、[PMDのライセンス](https://pmd.github.io/pmd/license.html)、[Qodana Communityの利用規約](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/)、[Sonarのライセンス](https://www.sonarsource.com/license/)

## 1. AIに任せる前に業務ルールをテストで守る

注文金額が50,000ウォン以上なら送料無料で、それ未満なら3,000ウォンです。境界の直前、境界そのもの、直後の3つの金額を選びます。

| 注文金額 | 期待する送料 |
| ---: | ---: |
| 49,999ウォン | 3,000ウォン |
| 50,000ウォン | 0ウォン |
| 50,001ウォン | 0ウォン |

![注文金額が50,000ウォン以上なら送料は0ウォン、未満なら3,000ウォンになるフロー図](/assets/img/architecture/java-code-quality-ja.svg)

この例で比較するのは注文金額だけです。会員区分や遠隔地への追加料金も扱う例は[送料計算のリファクタリング](/ja/posts/2026-12-02-java-shipping-refactoring/)で確認できます。

次のコードを`ShippingFeeCheck.java`として保存します。`main`は表の3つの入力について、戻り値を期待値と照合します。

```java
public class ShippingFeeCheck {
    static int shippingFee(long orderWon) {
        return orderWon >= 50_000L ? 0 : 3_000;
    }

    public static void main(String[] args) {
        long[] orders = {49_999L, 50_000L, 50_001L};
        int[] expectedFees = {3_000, 0, 0};
        for (int index = 0; index < orders.length; index++) {
            int actualFee = shippingFee(orders[index]);
            if (actualFee != expectedFees[index]) {
                throw new AssertionError(
                    "orderWon=%d, expected=%d, actual=%d"
                        .formatted(orders[index], expectedFees[index], actualFee)
                );
            }
        }
        System.out.println("All 3 shipping fees matched.");
    }
}
```

```sh
java ShippingFeeCheck.java
```

Java 21.0.1で実行し、3件すべての結果が期待値と一致しました。

```text
All 3 shipping fees matched.
```

比較演算子だけを`>=`から`>`に変更したコピーでは、50,000ウォンの検査が失敗しました。例外メッセージの先頭行は次のとおりです。

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

プロジェクトでは、この3つの入力をJUnitのパラメーター化テストに入れると同じ業務ルールを確認できます。上の実行はJavaの単一ファイルで行いました。JUnitやCIでの実行は検証範囲に含みません。

## 2. ローカルとPRで同じチェックを実行する

Maven Wrapperを使い、`pom.xml`でCheckstyleとテストを設定しているプロジェクトでは、ローカルとPRの両方で次のコマンドを実行します。CheckstyleをMavenの`verify`フェーズに関連付けていれば、`./mvnw verify`だけで十分です。[Maven Checkstyle Plugin](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

既存の警告が多い場合は、まず`main`を解析し、結果をSARIFのベースラインファイルとして保存します。Qodana Cloudではベースラインが既定で有効です。ファイルを明示するとその設定を上書きします。文書に記載された既定のファイルパスは`.qodana/baseline.sarif.json`です。

PRでも同じバージョンのリンターと同じプロファイルを使います。Qodana CLIとプロジェクトのJDKを用意し、ベースラインファイルを配置して、プロジェクトのルートから次の例を実行します。ベースラインと併用する`--fail-threshold 0`は、ベースラインに対応づけられないすべての指摘を数えます。新規の指摘が1件でもあれば解析は失敗します。[ベースライン](https://www.jetbrains.com/help/qodana/baseline.html)、[CLIオプション](https://www.jetbrains.com/help/qodana/docker-image-configuration.html)、[品質ゲート](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

最初は品質ゲートを無効にしてレポートを確認します。修正すべき指摘と誤検知を見分けられるようになったら、必須チェックにします。PMDとQodanaが同じ問題を指摘する場合は、どちらの指摘をマージの条件に使うか決めます。たとえばCheckstyleでコーディング規約を確認し、重複や不要な分岐はQodanaのレポートで確認できます。

## 3. SonarQubeでメインブランチの品質を追跡する

Community Buildでは、`main`へのマージ後にMavenビルドとSonar解析を実行します。ビルドで先にJaCoCoのXMLを生成し、SonarScannerに取り込ませると、新規コードのカバレッジや重複を品質ゲートに反映できます。CIで品質ゲートの結果を待機するには`sonar.qualitygate.wait=true`を使います。ここでの失敗はマージ後のメインブランチの状態を示します。マージ前には先述のテスト・リンター・Qodanaを使います。SonarQube ServerのネイティブPR解析はDeveloper Edition以上で利用できます。[メインブランチの解析](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview)、[Javaのカバレッジ](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage)、[Community BuildのCI連携](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview)、[ServerのPR解析](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. 失敗をAIに渡し、必要な箇所だけ直してもらう

失敗したチェック、関係する差分、守るべき業務ルールをAIに渡します。SARIFやCIログからチェックのルール名、ファイル内の位置、期待値と実測値を抜き出します。

```text
このPRの目的は、送料計算を読みやすくすることです。

維持するルール
- 49,999ウォンの注文の送料は3,000ウォンです。
- 50,000ウォンと50,001ウォンの注文の送料は0ウォンです。

失敗ログと関連する差分
［ファイル名・行番号、チェックのルール名、期待値と実測値、関連する差分を貼ります。］

まず、業務ルール違反、静的解析の警告、追加確認が必要な問題の
どれに当たるかを、根拠とともに説明してください。
関係するコードだけを変更し、既存テストの期待値とチェックの設定は維持してください。
変更後に実行したコマンドと実際の結果を記載してください。
実行できなかったチェックはその理由も示してください。
```

PRレビューでは同じコマンドを再実行します。以前失敗したチェックと既存テストに通り、変更が該当箇所に限られていることを確認します。

送料の境界値と失敗ケースはJava 21.0.1で直接実行しました。Maven・Qodana・SonarQubeの設定は公式文書と照合しました。この例のCIパイプライン全体は実行していません。
