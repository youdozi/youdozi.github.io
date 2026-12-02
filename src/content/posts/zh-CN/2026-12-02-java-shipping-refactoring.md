---
{
  "title": "Java 重构——在保留运费规则的前提下整理代码",
  "description": "分别计算会员基础运费减免和偏远地区附加费，并用包含 50,000 韩元门槛的 16 组输入检查重构前后的结果。",
  "language": "zh-CN",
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
  "reviewScope": "核对了重构的定义和 Java 数值比较运算符的规范。在 Zulu OpenJDK 21.0.1 上将两个方法的返回值分别与 16 个预期值比较，并确认将 >= 改为 > 后边界检查失败。",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

重构是在保留可观察行为的同时改进代码结构。可观察行为包括返回值、异常、数据写入和事件发生的顺序。在这个运费示例中，我们把嵌套分支中的基础运费和偏远地区附加费分别算出，再将两者相加。

## 运费规则

输入包括已验证的订单金额 `long subtotalWon`（单位为韩元）、会员标记 `boolean member` 和偏远地区标记 `boolean remoteArea`。

基础运费为 3,000 韩元。会员的订单金额达到 50,000 韩元时，基础运费为 0。偏远地区加收 4,000 韩元，无论基础运费是否减免。

## 把嵌套分支拆成两项费用计算

`shippingFeeBefore` 在免除基础运费的分支内检查目的地是否偏远，在收取基础运费的路径上又做了一次同样的检查。`shippingFee` 将门槛和费用声明为常量，并通过 `isBaseFeeWaived` 判断是否免除基础运费。方法名明确指出减免的是基础运费。减免条件与附加费各自只在一处计算。

![根据订单金额和会员身份选择 0 或 3,000 韩元基础运费，根据目的地选择 4,000 或 0 韩元附加费，最后将两项相加的流程图](/assets/img/architecture/java-shipping-refactoring-zh-CN.svg)

先确定基础运费，再根据目的地确定附加费，最后返回两项费用之和。

## 验证边界值

表格中的每个单元格都是对应输入的预期运费，金额单位均为韩元。

<div style="overflow-wrap: normal">

| 订单金额 | 非会员 · 普通地区 | 非会员 · 偏远地区 | 会员 · 普通地区 | 会员 · 偏远地区 |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3,000 | 7,000 | 3,000 | 7,000 |
| 49,999 | 3,000 | 7,000 | 3,000 | 7,000 |
| 50,000 | 3,000 | 7,000 | 0 | 4,000 |
| 50,001 | 3,000 | 7,000 | 0 | 4,000 |

</div>

将以下代码保存为 `ShippingFeeDemo.java`，用 JDK 21 运行。对于表中的 16 组输入，`main` 将两个方法的返回值分别与预期运费比较。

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

在 Zulu OpenJDK 21.0.1 上，两个方法都与表中的 16 个预期值一致。实际输出为 `Both methods matched all 16 expected fees.`。在重构代码的副本中把 `>=` 改为 `>` 后，订单金额恰好为 50,000 韩元、寄往普通地区的会员运费从 0 变成 3,000 韩元，导致检查失败。

将重构应用到实际代码时，保留调用方使用的 API 签名。减免门槛或收费规则的调整应单独处理。

## 相关文章

- [Java 提前返回模式——用守卫子句优先处理失败条件](/zh-CN/posts/2026-12-02-java-early-return/)

## 参考资料

- [Martin Fowler 对重构的定义](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [《Java 语言规范》中的数值比较运算符](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
