---
{
  "language": "zh-CN",
  "translationKey": "2026-12-23-multi-datasource-autocommit",
  "routeSlug": "2026-12-23-multi-datasource-autocommit",
  "title": "事务已回滚，数据却还在：Spring Boot 多 DataSource 的 auto-commit 陷阱",
  "description": "在 Spring Boot 4.2.0 中，如果只有主连接池关闭 auto-commit，副数据库的 INSERT 可能在回滚后依然存在。本文复现该条件，对比四种连接池组合、修复版本以及 H2、PostgreSQL、MySQL，并给出规避方法和诊断测试。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "jpa",
    "hibernate",
    "hikaricp",
    "java"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T15:34:16+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 上，用 H2 运行了 Spring Boot 3.5.16、4.0.10、4.0.11、4.1.3、4.1.4、4.2.0 和 4.2.1。PostgreSQL 19.0 和 MySQL 8.1.0 在 4.2.0 和 4.2.1 上运行。未测试 HikariCP 以外的连接池、JTA 以及包装了连接池的 DataSource。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-boot/pull/52824",
    "https://github.com/spring-projects/spring-boot/issues/52934",
    "https://github.com/spring-projects/spring-boot/releases/tag/v4.2.1",
    "https://github.com/spring-projects/spring-boot/releases/tag/v4.1.4",
    "https://github.com/spring-projects/spring-boot/releases/tag/v4.0.11",
    "https://github.com/hibernate/hibernate-orm/blob/7.4.15/hibernate-core/src/main/java/org/hibernate/cfg/JdbcSettings.java",
    "https://github.com/hibernate/hibernate-orm/blob/7.4.15/hibernate-core/src/main/java/org/hibernate/resource/jdbc/internal/LogicalConnectionManagedImpl.java",
    "https://docs.spring.io/spring-boot/how-to/data-access.html"
  ]
}
---

向副数据库插入一行后回滚，这行却还在。这时该怀疑的不只是事务管理器。在 Spring Boot 4.2.0 中，**主连接池关闭 auto-commit、副连接池保持开启，并用自动配置的 `EntityManagerFactoryBuilder` 创建两个 `EntityManagerFactory`**，副库的 INSERT 在回滚后依然存在。使用 H2 时甚至没有抛出异常。

并不是所有多 DataSource 配置都有风险。连接池设置共有四种组合，只有这一种会留下数据；而在 2026 年 12 月 18 日发布的 4.0.11、4.1.4 和 4.2.1 中，同样的代码能够正常回滚。如果暂时无法升级，只需在副库的 `EntityManagerFactory` 上显式设置一个属性。

