---
{
  "language": "ja",
  "translationKey": "2026-12-26-spring-rollback-failure-commit",
  "routeSlug": "2026-12-26-spring-rollback-failure-commit",
  "title": "ロールバックは失敗したのにデータはコミットされた：Spring の DataSourceTransactionManager と auto-commit の復元",
  "description": "Spring Boot 4.2.1 で rollback() の呼び出し自体が失敗すると、後始末の setAutoCommit(true) がデータをコミットすることがあります。H2・PostgreSQL・JPA の結果を比べ、失敗した接続を破棄するトランザクションマネージャーを作って検証します。",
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
  "reviewScope": "macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 で、Spring Boot 4.2.1 を H2 2.5.252 と PostgreSQL 19.0 を使って実行しました。ロールバックの失敗は、JDBC 接続を包んで人為的に注入したものです。Oracle、MySQL、HikariCP 以外のプール、JTA、以前のバージョンの Spring は試していません。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-framework/issues/37941",
    "https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java",
    "https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html",
    "https://www.postgresql.org/docs/19/sql-commit.html"
  ]
}
---

サービスのメソッドが例外を投げ、Spring がロールバックを始めたものの、`rollback()` の呼び出し自体が失敗しました。呼び出し元は例外を受け取ったので、保存されていないと考えるはずです。それでも行が残ることがあります。**Spring が後始末で呼ぶ `setAutoCommit(true)` が、まだ開いているトランザクションをコミットするから**です。

Spring Boot 4.2.1 の既定の JDBC 構成でロールバックをわざと 1 回失敗させると、H2 と PostgreSQL の両方で再現しました。条件は 3 つあります。

