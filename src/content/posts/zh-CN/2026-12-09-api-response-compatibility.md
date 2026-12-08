---
{
  "title": "只新增一个字段，为什么 API 就坏了？",
  "description": "看看预计送达日期、新订单状态和省略 null 如何影响旧客户端的 JSON 解析与界面行为。",
  "language": "zh-CN",
  "translationKey": "2026-12-09-api-response-compatibility",
  "routeSlug": "2026-12-09-api-response-compatibility",
  "kind": "post",
  "publishedAt": "2026-12-09T06:37:09+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "api",
    "jackson",
    "compatibility"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了官方文档，并使用 JDK 21 和 Jackson Databind 2.20.0 验证了字段和枚举异常，以及 DTO 和 JSON 树的结果。界面和缓存用于举例说明。",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

订单详情 API 增加了预计送达日期。原有字段没有改动，服务器也返回 `200 OK`，旧版应用却打不开订单详情页。响应里出现了一个陌生字段，应用在读取 JSON 时抛出了异常。

判断 API 是否兼容，要看**已经部署的客户端如何读取和使用新服务器的响应**。用同一个订单响应逐项验证：增加字段、改用新状态值，以及比较显式 `null` 和省略键的情况。

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## 加了预计送达日期，订单详情页却打不开了

新服务器返回 `"estimatedDeliveryDate": "2026-12-12"`。旧版 Java 客户端的 DTO 只有 `orderId`、`status` 和 `trackingNumber`。如果 Jackson 启用了 `FAIL_ON_UNKNOWN_PROPERTIES`，新字段会触发 `UnrecognizedPropertyException`。关闭该选项的客户端会跳过新字段，读取原有的三个字段。[Jackson 反序列化选项](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

如果已部署的客户端会拒绝未知字段，即使添加的是可选字段，也会影响这些客户端。此时，可以保留旧版响应，**仅在新客户端请求时返回该字段**，也可以先部署能处理扩展响应格式的客户端。

## 同一个 `status` 字段出现了新值

这次保持字段列表不变，只把 `status` 改为 `RETURN_REQUESTED`。旧客户端的 `enum` 只有 `PAID` 和 `SHIPPED`。即使设置了忽略未知**字段**，默认的枚举反序列化在遇到新**值**时仍会抛出 `InvalidFormatException`。[Jackson 如何处理未知枚举值](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

读懂新状态，与决定该状态下允许什么操作，是两件事。应用收到陌生状态后仍可以显示订单详情。但如果把它当成已有的 `PAID`，连取消按钮也启用，业务行为就变了。计划扩展状态值时，应先定义**客户端如何显示未知状态、限制哪些操作**。[Google AIP-180 兼容性指南](https://google.aip.dev/180)

## 省略 `null` 后，旧运单号还留着

将 `"trackingNumber": null` 和没有 `trackingNumber` 的响应分别读入常见 Java DTO 的 `String` 字段。在这个例子中，两者都会得到 `null`。但用 Jackson 的 `JsonNode` 检查键是否存在时，显式返回 `null` 会让 `has("trackingNumber")` 返回 `true`，省略键则返回 `false`。[Jackson `JsonNode.has` 文档](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

如果页面把原有订单数据放在缓存中，且**只覆盖响应中出现的键**，这一区别就会显现。收到 `null` 会清空已保存的运单号。缺少该键时，页面不会更新这项数据，旧运单号也会保留。在这种契约下，修改序列化配置以统一省略 `null`，即使单独的 DTO 测试通过，也可能改变页面行为。[Google AIP-180 序列化兼容性指南](https://google.aip.dev/180)

## 运行 Jackson 兼容性示例

用旧版 DTO 和两种 Jackson 配置读取订单 JSON，再通过 JSON 树检查运单号的键是否存在。

![订单响应变更. 新增送达日期 → 严格模式：异常 / 宽松模式：成功. RETURN_REQUESTED → 默认枚举解析：异常. null / 省略键 → DTO：均为 null. JSON 树的 has → true / false](/assets/img/architecture/api-response-compatibility-zh-CN.svg)

使用 JDK 21 和 Jackson Databind 2.20.0。将 `com.fasterxml.jackson.core:jackson-databind:2.20.0` 加入依赖，把下面的代码保存为 `OrderCompatibility.java`，并将依赖加入类路径后运行。

```java
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;

public class OrderCompatibility {
    public enum Status { PAID, SHIPPED }
    public record Order(String orderId, Status status, String trackingNumber) {}

    public static void main(String[] args) throws Exception {
        String original = """
            {
              "orderId": "O-42",
              "status": "PAID",
              "trackingNumber": null
            }
            """;
        String withDate = original.replace("null",
                "null, \"estimatedDeliveryDate\": \"2026-12-12\"");
        String newStatus = original.replace("PAID", "RETURN_REQUESTED");
        String withoutTracking = original.replace(",\n  \"trackingNumber\": null", "");

        var strict = new ObjectMapper()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        var lenient = strict.copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

        try {
            strict.readValue(withDate, Order.class);
            throw new AssertionError("Expected an unknown-field exception");
        } catch (UnrecognizedPropertyException e) {
            System.out.println(e.getClass().getSimpleName());
        }
        System.out.println(lenient.readValue(withDate, Order.class));

        try {
            lenient.readValue(newStatus, Order.class);
            throw new AssertionError("Expected an unknown-enum exception");
        } catch (InvalidFormatException e) {
            System.out.println(e.getClass().getSimpleName());
        }

        for (String response : new String[]{original, withoutTracking}) {
            Order order = strict.readValue(response, Order.class);
            boolean hasTracking = strict.readTree(response).has("trackingNumber");
            System.out.printf("DTO trackingNumber=%s, tree has=%s%n",
                    order.trackingNumber(), hasTracking);
        }
    }
}
```

实际输出

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## 部署前用旧客户端读取响应

服务器测试确认返回了预期的 JSON 后，再用**当前已部署客户端的 DTO 和解析器配置**读取该响应。读取成功后，还要检查新状态下按钮如何显示、值为空时缓存如何更新。上线前把新响应交给旧客户端测试，就能看出 PR 中的一点 JSON 改动是否会影响用户界面。

*验证范围 · 订单详情是虚构场景。已在 JDK 21 和 Jackson Databind 2.20.0 上实际验证新增字段和状态值引发的异常，以及显式 `null` 和省略键在 DTO 与 JSON 树中的结果。界面和缓存行为用于说明这些结果。*

## 相关阅读

- [Java 为什么不一次引入所有新语法？](../2026-12-08-javaone-goetz-language-design/)
- [GraphQL 入门 — 订单详情 API 只获取页面需要的字段](../2026-12-03-graphql-order-detail/)