HikariCP 默认开启 auto-commit。如果没有在主连接池中关闭它，也没有自行设置后文的标志，就不属于这种情况。你的项目是否受影响，可以用[后文的诊断测试](#diagnose)确认。

本文结果均为 2026 年 12 月 23 日在 macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 上实际运行所得。仅通过源码或文档确认的内容会另外注明。

## 原因：用主连接池的设置推断副连接池

事务开始时，Hibernate 通常会从连接池获取一个连接，记下当前的 auto-commit 值，然后调用 `setAutoCommit(false)`。如果原本是开启的，事务结束后会恢复。如果连接池给出的连接本来就已关闭 auto-commit，这一步就没有必要。用来告诉 Hibernate 这一点的属性是 `hibernate.connection.provider_disables_autocommit`，下文简称**标志**。

标志为 `true` 时，Hibernate 会跳过这些步骤，并且直到第一条 SQL 需要时才借出连接。代价是，即使 auto-commit 实际上开着，它也发现不了。[Hibernate 源码中的说明](https://github.com/hibernate/hibernate-orm/blob/7.4.15/hibernate-core/src/main/java/org/hibernate/cfg/JdbcSettings.java)也提醒，这种情况下 SQL 可能会在事务之外执行。

如果连接池关闭了 auto-commit，Spring Boot 会自动设置这个标志。但在修复之前，无论把哪个 DataSource 传给构建器，它都只检查主连接池。[修复 PR #52824](https://github.com/spring-projects/spring-boot/pull/52824) 改为检查传入的 DataSource。

![创建副库的 EntityManagerFactory 时，4.2.0 检查主连接池，4.2.1 检查传入的连接池。如果 auto-commit 开启，则不设置标志，事务开始时借出连接并调用 setAutoCommit(false)，回滚后剩 0 行。如果已关闭，则标志设为 true，Hibernate 不检查 auto-commit。若连接的 auto-commit 也已关闭，回滚后剩 0 行。若仍处于开启状态，INSERT 会立即提交，回滚后仍有 1 行。H2 不抛异常，PostgreSQL 和 MySQL 会抛出异常。](/assets/img/architecture/2026-12-23-multi-datasource-autocommit-zh-CN.svg)

图中是副库 `EntityManagerFactory` 的流程。主连接池关闭 auto-commit、副连接池保持开启时，4.2.0 会沿左侧一直走到底。

## 复现项目

需要 JDK 21 和 Maven。在空文件夹中创建以下文件。数据库使用内存中的 H2，PostgreSQL 和 MySQL 驱动只用于后面的对比。Spring Boot 版本写成了属性，方便在命令行切换。

`pom.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>demo</groupId>
  <artifactId>rollback-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <spring-boot.version>4.2.0</spring-boot.version>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-dependencies</artifactId>
        <version>${spring-boot.version}</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-data-jpa</artifactId>
    </dependency>
    <dependency>
      <groupId>com.h2database</groupId>
      <artifactId>h2</artifactId>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>org.postgresql</groupId>
      <artifactId>postgresql</artifactId>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>com.mysql</groupId>
      <artifactId>mysql-connector-j</artifactId>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <version>3.14.1</version>
      </plugin>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-surefire-plugin</artifactId>
        <version>3.5.4</version>
      </plugin>
      <plugin>
        <groupId>org.codehaus.mojo</groupId>
        <artifactId>exec-maven-plugin</artifactId>
        <version>3.6.2</version>
        <configuration>
          <mainClass>demo.RollbackLab</mainClass>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/resources/application.properties`

```properties
app.main.jdbc-url=jdbc:h2:mem:main
app.main.auto-commit=false
app.audit.jdbc-url=jdbc:h2:mem:audit
app.audit.auto-commit=true
spring.jpa.hibernate.ddl-auto=create
spring.main.banner-mode=off
logging.level.root=error
# This lab uses EntityManager directly and has no repositories.
spring.data.jpa.repositories.enabled=false
```

`src/main/java/demo/Note.java`

```java
package demo;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class Note {
    @Id
    String id;

    protected Note() {
    }

    public Note(String id) {
        this.id = id;
    }
}
```

`src/main/java/demo/App.java` 用注入的同一个构建器创建 `main` 和 `audit`，并分别配置事务管理器。`app.audit.flag` 只在后面测试规避方法时使用。

```java
package demo;

import java.util.HashMap;
import java.util.Map;

import javax.sql.DataSource;

import com.zaxxer.hikari.HikariDataSource;
import jakarta.persistence.EntityManagerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.jpa.EntityManagerFactoryBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;

@SpringBootApplication
public class App {
    static final String FLAG = "hibernate.connection.provider_disables_autocommit";

    @Bean
    @Primary
    @ConfigurationProperties("app.main")
    HikariDataSource mainDataSource() {
        return new HikariDataSource();
    }

    @Bean
    @ConfigurationProperties("app.audit")
    HikariDataSource auditDataSource() {
        return new HikariDataSource();
    }

    @Bean
    @Primary
    LocalContainerEntityManagerFactoryBean mainEntityManagerFactory(
            EntityManagerFactoryBuilder builder, @Qualifier("mainDataSource") DataSource dataSource) {
        return builder.dataSource(dataSource).packages(Note.class).persistenceUnit("main").build();
    }

    @Bean
    LocalContainerEntityManagerFactoryBean auditEntityManagerFactory(
            EntityManagerFactoryBuilder builder, @Qualifier("auditDataSource") DataSource dataSource,
            @Value("${app.audit.flag:}") String flag) {
        Map<String, Object> properties = new HashMap<>();
        if (!flag.isEmpty()) {
            properties.put(FLAG, flag);
        }
        return builder.dataSource(dataSource).packages(Note.class).persistenceUnit("audit")
                .properties(properties).build();
    }

    @Bean
    @Primary
    JpaTransactionManager mainTransactionManager(
            @Qualifier("mainEntityManagerFactory") EntityManagerFactory factory) {
        return new JpaTransactionManager(factory);
    }

    @Bean
    JpaTransactionManager auditTransactionManager(
            @Qualifier("auditEntityManagerFactory") EntityManagerFactory factory) {
        return new JpaTransactionManager(factory);
    }
}
```

`src/main/java/demo/RollbackLab.java` 针对四种连接池组合分别重新启动应用，插入一行并 flush，然后回滚。行数通过另一个连接统计。它还会提交一行，用来确认正常保存是否有效。

```java
package demo;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import java.util.stream.Stream;

import com.zaxxer.hikari.HikariDataSource;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.Session;
import org.springframework.boot.SpringBootVersion;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ApplicationContext;
import org.springframework.core.NestedExceptionUtils;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.SharedEntityManagerCreator;
import org.springframework.transaction.support.TransactionTemplate;

public class RollbackLab {
    static final String ROW = "%-12s %-6s %-6s %-6s %-5s %-11s %-8s %-9s %s%n";

    public static void main(String[] args) {
        System.out.println("Spring Boot " + SpringBootVersion.getVersion());
        System.out.printf(ROW, "main/audit", "unit", "tx", "flag", "held", "autoCommit", "visible",
                "rollback", "commit");
        for (String main : List.of("false", "true")) {
            for (String audit : List.of("false", "true")) {
                String[] all = Stream.concat(Stream.of(args), Stream.of(
                        "--app.main.auto-commit=" + main, "--app.audit.auto-commit=" + audit))
                        .toArray(String[]::new);
                try (var context = new SpringApplicationBuilder(App.class)
                        .web(WebApplicationType.NONE).run(all)) {
                    String pools = main + "/" + audit;
                    check(context, pools, "main", "main");
                    check(context, pools, "audit", "audit");
                    if (pools.equals("false/true")) {
                        check(context, pools, "audit", "main"); // The wrong transaction manager.
                    }
                }
            }
        }
    }

    static void check(ApplicationContext context, String pools, String unit, String manager)
            {
        var factory = context.getBean(unit + "EntityManagerFactory", EntityManagerFactory.class);
        var pool = context.getBean(unit + "DataSource", HikariDataSource.class);
        var tx = new TransactionTemplate(
                context.getBean(manager + "TransactionManager", JpaTransactionManager.class));
        EntityManager em = SharedEntityManagerCreator.createSharedEntityManager(factory);
        String rolledBack = "rollback via " + manager;
        String committed = "commit via " + manager;
        Object[] seen = {"-", "-", "-"};

        String rollbackError = run(() -> tx.executeWithoutResult(status -> {
            seen[0] = pool.getHikariPoolMXBean().getActiveConnections();
            em.persist(new Note(rolledBack));
            em.flush();
            seen[1] = em.unwrap(Session.class).doReturningWork(Connection::getAutoCommit);
            seen[2] = count(pool, rolledBack);
            status.setRollbackOnly();
        }));
        String commitError = run(() -> tx.executeWithoutResult(status -> {
            em.persist(new Note(committed));
            em.flush();
        }));

        System.out.printf(ROW, pools, unit, manager, factory.getProperties().get(App.FLAG),
                seen[0], seen[1], seen[2], count(pool, rolledBack), count(pool, committed));
        if (rollbackError != null) {
            System.out.println("  rollback: " + rollbackError);
        }
        if (commitError != null) {
            System.out.println("  commit:   " + commitError);
        }
    }

    /** Counts rows on a separate connection, so uncommitted rows stay invisible. */
    static int count(HikariDataSource pool, String id) {
        try (Connection connection = pool.getConnection();
                var query = connection.prepareStatement("select count(*) from note where id = ?")) {
            query.setString(1, id);
            try (var result = query.executeQuery()) {
                result.next();
                return result.getInt(1);
            }
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
    }

    static String run(Runnable work) {
        try {
            work.run();
            return null;
        } catch (RuntimeException e) {
            return e.getClass().getSimpleName() + " <- "
                    + NestedExceptionUtils.getMostSpecificCause(e).getMessage();
        }
    }
}
```

## 结果：四种组合中只有一种会留下数据

```sh
mvn -q compile exec:java
mvn -q -Dspring-boot.version=4.2.1 compile exec:java
```

4.2.0 的实际输出：

```text
Spring Boot 4.2.0
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/false  main   main   true   0     false       0        0         1
false/false  audit  audit  true   0     false       0        0         1
false/true   main   main   true   0     false       0        0         1
false/true   audit  audit  true   0     true        1        1         1
false/true   audit  main   true   0     -           -        0         0
  rollback: TransactionRequiredException <- No active transaction
  commit:   TransactionRequiredException <- No active transaction
true/false   main   main   null   1     false       0        0         1
true/false   audit  audit  null   1     false       0        0         1
true/true    main   main   null   1     false       0        0         1
true/true    audit  audit  null   1     false       0        0         1
```

各列含义如下：

- `main/audit`：两个连接池的 auto-commit 设置
- `unit`、`tx`：写入的一侧，以及使用的事务管理器
- `flag`：传给 Hibernate 的标志，`null` 表示未设置
- `held`：事务刚开始、尚未发送 SQL 时，从该连接池借出的连接数
- `autoCommit`：在事务内读取到的连接的实际 auto-commit 值
- `visible`：回滚之前，其他连接能看到的行数
- `rollback`、`commit`：回滚的行和提交的行最终各剩多少

有问题的是 `false/true  audit  audit` 这一行。明明在事务内，auto-commit 却是 `true`，而且回滚之前其他连接就已经能看到这行数据。也就是说，flush 出去的 INSERT 已经提交了。

**这不是选错事务管理器造成的。** 这一行用的就是 `audit` 的管理器。紧接着的下一行故意使用 `main` 的管理器，症状并不相同：flush 时抛出 `TransactionRequiredException`，也没有留下数据。

在 4.2.1 中，只有以下三行发生了变化：

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  null   1     false       0        0         1
false/true   audit  main   null   0     -           -        0         0
true/false   audit  audit  true   0     false       0        0         1
```

| 连接池 auto-commit（主 / 副） | 4.2.0 副库标志 | 4.2.0 回滚后 | 4.2.1 副库标志 | 4.2.1 回滚后 |
| --- | --- | ---: | --- | ---: |
| 关 / 关 | `true` | 0 | `true` | 0 |
| **关 / 开** | **`true`** | **1** | 未设置 | 0 |
| 开 / 关 | 未设置 | 0 | `true` | 0 |
| 开 / 开 | 未设置 | 0 | 未设置 | 0 |

相反的组合，即开 / 关，不会留下数据。不过 4.2.0 漏掉了本可以为副连接池设置的标志，因此即使没有 SQL，事务一开始也会借出连接（`held` 为 1）。在 4.2.1 中则是 0。这个差异影响的是连接占用时间，而不是数据。

两个版本自带的 Hibernate 版本也不同。因此我在 4.2.1 中只把 `spring-boot-hibernate` 模块换回 4.2.0，问题再次出现，说明原因就在这个模块。

## 在 PostgreSQL 和 MySQL 上，提交也会失败

用以下命令在 PostgreSQL 上运行同样的代码：

```sh
docker run -d --rm --name autocommit-pg -e POSTGRES_PASSWORD=lab \
  -p 127.0.0.1:55432:5432 postgres:19-alpine
until docker exec autocommit-pg pg_isready -q -h 127.0.0.1 -U postgres; do sleep 1; done
docker exec autocommit-pg createdb -U postgres main
docker exec autocommit-pg createdb -U postgres audit
mvn -q compile exec:java -Dexec.args="\
  --app.main.jdbc-url=jdbc:postgresql://127.0.0.1:55432/main \
  --app.main.username=postgres --app.main.password=lab \
  --app.audit.jdbc-url=jdbc:postgresql://127.0.0.1:55432/audit \
  --app.audit.username=postgres --app.audit.password=lab"
```

关 / 开组合下使用 `audit` 管理器的实际输出：

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  true   0     true        1        1         1
  rollback: JpaSystemException <- Cannot rollback when autoCommit is enabled.
  commit:   JpaSystemException <- Cannot commit when autoCommit is enabled.
```

驱动的错误信息可能会随 JVM 的语言设置显示为译文。以上输出是用 `MAVEN_OPTS=-Duser.language=en` 运行的结果。

数据和 H2 一样留了下来，但连接的 auto-commit 处于开启状态时，驱动会拒绝回滚和提交，因此会抛出异常。还要注意 `commit` 列是 1。**应用看到的是提交失败，但数据其实已经保存。** 如果遇到这个异常就重试，可能会产生重复数据。

我还在 MySQL 8.1.0 上只修改连接信息运行了一遍。数据同样留了下来，错误信息是 `Can't call rollback when autocommit=true` 和 `Can't call commit when autocommit=true`。这两种数据库在 4.2.1 上都正常。

因此，使用这些数据库时，正常保存也会抛出异常，问题很可能会较早暴露。H2 则没有任何提示，必须统计回滚后的行数，或检查事务内的 auto-commit 值。

## 验证过的版本

同样的代码在 H2 上只切换版本运行：

| 系列 | 留下数据的版本 | 正常的版本 |
| --- | --- | --- |
| 4.2 | 4.2.0 | 4.2.1 |
| 4.1 | 4.1.3 | 4.1.4 |
| 4.0 | 4.0.10 | 4.0.11 |
| 3.5 | 3.5.16 | 尚未确认到 |

3.5.16 也能复现。截至 12 月 23 日，它是 3.5 系列的最后一个开源版本，因此使用该版本时需要采用下面的规避方法。商业支持的 3.5 补丁版本未做确认。要在 3.5 上运行，请把 `App.java` 中的 import 改为 `org.springframework.boot.orm.jpa.EntityManagerFactoryBuilder`。表中没有的版本未运行。

[官方文档中的多 EntityManagerFactory 示例](https://docs.spring.io/spring-boot/how-to/data-access.html#howto.data-access.use-multiple-entity-managers)没有注入自动配置的构建器，而是自行新建。在 4.2.0 中把副库的构建器改成这种方式后，标志没有被设置，四种组合都没有留下数据。

## 修复方法

**1. 升级。** 升级到 4.0.11、4.1.4、4.2.1 或更高版本最简单。在关 / 开组合下，副库一侧此后会在事务开始时借出连接。

**2. 无法升级时，在副库一侧把标志显式设为 `false`。** 自己设置的属性优先于 Boot 添加的值。在 `App.java` 中对应以下部分：

```java
return builder.dataSource(dataSource).packages(Note.class).persistenceUnit("audit")
        .properties(Map.of("hibernate.connection.provider_disables_autocommit", "false"))
        .build();
```

在本实验中可以通过选项启用：

```sh
mvn -q compile exec:java -Dexec.args="--app.audit.flag=false"
```

在 4.2.0 和 3.5.16 上，行数都变成了 0。主库一侧的设置不变。

**3. 只能修改配置文件时，把标志全局设为 `false`。** 4.2.0 的四种组合全部正常。代价是主库一侧也会在事务一开始就借出连接。

```properties
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=false
```

**4. 统一两个连接池的 auto-commit。** 都关闭或都开启时均正常。但在关闭副连接池的 auto-commit 之前，请检查是否有 JDBC 代码在没有事务的情况下使用该连接池。我在关闭 auto-commit 的 HikariCP 连接池上不带事务执行 `JdbcTemplate.update()`，返回值是 1，但再次查询时数据并不存在。

**反过来，如果把标志全局设为 `true`，升级也无济于事。** 如果为了推迟借出连接而添加过下面的配置，请删除。即使在 4.2.1 上，只要连接池开启了 auto-commit，无论主副都会留下数据。

```properties
# Do not set this unless every pool has auto-commit off.
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=true
```

<a id="diagnose"></a>

## 诊断自己的项目

第一个测试不需要知道实体名称，本身也不写入数据。它会在每个 `EntityManagerFactory` 上开启事务，检查连接的 auto-commit 是否已关闭。修改包名后，保存为 `src/test/java/demo/AutoCommitCheckTest.java` 即可。它会启动整个应用，因此也请在测试数据库上运行。

```java
package demo;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.Session;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;

@SpringBootTest
class AutoCommitCheckTest {
    @Autowired
    ApplicationContext context;

    @Test
    void everyTransactionTurnsAutoCommitOff() {
        var factories = context.getBeansOfType(EntityManagerFactory.class);
        List<String> broken = new ArrayList<>();
        factories.forEach((name, factory) -> {
            EntityManager em = factory.createEntityManager();
            try {
                em.getTransaction().begin();
                if (em.unwrap(Session.class).doReturningWork(Connection::getAutoCommit)) {
                    broken.add(name);
                }
            } finally {
                close(em);
            }
        });
        assertThat(factories).isNotEmpty();
        assertThat(broken).as("auto-commit is still on inside a transaction").isEmpty();
    }

    static void close(EntityManager em) {
        try {
            em.getTransaction().rollback();
        } catch (RuntimeException ignored) {
            // Some drivers refuse to roll back while auto-commit is on.
        } finally {
            em.close();
        }
    }
}
```

第二个测试检查数据是否真的会留下。请把管理器、DataSource、持久化单元的名称以及实体和表换成自己的。测试失败时会留下数据，所以只能在测试数据库上运行。文件是 `src/test/java/demo/AuditRollbackTest.java`。

```java
package demo;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import javax.sql.DataSource;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

// Do not add @Transactional here: the test must see the state after its own rollback.
@SpringBootTest
class AuditRollbackTest {
    @Autowired
    @Qualifier("auditTransactionManager")
    PlatformTransactionManager transactionManager;

    @Autowired
    @Qualifier("auditDataSource")
    DataSource dataSource;

    @PersistenceContext(unitName = "audit")
    EntityManager em;

    @Test
    void rollbackRemovesFlushedRow() {
        String id = UUID.randomUUID().toString();
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            em.persist(new Note(id));
            em.flush();
            status.setRollbackOnly();
        });
        Integer rows = new JdbcTemplate(dataSource)
                .queryForObject("select count(*) from note where id = ?", Integer.class, id);
        assertThat(rows).as("rows left after rollback").isZero();
    }
}
```

```sh
mvn -q test
mvn -q -Dspring-boot.version=4.2.1 test
```

在 4.2.0 上两个测试都失败了。摘要部分的实际输出：

```text
[ERROR] Failures:
[ERROR]   AuditRollbackTest.rollbackRemovesFlushedRow:43 [rows left after rollback]
expected: 0
 but was: 1
[ERROR]   AutoCommitCheckTest.everyTransactionTurnsAutoCommitOff:38 [auto-commit is still on inside a transaction]
Expecting empty but was: ["auditEntityManagerFactory"]
[ERROR] Tests run: 2, Failures: 2, Errors: 0, Skipped: 0
```

在 4.2.1 以及把标志显式设为 `false` 的 4.2.0 上，两个测试都通过。在标志全局设为 `true` 的 4.2.1 上，两个测试都失败，说明这种错误配置也能查出来。在 PostgreSQL 的 4.2.0 上，第一个测试以同样的信息失败，第二个则在统计行数之前就因回滚异常而失败。

有两点需要注意：

- **连接池设置必须与生产环境一致。** 如果测试配置替换了连接池，或使用了不同的 auto-commit 值，就会漏掉问题。
- **不能直接用于 JTA 配置。** 第一个测试会直接开启 `EntityManager` 的事务。

如果测试失败，也请检查已经保存的数据。修复只能纠正今后的回滚。实体变更如何在 flush 时转换为 SQL，可参阅 [Spring Data JPA、MyBatis 和 Spring Data JDBC 对比](/zh-CN/posts/2026-12-03-jpa-mybatis-jdbc-comparison/)。

HikariCP 以外的连接池、JTA 以及包装了连接池的 DataSource 均未测试。如果运行了 PostgreSQL 部分，请删除容器。

```sh
docker stop autocommit-pg
```
