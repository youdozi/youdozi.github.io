---
{
  "language": "ko",
  "translationKey": "2026-12-26-spring-rollback-failure-commit",
  "routeSlug": "2026-12-26-spring-rollback-failure-commit",
  "title": "롤백이 실패했는데 데이터는 커밋됐다: Spring DataSourceTransactionManager와 auto-commit 복구",
  "description": "Spring Boot 4.2.1에서 rollback() 호출이 실패하면 정리 단계의 setAutoCommit(true)가 데이터를 커밋할 수 있습니다. H2·PostgreSQL·JPA 결과를 비교하고, 실패한 연결을 버리는 트랜잭션 관리자를 만들어 시험합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2), Java 21.0.1, Maven 3.10.0에서 Spring Boot 4.2.1을 H2 2.5.252와 PostgreSQL 19.0으로 실행했습니다. 롤백 실패는 JDBC 연결을 감싸 인위적으로 주입했습니다. Oracle, MySQL, HikariCP 외의 풀, JTA, 이전 버전의 Spring은 시험하지 않았습니다.",
  "reviewSources": [
    "https://github.com/spring-projects/spring-framework/issues/37941",
    "https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java",
    "https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html",
    "https://www.postgresql.org/docs/19/sql-commit.html"
  ]
}
---

서비스 메서드가 예외를 던져 롤백을 시작했는데 `rollback()` 호출 자체가 실패했습니다. 호출자는 예외를 받았으니 저장되지 않았다고 생각하겠지만, 행은 남을 수 있습니다. Spring이 트랜잭션을 정리하면서 부르는 **`setAutoCommit(true)`가 아직 열려 있는 트랜잭션을 커밋하기 때문**입니다.

Spring Boot 4.2.1의 기본 JDBC 설정에서 롤백을 일부러 한 번 실패시켰더니 H2와 PostgreSQL 모두에서 이 현상이 재현됐습니다. 조건은 세 가지입니다.

