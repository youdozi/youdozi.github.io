---
{
  "title": "Spring Data JPA、MyBatis 和 Spring Data JDBC 对比——修改订单状态会有什么不同？",
  "description": "以取消订单和后台订单列表为例，比较 Spring Data JPA、MyBatis 和 Spring Data JDBC 的默认写入方式与查询写法，并说明选型前应核对哪些实际执行的 SQL。",
  "language": "zh-CN",
  "translationKey": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "routeSlug": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "kind": "post",
  "publishedAt": "2026-12-03T10:28:51+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-data-jpa",
    "mybatis",
    "spring-data-jdbc"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "保存与读取行为已和官方文档核对。订单场景用于说明原理。示例没有运行，也没有测量实际 SQL 或性能。",
  "reviewSources": [
    "https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html",
    "https://mybatis.org/mybatis-3/sqlmap-xml.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html",
    "https://mybatis.org/spring/transactions.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html"
  ]
}
---

取消订单时，可能只需要修改 `orders.status` 这一个值。数据库收到什么 SQL，取决于应用如何保存订单。Spring Data JPA 会将持久化上下文所管理的实体变更写入数据库。MyBatis 执行开发者编写的 `UPDATE`。Spring Data JDBC 的默认 `save()` 则将订单和订单明细作为一个整体保存。

## 用同一个订单模型做比较

假设 `orders` 保存订单状态和客户 ID，`order_items` 保存下单时各条明细的 SKU、单价和数量。订单和明细一起管理。客户和商品可以被多个订单共享，因此单独管理。用这个模型来比较订单取消和后台订单查询。 [电商数据库设计](/zh-CN/posts/2026-11-22-commerce-database-design/)

| 比较维度 | Spring Data JPA | MyBatis | Spring Data JDBC |
| --- | --- | --- | --- |
| 默认用法 | 映射实体及其关系，由 JPA 提供程序生成 SQL | 编写 SQL 并定义结果映射 | 仓库按聚合生成基本的 CRUD SQL |
| 修改已有订单的状态 | 事务中受管理的实体发生变化后，在刷新时写入数据库 | 执行修改状态的 `UPDATE`，并获取受影响的行数 | 默认 `save()` 先删除明细，再更新订单，最后重新插入明细 |
| 后台订单查询 | 可用派生查询、返回 DTO 的 JPQL 查询或原生 SQL | 用 SQL 编写连接、聚合和动态条件，并将结果映射到 DTO | 简单查询放在仓库中，复杂页面可使用专用 SQL 和 DTO |

表中描述的是各工具的默认用法。 [JPA 持久化文档](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html) · [MyBatis Mapper 文档](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC 持久化文档](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 订单取消体现的写入差异

使用 Spring Data JPA 时，可以在事务中加载订单，再调用 `order.cancel()`。如果实体由持久化上下文管理，系统会检测字段变化，并在刷新时将变化写入数据库。这称为脏检查。实体方法可以统一规定哪些状态允许取消。也可以用 `@Version` 实现乐观锁，避免并发请求覆盖彼此的修改。实际 `UPDATE` 包含哪些列，以及读取多少次，取决于映射和 JPA 提供程序的设置。 [JPA 事务文档](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html)

MyBatis 可以把状态转换条件写进 SQL。下面的 Mapper XML 片段只取消待付款的订单。将它放在已注册到 MyBatis 的 Mapper 命名空间内，并绑定到使用 `@Param("orderId")` 接收订单 ID 的 `int cancelPending(...)` 方法。示例假设 `orders.id` 是主键，`PENDING` 表示待付款。 [MyBatis Mapper 文档](https://mybatis.org/mybatis-3/sqlmap-xml.html)

下图说明一次条件更新后，如何根据受影响的行数判断结果。

![仅更新订单 ID 匹配且状态为 PENDING 的行。影响 1 行表示取消生效，0 行表示订单不存在或状态不同。](/assets/img/architecture/jpa-mybatis-jdbc-cancellation-zh-CN.svg)

```xml
<update id="cancelPending">
  UPDATE orders
  SET status = 'CANCELLED'
  WHERE id = #{orderId}
    AND status = 'PENDING'
</update>
```

影响 1 行表示取消已生效。影响 0 行表示订单不存在，或当前状态不符合取消条件。如果 API 需要区分两种情况，就需要单独查询，并制定响应规则。如果还要保存取消记录，可以用 MyBatis-Spring 让更新和记录历史在同一个服务层事务中完成。 [MyBatis-Spring 事务文档](https://mybatis.org/spring/transactions.html)

Spring Data JDBC 保存的聚合以订单为根，订单明细为子实体。客户之类由多个订单共享的数据，可以通过 ID 或 `AggregateReference` 引用。即使只改了已有订单的状态，默认 `save()` 也会先删除明细，再更新订单，最后重新插入明细。如果明细多且状态频繁变化，应检查写入成本，并考虑专用的 `UPDATE`。引入自定义 SQL 时，需同时设计状态条件和版本检查。 [JDBC 映射文档](https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html) · [JDBC 持久化文档](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 后台订单查询体现的读取差异

假设后台页面只显示最近 50 个订单的订单号、状态、客户姓名和明细条数。JPA 加载订单后，如果循环访问延迟加载的客户和明细，初次查询之后可能发出更多查询。这就是 N+1 问题。可以只查询 DTO 所需的值。如果页面需要实体，可以用 `@EntityGraph` 等方式指定加载范围，再检查实际 SQL。MyBatis 可以在 Mapper 中明确编写连接与聚合，返回同样的 DTO。Spring Data JDBC 也可以通过专用 SQL 为页面提供数据，省去加载整个订单聚合。 [JPA 查询文档](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html) · [MyBatis Mapper 文档](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC 持久化文档](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 项目选型时看什么

- **Spring Data JPA** 适合领域对象状态变化较多，又希望利用实体映射和脏检查的项目。检查主要页面的加载范围和实际执行的 SQL。
- **MyBatis** 适合复杂查询与聚合较多，或需要保留经过验证的旧系统 SQL 的项目。代码审查时同时检查状态转换条件和结果映射。
- **Spring Data JDBC** 适合父子实体生命周期一致，且常常整体读取和保存小聚合的项目。子实体多时，应检查局部修改的写入成本。

选型前，用相同的数据比较一次状态变更和一页后台列表。检查并发取消时是否只记录一次成功、状态变更会对订单明细产生哪些写入，以及读取列表需要执行多少条 SQL。

保存与读取行为已和官方文档核对。订单场景用于说明原理。示例没有运行，也没有测量实际 SQL 或性能。 .
