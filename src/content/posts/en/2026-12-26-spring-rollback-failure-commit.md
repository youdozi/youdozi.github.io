---
{
  "language": "en",
  "translationKey": "2026-12-26-spring-rollback-failure-commit",
  "routeSlug": "2026-12-26-spring-rollback-failure-commit",
  "title": "The Rollback Failed, but the Data Was Committed: Spring's DataSourceTransactionManager and Auto-Commit",
  "description": "In Spring Boot 4.2.1, when rollback() itself fails, setAutoCommit(true) during cleanup can commit the data. I compare H2, PostgreSQL, and JPA, then build and test a transaction manager that discards the failed connection.",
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
  "reviewScope": "Ran Spring Boot 4.2.1 on H2 2.5.252 and PostgreSQL 19.0 with macOS 27.2.1 (Apple M2), Java 21.0.1, and Maven 3.10.0. Rollback failures were injected artificially by wrapping the JDBC connection. Oracle, MySQL, pools other than HikariCP, JTA, and older Spring versions were not tested.",
  "reviewSources": [
    "https://github.com/spring-projects/spring-framework/issues/37941",
    "https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java",
    "https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html",
    "https://www.postgresql.org/docs/19/sql-commit.html"
  ]
}
---

A service method threw an exception, Spring started a rollback, and the `rollback()` call itself failed. The caller got an exception and will assume nothing was saved. The row can still be there. **While cleaning up, Spring calls `setAutoCommit(true)`, and that commits the transaction that is still open.**

I made the rollback fail once on purpose with Spring Boot 4.2.1's default JDBC setup, and this happened on both H2 and PostgreSQL. It takes three conditions:

