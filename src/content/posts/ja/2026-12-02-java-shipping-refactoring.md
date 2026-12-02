---
{
  "title": "Java のリファクタリング — 配送料のルールを変えずにコードを整理する",
  "description": "会員の基本送料の免除と遠隔地の追加料金を個別に計算し、50,000ウォンの境界を含む16通りの入力で変更前後の結果を確かめます。",
  "language": "ja",
  "translationKey": "2026-12-02-java-shipping-refactoring",
  "routeSlug": "2026-12-02-java-shipping-refactoring",
  "kind": "post",
  "publishedAt": "2026-12-02T15:40:02+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "リファクタリングの定義と Java の数値比較演算子の仕様を確認しました。Zulu OpenJDK 21.0.1 で両メソッドの戻り値を16通りの期待値と照合し、>= を > に変えたコピーで境界値のチェックが失敗することを確認しました。",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

リファクタリングは、戻り値や例外、データの保存、イベントの発生順序といった外から観察できる動作を保ちながら、コードの構造を改善することです。この例では、ネストした分岐で扱っていた基本送料と遠隔地の追加料金を個別に求め、合計します。

## 配送料のルール

入力は、検証済みの注文金額 `long subtotalWon`（韓国ウォン単位）、会員かどうかを示す `boolean member`、配送先が遠隔地かどうかを示す `boolean remoteArea` です。

基本送料は3,000ウォンです。会員の注文金額が50,000ウォン以上なら、基本送料は0ウォンになります。遠隔地には、基本送料が免除される場合も4,000ウォンの追加料金がかかります。

## ネストした分岐を二つの料金計算に分ける

`shippingFeeBefore` は基本送料を免除する分岐の中で配送先が遠隔地かどうかを確認し、免除しない場合にも同じ条件を確認します。`shippingFee` は基準額と料金を定数にし、`isBaseFeeWaived` で基本送料の免除を判定します。メソッド名から免除の対象が基本送料だと分かります。免除条件と追加料金の計算はそれぞれ一か所にまとまります。

![注文金額と会員資格で基本送料を0または3,000ウォン、配送先で追加料金を4,000または0ウォンと決めて合計する流れ図](/assets/img/architecture/java-shipping-refactoring-ja.svg)

基本送料を決め、次に配送先から追加料金を決め、二つの金額の合計を返します。

## 境界値を確かめる

表の各セルは、その入力に対する配送料の期待値です。金額の単位はすべて韓国ウォンです。

<div style="overflow-wrap: normal">

| 注文金額 | 非会員・通常地域 | 非会員・遠隔地 | 会員・通常地域 | 会員・遠隔地 |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3,000 | 7,000 | 3,000 | 7,000 |
| 49,999 | 3,000 | 7,000 | 3,000 | 7,000 |
| 50,000 | 3,000 | 7,000 | 0 | 4,000 |
| 50,001 | 3,000 | 7,000 | 0 | 4,000 |

</div>

以下のコードを `ShippingFeeDemo.java` として保存し、JDK 21 で実行します。`main` は表の16通りの入力について、両メソッドの戻り値をそれぞれ期待値と照合します。

```java
public class ShippingFeeDemo {
    private static final long BASE_FEE_WAIVER_MIN_WON = 50_000L;
    private static final int BASE_SHIPPING_FEE_WON = 3_000;
    private static final int REMOTE_SURCHARGE_WON = 4_000;

    public static int shippingFeeBefore(long subtotalWon, boolean member, boolean remoteArea) {
        if (member && subtotalWon >= 50_000L) {
            if (remoteArea) {
                return 4_000;
            }
            return 0;
        }
        if (remoteArea) {
            return 3_000 + 4_000;
        }
        return 3_000;
    }

    public static int shippingFee(long subtotalWon, boolean member, boolean remoteArea) {
        int baseFee = isBaseFeeWaived(subtotalWon, member) ? 0 : BASE_SHIPPING_FEE_WON;
        int surcharge = remoteArea ? REMOTE_SURCHARGE_WON : 0;
        return baseFee + surcharge;
    }

    private static boolean isBaseFeeWaived(long subtotalWon, boolean member) {
        return member && subtotalWon >= BASE_FEE_WAIVER_MIN_WON;
    }

    public static void main(String[] args) {
        long[] subtotals = {0L, 49_999L, 50_000L, 50_001L};
        int[][] expectedFees = {
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 0, 4_000},
            {3_000, 7_000, 0, 4_000}
        };
        for (int row = 0; row < subtotals.length; row++) {
            long subtotal = subtotals[row];
            for (int column = 0; column < expectedFees[row].length; column++) {
                boolean member = column >= 2;
                boolean remoteArea = column % 2 == 1;
                int expected = expectedFees[row][column];
                int before = shippingFeeBefore(subtotal, member, remoteArea);
                int after = shippingFee(subtotal, member, remoteArea);
                if (before != expected || after != expected) {
                    throw new AssertionError(
                        "subtotalWon=%d, member=%b, remoteArea=%b, expected=%d, before=%d, after=%d"
                            .formatted(subtotal, member, remoteArea, expected, before, after)
                    );
                }
            }
        }
        System.out.println("Both methods matched all 16 expected fees.");
    }
}
```

```sh
javac --release 21 ShippingFeeDemo.java
java ShippingFeeDemo
```

Zulu OpenJDK 21.0.1 で実行すると、両メソッドの戻り値は表の16通りの期待値と一致しました。実際の出力は `Both methods matched all 16 expected fees.` です。変更後のコードのコピーで `>=` を `>` に変えたところ、注文金額が50,000ウォンで通常地域に配送する会員の送料が0ウォンから3,000ウォンになり、チェックが失敗しました。

実際のコードに適用するときは、呼び出し元が使う既存の API シグネチャを維持します。免除基準や料金ルールの変更は別に扱います。

## 関連記事

- [Java の早期リターンパターン — ネストした if の失敗条件を先に処理する](/ja/posts/2026-12-02-java-early-return/)

## 参考資料

- [Martin Fowler によるリファクタリングの定義](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Java 言語仕様の数値比較演算子](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
