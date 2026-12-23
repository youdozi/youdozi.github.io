---
{
  "language": "en",
  "translationKey": "2026-12-23-multi-datasource-autocommit",
  "routeSlug": "2026-12-23-multi-datasource-autocommit",
  "title": "Rolled Back, but the Row Is Still There: The Auto-Commit Trap with Multiple DataSources in Spring Boot",
  "description": "In Spring Boot 4.2.0, an INSERT into a secondary database can survive a transaction rollback when only the primary pool turns auto-commit off. I test all four pool combinations, compare fixed versions and three databases, and share workarounds and diagnostic tests.",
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
  "reviewScope": "Ran Spring Boot 3.5.16, 4.0.10, 4.0.11, 4.1.3, 4.1.4, 4.2.0, and 4.2.1 on H2 with macOS 27.2.1 (Apple M2), Java 21.0.1, and Maven 3.10.0. Ran 4.2.0 and 4.2.1 on PostgreSQL 19.0 and MySQL 8.1.0. Pools other than HikariCP, JTA, and DataSources that wrap a pool were not tested.",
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

You rolled back an insert into your secondary database, and the row is still there. The transaction manager is not the only suspect. In Spring Boot 4.2.0, I **turned auto-commit off in the primary pool, left it on in the secondary pool, and built both `EntityManagerFactory` beans with the auto-configured `EntityManagerFactoryBuilder`**. An INSERT on the secondary side survived the rollback. On H2, there was not even an exception.

This does not make every multi-DataSource setup dangerous. Of the four pool combinations, only this one left a row behind, and the same code rolled back correctly on 4.0.11, 4.1.4, and 4.2.1, all released on December 18, 2026. If you cannot upgrade yet, setting one property on the secondary `EntityManagerFactory` is enough.

HikariCP leaves auto-commit on by default. If you never turned it off in the primary pool and never set the flag described below yourself, this case does not apply to you. The [diagnostic tests below](#diagnose) tell you whether your project is affected.

I ran everything here on December 23, 2026, on macOS 27.2.1 (Apple M2) with Java 21.0.1 and Maven 3.10.0. Anything I only read in source code or documentation is marked as such.

## Cause: Boot judged the secondary pool by the primary one

When a transaction starts, Hibernate normally borrows a connection, remembers its current auto-commit value, and calls `setAutoCommit(false)`. If auto-commit was on, Hibernate restores it after the transaction. If the pool already hands out connections with auto-commit off, that work is unnecessary. The property that tells Hibernate so is `hibernate.connection.provider_disables_autocommit`. I will call it **the flag**.

When the flag is `true`, Hibernate skips these steps and does not even borrow a connection until the first SQL statement needs one. The catch is that it will not notice if auto-commit is actually on. The [comment in Hibernate's source](https://github.com/hibernate/hibernate-orm/blob/7.4.15/hibernate-core/src/main/java/org/hibernate/cfg/JdbcSettings.java) warns that SQL may then run outside any transaction.

Spring Boot sets the flag automatically when a pool has auto-commit off. Before the fix, however, it only looked at the primary pool, no matter which DataSource you passed to the builder. [Pull request #52824](https://github.com/spring-projects/spring-boot/pull/52824) makes it check the DataSource it was given.

![When building the secondary EntityManagerFactory, 4.2.0 checks the primary pool and 4.2.1 checks the pool it was given. If auto-commit is on, no flag is set, and Hibernate borrows a connection and calls setAutoCommit(false) when the transaction begins, so 0 rows remain after rollback. If it is off, the flag is set to true and Hibernate does not check auto-commit. If auto-commit is also off on the connection, 0 rows remain after rollback. If it is on, the INSERT commits at once and 1 row remains after rollback. H2 throws no exception; PostgreSQL and MySQL do.](/assets/img/architecture/2026-12-23-multi-datasource-autocommit-en.svg)

The diagram follows the secondary `EntityManagerFactory`. With the primary pool off and the secondary pool on, 4.2.0 goes all the way down the left side.

## The project

You need JDK 21 and Maven. Create the files below in an empty folder. The database is in-memory H2; the PostgreSQL and MySQL drivers are only for the comparison later. The Spring Boot version is a property so that you can change it on the command line.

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

`src/main/java/demo/App.java` builds both `main` and `audit` with the one injected builder and gives each its own transaction manager. `app.audit.flag` is only used later, to try out a workaround.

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

`src/main/java/demo/RollbackLab.java` starts a fresh application for each of the four pool combinations, inserts and flushes a row, then rolls back. It counts rows on a separate connection. It also commits one row to check that normal saves work.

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

## Result: only one of the four combinations leaves a row

```sh
mvn -q compile exec:java
mvn -q -Dspring-boot.version=4.2.1 compile exec:java
```

Actual output on 4.2.0:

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

The columns mean:

- `main/audit`: the auto-commit setting of the two pools
- `unit`, `tx`: the side the row was written to, and the transaction manager used
- `flag`: the flag passed to Hibernate; `null` means it was not set
- `held`: connections borrowed from that pool right after the transaction began, before any SQL
- `autoCommit`: the connection's real auto-commit value, read inside the transaction
- `visible`: rows another connection could see before the rollback
- `rollback`, `commit`: rows left at the end from the rolled-back and the committed insert

The problem is the `false/true  audit  audit` line. Auto-commit was `true` inside a transaction, and another connection could already see the row before the rollback. In other words, the flushed INSERT had already been committed.

**This is not the result of picking the wrong transaction manager.** That line used the `audit` manager. The next line uses the `main` manager on purpose, and the symptom is different: the flush throws `TransactionRequiredException` and no row remains.

On 4.2.1, only these three lines changed:

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  null   1     false       0        0         1
false/true   audit  main   null   0     -           -        0         0
true/false   audit  audit  true   0     false       0        0         1
```

| Pool auto-commit (primary / secondary) | Secondary flag, 4.2.0 | After rollback, 4.2.0 | Secondary flag, 4.2.1 | After rollback, 4.2.1 |
| --- | --- | ---: | --- | ---: |
| off / off | `true` | 0 | `true` | 0 |
| **off / on** | **`true`** | **1** | not set | 0 |
| on / off | not set | 0 | `true` | 0 |
| on / on | not set | 0 | not set | 0 |

The opposite combination, on / off, leaves no row. Instead, 4.2.0 misses a flag it could have set for the secondary pool, so a connection is borrowed as soon as the transaction begins, even with no SQL (`held` is 1). On 4.2.1 it is 0. That difference affects how long connections are held, not your data.

The two releases also ship different Hibernate versions. So I ran 4.2.1 with only the `spring-boot-hibernate` module put back to 4.2.0, and the problem returned. That places the cause in this module.

## On PostgreSQL and MySQL, commits fail too

These commands run the same code on PostgreSQL:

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

Actual output for the off / on combination with the `audit` manager:

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  true   0     true        1        1         1
  rollback: JpaSystemException <- Cannot rollback when autoCommit is enabled.
  commit:   JpaSystemException <- Cannot commit when autoCommit is enabled.
```

The driver may translate these messages, depending on the JVM's language setting. I ran this with `MAVEN_OPTS=-Duser.language=en`.

The row stays, as on H2, but the driver refuses to roll back or commit a connection that has auto-commit on, so you get exceptions. Notice that the `commit` column is 1. **The application sees a failed commit, but the row is already saved.** Retrying on this exception can create duplicates.

I also ran it on MySQL 8.1.0, changing only the connection settings. The row stayed in the same way, and the messages were `Can't call rollback when autocommit=true` and `Can't call commit when autocommit=true`. Both databases behaved correctly on 4.2.1.

So with these databases you will probably notice early, because normal saves throw as well. H2 gives no signal at all; you have to count the rows after a rollback or check auto-commit inside the transaction.

## Versions I checked

I ran the same code on H2, changing only the version.

| Release line | Row left behind | Correct |
| --- | --- | --- |
| 4.2 | 4.2.0 | 4.2.1 |
| 4.1 | 4.1.3 | 4.1.4 |
| 4.0 | 4.0.10 | 4.0.11 |
| 3.5 | 3.5.16 | none confirmed |

3.5.16 has the problem too. As of December 23 it was the last open-source 3.5 release, so if you use it you need one of the workarounds below. I did not check the commercial 3.5 patches. To run the lab on 3.5, change the import in `App.java` to `org.springframework.boot.orm.jpa.EntityManagerFactoryBuilder`. I did not run versions that are not in the table.

The [multiple EntityManagerFactory example in the official docs](https://docs.spring.io/spring-boot/how-to/data-access.html#howto.data-access.use-multiple-entity-managers) creates its own builder instead of injecting the auto-configured one. When I switched the secondary builder to that style on 4.2.0, the flag was not set and none of the four combinations left a row.

## How to fix it

**1. Upgrade.** Moving to 4.0.11, 4.1.4, 4.2.1, or later is the simplest fix. In the off / on combination, the secondary side now borrows a connection when a transaction begins.

**2. If you cannot upgrade, set the flag to `false` on the secondary side.** A property you set yourself takes precedence over the one Boot adds. In `App.java`, this is the relevant part:

```java
return builder.dataSource(dataSource).packages(Note.class).persistenceUnit("audit")
        .properties(Map.of("hibernate.connection.provider_disables_autocommit", "false"))
        .build();
```

In the lab, an option turns it on:

```sh
mvn -q compile exec:java -Dexec.args="--app.audit.flag=false"
```

This brought the count to 0 on both 4.2.0 and 3.5.16. The primary side is unchanged.

**3. If you can only change configuration files, set the flag to `false` globally.** All four combinations were correct on 4.2.0. The cost is that the primary side also borrows a connection as soon as a transaction begins.

```properties
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=false
```

**4. Use the same auto-commit setting in both pools.** Both off and both on were correct. Before you turn it off in the secondary pool, check for JDBC code that uses that pool without a transaction. When I ran `JdbcTemplate.update()` without a transaction on a HikariCP pool with auto-commit off, it returned 1, but the row was gone when I queried again.

**Setting the flag to `true` globally, on the other hand, defeats the upgrade.** If you added the line below to borrow connections later, remove it. Even on 4.2.1, every pool with auto-commit on left a row behind, primary or secondary.

```properties
# Do not set this unless every pool has auto-commit off.
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=true
```

<a id="diagnose"></a>

## Check your own project

The first test does not need to know your entities and writes no data itself. It opens a transaction on every `EntityManagerFactory` and checks that auto-commit is off on the connection. Change the package name and add it as `src/test/java/demo/AutoCommitCheckTest.java`. It starts your whole application, so run it against a test database too.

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

The second test checks whether a row really stays. Replace the names of the manager, DataSource, and persistence unit, plus the entity and table, with your own. A failure leaves a row behind, so run it only against a test database. This is `src/test/java/demo/AuditRollbackTest.java`.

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

Both failed on 4.2.0. Actual output from the summary:

```text
[ERROR] Failures:
[ERROR]   AuditRollbackTest.rollbackRemovesFlushedRow:43 [rows left after rollback]
expected: 0
 but was: 1
[ERROR]   AutoCommitCheckTest.everyTransactionTurnsAutoCommitOff:38 [auto-commit is still on inside a transaction]
Expecting empty but was: ["auditEntityManagerFactory"]
[ERROR] Tests run: 2, Failures: 2, Errors: 0, Skipped: 0
```

Both passed on 4.2.1, and on 4.2.0 with the flag explicitly set to `false`. Both failed on 4.2.1 with the global flag set to `true`, so they catch that misconfiguration too. On PostgreSQL with 4.2.0, the first test failed with the same message, and the second failed on the rollback exception before it could count rows.

Two caveats:

- **The pool settings must match production.** If your test profile replaces the pool or uses a different auto-commit value, the tests will miss the problem.
- **They do not work as is with JTA.** The first test opens the `EntityManager` transaction directly.

If a test fails, look at the data you have already stored as well. The fix only corrects future rollbacks. For how entity changes turn into SQL at flush time, see [Spring Data JPA vs. MyBatis vs. Spring Data JDBC](/en/posts/2026-12-03-jpa-mybatis-jdbc-comparison/).

I did not test pools other than HikariCP, JTA, or DataSources that wrap a pool. If you ran the PostgreSQL part, remove the container.

```sh
docker stop autocommit-pg
```
