---
{
  "title": "Java 提前返回模式——用守卫子句优先处理失败条件",
  "description": "以 Java 订单取消为例，用守卫子句展开嵌套 if，并用五组输入验证失败优先级和返回值是否保持一致。",
  "language": "zh-CN",
  "translationKey": "2026-12-02-java-early-return",
  "routeSlug": "2026-12-02-java-early-return",
  "kind": "post",
  "publishedAt": "2026-12-02T07:54:34+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了《Java 语言规范》中的 return 语句，并在 Zulu OpenJDK 21.0.1 上用五个预期结果验证了两个方法。",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

用守卫语句减少 Java 订单取消方法的嵌套时，按原顺序返回首个失败原因：订单不存在、未付款、已发货。即使状态为 `PENDING` 的订单已被标记为发货，也应返回 `NOT_PAID`。**提前返回**指在方法末尾之前退出。**守卫语句**在某个条件阻止后续处理时提前返回。 [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## 把嵌套 `if` 改成守卫子句

订单存在、已付款且尚未发货时，`canCancelBefore` 在最内层返回 `ALLOWED`。某项检查未通过时，方法在对应层级返回原因。`canCancel` 从上到下检查同样的三个条件，并返回遇到的第一个失败原因。两段代码都有三个条件，改变的是嵌套深度和阅读顺序。

![接收订单后，依次检查订单是否为 null、是否未付款、是否已发货。第一个成立的条件分别对应 NOT_FOUND、NOT_PAID 或 ALREADY_SHIPPED。三个条件都不成立时，返回 ALLOWED。](/assets/img/architecture/java-early-return-zh-CN.svg)

条件不成立时，沿左侧向下检查。通过全部三个守卫子句后才会返回 `ALLOWED`。

## 保留失败检查的顺序

先检查 `order == null`，即可避免在订单不存在时调用 `order.status()` 或 `order.shipped()`。付款检查也要放在发货检查之前。即使数据不一致，订单状态为 `PENDING` 而 `shipped` 为 `true`，原方法仍会返回 `NOT_PAID`。交换这两项检查会返回 `ALREADY_SHIPPED`，因此，将返回值映射为 API 错误的调用方行为也可能改变。

## 用五组输入验证两个方法

将下面的代码保存为 `OrderCancellation.java`，然后用 Java 21 执行 `java OrderCancellation.java`。`main` 分别将两个方法的结果与同一个预期值比较，任一结果不一致就抛出 `AssertionError`。

```java
public class OrderCancellation {
    enum Status { PENDING, PAID }

    enum Result { NOT_FOUND, NOT_PAID, ALREADY_SHIPPED, ALLOWED }

    record Order(Status status, boolean shipped) {}

    static Result canCancelBefore(Order order) {
        if (order != null) {
            if (order.status() == Status.PAID) {
                if (!order.shipped()) {
                    return Result.ALLOWED;
                }
                return Result.ALREADY_SHIPPED;
            }
            return Result.NOT_PAID;
        }
        return Result.NOT_FOUND;
    }

    static Result canCancel(Order order) {
        if (order == null) {
            return Result.NOT_FOUND;
        }
        if (order.status() != Status.PAID) {
            return Result.NOT_PAID;
        }
        if (order.shipped()) {
            return Result.ALREADY_SHIPPED;
        }
        return Result.ALLOWED;
    }

    public static void main(String[] args) {
        check(null, Result.NOT_FOUND);
        check(new Order(Status.PENDING, false), Result.NOT_PAID);
        check(new Order(Status.PENDING, true), Result.NOT_PAID);
        check(new Order(Status.PAID, true), Result.ALREADY_SHIPPED);
        check(new Order(Status.PAID, false), Result.ALLOWED);
        System.out.println("Both methods passed all 5 cases.");
    }

    private static void check(Order order, Result expected) {
        Result before = canCancelBefore(order);
        Result after = canCancel(order);
        if (before != expected || after != expected) {
            throw new AssertionError(
                "%s: expected %s, before %s, after %s"
                    .formatted(order, expected, before, after)
            );
        }
    }
}
```

| 订单输入 | 预期结果 |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

在 Zulu OpenJDK 21.0.1 上运行后，两个方法的结果均与表中的五个预期值一致。实际输出为 `Both methods passed all 5 cases.`。

## 适合使用守卫子句的场景

如果遇到第一个失败就可以结束处理，守卫子句适用于输入校验、查询无结果，以及拒绝不允许的状态转换。如果方法需要收集所有校验错误，提前返回可能漏掉后续错误。如果成功和失败都需要写入同一处审计日志，应检查调整返回位置后，是否出现绕过日志的执行路径。

## 相关阅读

- [用 Java Optional 表示查询无结果](/zh-CN/posts/2026-11-30-java-optional/)