- The rollback fails before it reaches the database, and the connection stays alive.
- Auto-commit is on in the pool, which is HikariCP's default.
- You use `JdbcTransactionManager` or `DataSourceTransactionManager`. With JPA, the row is not committed at once, but [a later transaction can still commit it](#second-rollback).

Turning auto-commit off in the pool removes this commit. But when the rollback kept failing, **the next transaction committed the earlier row instead**. Later in this article I build a transaction manager that discards a connection whose rollback failed, and compare the options.

The starting point was [issue #37941](https://github.com/spring-projects/spring-framework/issues/37941), filed against Spring Framework on December 23, 2026. When I checked on December 26, it was still waiting for triage and the Spring team had not replied. So read this as **a report plus my own reproduction**, not as a confirmed bug. The reporter had statement cancels land on `rollback()` on Oracle 19c and counted 188 failed rollbacks in 768 transactions, 101 of which were committed. I did not test Oracle.

In my earlier article on [multiple DataSources and auto-commit](/en/posts/2026-12-23-multi-datasource-autocommit/), the INSERT was committed outside any transaction from the start. Here the transaction starts correctly, and the call that should end it fails.

I ran everything on December 26, 2026, on macOS 27.2.1 (Apple M2) with Java 21.0.1 and Maven 3.10.0. Anything I only read in source code or documentation is marked as such.

## Cause: setAutoCommit(true) during cleanup

When the pool hands out a connection with auto-commit on, Spring turns it off at the start of the transaction and back on at the end. In [`DataSourceTransactionManager` 7.1.1](https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java), that cleanup runs in exactly the same way after a failed rollback.

The [JDBC documentation for `setAutoCommit`](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#setAutoCommit(boolean)) says that changing the auto-commit mode during a transaction commits that transaction. After a successful rollback there is nothing left to commit. After a failed one, the INSERT is still there.

![Three paths after rollback() fails before reaching the database. First, a JDBC transaction manager with pool auto-commit on calls setAutoCommit(true), and 1 row is committed at once. Second, with pool auto-commit off or with JPA, HikariCP tries the rollback again when the connection is returned. If that succeeds, 0 rows remain. If it fails too, the connection goes back to the pool with its transaction open, and the next transaction's commit() also commits the earlier row. Third, a transaction manager that discards the connection cuts it with abort(), closes it with close() if it is still open, and removes it from the pool, leaving 0 rows.](/assets/img/architecture/2026-12-26-spring-rollback-failure-commit-en.svg)

The diagram assumes a failure without an SQLSTATE. The middle path is covered under [the second rollback](#second-rollback), the right-hand path under [the fix](#fixes). It leaves out two cases: a JPA request that holds on to its connection, and `abort()` and `close()` both failing.

## The project

You need JDK 21 and Maven. In an empty folder, create the seven files in this section and the two in [the fix](#fixes). The project only compiles with all of them.

It is hard to make a real database fail a rollback at the moment you want. So `FaultInjector`, which sits between HikariCP and the JDBC driver, **injects the failure artificially**: the connection is healthy, and only `rollback()` throws an `SQLException`. This lab cannot tell you how often that happens in production.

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

`src/main/java/demo/PaymentService.java` inserts a row and then finishes normally, throws an application exception, or causes an SQL error by violating `NOT NULL`.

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

Every time a commit- or rollback-related call finishes, `src/main/java/demo/FaultInjector.java` **counts the rows on a separate connection** and records the result along with the method that made the call. That is what shows which call committed the row.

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

`src/main/java/demo/RollbackFailureListener.java` is for [spotting this in production](#detect).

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

`src/main/java/demo/Lab.java` starts a fresh application for each combination. The pool is limited to one connection so that the next transaction gets the same one.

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

## Result: the row appears at setAutoCommit(true)

```sh
mvn -q compile
for name in trace matrix leak fixes load no-tx commit log retry osiv; do
  mvn -q exec:java -Dexec.args="$name"
done
```

The default database is in-memory H2. For PostgreSQL, pass a URL as the second argument. **The lab drops and recreates the `payment` table, so use an empty, dedicated database.** I ran PostgreSQL 19.0 from a temporary folder.

```sh
mvn -q exec:java \
  -Dexec.args="trace jdbc:postgresql://127.0.0.1:5432/lab?user=postgres"
```

This is actual output from PostgreSQL, cut down to the `victim` transaction. H2 printed the same lines for this part.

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

The first block is the control, where the rollback works. In the second, the row is still invisible right after the rollback fails. Once `setAutoCommit(true)` finishes, another connection can see 1 row. **Restoring auto-commit is what committed it.**

The caller got a `TransactionSystemException` instead of the original `IllegalStateException`. Spring Boot registers `JdbcTransactionManager` by default, but it inherits these methods from `DataSourceTransactionManager`, so the trace shows the parent's name.

### The outcome depends on how the rollback fails

I varied the failure with `matrix`. These are the results for the JDBC transaction manager with pool auto-commit on. The numbers are rows left right after the call.

| Situation | Exception the caller got | H2 | PostgreSQL |
| --- | --- | ---: | ---: |
| Rollback works | `IllegalStateException` | 0 | 0 |
| **Rollback fails before reaching the database** | `TransactionSystemException` | **1** | **1** |
| Database rolls back, but the call still throws | `TransactionSystemException` | 0 | 0 |
| **Rollback after an SQL error fails** | `TransactionSystemException` | **1** | 0 |
| **Rollback fails with SQLSTATE `57014`** | `QueryTimeoutException` | **1** | **1** |
| Rollback fails with SQLSTATE `08006` | `DataAccessResourceFailureException` | 0 | 0 |

- **PostgreSQL will not commit a transaction that has hit an SQL error.** As [its documentation](https://www.postgresql.org/docs/19/sql-commit.html) says, `COMMIT` in that state has the same effect as `ROLLBACK`. H2 committed the earlier INSERT. When the rollback is caused by an application exception, PostgreSQL does not protect you either.
- **For connection errors starting with `08`, HikariCP discards the connection first.** The [7.1.0 source](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java) also lists a few other codes it treats as a broken connection. `57014`, which means a canceled statement, is not among them, so the connection stayed in use and the row remained.
- **The exception alone does not tell you whether the row survived.** The second and third rows of the table have the same exception and opposite results.

<a id="second-rollback"></a>

## With pool auto-commit off, or with JPA

With `spring.datasource.hikari.auto-commit=false`, Spring has nothing to restore, so it never calls `setAutoCommit(true)`. HikariCP, in turn, rolls back a connection that comes back neither committed nor rolled back. This is from `leak`:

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

When the rollback failed only once, the second one, in `ProxyConnection.close`, cleaned it up. When that failed too, HikariCP **did not discard the connection. It put it back in the pool with the transaction still open.** The next transaction got the same connection, committed, and took the failed row along with it. That commit belongs to a completely unrelated request, which makes the cause even harder to find.

In a separate check on PostgreSQL, I queried `pg_stat_activity` 1.5 seconds later, and the connection was `idle in transaction`.

**JPA gave the same results as JDBC with pool auto-commit off, whatever the pool setting.** After a failed rollback, Hibernate 7.4.18 does not restore auto-commit, and it returns the connection when the EntityManager closes. With `JpaTransactionManager`, then, HikariCP's second rollback decides the outcome.

| Manager | Pool auto-commit | Rollback fails once | Rollback on return fails too |
| --- | --- | --- | --- |
| JDBC | On (default) | **Committed at once** | **Committed at once** |
| JDBC | Off | 0 rows | **Committed by the next transaction** |
| JPA | On or off | 0 rows | **Committed by the next transaction** |

These runs used failures without an SQLSTATE, and H2 and PostgreSQL agreed. I did not test pools other than HikariCP.

### JPA with open-in-view: one failure is enough

The JPA results above are for `spring.jpa.open-in-view=false`. **In a Spring Boot web app the default is `true`.** The EntityManager then stays open until the request ends, so the connection does not go back to the pool either. The next transaction in the same request can start before any second rollback happens, for example when a controller or exception handler catches the first exception and then runs another transaction.

`osiv` recreates this without a web server by binding an EntityManager to the thread. This is the PostgreSQL output, and H2 matched it.

```text
jpa          first=JpaSystemException rows=0 | same request=no exception rows=1 | next request=no exception
jpa-discard  first=JpaSystemException rows=0 | same request=CannotCreateTransactionException rows=0 | next request=no exception
```

With the default `JpaTransactionManager`, **a single failed rollback** was enough: the next commit in the same request saved the earlier row. `jpa-discard` uses the fix from the next section. No row remains, but later transactions in that request fail with `CannotCreateTransactionException`. The next request works normally.

<a id="fixes"></a>

## The fix: discard a connection whose rollback failed

The issue's first suggestion is to cut the connection with [`Connection.abort`](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#abort(java.util.concurrent.Executor)) when the rollback fails. As an alternative, it mentions skipping the auto-commit restore and closing or discarding the connection. With `abort` alone, the fix worked on PostgreSQL, but **on H2 the row was still committed.** In the [H2 2.5.252 source](https://github.com/h2database/h2database/blob/version-2.5.252/h2/src/main/org/h2/jdbc/JdbcConnection.java), `abort()` is an empty method: it does nothing and throws nothing.

So I do it in three steps: call `abort()`, close the physical connection if it is still open, and finally evict it from the pool.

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

`src/main/java/demo/App.java` registers the transaction managers as beans. Once you define your own, Spring Boot's auto-configuration backs off. Apply `TransactionManagerCustomizers` so that `spring.transaction.*` properties and listeners keep working.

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

In a real project, copy only the one you need, `jdbcDiscard` or `jpaDiscard`, and remove `@ConditionalOnProperty`. **Keep the bean name `transactionManager`.** Spring Data JPA repositories look for that name by default. When I registered the bean under another name, a repository's `save()` failed with `NoSuchBeanDefinitionException`. `jdbcAbort` is only there for comparison.

These are the results from `fixes`. The numbers are rows left after the next transaction has committed as well.

| Approach | Rollback fails once | Rollback keeps failing | Rollback and `abort` fail | Rollback, `abort`, and `close` fail |
| --- | ---: | ---: | ---: | ---: |
| None (JDBC, auto-commit on) | **1** | **1** | — | — |
| Pool auto-commit off | 0 | **1** | — | — |
| `abort` only (H2) | **1** | — | **1** | — |
| `abort` only (PostgreSQL) | 0 | — | **1** | — |
| Discard (JDBC, auto-commit on) | 0 | 0 | 0 | **1** |
| **Discard (JDBC, auto-commit off)** | 0 | 0 | 0 | 0 |
| Discard (JPA, auto-commit on or off) | 0 | 0 | 0 | 0 |

On and off refer to the pool's auto-commit setting, and `—` marks combinations I did not run. **For JDBC, the safest setup was discarding the connection and turning pool auto-commit off.** Normal commits still left 1 row and normal rollbacks 0.

I also sent 399 transactions from 8 threads through a pool of 4 connections: a third commit, a third roll back normally, and the rollback fails for the rest. This is the `load` output from PostgreSQL.

```text
jdbc          committed=133 rolled-back=0 rollback-failed=133 unexpected=0 active=0 opened=4
jdbc-discard  committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
jpa           committed=133 rolled-back=0 rollback-failed=67 unexpected=0 active=0 opened=4
jpa-discard   committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
```

With the fix, none of the 133 failed transactions left a row, all 133 commits were there, and no connection stayed in use. The price is a new connection for every failure (`opened`). The 67 for plain `jpa` depends on which transaction inherits the connection, so it changes from run to run.

### Limits of each approach

- **Turning pool auto-commit off loses writes that have no `@Transactional`.** In `no-tx`, an INSERT through `JdbcTemplate` left 0 rows and threw no exception. With auto-commit on, it left 1. Find code that writes outside a transaction before you switch.
- **`close()` is a last resort.** JDBC leaves the result of closing a connection with an open transaction [up to the implementation](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#close()). H2 and PostgreSQL did not commit. Check first if you use another database.
- **If `abort` and `close` fail as well, locks can remain.** When I forced this on PostgreSQL while preparing the lab, the abandoned connection stayed `idle in transaction` and blocked a `DROP TABLE` on the same table for more than 2 minutes. That is why `FaultInjector` closes such connections itself on shutdown.
- I tested this code only with a plain `HikariDataSource`, not with a DataSource wrapped in a proxy or with JTA. According to the HikariCP source, `evictConnection()` silently ignores a connection object that is not its own.

## The same cleanup runs after a failed commit

The issue also mentions commits that fail before reaching the database. In `commit`, the JDBC manager threw a `TransactionSystemException` and still committed 1 row at `setAutoCommit(true)`. Adding only the discarding manager changed nothing, because by default Spring does not attempt a rollback after this exception. With SQLSTATE `40001`, the exception became `CannotAcquireLockException`. In that case Spring rolls back even by default, and 0 rows remained.

The setting below makes it roll back after a failed commit, and the result was 0 rows. When that rollback failed too, the default manager was back to 1 row and the discarding manager stayed at 0. The discarding manager also stayed at 0 with pool auto-commit off.

```properties
spring.transaction.rollback-on-commit-failure=true
```

JPA left 0 rows without the setting, because Hibernate attempts a rollback itself after a failed commit ([source](https://github.com/hibernate/hibernate-orm/blob/7.4.18/hibernate-core/src/main/java/org/hibernate/resource/jdbc/internal/AbstractLogicalConnectionImplementor.java)). If the commit already finished in the database and only the response was lost, no setting can undo it.

<a id="detect"></a>

## Spotting it in production

This is the JDBC part of the `log` output on PostgreSQL.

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

- **Logs:** Search for `Application exception overridden by rollback exception`. `@Transactional` logs it at ERROR when a rollback exception replaces the original one. JPA produced the same message.
- **Exceptions:** You see `TransactionSystemException`, or `JpaSystemException` with JPA, instead of the original. With an SQLSTATE it can become something else, such as `QueryTimeoutException`, so filtering by exception name alone will miss cases.
- **Listener:** `TransactionExecutionListener` reports the failed rollback directly. The first part of the output above comes from it. A failure to discard the connection is only recorded as a suppressed exception, so log the whole exception, not just its message. It is a good place to increment a metric, but it runs before cleanup, so the row may not be committed yet at that point.
- **PostgreSQL:** Watch `pg_stat_activity` for long-lived `idle in transaction` sessions.

**Retrying right after this exception creates duplicates.** In `retry`, the first call's rollback failed, I saved the same order again, and `order-42` ended up with 2 rows. With the discarding manager there was 1. Treat a failed rollback as **"outcome unknown"**, not as "not saved". Before retrying, look the record up by its business key, or block duplicates with a unique constraint or an idempotency key.

## Summary

1. If `rollback()` threw an exception, do not assume the data was rolled back.
2. With JDBC transactions, register a manager that discards a connection whose rollback failed. Then make sure nothing writes outside a transaction, and turn pool auto-commit off as well. To cover failed commits too, enable `rollback-on-commit-failure`.
3. With JPA, add the same handling so that a later transaction does not commit the row. It matters even more in a web app with open-in-view on.
4. After applying it, inject failures the way `FaultInjector` does and count the rows yourself.

I ran only Spring Boot 4.2.1 (Spring Framework 7.1.1, HikariCP 7.1.0), H2 2.5.252, and PostgreSQL 19.0. I did not test MySQL or older versions of Spring. The reporter of the issue says they checked Spring Framework 6.2.19 and 7.0.2. Before you apply this, check [issue #37941](https://github.com/spring-projects/spring-framework/issues/37941) for a reply.
