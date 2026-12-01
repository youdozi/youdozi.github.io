---
{
  "title": "Java Optional 如何处理缺失值：选择 orElse 还是 orElseGet",
  "description": "用 Java Optional 表示正常查询中没有匹配项的情况，保留查询错误，并通过买家示例比较 orElse 和 orElseGet。",
  "language": "zh-CN",
  "translationKey": "2026-11-30-java-optional",
  "routeSlug": "2026-11-30-java-optional",
  "kind": "post",
  "publishedAt": "2026-11-30T14:00:59+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "optional"
  ],
  "reviewSources": [
    "https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier)"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了 Oracle Java 8 和 25 API 的契约及引入版本，并在 Zulu OpenJDK 21.0.1 上运行了示例。",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

如果查询成功但可能找不到匹配项，就返回 `Optional`。示例用 `Optional<String>` 返回买家姓名。默认值已准备好时用 `orElse`，只想在结果为空时计算默认值就用 `orElseGet`。查询或校验失败时抛出异常或返回明确的错误结果，并始终返回 `Optional` 实例。 [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## 创建：`empty`、`of`、`ofNullable`

已知无结果时使用 `Optional.empty()`，确定有值时使用 `Optional.of(value)`。`of(null)` 会立即抛出 `NullPointerException`。如果旧接口可能返回 `null`，就在调用边界用 `ofNullable(value)` 包装它，例如下文中找不到 ID 时返回 `null` 的查询。

## 检查和取值：`isPresent`、`isEmpty`、`get`

有值时 `isPresent()` 为真，Java 11 的 `isEmpty()` 则相反。对同一实例先调用 `isPresent()` 再取 `get()` 是可行的。简单的转换或默认值可以用 `map` 和 `orElseGet` 直接表达。如果每个分支都要做几件事，可以显式分支，并用同一个局部变量完成检查和取值。对空实例直接调用 `get()` 会抛出 `NoSuchElementException`。

## 转换：`filter`、`map`、`flatMap`

`filter` 只保留符合条件的值。例如 `filter(name -> !name.trim().isEmpty())` 可以排除去掉首尾空白后的空名称。`map(String::trim)` 转换已有值，如果转换结果是 `null`，就返回空的 `Optional`。如果下一步查询已经返回 `Optional`，用 `flatMap` 可以避免嵌套。该查询在没有结果时应返回 `Optional.empty()`。如果 `flatMap` 的回调返回 `null`，就会抛出 `NullPointerException`。输入为空时，这三个回调都不会运行，但三个方法都要求回调本身非空。回调抛出的异常会传给调用方，所以 `Optional` 无法阻止所有 NPE。

## 执行动作：`ifPresent`、`ifPresentOrElse`

有名称才显示时用 `ifPresent`。如果没有名称也有单独的动作，就用 Java 9 的 `ifPresentOrElse`，它只使用所选分支的回调。日志或通知等副作用放在这些方法或显式分支中，比放在 `map` 里更容易看见。如果长链掩盖了业务规则，可用有名称的方法或局部变量拆分步骤。

## 选择备选值：`or`、`orElse`、`orElseGet`

如果备选结果本身也是 `Optional`，例如从备用存储查询，就用 Java 9 的 `or`。原结果为空才调用供应函数。供应函数本身是 `null` 或调用结果是 `null` 时，会抛出 `NullPointerException`。`orElse("Guest")` 适合已经准备好的默认值。`orElse(guest("eager"))` 在调用前就求值，所以即使找到买家也会执行 `guest`。`orElseGet(() -> guest("lazy"))` 的 lambda 主体只在没有值时执行。若写成 `orElseGet(makeSupplier())`，创建供应函数的 `makeSupplier()` 仍遵循普通参数求值规则。`orElse(null)` 合法，但在明确的旧接口边界之外使用它，会让下一个调用方重新处理 `null`。

## 缺值时抛异常：两个 `orElseThrow` 重载

如果当前操作把缺值视为错误，Java 10 的 `orElseThrow()` 会像 `get()` 一样抛出 `NoSuchElementException`，同时在调用处明确表示失败路径。Java 8 的 `orElseThrow(supplier)` 可以构造符合业务语义的异常。只有缺值时才调用供应函数。如果此时供应函数或其结果为 `null`，就会抛出 `NullPointerException`。

## 展开查询结果：`stream`

Java 9 的 `stream()` 返回一个顺序流，其中有一个元素或没有元素。批量查询得到 `Stream<Optional<T>>` 时，可以用 `flatMap(Optional::stream)` 按原顺序保留有值的结果。

## 对象契约：`equals`、`hashCode`、`toString`

两个空的 `Optional` 相等。如果两者都有值，则按值的 `equals` 比较。哈希值取自内容，空实例的哈希值为 `0`。`Optional` 是基于值的类，应避免用 `==` 判断空值或相等，也应避免锁定实例。`toString()` 用于调试，格式未指定，不宜作为存储格式或解析规则。

## 运行买家查询

![查询 ID 7 或 8 后，有名称就直接返回；无结果则调用 guest 并返回 Guest。](/assets/img/architecture/2026-11-30-java-optional-zh-CN.svg)

图中展示了示例中 `orElseGet` 的两条路径。ID 7 直接使用名字，只有 ID 8 会调用 `guest`。代码还比较了 `orElse` 并验证了下方列出的一些方法。

把下面的代码保存为 `OptionalDemo.java`。完整示例需要 JDK 11 或更高版本。

```java
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class OptionalDemo {
    static Optional<String> findBuyer(int id) {
        String name = id == 7 ? "Mina" : null;
        return Optional.ofNullable(name);
    }

    static String guest(String label) {
        System.out.println("fallback: " + label);
        return "Guest";
    }

    public static void main(String[] args) {
        Optional<String> buyer = findBuyer(7);
        Optional<String> missing = findBuyer(8);

        System.out.println("eager: " + buyer.orElse(guest("eager")));
        System.out.println("lazy: " +
                buyer.orElseGet(() -> guest("lazy")));
        System.out.println("missing: " +
                missing.orElseGet(() -> guest("missing")));

        System.out.println("map null is empty: " +
                buyer.map(name -> null).isEmpty());
        try {
            buyer.flatMap(name -> null);
        } catch (NullPointerException e) {
            System.out.println("flatMap: NullPointerException");
        }
        try {
            missing.get();
        } catch (NoSuchElementException e) {
            System.out.println("get: NoSuchElementException");
        }
        try {
            missing.orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("orElseThrow: NoSuchElementException");
        }
        try {
            missing.orElseThrow(() -> new IllegalStateException("buyer 8"));
        } catch (IllegalStateException e) {
            System.out.println("custom: " + e.getMessage());
        }

        String names = Stream.of(buyer, missing)
                .flatMap(Optional::stream)
                .collect(Collectors.joining(", "));
        System.out.println("stream: " + names);
    }
}
```

```sh
javac -version
java -version
javac --release 11 OptionalDemo.java
java OptionalDemo
```

下面是 Zulu OpenJDK 21.0.1 上的实际输出。独立的 API 编译检查使用同一 JDK 的 `javac --release` 核对了 Java 8、9、10、11 的版本边界。还在实际的 Java 8 上编译并运行了一个单独的异常供应函数重载示例。

```text
fallback: eager
eager: Mina
lazy: Mina
fallback: missing
missing: Guest
map null is empty: true
flatMap: NullPointerException
get: NoSuchElementException
orElseThrow: NoSuchElementException
custom: buyer 8
stream: Mina
```

输出中，ID 7 已找到 `Mina`，但仍会打印 `fallback: eager`。对同一个 ID 调用 `orElseGet` 时，程序打印 `lazy: Mina`，没有调用 `guest`。只有对 ID 8 调用 `orElseGet` 时，才会打印 `fallback: missing` 并返回 `Guest`。

## 方法速查

括号里是引入该方法的 Java 版本。对于工厂方法，最后一列说明返回结果或输入为 `null` 的情况。

| 方法 | 用途及无值时的行为 |
| --- | --- |
| `empty()` (8) | 返回空结果。 |
| `of(value)` (8) | 包装必需的值。输入 `null` 时抛出 NPE。 |
| `ofNullable(value)` (8) | 包装可为 `null` 的值。输入 `null` 时返回空结果。 |
| `isPresent()` (8) | 检查是否有值。无值时为假。 |
| `isEmpty()` (11) | 检查是否无值。无值时为真。 |
| `get()` (8) | 取出值。无值时抛出 `NoSuchElementException`。 |
| `filter(predicate)` (8) | 保留符合条件的值。无值时返回空结果。 |
| `map(mapper)` (8) | 转换值。无值或结果为 `null` 时返回空结果。 |
| `flatMap(mapper)` (8) | 接续一个返回 `Optional` 的查询。无值时返回空结果。 |
| `ifPresent(action)` (8) | 有值时执行动作。无值时不做任何事。 |
| `ifPresentOrElse(…)` (9) | 执行两个动作之一。无值时执行空分支。 |
| `or(supplier)` (9) | 选择备选 `Optional`。无值时调用供应函数。 |
| `orElse(value)` (8) | 选择备选值。无值时返回已传入的参数。 |
| `orElseGet(supplier)` (8) | 计算备选值。无值时调用供应函数。 |
| `orElseThrow()` (10) | 要求有值。无值时抛出 `NoSuchElementException`。 |
| `orElseThrow(supplier)` (8) | 要求有值。无值时抛出供应函数生成的异常。 |
| `stream()` (9) | 得到顺序流。无值时流中没有元素。 |
| `equals(other)` (8) | 比较内容。空实例与另一个空 `Optional` 相等。 |
| `hashCode()` (8) | 计算内容的哈希值。无值时返回 `0`。 |
| `toString()` (8) | 生成调试字符串。无值时字符串会体现这一点。 |

## 选择返回契约

如果订单查询成功，只是买家没有订单，空列表就够了。当列表本身缺失与查到了一个零元素列表含义不同，才用 `Optional<List<T>>`。例如，买家不存在就返回空 `Optional`，买家存在但没有订单就返回包含空列表的 `Optional`。

JDK 主要把 `Optional` 设计为返回类型。字段和参数也可以用它在类型里表达缺失，但输入端需要包装，而且调用方仍可能传入 `null` 引用。用在 DTO 或实体上时，先确认序列化工具或 ORM 如何读写省略的字段、显式 `null` 和实际值。如果 API 中省略字段与 `null` 含义不同，就用能保留两种状态的模型。

## 参考资料

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
