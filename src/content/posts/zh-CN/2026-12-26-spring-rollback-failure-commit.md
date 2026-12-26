---
{
  "language": "zh-CN",
  "translationKey": "2026-12-26-spring-rollback-failure-commit",
  "routeSlug": "2026-12-26-spring-rollback-failure-commit",
  "title": "回滚失败，数据却提交了：Spring DataSourceTransactionManager 与 auto-commit 恢复",
  "description": "在 Spring Boot 4.2.1 中，如果 rollback() 调用本身失败，清理阶段的 setAutoCommit(true) 可能会把数据提交。本文对比 H2、PostgreSQL 和 JPA 的结果，并实现、测试一个丢弃失败连接的事务管理器。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-boot",
    "jdbc",
    "jpa",
    "hikaricp",
    "java"
  ],
  "kind": "post",
  "publishedAt": "2026-12-26T10:17:22+09:00",
  "reviewedAt": "2026-12-26",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 上，使用 H2 2.5.252 和 PostgreSQL 19.0 运行了 Spring Boot 4.2.1。回滚失败是通过包装 JDBC 连接人为注入的。未测试 Oracle、MySQL、HikariCP 以外的连接池、JTA 以及更早版本的 Spring。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-framework/issues/37941",
    "https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java",
    "https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html",
    "https://www.postgresql.org/docs/19/sql-commit.html"
  ]
}
---

服务方法抛出异常，Spring 开始回滚，但 `rollback()` 调用本身失败了。调用方收到了异常，自然会认为数据没有保存，可那一行仍有可能留在数据库里。原因是 **Spring 在清理事务时会调用 `setAutoCommit(true)`，而这会提交尚未结束的事务**。

我用 Spring Boot 4.2.1 的默认 JDBC 配置，故意让回滚失败一次，在 H2 和 PostgreSQL 上都复现了这个现象。它需要三个条件：