- ロールバックの要求が DB に届く前に失敗し、接続は生きている。
- プールの auto-commit がオンになっている。これは HikariCP の既定値です。
- `JdbcTransactionManager` または `DataSourceTransactionManager` を使っている。JPA ではすぐにはコミットされませんが、[後続のトランザクションがコミットすることがあります](#second-rollback)。

プールの auto-commit をオフにすると、このコミットは起きません。ただし、ロールバックが続けて失敗すると、今度は**次のトランザクションが前の行をコミットしました**。後半では、ロールバックに失敗した接続を破棄するトランザクションマネージャーを作り、対策を比較します。

きっかけは、2026 年 12 月 23 日に Spring Framework へ登録された [Issue #37941](https://github.com/spring-projects/spring-framework/issues/37941) です。12 月 26 日に確認した時点では分類待ちで、Spring チームからの返答はありませんでした。確定したバグではなく、**報告と、私が再現した結果**として読んでください。報告者は Oracle 19c で、ステートメントのキャンセルが `rollback()` に当たる状況を作り、768 件のトランザクションのうち 188 件でロールバックが失敗し、そのうち 101 件がコミットされたと書いています。私は Oracle を試していません。

以前の[複数 DataSource と auto-commit の記事](/ja/posts/2026-12-23-multi-datasource-autocommit/)で扱ったのは、INSERT が最初からトランザクションの外でコミットされるケースでした。今回はトランザクションが正常に始まり、それを終える呼び出しが失敗します。

実験はすべて 2026 年 12 月 26 日に、macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 で行いました。ソースやドキュメントで読んだだけの内容は、そのつど明記します。

## 原因：後始末の setAutoCommit(true)

プールが auto-commit オンの接続を渡すと、Spring はトランザクションの開始時にオフにし、終了後にオンへ戻します。[7.1.1 の `DataSourceTransactionManager`](https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java) を見ると、ロールバックが失敗しても、この後始末は同じように実行されます。

一方、[JDBC の `setAutoCommit` の説明](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#setAutoCommit(boolean))には、トランザクションの途中で auto-commit モードを変えると、そのトランザクションはコミットされるとあります。ロールバックが成功していればコミットするものは残っていませんが、失敗していれば INSERT がそのまま残っています。

![rollback() が DB に届く前に失敗した後の 3 つの経路。1 つ目は、プールの auto-commit がオンの JDBC トランザクションマネージャーが setAutoCommit(true) を呼び、1 行がすぐにコミットされる。2 つ目は、プールの auto-commit をオフにするか JPA を使う場合で、HikariCP が接続の返却時にもう一度ロールバックを試みる。成功すれば 0 行だが、再び失敗すると接続は開いたトランザクションとともにプールへ戻り、次のトランザクションの commit() が前の行までコミットする。3 つ目は、接続を破棄するトランザクションマネージャーが abort() で接続を切り、まだ開いていれば close() で閉じてからプールから取り除き、0 行になる。](/assets/img/architecture/2026-12-26-spring-rollback-failure-commit-ja.svg)

図は SQLSTATE のない失敗を前提にしています。中央の経路は[2 回目のロールバック](#second-rollback)で、右の経路は[対策](#fixes)で扱います。JPA のリクエストが接続を持ち続けるケースと、`abort()` と `close()` が両方とも失敗するケースは図から省きました。

## 再現用プロジェクト

JDK 21 と Maven が必要です。空のフォルダーに、この節の 7 ファイルと[対策](#fixes)の節の 2 ファイルを作ります。すべてそろわないとコンパイルできません。

実際の DB で、狙った瞬間にロールバックを失敗させるのは困難です。そこで、HikariCP と JDBC ドライバーの間に挟んだ `FaultInjector` が**失敗を人為的に注入します**。接続は正常で、`rollback()` だけが `SQLException` を投げます。本番でどのくらいの頻度で起きるかは、この実験からは分かりません。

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

`src/main/java/demo/PaymentService.java` は行を挿入した後、正常に終わるか、アプリケーション例外を投げるか、`NOT NULL` 違反で SQL エラーを起こします。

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

`src/main/java/demo/FaultInjector.java` は、コミットやロールバックに関わる呼び出しが終わるたびに**別の接続で行数を数え**、呼び出し元のメソッドとともに記録します。どの呼び出しで行がコミットされたかは、ここで分かります。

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

`src/main/java/demo/RollbackFailureListener.java` は[本番で気づく方法](#detect)で使います。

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

`src/main/java/demo/Lab.java` は組み合わせごとにアプリケーションを起動し直します。プールの接続は 1 本に絞り、次のトランザクションが同じ接続を受け取るようにしました。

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

## 結果：setAutoCommit(true) で行が現れた

```sh
mvn -q compile
for name in trace matrix leak fixes load no-tx commit log retry osiv; do
  mvn -q exec:java -Dexec.args="$name"
done
```

既定ではメモリー上で動く H2 を使います。PostgreSQL の場合は、2 番目の引数に URL を渡します。**実験は `payment` テーブルを削除して作り直すので、必ず専用の空の DB を使ってください。** 私は PostgreSQL 19.0 を一時フォルダーで動かしました。

```sh
mvn -q exec:java \
  -Dexec.args="trace jdbc:postgresql://127.0.0.1:5432/lab?user=postgres"
```

次は PostgreSQL の実際の出力から、`victim` トランザクションの部分だけを抜き出したものです。この部分の出力は H2 でも同じでした。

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

最初のまとまりは、比較のためにロールバックを正常に終わらせたものです。2 つ目では、ロールバックが失敗した直後にはまだ行が見えず、`setAutoCommit(true)` が終わると別の接続から 1 行見えました。**auto-commit を元に戻した瞬間にコミットされた**ということです。

呼び出し元が受け取った例外は、元の `IllegalStateException` ではなく `TransactionSystemException` でした。Spring Boot が既定で登録するのは `JdbcTransactionManager` ですが、これらのメソッドは親の `DataSourceTransactionManager` から継承したものなので、記録には親の名前が出ます。

### 失敗の仕方で結果が変わる

`matrix` で失敗の仕方を変えてみました。JDBC トランザクションマネージャーで、プールの auto-commit がオンの場合です。数字は呼び出し直後に残っていた行数です。

| 状況 | 呼び出し元が受け取った例外 | H2 | PostgreSQL |
| --- | --- | ---: | ---: |
| ロールバック正常 | `IllegalStateException` | 0 | 0 |
| **DB に届く前にロールバック失敗** | `TransactionSystemException` | **1** | **1** |
| DB はロールバックしたが、呼び出しは例外を投げた | `TransactionSystemException` | 0 | 0 |
| **SQL エラー後のロールバックが失敗** | `TransactionSystemException` | **1** | 0 |
| **ロールバック失敗、SQLSTATE `57014`** | `QueryTimeoutException` | **1** | **1** |
| ロールバック失敗、SQLSTATE `08006` | `DataAccessResourceFailureException` | 0 | 0 |

- **PostgreSQL は、SQL エラーが起きたトランザクションをコミットしません。** [公式ドキュメント](https://www.postgresql.org/docs/19/sql-commit.html)のとおり、この状態の `COMMIT` は `ROLLBACK` と同じ効果になります。H2 では先の INSERT がコミットされました。アプリケーション例外によるロールバックでは、PostgreSQL も守ってくれません。
- **`08` で始まる接続エラーなら、HikariCP が先に接続を破棄します。** [7.1.0 のソース](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java)には、ほかにも切れた接続とみなすコードの一覧があります。ステートメントのキャンセルを表す `57014` は含まれていないため、接続は使われ続け、行が残りました。
- **例外だけでは、行が残ったかどうか分かりません。** 表の 2 行目と 3 行目は例外が同じなのに、結果は逆です。

<a id="second-rollback"></a>

## プールの auto-commit をオフにした場合と JPA の場合

`spring.datasource.hikari.auto-commit=false` にすると、Spring は元に戻すものがないため `setAutoCommit(true)` を呼びません。さらに HikariCP は、コミットもロールバックもされていない接続が返ってくると、自分でロールバックします。`leak` の出力です。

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

ロールバックの失敗が 1 回だけなら、`ProxyConnection.close` による 2 回目のロールバックが防いでくれました。しかし、これも失敗すると、HikariCP は**接続を破棄せず、トランザクションが開いたままプールに戻しました**。次のトランザクションが同じ接続を受け取ってコミットすると、先に失敗した行も一緒にコミットされました。コミットに成功したのはまったく別のリクエストなので、原因はさらに見つけにくくなります。

PostgreSQL で別途、1.5 秒後に `pg_stat_activity` を見ると、この接続は `idle in transaction` の状態でした。

**JPA では、プールの設定にかかわらず、プールの auto-commit をオフにした JDBC と同じ結果になりました。** Hibernate 7.4.18 は、ロールバックに失敗すると auto-commit を元に戻さず、EntityManager が閉じるときに接続を返します。そのため `JpaTransactionManager` では、HikariCP の 2 回目のロールバックが結果を左右します。

| マネージャー | プールの auto-commit | ロールバックが 1 回失敗 | 返却時のロールバックも失敗 |
| --- | --- | --- | --- |
| JDBC | オン（既定） | **すぐにコミット** | **すぐにコミット** |
| JDBC | オフ | 0 行 | **次のトランザクションがコミット** |
| JPA | オン・オフとも | 0 行 | **次のトランザクションがコミット** |

SQLSTATE のない失敗で試し、H2 と PostgreSQL の結果は同じでした。HikariCP 以外のプールは試していません。

### OSIV がオンの JPA では 1 回の失敗でコミットされる

上の JPA の結果は `spring.jpa.open-in-view=false` のときのものです。**Spring Boot の Web アプリでは既定値が `true`** で、リクエストが終わるまで EntityManager が閉じないため、接続もプールに戻りません。2 回目のロールバックが起きる前に、同じリクエストで次のトランザクションが始まることがあります。コントローラーや例外ハンドラーが最初の例外を捕捉し、その後で別のトランザクションを実行する場合です。

`osiv` では Web サーバーを使わず、EntityManager をスレッドに結び付けて同じ条件を作りました。PostgreSQL の出力で、H2 でも同じでした。

```text
jpa          first=JpaSystemException rows=0 | same request=no exception rows=1 | next request=no exception
jpa-discard  first=JpaSystemException rows=0 | same request=CannotCreateTransactionException rows=0 | next request=no exception
```

既定の `JpaTransactionManager` では、ロールバックの失敗が **1 回だけでも**、同じリクエストの次のコミットが前の行を保存しました。`jpa-discard` は次の節の対策を適用した場合です。行は残りませんが、同じリクエストの後続のトランザクションは `CannotCreateTransactionException` で失敗し、次のリクエストからは正常に戻ります。

<a id="fixes"></a>

## 対策：ロールバックに失敗した接続は破棄する

Issue が最初に提案しているのは、ロールバックが失敗したら [`Connection.abort`](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#abort(java.util.concurrent.Executor)) で接続を切る方法です。代替案として、auto-commit の復元を省いて接続を閉じる、または破棄する方法も挙げています。`abort` だけを加えると、PostgreSQL では効果がありましたが、**H2 では行がコミットされたままでした**。[H2 2.5.252 のソース](https://github.com/h2database/h2database/blob/version-2.5.252/h2/src/main/org/h2/jdbc/JdbcConnection.java)を見ると、`abort()` は空のメソッドで、例外も出さずに何もしません。

そこで 3 段階で処理します。`abort()` を呼び、それでも開いていれば物理接続を閉じ、最後にプールから取り除きます。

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

`src/main/java/demo/App.java` でトランザクションマネージャーを Bean として登録します。自分で登録すると、Spring Boot の自動構成は適用されなくなります。`TransactionManagerCustomizers` を適用しておけば、`spring.transaction.*` の設定とリスナーは引き続き機能します。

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

実際のプロジェクトには、`jdbcDiscard` と `jpaDiscard` のうち使う方だけを移し、`@ConditionalOnProperty` を外します。**Bean 名の `transactionManager` はそのままにしてください。** Spring Data JPA のリポジトリは、既定でこの名前を探します。別の名前で登録してみると、リポジトリの `save()` が `NoSuchBeanDefinitionException` で失敗しました。`jdbcAbort` は比較用です。

`fixes` の結果です。数字は、次のトランザクションもコミットした後に残っていた行数です。

| 対策 | ロールバックが 1 回失敗 | ロールバックが失敗し続ける | ロールバックと `abort` が失敗 | ロールバック・`abort`・`close` が失敗 |
| --- | ---: | ---: | ---: | ---: |
| なし（JDBC、auto-commit オン） | **1** | **1** | — | — |
| プールの auto-commit をオフ | 0 | **1** | — | — |
| `abort` のみ追加（H2） | **1** | — | **1** | — |
| `abort` のみ追加（PostgreSQL） | 0 | — | **1** | — |
| 接続を破棄（JDBC、auto-commit オン） | 0 | 0 | 0 | **1** |
| **接続を破棄（JDBC、auto-commit オフ）** | 0 | 0 | 0 | 0 |
| 接続を破棄（JPA、auto-commit オン・オフとも） | 0 | 0 | 0 | 0 |

表のオンとオフはプールの auto-commit の設定で、`—` は実行していない組み合わせです。**JDBC では、接続の破棄とプールの auto-commit オフを組み合わせた構成が最も安全でした。** 正常なコミットは 1 行、正常なロールバックは 0 行のままです。

接続 4 本のプールに、8 スレッドから 399 件のトランザクションを送る試験もしました。3 分の 1 はコミット、3 分の 1 は正常なロールバック、残りはロールバックの失敗です。PostgreSQL での `load` の出力です。

```text
jdbc          committed=133 rolled-back=0 rollback-failed=133 unexpected=0 active=0 opened=4
jdbc-discard  committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
jpa           committed=133 rolled-back=0 rollback-failed=67 unexpected=0 active=0 opened=4
jpa-discard   committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
```

対策を入れた側では、失敗した 133 件の行は 1 つも残らず、コミットした 133 件はすべて残り、使用中のままの接続もありませんでした。その代わり、失敗するたびに接続を開き直します（`opened`）。対策のない `jpa` の 67 は、どのトランザクションが接続を引き継ぐかで決まるため、実行のたびに変わります。

### それぞれの対策の限界

- **プールの auto-commit をオフにすると、`@Transactional` のない書き込みが失われます。** `no-tx` で `JdbcTemplate` から INSERT すると、例外は出ないのに 0 行でした。オンのときは 1 行です。適用する前に、トランザクションの外で書き込むコードを探してください。
- **`close()` は最後の手段です。** トランザクションが開いたままの接続を閉じたときの結果を、JDBC は[実装に委ねています](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#close())。H2 と PostgreSQL ではコミットされませんでした。ほかの DB では先に確認してください。
- **`abort` と `close` まで失敗すると、ロックが残ることがあります。** 実験の準備中に PostgreSQL でこの状況を作ると、取り残された接続が `idle in transaction` のまま、同じテーブルの `DROP TABLE` を 2 分以上ブロックしました。そのため `FaultInjector` は、終了時にこうした接続を自分で閉じます。
- このコードは、`HikariDataSource` を直接使う構成でだけ試しました。プロキシで包んだ DataSource や JTA は試していません。HikariCP のソースを見ると、`evictConnection()` は自分のものではない接続オブジェクトを例外なしで無視します。

## コミットが失敗したときも同じ後始末が動く

Issue は、コミットが DB に届く前に失敗するケースにも触れています。`commit` で確かめると、JDBC のマネージャーは `TransactionSystemException` を投げながらも、`setAutoCommit(true)` で 1 行をコミットしました。接続を破棄するマネージャーに替えるだけでは変わりません。既定では、この例外のときにロールバックを試みないからです。SQLSTATE が `40001` だと例外は `CannotAcquireLockException` に変わり、この場合は既定でもロールバックされて 0 行でした。

次の設定を加えると、コミットの失敗時にロールバックし、結果は 0 行でした。このロールバックまで失敗すると、既定のマネージャーでは再び 1 行、接続を破棄するマネージャーでは 0 行でした。接続を破棄するマネージャーは、プールの auto-commit をオフにしても 0 行でした。

```properties
spring.transaction.rollback-on-commit-failure=true
```

JPA は設定なしでも 0 行でした。Hibernate がコミットの失敗後に自らロールバックを試みるためです（[ソース](https://github.com/hibernate/hibernate-orm/blob/7.4.18/hibernate-core/src/main/java/org/hibernate/resource/jdbc/internal/AbstractLogicalConnectionImplementor.java)）。DB ではコミットが完了していて応答だけが失われた場合は、どの設定でも取り消せません。

<a id="detect"></a>

## 本番で気づく方法

PostgreSQL での `log` の出力のうち、JDBC の部分です。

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

- **ログ**：`Application exception overridden by rollback exception` を探します。元の例外がロールバックの例外に置き換わるとき、`@Transactional` が ERROR で記録します。JPA でも同じ文が出ました。
- **例外**：元の例外の代わりに `TransactionSystemException` が、JPA では `JpaSystemException` が上がってきます。SQLSTATE があると `QueryTimeoutException` などに変わるため、例外名だけで絞り込むと見落とします。
- **リスナー**：`TransactionExecutionListener` はロールバックの失敗を直接知らせてくれます。上の出力の冒頭がこのリスナーのログです。接続の破棄に失敗した記録は suppressed 例外にしか残らないので、メッセージだけでなく例外オブジェクトごと記録してください。メトリクスをカウントする場所に向いていますが、後始末より先に呼ばれるため、この時点ではまだコミットされていない可能性があります。
- **PostgreSQL**：`pg_stat_activity` で、長く続く `idle in transaction` を監視します。

**この例外を見てすぐに再試行すると、重複が生じます。** `retry` で最初の呼び出しのロールバックを失敗させ、同じ注文をもう一度保存すると、`order-42` は 2 行になりました。接続を破棄するマネージャーでは 1 行でした。ロールバックの失敗は「保存されていない」ではなく、「**結果が不明**」として扱う必要があります。再試行の前に業務キーで検索するか、一意制約や冪等キーで重複を防いでください。

## まとめ

1. `rollback()` が例外を投げたら、データが元に戻ったと仮定しない。
2. JDBC トランザクションでは、ロールバックに失敗した接続を破棄するマネージャーを登録する。トランザクションの外の書き込みがないことを確かめたうえで、プールの auto-commit もオフにする。コミットの失敗にも備えるなら、`rollback-on-commit-failure` も有効にする。
3. JPA では、後続のトランザクションに前の行をコミットさせないよう、同じ処理を入れる。OSIV がオンの Web アプリではなおさら必要になる。
4. 適用後は、`FaultInjector` のように失敗を注入し、行数を自分で数える。

実行したのは Spring Boot 4.2.1（Spring Framework 7.1.1、HikariCP 7.1.0）、H2 2.5.252、PostgreSQL 19.0 だけです。MySQL と以前のバージョンの Spring は試していません。Issue の報告者は、Spring Framework 6.2.19 と 7.0.2 で確認したと書いています。適用する前に、[Issue #37941](https://github.com/spring-projects/spring-framework/issues/37941) に新しい返答がないか確認してください。