- 롤백 요청이 DB에 닿기 전에 실패하고, 연결은 살아 있다.
- 풀의 auto-commit이 켜져 있다. HikariCP의 기본값입니다.
- `JdbcTransactionManager`나 `DataSourceTransactionManager`를 쓴다. JPA에서는 [바로 커밋되지는 않지만 뒤이은 트랜잭션이 커밋할 수 있습니다](#second-rollback).

풀의 auto-commit을 끄면 이 커밋은 사라집니다. 하지만 롤백이 거듭 실패하면 이번에는 **다음 트랜잭션이 앞의 행을 커밋했습니다**. 뒤에서 롤백에 실패한 연결을 버리는 트랜잭션 관리자까지 만들어 비교합니다.

이 글은 2026년 12월 23일 Spring Framework에 등록된 [이슈 #37941](https://github.com/spring-projects/spring-framework/issues/37941)에서 출발했습니다. 12월 26일에 확인했을 때 이슈는 분류 대기 상태였고 Spring 팀의 답은 없었습니다. 그러니 확정된 버그가 아니라 **제보와 직접 재현한 결과**로 읽어 주세요. 제보자는 Oracle 19c에서 문장 취소(statement cancel)가 `rollback()`에 걸리는 상황을 만들어, 트랜잭션 768개 중 롤백 188건이 실패하고 그중 101건이 커밋됐다고 적었습니다. 저는 Oracle을 시험하지 않았습니다.

앞서 쓴 [다중 DataSource와 auto-commit 글](/ko/posts/2026-12-23-multi-datasource-autocommit/)은 INSERT가 처음부터 트랜잭션 밖에서 커밋된 경우였습니다. 이번에는 트랜잭션이 정상으로 시작됐지만 끝내는 호출이 실패합니다.

실습은 2026년 12월 26일 macOS 27.2.1(Apple M2), Java 21.0.1, Maven 3.10.0에서 했습니다. 소스나 문서에서 읽기만 한 내용은 따로 밝힙니다.

## 원인: 정리 단계의 setAutoCommit(true)

풀이 auto-commit이 켜진 연결을 주면 Spring은 트랜잭션을 시작할 때 끄고, 끝나면 다시 켭니다. [7.1.1의 `DataSourceTransactionManager`](https://github.com/spring-projects/spring-framework/blob/v7.1.1/spring-jdbc/src/main/java/org/springframework/jdbc/datasource/DataSourceTransactionManager.java)를 보면 롤백이 실패해도 이 정리는 똑같이 실행됩니다.

그런데 [JDBC의 `setAutoCommit` 설명](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#setAutoCommit(boolean))에는 트랜잭션 도중에 auto-commit 모드를 바꾸면 그 트랜잭션이 커밋된다고 적혀 있습니다. 롤백이 끝났다면 커밋할 것이 없지만, 실패했다면 INSERT가 그대로 남아 있습니다.

![rollback()이 DB에 닿기 전에 실패한 뒤의 세 경로. 첫째, 풀의 auto-commit이 켜진 JDBC 트랜잭션 관리자는 setAutoCommit(true)를 호출하고 행 1개가 바로 커밋된다. 둘째, 풀의 auto-commit을 껐거나 JPA를 쓰면 HikariCP가 반환 시 롤백을 다시 시도한다. 성공하면 행은 0개지만, 또 실패하면 연결이 열린 트랜잭션과 함께 풀로 돌아가 다음 트랜잭션의 commit()이 앞의 행까지 커밋한다. 셋째, 연결을 버리는 트랜잭션 관리자는 abort()로 연결을 끊고, 그래도 열려 있으면 close()로 닫은 뒤 풀에서 제거하며 행은 0개다.](/assets/img/architecture/2026-12-26-spring-rollback-failure-commit-ko.svg)

그림은 SQLSTATE가 없는 실패를 기준으로 했습니다. 가운데 경로는 [두 번째 롤백](#second-rollback)에서, 오른쪽 경로는 [대책](#fixes)에서 다룹니다. JPA에서 요청 하나가 연결을 계속 잡는 경우와 `abort()`·`close()`가 모두 실패하는 경우는 그림에서 뺐습니다.

## 재현 프로젝트

JDK 21과 Maven이 필요합니다. 빈 폴더에 이 절의 파일 7개와 [대책](#fixes) 절의 파일 2개를 만듭니다. 모두 있어야 컴파일됩니다.

실제 DB에서 롤백 실패를 원하는 순간에 일으키기는 어렵습니다. 그래서 HikariCP와 JDBC 드라이버 사이에 끼운 `FaultInjector`가 **실패를 인위적으로 주입합니다**. 연결은 멀쩡하고 `rollback()`만 `SQLException`을 던집니다. 실무에서 얼마나 자주 일어나는지는 이 실습으로 알 수 없습니다.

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

`src/main/java/demo/PaymentService.java`는 행을 넣은 뒤 정상 종료하거나, 애플리케이션 예외를 던지거나, `NOT NULL` 위반으로 SQL 오류를 냅니다.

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

`src/main/java/demo/FaultInjector.java`는 커밋·롤백 관련 호출이 끝날 때마다 **별도 연결로 행 수를 세어** 호출한 메서드와 함께 기록합니다. 행이 어느 호출에서 커밋됐는지 여기서 드러납니다.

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

`src/main/java/demo/RollbackFailureListener.java`는 [운영에서 알아차리기](#detect)에서 씁니다.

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

`src/main/java/demo/Lab.java`는 조합마다 애플리케이션을 새로 띄웁니다. 풀의 연결은 1개로 제한해 다음 트랜잭션이 같은 연결을 이어받게 했습니다.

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

## 결과: setAutoCommit(true)에서 행이 나타났다

```sh
mvn -q compile
for name in trace matrix leak fixes load no-tx commit log retry osiv; do
  mvn -q exec:java -Dexec.args="$name"
done
```

기본값은 메모리에서 도는 H2입니다. PostgreSQL은 두 번째 인자로 주소를 넘깁니다. **실습이 `payment` 테이블을 지우고 다시 만들므로 반드시 빈 전용 DB를 쓰세요.** 저는 PostgreSQL 19.0을 임시 폴더에서 띄웠습니다.

```sh
mvn -q exec:java \
  -Dexec.args="trace jdbc:postgresql://127.0.0.1:5432/lab?user=postgres"
```

다음은 PostgreSQL의 실제 출력에서 `victim` 트랜잭션 부분만 옮긴 것입니다. 이 구간의 출력은 H2도 같았습니다.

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

첫 묶음은 롤백이 정상인 대조군입니다. 둘째 묶음에서 롤백이 실패한 직후까지는 행이 보이지 않다가, `setAutoCommit(true)`가 끝나자 다른 연결에서도 행이 1개 보였습니다. **auto-commit을 복구하는 순간 커밋된 것**입니다.

호출자가 받은 예외는 원래의 `IllegalStateException`이 아니라 `TransactionSystemException`이었습니다. Spring Boot가 기본으로 등록하는 관리자는 `JdbcTransactionManager`이지만, 이 메서드들은 부모인 `DataSourceTransactionManager`에서 물려받았으므로 기록에는 부모 이름이 나옵니다.

### 실패의 종류에 따라 결과가 갈린다

`matrix`로 실패 방식을 바꿔 봤습니다. JDBC 트랜잭션 관리자이고 풀의 auto-commit이 켜진 경우입니다. 숫자는 호출 직후 남은 행 수입니다.

| 상황 | 호출자가 받은 예외 | H2 | PostgreSQL |
| --- | --- | ---: | ---: |
| 롤백 정상 | `IllegalStateException` | 0 | 0 |
| **DB에 닿기 전에 롤백 실패** | `TransactionSystemException` | **1** | **1** |
| DB는 롤백했지만 호출이 예외를 던짐 | `TransactionSystemException` | 0 | 0 |
| **SQL 오류로 롤백하다가 실패** | `TransactionSystemException` | **1** | 0 |
| **롤백 실패, SQLSTATE `57014`** | `QueryTimeoutException` | **1** | **1** |
| 롤백 실패, SQLSTATE `08006` | `DataAccessResourceFailureException` | 0 | 0 |

- **PostgreSQL은 SQL 오류가 난 트랜잭션을 커밋하지 않습니다.** [공식 문서](https://www.postgresql.org/docs/19/sql-commit.html)대로 이 상태의 `COMMIT`은 `ROLLBACK`과 같은 효과를 냅니다. H2에서는 앞의 INSERT가 커밋됐습니다. 애플리케이션 예외로 롤백하는 경우에는 PostgreSQL도 보호해 주지 않습니다.
- **`08`로 시작하는 연결 오류라면 HikariCP가 먼저 연결을 버립니다.** [7.1.0 소스](https://github.com/brettwooldridge/HikariCP/blob/HikariCP-7.1.0/src/main/java/com/zaxxer/hikari/pool/ProxyConnection.java)에는 이 밖에도 끊긴 연결로 보는 코드 목록이 있습니다. 문장 취소를 뜻하는 `57014`는 목록에 없어 연결이 계속 쓰였고 행이 남았습니다.
- **예외만으로는 행이 남았는지 알 수 없습니다.** 둘째 줄과 셋째 줄은 예외가 같은데 결과는 반대입니다.

<a id="second-rollback"></a>

## 풀의 auto-commit을 끄거나 JPA를 쓰면

`spring.datasource.hikari.auto-commit=false`로 두면 Spring은 되돌릴 것이 없으므로 `setAutoCommit(true)`를 부르지 않습니다. 그리고 HikariCP는 커밋도 롤백도 되지 않은 연결이 돌아오면 직접 롤백합니다. `leak` 출력입니다.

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

롤백이 한 번만 실패하면 `ProxyConnection.close`의 두 번째 롤백이 막아 줬습니다. 하지만 이것까지 실패하자 HikariCP는 **연결을 버리지 않고 트랜잭션이 열린 채로 풀에 돌려놓았습니다.** 다음 트랜잭션이 같은 연결을 받아 커밋하자 앞에서 실패한 행도 함께 커밋됐습니다. 성공한 것은 전혀 다른 요청이므로 원인을 찾기가 더 어렵습니다.

PostgreSQL에서 1.5초 뒤 `pg_stat_activity`를 따로 조회하니 이 연결은 `idle in transaction` 상태였습니다.

**JPA는 풀 설정과 상관없이, 풀의 auto-commit을 끈 JDBC와 같은 결과가 나왔습니다.** Hibernate 7.4.18은 롤백에 실패하면 auto-commit을 복구하지 않고, EntityManager가 닫힐 때 연결을 반환합니다. 그래서 `JpaTransactionManager`에서는 HikariCP의 두 번째 롤백이 결과를 정했습니다.

| 관리자 | 풀 auto-commit | 롤백 1회 실패 | 반환 시 롤백까지 실패 |
| --- | --- | --- | --- |
| JDBC | 켬(기본) | **바로 커밋** | **바로 커밋** |
| JDBC | 끔 | 0행 | **다음 트랜잭션이 커밋** |
| JPA | 켬·끔 모두 | 0행 | **다음 트랜잭션이 커밋** |

SQLSTATE가 없는 실패로 시험했고 H2와 PostgreSQL의 결과가 같았습니다. HikariCP가 아닌 풀은 시험하지 않았습니다.

### OSIV를 켠 JPA는 한 번만 실패해도 커밋된다

위 JPA 결과는 `spring.jpa.open-in-view=false`일 때입니다. **Spring Boot 웹 앱의 기본값은 `true`입니다.** 이때는 요청이 끝날 때까지 EntityManager가 닫히지 않아 연결도 풀로 돌아가지 않습니다. 두 번째 롤백이 일어나기 전에 같은 요청에서 다음 트랜잭션이 시작될 수 있습니다. 컨트롤러나 예외 처리기가 첫 예외를 잡은 뒤 다른 트랜잭션을 실행하는 경우입니다.

`osiv`에서는 웹 서버 없이 EntityManager를 스레드에 묶어 같은 조건을 만들었습니다. PostgreSQL 출력이고 H2도 같았습니다.

```text
jpa          first=JpaSystemException rows=0 | same request=no exception rows=1 | next request=no exception
jpa-discard  first=JpaSystemException rows=0 | same request=CannotCreateTransactionException rows=0 | next request=no exception
```

기본 `JpaTransactionManager`에서는 롤백이 **한 번만 실패했는데도** 같은 요청의 다음 커밋이 앞의 행을 저장했습니다. `jpa-discard`는 다음 절의 대책을 적용한 경우입니다. 행은 남지 않지만 같은 요청의 남은 트랜잭션은 `CannotCreateTransactionException`으로 실패하고, 다음 요청부터 정상입니다.

<a id="fixes"></a>

## 대책: 롤백에 실패한 연결은 버린다

이슈가 먼저 제안한 것은 롤백이 실패하면 [`Connection.abort`](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#abort(java.util.concurrent.Executor))로 연결을 끊는 것이고, auto-commit 복구를 건너뛰고 연결을 닫거나 버리는 방법도 대안으로 적었습니다. `abort`만 넣어 보니 PostgreSQL에서는 효과가 있었지만 **H2에서는 행이 그대로 남았습니다.** [H2 2.5.252 소스](https://github.com/h2database/h2database/blob/version-2.5.252/h2/src/main/org/h2/jdbc/JdbcConnection.java)를 보면 `abort()`가 비어 있어 예외도 없이 아무 일도 하지 않습니다.

그래서 세 단계로 처리합니다. `abort()`를 부르고, 그래도 열려 있으면 물리 연결을 닫고, 마지막으로 풀에서 제거합니다.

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

`src/main/java/demo/App.java`에서 트랜잭션 관리자를 빈으로 등록합니다. 직접 등록하면 Spring Boot의 자동 구성은 물러납니다. `TransactionManagerCustomizers`를 적용해야 `spring.transaction.*` 설정과 리스너가 계속 동작합니다.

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

실제 프로젝트에는 `jdbcDiscard`와 `jpaDiscard` 중 쓰는 쪽 하나만 옮기고 `@ConditionalOnProperty`를 지웁니다. **빈 이름 `transactionManager`는 그대로 두세요.** Spring Data JPA 리포지토리가 기본으로 이 이름을 찾습니다. 다른 이름으로 등록해 보니 리포지토리의 `save()`가 `NoSuchBeanDefinitionException`으로 실패했습니다. `jdbcAbort`는 비교용입니다.

`fixes`의 결과입니다. 숫자는 다음 트랜잭션까지 커밋한 뒤 남은 행 수입니다.

| 대책 | 롤백 1회 실패 | 롤백이 계속 실패 | 롤백·`abort` 실패 | 롤백·`abort`·`close` 실패 |
| --- | ---: | ---: | ---: | ---: |
| 없음(JDBC, auto-commit 켬) | **1** | **1** | — | — |
| 풀 auto-commit 끔 | 0 | **1** | — | — |
| `abort`만 추가(H2) | **1** | — | **1** | — |
| `abort`만 추가(PostgreSQL) | 0 | — | **1** | — |
| 연결 버리기(JDBC, auto-commit 켬) | 0 | 0 | 0 | **1** |
| **연결 버리기(JDBC, auto-commit 끔)** | 0 | 0 | 0 | 0 |
| 연결 버리기(JPA, auto-commit 켬·끔) | 0 | 0 | 0 | 0 |

표의 켬과 끔은 풀의 auto-commit 설정이고 `—`는 실행하지 않은 조합입니다. **JDBC라면 연결 버리기와 풀 auto-commit 끄기를 함께 쓰는 구성이 가장 안전했습니다.** 정상 커밋은 1행, 정상 롤백은 0행으로 평소와 같았습니다.

연결 4개짜리 풀에 스레드 8개로 트랜잭션 399개를 보내는 시험도 했습니다. 3분의 1은 커밋, 3분의 1은 정상 롤백, 나머지는 롤백 실패입니다. PostgreSQL의 `load` 출력입니다.

```text
jdbc          committed=133 rolled-back=0 rollback-failed=133 unexpected=0 active=0 opened=4
jdbc-discard  committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
jpa           committed=133 rolled-back=0 rollback-failed=67 unexpected=0 active=0 opened=4
jpa-discard   committed=133 rolled-back=0 rollback-failed=0 unexpected=0 active=0 opened=133
```

대책을 넣은 쪽은 실패한 133건이 하나도 남지 않았고, 커밋 133건은 모두 남았으며, 사용 중으로 남은 연결도 없었습니다. 대신 실패할 때마다 연결을 새로 엽니다(`opened`). 대책이 없는 `jpa`의 67은 어떤 트랜잭션이 연결을 이어받느냐에 달린 값이라 실행할 때마다 달라집니다.

### 각 대책의 한계

- **풀 auto-commit을 끄면 `@Transactional`이 없는 쓰기가 사라집니다.** `no-tx`에서 `JdbcTemplate`으로 INSERT하자 예외 없이 0행이었습니다. 켜 뒀을 때는 1행입니다. 적용하기 전에 트랜잭션 밖에서 쓰는 코드를 찾아야 합니다.
- **`close()`는 최후 수단입니다.** JDBC는 트랜잭션이 열린 연결을 닫을 때의 결과를 [구현에 맡깁니다](https://docs.oracle.com/en/java/javase/21/docs/api/java.sql/java/sql/Connection.html#close()). H2와 PostgreSQL에서는 커밋되지 않았습니다. 다른 DB라면 먼저 확인하세요.
- **`abort`와 `close`까지 모두 실패하면 락이 남을 수 있습니다.** 실습을 준비하며 PostgreSQL에서 이 상황을 만들자 버려진 연결이 `idle in transaction`으로 남아, 같은 테이블의 `DROP TABLE`을 2분 넘게 막았습니다. 그래서 `FaultInjector`는 종료할 때 이런 연결을 직접 닫습니다.
- 이 코드는 `HikariDataSource`를 직접 쓰는 구성에서만 시험했습니다. 프록시로 감싼 DataSource나 JTA는 시험하지 않았습니다. HikariCP 소스를 보면 `evictConnection()`은 자기 연결이 아닌 객체를 예외 없이 무시합니다.

## 커밋이 실패했을 때도 같은 정리가 실행된다

이슈는 커밋이 DB에 닿기 전에 실패한 경우도 언급합니다. `commit`으로 확인하니 JDBC 관리자는 `TransactionSystemException`을 던지고도 `setAutoCommit(true)`에서 1행을 커밋했습니다. 연결 버리기만 넣은 관리자도 같습니다. 기본값에서는 이 예외일 때 롤백을 시도하지 않기 때문입니다. SQLSTATE가 `40001`이면 `CannotAcquireLockException`으로 바뀌고, 이때는 기본값에서도 롤백해 0행이었습니다.

아래 설정을 더하면 커밋이 실패했을 때 롤백하며, 결과는 0행이었습니다. 이 롤백마저 실패하면 기본 관리자는 다시 1행, 연결을 버리는 관리자는 0행이었습니다. 연결을 버리는 관리자는 풀의 auto-commit을 꺼도 0행이었습니다.

```properties
spring.transaction.rollback-on-commit-failure=true
```

JPA는 설정 없이도 0행이었습니다. [소스](https://github.com/hibernate/hibernate-orm/blob/7.4.18/hibernate-core/src/main/java/org/hibernate/resource/jdbc/internal/AbstractLogicalConnectionImplementor.java)를 보면 Hibernate가 커밋 실패 뒤 스스로 롤백을 시도합니다. 커밋이 DB에서 이미 끝난 뒤 응답만 유실됐다면 어떤 설정으로도 되돌릴 수 없습니다.

<a id="detect"></a>

## 운영에서 알아차리기

`log`의 PostgreSQL 출력에서 JDBC 부분입니다.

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

- **로그**: `Application exception overridden by rollback exception`을 찾습니다. `@Transactional`이 원래 예외를 롤백 예외로 바꿀 때 ERROR로 남깁니다. JPA에서도 같은 문장이 나왔습니다.
- **예외**: 원래 예외 대신 `TransactionSystemException`, JPA에서는 `JpaSystemException`이 올라옵니다. SQLSTATE가 있으면 `QueryTimeoutException` 등으로 바뀌므로 예외 이름만으로 거르면 놓칩니다.
- **리스너**: `TransactionExecutionListener`는 롤백 실패를 직접 알려 줍니다. 위 출력의 앞부분이 이 리스너의 로그입니다. 연결을 버리다 실패한 기록은 suppressed 예외로만 남으므로 메시지만 찍지 말고 예외 객체를 통째로 남기세요. 지표를 올리기에 알맞지만 정리보다 먼저 불리므로 이 시점에는 아직 커밋되지 않았을 수 있습니다.
- **PostgreSQL**: `pg_stat_activity`에서 오래된 `idle in transaction`을 감시합니다.

**이 예외를 보고 바로 재시도하면 중복이 생깁니다.** `retry`에서 첫 호출의 롤백을 실패시키고 같은 주문을 다시 저장하니 `order-42`가 2행이 됐습니다. 연결을 버리는 관리자에서는 1행이었습니다. 롤백 실패는 "저장되지 않음"이 아니라 "**결과를 모름**"으로 다뤄야 합니다. 재시도하기 전에 업무 키로 조회하거나, 고유 제약이나 멱등 키로 중복을 막으세요.

## 정리

1. `rollback()`이 예외를 던졌다면 데이터가 되돌아갔다고 가정하지 않습니다.
2. JDBC 트랜잭션을 쓴다면 롤백에 실패한 연결을 버리는 관리자를 등록하고, 트랜잭션 밖의 쓰기가 없는지 확인한 뒤 풀의 auto-commit도 끕니다. 커밋 실패까지 막으려면 `rollback-on-commit-failure`도 켭니다.
3. JPA라면 뒤이은 트랜잭션이 앞의 행을 커밋하지 않도록 같은 처리를 넣습니다. OSIV를 켠 웹 앱이라면 특히 필요합니다.
4. 적용한 뒤에는 `FaultInjector`처럼 실패를 주입해 행 수를 직접 셉니다.

Spring Boot 4.2.1(Spring Framework 7.1.1, HikariCP 7.1.0), H2 2.5.252, PostgreSQL 19.0에서만 실행했습니다. MySQL과 이전 버전의 Spring은 시험하지 않았습니다. 이슈 제보자는 Spring Framework 6.2.19와 7.0.2에서 확인했다고 적었습니다. 적용하기 전에 [이슈 #37941](https://github.com/spring-projects/spring-framework/issues/37941)에 새 답이 있는지 확인하세요.