- 回滚请求在到达数据库之前失败，而连接仍然可用。
- 连接池开启了 auto-commit。这是 HikariCP 的默认值。
- 使用 `JdbcTransactionManager` 或 `DataSourceTransactionManager`。JPA 不会立即提交，但[后续事务仍可能把它提交](#second-rollback)。

关闭连接池的 auto-commit 后，这次提交就不会发生。但如果回滚接连失败，**下一个事务会把前面那一行一起提交**。后文会实现一个丢弃回滚失败连接的事务管理器，并对比各种做法。

本文源于 2026 年 12 月 23 日提交到 Spring Framework 的 [issue #37941](https://github.com/spring-projects/spring-framework/issues/37941)。我在 12 月 26 日查看时，它还在等待分类，Spring 团队没有回复。因此请把本文看作**他人的报告加上我自己的复现结果**，而不是已确认的 bug。报告者在 Oracle 19c 上让语句取消恰好落在 `rollback()` 上：768 个事务中有 188 个回滚失败，其中 101 个被提交。我没有测试 Oracle。

之前的[多 DataSource 与 auto-commit](/zh-CN/posts/2026-12-23-multi-datasource-autocommit/)一文讲的是 INSERT 从一开始就在事务之外被提交。这一次事务正常开始，失败的是用来结束它的调用。

所有实验均于 2026 年 12 月 26 日在 macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 上运行。仅从源码或文档中读到的内容会另外注明。

## 原因：清理阶段的 setAutoCommit(true)

如果连接池给出的连接开启了 auto-commit，Spring 会在事务开始时关闭它，结束后再打开。从 [7.1.1 的 `DataSourceTransactionManager`](https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java) 可以看到，回滚失败后，这段清理照样执行。

而 [JDBC 对 `setAutoCommit` 的说明](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#setAutoCommit(boolean))写明，在事务进行中改变 auto-commit 模式，会提交该事务。回滚成功的话，已经没有可提交的内容；回滚失败的话，INSERT 还原样留在事务里。

![rollback() 在到达数据库之前失败后的三条路径。第一条：连接池开启 auto-commit 的 JDBC 事务管理器调用 setAutoCommit(true)，1 行立即被提交。第二条：连接池关闭 auto-commit 或使用 JPA 时，HikariCP 在归还连接时再次尝试回滚。成功则剩 0 行；再次失败则连接带着未结束的事务回到连接池，下一个事务的 commit() 会把前面那一行一起提交。第三条：丢弃连接的事务管理器用 abort() 断开连接，若仍未关闭则调用 close()，再将其移出连接池，剩 0 行。](/assets/img/architecture/2026-12-26-spring-rollback-failure-commit-zh-CN.svg)

图中以不带 SQLSTATE 的失败为例。中间的路径见[第二次回滚](#second-rollback)，右侧的路径见[对策](#fixes)。图中省略了两种情况：JPA 请求一直占用连接，以及 `abort()` 和 `close()` 都失败。

## 复现项目

需要 JDK 21 和 Maven。在空文件夹中创建本节的 7 个文件和[对策](#fixes)一节的 2 个文件，全部齐备才能编译。

要让真实数据库恰好在指定时刻回滚失败并不容易。因此，我在 HikariCP 和 JDBC 驱动之间加入 `FaultInjector`，**人为注入失败**：连接完好，只有 `rollback()` 抛出 `SQLException`。这个实验无法说明生产环境中发生的频率。

`pom.xml`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>demo</groupId>
  <artifactId>rollback-commit-lab</artifactId>
  <version>1.0.0</version>
  <properties>
    <maven.compiler.release>21</maven.compiler.release>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-dependencies</artifactId>
        <version>4.2.1</version>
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
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <version>3.14.1</version>
      </plugin>
      <plugin>
        <groupId>org.codehaus.mojo</groupId>
        <artifactId>exec-maven-plugin</artifactId>
        <version>3.6.2</version>
        <configuration>
          <mainClass>demo.Lab</mainClass>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
```

`src/main/resources/application.properties`

```properties
spring.datasource.hikari.maximum-pool-size=1
spring.datasource.hikari.connection-timeout=3000
spring.main.banner-mode=off
spring.main.web-application-type=none
spring.jpa.open-in-view=false
spring.data.jpa.repositories.enabled=false
logging.level.root=off
```

`src/main/java/demo/Payment.java`

```java
package demo;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

@Entity
public class Payment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    String ref;

    protected Payment() {
    }

    Payment(String ref) {
        this.ref = ref;
    }
}
```

`src/main/java/demo/PaymentService.java` 插入一行后，或正常结束，或抛出应用异常，或因违反 `NOT NULL` 而产生 SQL 错误。

```java
package demo;

import jakarta.persistence.EntityManager;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService {
    private final JdbcTemplate jdbc;
    private final EntityManager em; // null when only JDBC is configured

    PaymentService(JdbcTemplate jdbc, ObjectProvider<EntityManager> em) {
        this.jdbc = jdbc;
        this.em = em.getIfAvailable();
    }

    @Transactional
    public void pay(String ref, String outcome) {
        if (em != null) {
            em.persist(new Payment(ref));
            em.flush();
        } else {
            jdbc.update("insert into payment (ref) values (?)", ref);
        }
        switch (outcome) {
            case "app-error" -> throw new IllegalStateException("card was declined");
            case "sql-error" -> jdbc.update("insert into payment (ref) values (null)");
            default -> { } // commit
        }
    }

    public void payWithoutTransaction(String ref) {
        jdbc.update("insert into payment (ref) values (?)", ref);
    }
}
```

每当与提交、回滚有关的调用结束，`src/main/java/demo/FaultInjector.java` 就**用另一个连接统计行数**，并连同发起调用的方法一起记录。由此可以看出数据是在哪次调用中提交的。

```java
package demo;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.jdbc.datasource.AbstractDataSource;
import org.springframework.stereotype.Component;

/** Sits between HikariCP and the JDBC driver, makes chosen calls fail, and records them. */
@Component
class FaultInjector implements BeanPostProcessor, DisposableBean {
    static final Set<String> TRACED = Set.of("commit", "rollback", "setAutoCommit", "abort", "close");

    /**
     * rollback-once: the first rollback() fails before it reaches the database.
     * rollback-always: every rollback() fails the same way.
     * rollback-after: the database rolls back, but rollback() still throws.
     * commit-once, abort, close: these calls fail before they reach the driver.
     */
    final Set<String> faults = ConcurrentHashMap.newKeySet();
    private final List<Connection> physical = new CopyOnWriteArrayList<>();
    final List<String> trace = new CopyOnWriteArrayList<>();
    final AtomicInteger opened = new AtomicInteger();
    final ThreadLocal<Boolean> failRollbackOnThisThread = ThreadLocal.withInitial(() -> false);
    volatile String sqlState;
    volatile String watchedRef;
    private volatile String url;
    private volatile String user;
    private volatile String password;

    @Override
    public Object postProcessAfterInitialization(Object bean, String name) {
        if (bean instanceof HikariDataSource pool) {
            url = pool.getJdbcUrl();
            user = pool.getUsername();
            password = pool.getPassword();
            // HikariCP now takes its physical connections from open().
            pool.setDataSource(new AbstractDataSource() {
                @Override
                public Connection getConnection() throws SQLException {
                    return open();
                }

                @Override
                public Connection getConnection(String username, String password) throws SQLException {
                    return open();
                }
            });
        }
        return bean;
    }

    private Connection open() throws SQLException {
        Connection target = direct();
        physical.add(target);
        opened.incrementAndGet();
        return (Connection) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[] {Connection.class}, (proxy, method, args) -> {
                    String name = method.getName();
                    if (!TRACED.contains(name)) {
                        return call(target, method, args);
                    }
                    String text = name + (name.equals("setAutoCommit") ? "(" + args[0] + ")" : "()");
                    try {
                        if (fails(name)) {
                            if (faults.contains(name + "-after")) {
                                call(target, method, args);
                            }
                            throw new SQLException("injected " + name + " failure", sqlState);
                        }
                        Object result = call(target, method, args);
                        record(text, "ok", "");
                        return result;
                    } catch (SQLException e) {
                        record(text, "FAILED", ": " + e.getMessage());
                        throw e;
                    }
                });
    }

    /** Closes connections that the injected abort and close failures left open, with their locks. */
    @Override
    public void destroy() throws SQLException {
        for (Connection connection : physical) {
            connection.close();
        }
    }

    /** A plain connection that bypasses the pool, the proxy and the transaction. */
    Connection direct() throws SQLException {
        return DriverManager.getConnection(url, user, password);
    }

    int rows(String ref) {
        try (Connection connection = direct();
                var query = connection.prepareStatement("select count(*) from payment where ref = ?")) {
            query.setString(1, ref);
            try (var result = query.executeQuery()) {
                result.next();
                return result.getInt(1);
            }
        } catch (SQLException e) {
            throw new IllegalStateException(e);
        }
    }

    private boolean fails(String name) {
        return name.equals("rollback") && failRollbackOnThisThread.get()
                || faults.remove(name + "-once") || faults.contains(name + "-always")
                || faults.contains(name + "-after") || faults.contains(name);
    }

    private void record(String call, String result, String message) {
        if (watchedRef != null) {
            trace.add("rows=%d  %-20s  %-6s <- %s%s".formatted(rows(watchedRef), call, result, caller(), message));
        }
    }

    /** The first Spring, Hibernate, HikariCP or lab method above the JDBC call itself. */
    private static String caller() {
        return StackWalker.getInstance().walk(frames -> frames
                .filter(f -> f.getClassName().matches("(org\\.springframework|org\\.hibernate|com\\.zaxxer)\\..*")
                        || f.getClassName().equals(DiscardOnRollbackFailure.class.getName()))
                .filter(f -> !TRACED.contains(f.getMethodName()) || isPoolClose(f))
                .findFirst()
                .map(f -> f.getClassName().replaceAll(".*\\.", "") + "." + f.getMethodName())
                .orElse("-"));
    }

    private static boolean isPoolClose(StackWalker.StackFrame frame) {
        return frame.getClassName().endsWith(".ProxyConnection") && frame.getMethodName().equals("close");
    }

    private static Object call(Object target, Method method, Object[] args) throws Throwable {
        try {
            return method.invoke(target, args);
        } catch (InvocationTargetException e) {
            throw e.getCause();
        }
    }
}
```

`src/main/java/demo/RollbackFailureListener.java` 用于[在生产环境中发现问题](#detect)。

```java
package demo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.TransactionExecution;
import org.springframework.transaction.TransactionExecutionListener;

/** Spring Boot registers this bean with the auto-configured transaction manager. */
@Component
class RollbackFailureListener implements TransactionExecutionListener {
    private static final Logger log = LoggerFactory.getLogger(RollbackFailureListener.class);

    @Override
    public void afterRollback(TransactionExecution transaction, Throwable rollbackFailure) {
        if (rollbackFailure != null) {
            // Log the whole exception: failures to discard the connection are attached as suppressed.
            log.error("Rollback failed, check the data of {}", transaction.getTransactionName(), rollbackFailure);
        }
    }
}
```

`src/main/java/demo/Lab.java` 为每种组合重新启动应用。连接池只保留 1 个连接，让下一个事务拿到同一个连接。

```java
package demo;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import com.zaxxer.hikari.HikariDataSource;
import jakarta.persistence.EntityManagerFactory;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.orm.jpa.EntityManagerHolder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

public class Lab {
    static final String ROW = "%-12s  %-5s  %-27s  %-9s  %-34s  %-4s  %-5s  %s%n";
    static final String JPA = "org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration";

    static String url;

    public static void main(String[] args) throws Exception {
        url = args.length > 1 ? args[1] : "jdbc:h2:mem:lab;DB_CLOSE_DELAY=-1";
        System.out.println("database: " + url.split(":")[1]);
        switch (args.length > 0 ? args[0] : "trace") {
            case "trace" -> {
                run("jdbc", true, "none", "app-error", true);
                run("jdbc", true, "rollback-once", "app-error", true);
                run("jdbc", true, "rollback-once", "sql-error", true);
            }
            case "leak" -> {
                run("jpa", true, "rollback-once", "app-error", true);
                run("jpa", true, "rollback-always", "app-error", true);
                run("jdbc", false, "rollback-once", "app-error", true);
                run("jdbc", false, "rollback-always", "app-error", true);
            }
            case "matrix" -> {
                header();
                for (String manager : List.of("jdbc", "jpa")) {
                    for (boolean autoCommit : new boolean[] {true, false}) {
                        for (String fault : List.of("none", "rollback-once", "rollback-always", "rollback-after")) {
                            run(manager, autoCommit, fault, "app-error", false);
                        }
                        run(manager, autoCommit, "rollback-once", "sql-error", false);
                        run(manager, autoCommit, "rollback-once/57014", "app-error", false);
                        run(manager, autoCommit, "rollback-once/08006", "app-error", false);
                    }
                }
            }
            case "fixes" -> {
                header();
                run("jdbc-abort", true, "rollback-once", "app-error", false);
                run("jdbc-abort", true, "rollback-once,abort", "app-error", false);
                for (String manager : List.of("jdbc-discard", "jpa-discard")) {
                    for (boolean autoCommit : new boolean[] {true, false}) {
                        for (String fault : List.of("none", "rollback-once", "rollback-always",
                                "rollback-always,abort", "rollback-always,abort,close")) {
                            run(manager, autoCommit, fault, "app-error", false);
                        }
                    }
                    run(manager, true, "rollback-once/08006", "app-error", false);
                }
            }
            case "commit" -> {
                String rollbackToo = "--spring.transaction.rollback-on-commit-failure=true";
                header();
                run("jdbc", true, "commit-once", "commit", false);
                run("jdbc", true, "commit-once/40001", "commit", false);
                run("jpa", true, "commit-once", "commit", false);
                run("jdbc-discard", true, "commit-once", "commit", false);
                System.out.println(rollbackToo);
                run("jdbc", true, "commit-once", "commit", false, rollbackToo);
                run("jdbc", true, "commit-once,rollback-once", "commit", false, rollbackToo);
                run("jdbc-discard", true, "commit-once,rollback-once", "commit", false, rollbackToo);
                run("jdbc-discard", false, "commit-once,rollback-once", "commit", false, rollbackToo);
            }
            case "log" -> {
                for (String manager : List.of("jdbc", "jpa")) {
                    run(manager, true, "rollback-once", "app-error", true, "--logging.level.root=error",
                            "--logging.pattern.console=%p %logger{0} - %m%n%ex{1}");
                }
            }
            case "no-tx" -> {
                for (boolean autoCommit : new boolean[] {true, false}) {
                    try (var context = start("jdbc", autoCommit, 1)) {
                        Throwable failure = attempt(() -> context.getBean(PaymentService.class)
                                .payWithoutTransaction("no-tx"));
                        System.out.printf("pool auto-commit=%-5s insert without @Transactional: %s, rows=%d%n",
                                autoCommit, describe(failure), context.getBean(FaultInjector.class).rows("no-tx"));
                    }
                }
            }
            case "load" -> {
                for (String manager : List.of("jdbc", "jdbc-discard", "jpa", "jpa-discard")) {
                    load(manager);
                }
            }
            case "retry" -> retry();
            case "osiv" -> {
                openInView("jpa");
                openInView("jpa-discard");
            }
            default -> throw new IllegalArgumentException(args[0]);
        }
    }

    static void header() {
        System.out.printf(ROW, "manager", "pool", "fault", "outcome", "caller got", "rows", "later", "opened");
    }

    static void run(String manager, boolean autoCommit, String fault, String outcome, boolean trace,
            String... more) throws Exception {
        try (var context = start(manager, autoCommit, 1, more)) {
            var injector = context.getBean(FaultInjector.class);
            var service = context.getBean(PaymentService.class);
            service.pay("warm-up", "commit");
            injector.opened.set(1);

            arm(injector, fault);
            injector.watchedRef = trace ? "victim" : null;
            Throwable failure = attempt(() -> service.pay("victim", outcome));
            injector.faults.clear();
            int rows = injector.rows("victim");
            injector.trace.add("rows=%d  caller got %s".formatted(rows, describe(failure)));

            // The pool holds one connection, so the next transaction reuses it unless it was discarded.
            Throwable next = attempt(() -> service.pay("next", "commit"));
            injector.watchedRef = null;
            int later = injector.rows("victim");
            if (next != null || injector.rows("next") != 1) {
                throw new IllegalStateException("the next transaction failed", next);
            }
            if (trace) {
                System.out.printf("%n[%s, pool auto-commit=%s, %s, %s]%n", manager, autoCommit, fault, outcome);
                injector.trace.forEach(System.out::println);
                System.out.printf("rows=%d  after the next transaction committed%n", later);
            } else {
                System.out.printf(ROW, manager, autoCommit, fault, outcome, describe(failure), rows, later,
                        injector.opened.get());
            }
        }
    }

    /** 399 transactions on 8 threads: a third commit, a third roll back, and the rollback fails for the rest. */
    static void load(String manager) throws Exception {
        try (var context = start(manager, true, 4)) {
            var injector = context.getBean(FaultInjector.class);
            var service = context.getBean(PaymentService.class);
            var threads = Executors.newFixedThreadPool(8);
            List<Future<Throwable>> results = new ArrayList<>();
            for (int i = 0; i < 399; i++) {
                int n = i;
                results.add(threads.submit((Callable<Throwable>) () -> switch (n % 3) {
                    case 0 -> attempt(() -> service.pay("committed", "commit"));
                    case 1 -> attempt(() -> service.pay("rolled-back", "app-error"));
                    default -> {
                        injector.failRollbackOnThisThread.set(true);
                        try {
                            yield attempt(() -> service.pay("rollback-failed", "app-error"));
                        } finally {
                            injector.failRollbackOnThisThread.remove();
                        }
                    }
                }));
            }
            int unexpected = 0;
            for (int i = 0; i < results.size(); i++) {
                Throwable t = results.get(i).get();
                boolean ok = switch (i % 3) {
                    case 0 -> t == null;
                    case 1 -> t instanceof IllegalStateException;
                    default -> describe(t).equals(manager.startsWith("jpa")
                            ? "JpaSystemException" : "TransactionSystemException");
                };
                unexpected += ok ? 0 : 1;
            }
            threads.shutdown();
            var pool = context.getBean(HikariDataSource.class).getHikariPoolMXBean();
            System.out.printf("%-13s committed=%d rolled-back=%d rollback-failed=%d unexpected=%d active=%d "
                    + "opened=%d%n",
                    manager, injector.rows("committed"), injector.rows("rolled-back"),
                    injector.rows("rollback-failed"), unexpected, pool.getActiveConnections(), injector.opened.get());
        }
    }

    static void retry() throws Exception {
        for (String manager : List.of("jdbc", "jdbc-discard")) {
            try (var context = start(manager, true, 1)) {
                var injector = context.getBean(FaultInjector.class);
                var service = context.getBean(PaymentService.class);
                arm(injector, "rollback-once");
                Throwable first = attempt(() -> service.pay("order-42", "app-error"));
                Throwable second = attempt(() -> service.pay("order-42", "commit"));
                System.out.printf("%-13s first=%s retry=%s rows=%d%n", manager, describe(first), describe(second),
                        injector.rows("order-42"));
            }
        }
    }

    /** Two transactions share one EntityManager, as in a web request with spring.jpa.open-in-view=true. */
    static void openInView(String manager) throws Exception {
        try (var context = start(manager, true, 1)) {
            var injector = context.getBean(FaultInjector.class);
            var service = context.getBean(PaymentService.class);
            var factory = context.getBean(EntityManagerFactory.class);
            var em = factory.createEntityManager();
            TransactionSynchronizationManager.bindResource(factory, new EntityManagerHolder(em));
            Throwable first;
            Throwable second;
            int rows;
            try {
                arm(injector, "rollback-once");
                first = attempt(() -> service.pay("victim", "app-error"));
                rows = injector.rows("victim");
                second = attempt(() -> service.pay("same-request", "commit"));
            } finally {
                TransactionSynchronizationManager.unbindResource(factory);
                em.close();
            }
            int later = injector.rows("victim");
            Throwable next = attempt(() -> service.pay("next-request", "commit"));
            System.out.printf("%-11s  first=%s rows=%d | same request=%s rows=%d | next request=%s%n", manager,
                    describe(first), rows, describe(second), later, describe(next));
        }
    }

    static ConfigurableApplicationContext start(String manager, boolean autoCommit, int poolSize, String... more)
            throws SQLException {
        List<String> args = new ArrayList<>(List.of(more));
        args.add("--spring.datasource.url=" + url);
        args.add("--spring.datasource.hikari.auto-commit=" + autoCommit);
        args.add("--spring.datasource.hikari.maximum-pool-size=" + poolSize);
        args.add("--lab.manager=" + manager);
        if (manager.startsWith("jdbc")) {
            args.add("--spring.autoconfigure.exclude=" + JPA);
        }
        var context = new SpringApplicationBuilder(App.class).run(args.toArray(String[]::new));
        try (var connection = context.getBean(FaultInjector.class).direct();
                var statement = connection.createStatement()) {
            statement.execute("drop table if exists payment");
            statement.execute("create table payment (id bigint generated by default as identity primary key, "
                    + "ref varchar(80) not null)");
        }
        return context;
    }

    static void arm(FaultInjector injector, String fault) {
        String[] parts = fault.split("/");
        injector.sqlState = parts.length > 1 ? parts[1] : null;
        injector.faults.addAll(Set.of(parts[0].split(",")));
    }

    static Throwable attempt(Runnable work) {
        try {
            work.run();
            return null;
        } catch (RuntimeException e) {
            return e;
        }
    }

    static String describe(Throwable failure) {
        return failure == null ? "no exception" : failure.getClass().getSimpleName();
    }
}
```

## 结果：执行 setAutoCommit(true) 后出现了数据

```sh
mvn -q compile
for name in trace matrix leak fixes load no-tx commit log retry osiv; do
  mvn -q exec:java -Dexec.args="$name"
done
```

默认使用内存中的 H2。要使用 PostgreSQL，请把地址作为第二个参数传入。**实验会删除并重建 `payment` 表，因此务必使用专用的空数据库。** 我在临时文件夹中运行了 PostgreSQL 19.0。

```sh
mvn -q exec:java \
  -Dexec.args="trace jdbc:postgresql://127.0.0.1:5432/lab?user=postgres"
```

以下是 PostgreSQL 的实际输出，只截取了 `victim` 事务的部分。H2 在这一部分的输出与此相同。

```text
[jdbc, pool auto-commit=true, none, app-error]
rows=0  setAutoCommit(false)  ok     <- DataSourceTransactionManager.doBegin
rows=0  rollback()            ok     <- DataSourceTransactionManager.doRollback
rows=0  setAutoCommit(true)   ok     <- DataSourceTransactionManager.doCleanupAfterCompletion
rows=0  caller got IllegalStateException

[jdbc, pool auto-commit=true, rollback-once, app-error]
rows=0  setAutoCommit(false)  ok     <- DataSourceTransactionManager.doBegin
rows=0  rollback()            FAILED <- DataSourceTransactionManager.doRollback: injected rollback failure
rows=1  setAutoCommit(true)   ok     <- DataSourceTransactionManager.doCleanupAfterCompletion
rows=1  caller got TransactionSystemException
```

第一组是回滚正常的对照组。第二组中，回滚刚失败时还看不到数据；`setAutoCommit(true)` 一结束，另一个连接就能看到 1 行。**数据正是在恢复 auto-commit 的那一刻被提交的。**

调用方收到的不是原来的 `IllegalStateException`，而是 `TransactionSystemException`。Spring Boot 默认注册的是 `JdbcTransactionManager`，但这些方法继承自父类 `DataSourceTransactionManager`，所以记录中显示的是父类名。

### 失败方式不同，结果也不同

我用 `matrix` 改变了失败方式。下表是 JDBC 事务管理器、连接池开启 auto-commit 时的结果，数字为调用刚结束时剩下的行数。

| 情况 | 调用方收到的异常 | H2 | PostgreSQL |
| --- | --- | ---: | ---: |
| 回滚正常 | `IllegalStateException` | 0 | 0 |
| **到达数据库之前回滚失败** | `TransactionSystemException` | **1** | **1** |
| 数据库已回滚，但调用仍抛出异常 | `TransactionSystemException` | 0 | 0 |
| **SQL 出错后回滚失败** | `TransactionSystemException` | **1** | 0 |
| **回滚失败，SQLSTATE 为 `57014`** | `QueryTimeoutException` | **1** | **1** |
| 回滚失败，SQLSTATE 为 `08006` | `DataAccessResourceFailureException` | 0 | 0 |

- **PostgreSQL 不会提交已发生 SQL 错误的事务。** 正如[官方文档](https://www.postgresql.org/docs/19/sql-commit.html)所述，在这种状态下，`COMMIT` 的效果与 `ROLLBACK` 相同。H2 则提交了前面的 INSERT。如果是应用异常引发的回滚，PostgreSQL 同样保护不了你。
- **遇到以 `08` 开头的连接错误时，HikariCP 会先丢弃连接。** [7.1.0 源码](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java)中还列出了其他几个视为连接已断开的代码。表示语句被取消的 `57014` 不在其中，所以连接继续使用，数据留了下来。
- **只看异常无法判断数据是否留下。** 表中第二行和第三行的异常相同，结果却相反。

<a id="second-rollback"></a>

## 关闭连接池的 auto-commit，或使用 JPA

设置 `spring.datasource.hikari.auto-commit=false` 后，Spring 没有需要恢复的状态，也就不会调用 `setAutoCommit(true)`。而当归还的连接既没有提交也没有回滚时，HikariCP 会自行回滚。以下是 `leak` 的输出。

```text
[jdbc, pool auto-commit=false, rollback-once, app-error]
rows=0  rollback()            FAILED <- DataSourceTransactionManager.doRollback: injected rollback failure
rows=0  rollback()            ok     <- ProxyConnection.close
rows=0  caller got TransactionSystemException
rows=0  commit()              ok     <- DataSourceTransactionManager.doCommit
rows=0  after the next transaction committed

[jdbc, pool auto-commit=false, rollback-always, app-error]
rows=0  rollback()            FAILED <- DataSourceTransactionManager.doRollback: injected rollback failure
rows=0  rollback()            FAILED <- ProxyConnection.close: injected rollback failure
rows=0  caller got TransactionSystemException
rows=1  commit()              ok     <- DataSourceTransactionManager.doCommit
rows=1  after the next transaction committed
```

如果回滚只失败一次，`ProxyConnection.close` 中的第二次回滚可以补救。但如果这次也失败，HikariCP **不会丢弃连接，而是让它带着未结束的事务回到连接池**。下一个事务拿到同一个连接并提交时，前面失败的那一行也随之提交。提交成功的是另一个毫不相干的请求，原因就更难查了。

我在 PostgreSQL 上另外做了检查：1.5 秒后查询 `pg_stat_activity`，这个连接处于 `idle in transaction` 状态。

**无论连接池如何设置，JPA 的结果都与连接池关闭 auto-commit 时的 JDBC 相同。** Hibernate 7.4.18 在回滚失败后不会恢复 auto-commit，并在 EntityManager 关闭时归还连接。因此使用 `JpaTransactionManager` 时，结果取决于 HikariCP 的第二次回滚。

| 管理器 | 连接池 auto-commit | 回滚失败一次 | 归还时的回滚也失败 |
| --- | --- | --- | --- |
| JDBC | 开启（默认） | **立即提交** | **立即提交** |
| JDBC | 关闭 | 0 行 | **由下一个事务提交** |
| JPA | 开启或关闭 | 0 行 | **由下一个事务提交** |

这里测试的是不带 SQLSTATE 的失败，H2 和 PostgreSQL 的结果一致。没有测试 HikariCP 以外的连接池。

### 开启 OSIV 的 JPA，失败一次就会提交

上面的 JPA 结果是在 `spring.jpa.open-in-view=false` 时得到的。**Spring Boot Web 应用的默认值是 `true`**，此时 EntityManager 要到请求结束才关闭，连接也就不会回到连接池。在第二次回滚发生之前，同一请求中的下一个事务就可能已经开始，例如控制器或异常处理器捕获第一个异常后又执行了另一个事务。

`osiv` 不启动 Web 服务器，而是把 EntityManager 绑定到线程，构造出相同的条件。以下是 PostgreSQL 的输出，H2 与此相同。

```text
jpa          first=JpaSystemException rows=0 | same request=no exception rows=1 | next request=no exception
jpa-discard  first=JpaSystemException rows=0 | same request=CannotCreateTransactionException rows=0 | next request=no exception
```

使用默认的 `JpaTransactionManager` 时，回滚**只失败了一次**，同一请求中的下一次提交就把前面那一行保存了。`jpa-discard` 采用了下一节的对策：数据没有留下，但同一请求中后续的事务会因 `CannotCreateTransactionException` 而失败，从下一个请求起恢复正常。

<a id="fixes"></a>

## 对策：丢弃回滚失败的连接

issue 首先建议在回滚失败时用 [`Connection.abort`](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#abort(java.util.concurrent.Executor)) 断开连接，也提到可以跳过 auto-commit 恢复，直接关闭或丢弃连接。只加 `abort` 时，在 PostgreSQL 上有效，但**在 H2 上数据仍然被提交**。从 [H2 2.5.252 源码](https://github.com/h2database/h2database/blob/version-2.5.252/h2/src/main/org/h2/jdbc/JdbcConnection.java)可以看到，`abort()` 是空方法，什么也不做，也不抛异常。

所以我分三步处理：调用 `abort()`；如果物理连接仍然打开，就关闭它；最后把它移出连接池。

`src/main/java/demo/DiscardOnRollbackFailure.java`

```java
package demo;

import java.sql.Connection;
import java.sql.SQLException;

import javax.sql.DataSource;

import com.zaxxer.hikari.HikariDataSource;
import org.springframework.jdbc.datasource.JdbcTransactionObjectSupport;
import org.springframework.transaction.support.DefaultTransactionStatus;

/** Destroys the connection of a transaction whose rollback failed, so nothing can commit it later. */
final class DiscardOnRollbackFailure {
    private DiscardOnRollbackFailure() {
    }

    static void discard(DefaultTransactionStatus status, DataSource dataSource, RuntimeException failure) {
        if (!(status.getTransaction() instanceof JdbcTransactionObjectSupport tx) || !tx.hasConnectionHolder()) {
            return;
        }
        try {
            Connection connection = tx.getConnectionHolder().getConnection();
            Connection physical = connection.unwrap(Connection.class);
            try {
                physical.abort(Runnable::run);
            } catch (SQLException | RuntimeException e) {
                failure.addSuppressed(e);
            }
            try {
                if (!physical.isClosed()) {
                    physical.close(); // Some drivers, such as H2, ignore abort().
                }
            } catch (SQLException | RuntimeException e) {
                failure.addSuppressed(e);
            }
            dataSource.unwrap(HikariDataSource.class).evictConnection(connection);
        } catch (SQLException | RuntimeException e) {
            failure.addSuppressed(e);
        }
    }
}
```

`src/main/java/demo/App.java` 把事务管理器注册为 bean。自行注册后，Spring Boot 的自动配置就会让位。需要应用 `TransactionManagerCustomizers`，`spring.transaction.*` 设置和监听器才能继续生效。

```java
package demo;

import java.sql.SQLException;

import javax.sql.DataSource;

import jakarta.persistence.EntityManagerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.transaction.autoconfigure.TransactionManagerCustomizers;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.datasource.JdbcTransactionObjectSupport;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;

/** The bean name matters: Spring Data JPA repositories look for "transactionManager" by default. */
@SpringBootApplication
public class App {
    @Bean("transactionManager")
    @ConditionalOnProperty(name = "lab.manager", havingValue = "jdbc-discard")
    PlatformTransactionManager jdbcDiscard(DataSource dataSource,
            ObjectProvider<TransactionManagerCustomizers> customizers) {
        var manager = new JdbcTransactionManager(dataSource) {
            @Override
            protected void doRollback(DefaultTransactionStatus status) {
                try {
                    super.doRollback(status);
                } catch (RuntimeException e) {
                    DiscardOnRollbackFailure.discard(status, obtainDataSource(), e);
                    throw e;
                }
            }
        };
        customizers.ifAvailable(c -> c.customize(manager)); // keeps spring.transaction.* working
        return manager;
    }

    @Bean("transactionManager")
    @ConditionalOnProperty(name = "lab.manager", havingValue = "jpa-discard")
    PlatformTransactionManager jpaDiscard(EntityManagerFactory factory, DataSource dataSource,
            ObjectProvider<TransactionManagerCustomizers> customizers) {
        var manager = new JpaTransactionManager(factory) {
            @Override
            protected void doRollback(DefaultTransactionStatus status) {
                try {
                    super.doRollback(status);
                } catch (RuntimeException e) {
                    DiscardOnRollbackFailure.discard(status, dataSource, e);
                    throw e;
                }
            }
        };
        customizers.ifAvailable(c -> c.customize(manager));
        return manager;
    }

    /** The change suggested in issue #37941: abort the connection and nothing else. */
    @Bean("transactionManager")
    @ConditionalOnProperty(name = "lab.manager", havingValue = "jdbc-abort")
    PlatformTransactionManager jdbcAbort(DataSource dataSource) {
        return new JdbcTransactionManager(dataSource) {
            @Override
            protected void doRollback(DefaultTransactionStatus status) {
                try {
                    super.doRollback(status);
                } catch (RuntimeException e) {
                    try {
                        ((JdbcTransactionObjectSupport) status.getTransaction())
                                .getConnectionHolder().getConnection().abort(Runnable::run);
                    } catch (SQLException abortFailure) {
                        e.addSuppressed(abortFailure);
                    }
                    throw e;
                }
            }
        };
    }
}
```

在实际项目中，只需复制 `jdbcDiscard` 和 `jpaDiscard` 中用得到的那一个，并去掉 `@ConditionalOnProperty`。**请保留 bean 名称 `transactionManager`**，因为 Spring Data JPA 的 repository 默认按这个名称查找。我换成其他名称注册后，repository 的 `save()` 因 `NoSuchBeanDefinitionException` 而失败。`jdbcAbort` 仅用于对比。

以下是 `fixes` 的结果。数字是下一个事务也提交之后剩下的行数。

| 做法 | 回滚失败一次 | 回滚持续失败 | 回滚和 `abort` 失败 | 回滚、`abort`、`close` 都失败 |
| --- | ---: | ---: | ---: | ---: |
| 无（JDBC，auto-commit 开启） | **1** | **1** | — | — |
| 关闭连接池 auto-commit | 0 | **1** | — | — |
| 只加 `abort`（H2） | **1** | — | **1** | — |
| 只加 `abort`（PostgreSQL） | 0 | — | **1** | — |
| 丢弃连接（JDBC，auto-commit 开启） | 0 | 0 | 0 | **1** |
| **丢弃连接（JDBC，auto-commit 关闭）** | 0 | 0 | 0 | 0 |
| 丢弃连接（JPA，auto-commit 开启或关闭） | 0 | 0 | 0 | 0 |

表中的开启和关闭指连接池的 auto-commit 设置，`—` 表示没有运行的组合。**对 JDBC 来说，丢弃连接并同时关闭连接池的 auto-commit 最安全。** 正常提交仍为 1 行，正常回滚仍为 0 行。

我还用 8 个线程，向有 4 个连接的连接池发送了 399 个事务：三分之一提交，三分之一正常回滚，其余回滚失败。以下是 PostgreSQL 上 `load` 的输出。

```text
jdbc          committed=133 rolled-back=0 rollback-failed=133 unexpected=0 active=0 opened=4
jdbc-discard  committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
jpa           committed=133 rolled-back=0 rollback-failed=67 unexpected=0 active=0 opened=4
jpa-discard   committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
```

采用对策后，失败的 133 个事务没有留下一行，133 次提交全部保留，也没有连接一直被占用。代价是每次失败都要新建连接（`opened`）。没有对策的 `jpa` 出现的 67，取决于哪个事务接手了连接，每次运行都会变化。

### 各种做法的局限

- **关闭连接池的 auto-commit 后，没有 `@Transactional` 的写入会丢失。** 在 `no-tx` 中用 `JdbcTemplate` 执行 INSERT，没有抛出异常，结果却是 0 行；开启时是 1 行。启用之前，请先找出在事务之外写入的代码。
- **`close()` 是最后的手段。** 关闭仍有事务未结束的连接会怎样，JDBC [交由实现决定](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#close())。H2 和 PostgreSQL 没有提交。使用其他数据库时请先确认。
- **如果 `abort` 和 `close` 也都失败，锁可能会残留。** 准备实验时，我在 PostgreSQL 上制造了这种情况，被丢下的连接停留在 `idle in transaction`，把同一张表的 `DROP TABLE` 阻塞了 2 分多钟。因此，`FaultInjector` 会在退出时自行关闭这类连接。
- 这段代码只在直接使用 `HikariDataSource` 时测试过，没有测试用代理包装的 DataSource 或 JTA。从 HikariCP 源码看，`evictConnection()` 遇到不属于自己的连接对象时会直接忽略，不抛异常。

## 提交失败时也会执行同样的清理

issue 还提到提交在到达数据库之前失败的情况。用 `commit` 测试时，JDBC 管理器抛出了 `TransactionSystemException`，却仍在 `setAutoCommit(true)` 时提交了 1 行。只换成丢弃连接的管理器，结果也一样，因为默认情况下 Spring 遇到这个异常时不会尝试回滚。如果 SQLSTATE 为 `40001`，异常会变为 `CannotAcquireLockException`，这时即使采用默认设置也会回滚，结果为 0 行。

加上下面的设置后，提交失败时会执行回滚，结果为 0 行。如果这次回滚也失败，默认管理器又变回 1 行，而丢弃连接的管理器仍为 0 行。关闭连接池的 auto-commit 后，丢弃连接的管理器同样是 0 行。

```properties
spring.transaction.rollback-on-commit-failure=true
```

JPA 不需要这项设置，结果就是 0 行，因为 Hibernate 会在提交失败后自行尝试回滚（见[源码](https://github.com/hibernate/hibernate-orm/blob/7.4.18/hibernate-core/src/main/java/org/hibernate/resource/jdbc/internal/AbstractLogicalConnectionImplementor.java)）。如果数据库已经完成提交，只是响应丢失，那么任何设置都无法撤销。

<a id="detect"></a>

## 在生产环境中发现问题

以下是 PostgreSQL 上 `log` 输出的 JDBC 部分。

```text
ERROR RollbackFailureListener - Rollback failed, check the data of demo.PaymentService.pay
org.springframework.transaction.TransactionSystemException: JDBC rollback failed
	at org.springframework.jdbc.datasource.DataSourceTransactionManager.translateException(DataSourceTransactionManager.java:466)
Caused by: java.sql.SQLException: injected rollback failure
	at demo.FaultInjector.lambda$open$1(FaultInjector.java:81)
ERROR TransactionInterceptor - Application exception overridden by rollback exception
java.lang.IllegalStateException: card was declined
	at demo.PaymentService.pay(PaymentService.java:28)
```

- **日志**：搜索 `Application exception overridden by rollback exception`。当回滚异常取代原来的异常时，`@Transactional` 会以 ERROR 级别记录这句话。JPA 也输出了同样的内容。
- **异常**：抛出的不是原来的异常，而是 `TransactionSystemException`，JPA 则是 `JpaSystemException`。如果带有 SQLSTATE，还可能变成 `QueryTimeoutException` 等，只按异常名过滤会有遗漏。
- **监听器**：`TransactionExecutionListener` 会直接报告回滚失败，上面输出的开头部分就是它的日志。丢弃连接时发生的失败只会作为 suppressed 异常保留，因此请记录整个异常对象，而不只是消息。这里适合累加监控指标，但它在清理之前被调用，此时数据可能还没有提交。
- **PostgreSQL**：在 `pg_stat_activity` 中监控长时间处于 `idle in transaction` 的会话。

**看到这个异常就立即重试，会产生重复数据。** 在 `retry` 中，第一次调用的回滚失败后，再次保存同一订单，`order-42` 就变成了 2 行；使用丢弃连接的管理器时是 1 行。回滚失败应当视为“**结果未知**”，而不是“没有保存”。重试之前，请用业务键查询，或者用唯一约束、幂等键来防止重复。

## 总结

1. 如果 `rollback()` 抛出了异常，不要假定数据已经还原。
2. 使用 JDBC 事务时，注册一个丢弃回滚失败连接的管理器；确认没有事务之外的写入后，再关闭连接池的 auto-commit。如果还要防范提交失败，请同时开启 `rollback-on-commit-failure`。
3. 使用 JPA 时，加入同样的处理，防止未回滚的数据被后续事务一并提交。开启了 OSIV 的 Web 应用更需要这样做。
4. 应用之后，像 `FaultInjector` 那样注入失败，亲自统计行数。

我只运行了 Spring Boot 4.2.1（Spring Framework 7.1.1、HikariCP 7.1.0）、H2 2.5.252 和 PostgreSQL 19.0，没有测试 MySQL 和更早版本的 Spring。issue 的报告者称已在 Spring Framework 6.2.19 和 7.0.2 上确认。应用之前，请查看 [issue #37941](https://github.com/spring-projects/spring-framework/issues/37941) 是否有新的回复。
