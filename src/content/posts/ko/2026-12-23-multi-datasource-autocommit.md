---
{
  "language": "ko",
  "translationKey": "2026-12-23-multi-datasource-autocommit",
  "routeSlug": "2026-12-23-multi-datasource-autocommit",
  "title": "트랜잭션을 롤백했는데 행이 남아 있다: Spring Boot 다중 DataSource와 auto-commit 함정",
  "description": "Spring Boot 4.2.0에서 주 풀의 auto-commit만 끄면 보조 DB의 INSERT가 롤백 뒤에도 남는 조건을 재현합니다. 풀 설정 네 조합과 수정 버전, H2·PostgreSQL·MySQL을 비교하고 대처법과 진단 테스트를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2), Java 21.0.1, Maven 3.10.0에서 Spring Boot 3.5.16, 4.0.10, 4.0.11, 4.1.3, 4.1.4, 4.2.0, 4.2.1을 H2로 실행했습니다. PostgreSQL 19.0과 MySQL 8.1.0은 4.2.0과 4.2.1에서 실행했습니다. HikariCP 외의 풀, JTA, 풀을 감싼 DataSource는 시험하지 않았습니다.",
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

보조 데이터베이스에 넣은 행을 롤백했는데 그대로 남아 있다면, 트랜잭션 관리자만 의심할 일이 아닙니다. Spring Boot 4.2.0에서 **주 풀의 auto-commit은 끄고 보조 풀은 켠 채, 자동 구성된 `EntityManagerFactoryBuilder`로 두 `EntityManagerFactory`를 만들면** 보조 쪽 INSERT가 롤백 뒤에도 남았습니다. H2에서는 예외도 나지 않았습니다.

다중 DataSource가 모두 위험한 것은 아닙니다. 풀 설정 네 조합 중 이 하나에서만 행이 남았고, 2026년 12월 18일에 나온 4.0.11, 4.1.4, 4.2.1에서는 같은 코드가 정상으로 롤백됐습니다. 바로 업그레이드할 수 없다면 보조 `EntityManagerFactory`에 속성 하나를 명시하면 됩니다.

HikariCP의 auto-commit 기본값은 켜짐입니다. 주 풀에서 끈 적이 없고 뒤에서 설명할 플래그도 직접 넣지 않았다면 이 조건에 해당하지 않습니다. 자기 프로젝트가 해당하는지는 [아래 진단 테스트](#diagnose)로 확인할 수 있습니다.

결과는 2026년 12월 23일 macOS 27.2.1(Apple M2), Java 21.0.1, Maven 3.10.0에서 직접 실행한 것입니다. 소스나 문서로만 확인한 내용은 따로 밝혔습니다.

## 원인: 주 풀을 보고 보조 풀의 상태를 짐작했다

Hibernate는 트랜잭션을 시작할 때 보통 연결을 빌려 현재 auto-commit 값을 기억해 두고 `setAutoCommit(false)`를 호출합니다. 원래 켜져 있었다면 트랜잭션이 끝난 뒤 되돌립니다. 풀이 이미 auto-commit을 꺼서 준다면 이 과정이 필요 없습니다. 그 사실을 알리는 속성이 `hibernate.connection.provider_disables_autocommit`입니다. 이 글에서는 **플래그**라고 부르겠습니다.

플래그가 `true`이면 Hibernate는 이 과정을 건너뛰고, 첫 SQL이 필요할 때까지 연결도 빌리지 않습니다. 대신 실제로는 켜져 있어도 알아채지 못합니다. [Hibernate 소스의 설명](https://github.com/hibernate/hibernate-orm/blob/7.4.15/hibernate-core/src/main/java/org/hibernate/cfg/JdbcSettings.java)도 이 경우 SQL이 트랜잭션 밖에서 실행될 수 있다고 경고합니다.

Spring Boot는 풀의 auto-commit이 꺼져 있으면 플래그를 자동으로 넣습니다. 그런데 수정 전 버전은 빌더에 어떤 DataSource를 넘기든 주 풀만 확인했습니다. [수정 PR #52824](https://github.com/spring-projects/spring-boot/pull/52824)는 넘겨받은 DataSource를 확인하도록 바꿨습니다.

![보조 EntityManagerFactory를 만들 때 4.2.0은 주 풀을, 4.2.1은 전달받은 풀을 확인한다. auto-commit이 켜져 있으면 플래그를 넣지 않고, 트랜잭션을 시작할 때 연결을 빌려 setAutoCommit(false)를 호출하므로 롤백 뒤 행은 0개다. 꺼져 있으면 플래그를 true로 넣고 Hibernate는 auto-commit을 확인하지 않는다. 연결의 auto-commit도 꺼져 있으면 롤백 뒤 행은 0개다. 켜져 있으면 INSERT가 바로 커밋되어 롤백 뒤에도 행이 1개 남는다. H2는 예외가 없고 PostgreSQL과 MySQL은 예외가 난다.](/assets/img/architecture/2026-12-23-multi-datasource-autocommit-ko.svg)

그림은 보조 `EntityManagerFactory`의 흐름입니다. 주 풀은 끄고 보조 풀은 켜 두면 4.2.0은 왼쪽 길을 끝까지 내려갑니다.

## 재현 프로젝트

JDK 21과 Maven이 필요합니다. 빈 폴더에 아래 파일을 만듭니다. DB는 메모리에서 도는 H2이고, PostgreSQL과 MySQL 드라이버는 뒤의 비교에만 씁니다. Spring Boot 버전은 명령줄에서 바꿀 수 있게 속성으로 뺐습니다.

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

`src/main/java/demo/App.java`는 주입받은 빌더 하나로 `main`과 `audit`을 만들고, 트랜잭션 관리자도 각각 연결합니다. `app.audit.flag`는 뒤에서 대처 방법을 시험할 때만 씁니다.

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

`src/main/java/demo/RollbackLab.java`는 풀 설정 네 조합마다 애플리케이션을 새로 띄우고, 행을 넣어 flush한 뒤 롤백합니다. 행 수는 별도 연결로 셉니다. 커밋할 행도 하나 넣어 정상 동작을 함께 확인합니다.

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

## 결과: 네 조합 중 하나에서만 남는다

```sh
mvn -q compile exec:java
mvn -q -Dspring-boot.version=4.2.1 compile exec:java
```

4.2.0의 실제 출력입니다.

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

열의 뜻은 다음과 같습니다.

- `main/audit`: 두 풀의 auto-commit 설정
- `unit`, `tx`: 행을 넣은 쪽과 사용한 트랜잭션 관리자
- `flag`: Hibernate에 전달된 플래그. `null`이면 넣지 않은 것
- `held`: 트랜잭션 시작 직후, SQL을 보내기 전에 해당 풀에서 빌린 연결 수
- `autoCommit`: 트랜잭션 안에서 읽은 연결의 실제 auto-commit
- `visible`: 롤백하기 전에 다른 연결에서 보인 행 수
- `rollback`, `commit`: 롤백한 행과 커밋한 행이 끝난 뒤 남은 수

문제가 된 줄은 `false/true  audit  audit`입니다. 트랜잭션 안인데도 auto-commit이 `true`였고, 롤백하기 전부터 다른 연결에서 행이 보였습니다. flush한 INSERT가 이미 커밋됐다는 뜻입니다.

**트랜잭션 관리자를 잘못 고른 결과가 아닙니다.** 이 줄은 `audit`의 관리자를 썼습니다. 바로 아래 줄에서 일부러 `main`의 관리자를 쓰면 증상이 다릅니다. flush에서 `TransactionRequiredException`이 나고 행은 남지 않습니다.

4.2.1에서는 다음 세 줄만 달라졌습니다.

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  null   1     false       0        0         1
false/true   audit  main   null   0     -           -        0         0
true/false   audit  audit  true   0     false       0        0         1
```

| 풀의 auto-commit(주/보조) | 4.2.0 보조 쪽 플래그 | 4.2.0 롤백 뒤 | 4.2.1 보조 쪽 플래그 | 4.2.1 롤백 뒤 |
| --- | --- | ---: | --- | ---: |
| 끔 / 끔 | `true` | 0 | `true` | 0 |
| **끔 / 켬** | **`true`** | **1** | 없음 | 0 |
| 켬 / 끔 | 없음 | 0 | `true` | 0 |
| 켬 / 켬 | 없음 | 0 | 없음 | 0 |

반대 조합인 켬 / 끔에서는 행이 남지 않습니다. 대신 4.2.0은 보조 풀에 넣을 수 있는 플래그를 빠뜨려, SQL이 없어도 트랜잭션을 시작하자마자 연결을 빌립니다(`held`가 1). 4.2.1에서는 0이 됩니다. 데이터가 아니라 연결 점유 시간에 영향을 주는 차이입니다.

두 버전은 Hibernate 버전도 다릅니다. 그래서 4.2.1에서 `spring-boot-hibernate` 모듈만 4.2.0으로 되돌려 봤고, 문제가 다시 나타났습니다. 원인이 이 모듈에 있다는 뜻입니다.

## PostgreSQL과 MySQL에서는 커밋도 실패한다

PostgreSQL에서 같은 코드를 실행하는 명령입니다.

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

끔 / 켬 조합에서 `audit` 관리자를 쓴 부분의 실제 출력입니다.

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  true   0     true        1        1         1
  rollback: JpaSystemException <- Cannot rollback when autoCommit is enabled.
  commit:   JpaSystemException <- Cannot commit when autoCommit is enabled.
```

드라이버 메시지는 JVM 언어 설정에 따라 번역되어 나올 수 있습니다. 위 출력은 `MAVEN_OPTS=-Duser.language=en`으로 실행한 결과입니다.

행이 남는 것은 H2와 같지만, 드라이버가 auto-commit이 켜진 연결의 롤백과 커밋을 거부해 예외가 납니다. `commit` 열이 1인 점도 눈여겨봐야 합니다. **애플리케이션은 커밋 실패로 알지만 행은 이미 저장돼 있습니다.** 이 예외를 보고 재시도하면 중복이 생길 수 있습니다.

MySQL 8.1.0에서도 접속 정보만 바꿔 실행했습니다. 행이 똑같이 남았고, 메시지는 `Can't call rollback when autocommit=true`와 `Can't call commit when autocommit=true`였습니다. 두 DB 모두 4.2.1에서는 정상이었습니다.

그러니 이런 DB를 쓴다면 정상 저장에서도 예외가 나므로 일찍 드러날 가능성이 큽니다. H2에서는 아무 신호가 없으므로 롤백 뒤의 행을 세거나 트랜잭션 안의 auto-commit 값을 확인해야 합니다.

## 어느 버전에서 확인했나

같은 코드를 H2에서 버전만 바꿔 실행했습니다.

| 계열 | 행이 남은 버전 | 정상인 버전 |
| --- | --- | --- |
| 4.2 | 4.2.0 | 4.2.1 |
| 4.1 | 4.1.3 | 4.1.4 |
| 4.0 | 4.0.10 | 4.0.11 |
| 3.5 | 3.5.16 | 확인된 버전 없음 |

3.5.16에서도 재현됩니다. 12월 23일 기준 3.5 계열의 마지막 오픈소스 릴리스이므로, 이 버전을 쓴다면 아래 대처가 필요합니다. 상용 지원용 3.5 패치는 확인하지 않았습니다. 3.5에서 실행하려면 `App.java`의 import를 `org.springframework.boot.orm.jpa.EntityManagerFactoryBuilder`로 바꾸세요. 표에 없는 버전은 실행하지 않았습니다.

[공식 문서의 다중 EntityManagerFactory 예제](https://docs.spring.io/spring-boot/how-to/data-access.html#howto.data-access.use-multiple-entity-managers)는 자동 구성된 빌더를 주입받지 않고 새로 만듭니다. 4.2.0에서 보조 쪽 빌더를 이 방식으로 바꾸니 플래그가 들어가지 않았고, 네 조합 모두 행이 남지 않았습니다.

## 고치는 방법

**1. 업그레이드합니다.** 4.0.11, 4.1.4, 4.2.1 이상이 가장 단순한 해결책입니다. 끔 / 켬 조합의 보조 쪽은 이제 트랜잭션을 시작할 때 연결을 빌립니다.

**2. 업그레이드할 수 없다면 보조 쪽에 플래그를 `false`로 명시합니다.** 직접 넣은 속성이 Boot가 넣은 값보다 우선합니다. `App.java`에서는 다음 부분입니다.

```java
return builder.dataSource(dataSource).packages(Note.class).persistenceUnit("audit")
        .properties(Map.of("hibernate.connection.provider_disables_autocommit", "false"))
        .build();
```

실습에서는 옵션으로 켤 수 있습니다.

```sh
mvn -q compile exec:java -Dexec.args="--app.audit.flag=false"
```

4.2.0과 3.5.16에서 모두 행이 0개가 됐습니다. 주 쪽 설정은 바뀌지 않습니다.

**3. 설정 파일만 고칠 수 있다면 플래그를 전체에 `false`로 둡니다.** 4.2.0의 네 조합 모두 정상이었습니다. 다만 주 쪽도 트랜잭션을 시작하자마자 연결을 빌리게 됩니다.

```properties
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=false
```

**4. 두 풀의 auto-commit을 통일합니다.** 둘 다 끄거나 둘 다 켜도 정상이었습니다. 단, 보조 풀을 끄기 전에 그 풀을 트랜잭션 없이 쓰는 JDBC 코드가 있는지 확인하세요. auto-commit을 끈 HikariCP 풀에서 트랜잭션 없이 `JdbcTemplate.update()`를 실행해 보니, 1을 반환했지만 다시 조회하면 행이 없었습니다.

**반대로 플래그를 전체에 `true`로 두면 업그레이드해도 소용없습니다.** 연결을 늦게 빌리려고 아래처럼 직접 설정했다면 지우세요. 4.2.1에서도 auto-commit이 켜진 풀은 주·보조를 가리지 않고 행이 남았습니다.

```properties
# Do not set this unless every pool has auto-commit off.
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=true
```

<a id="diagnose"></a>

## 내 프로젝트 진단하기

첫 번째 테스트는 엔티티 이름을 몰라도 되고 데이터를 직접 쓰지도 않습니다. 모든 `EntityManagerFactory`에서 트랜잭션을 열어 연결의 auto-commit이 꺼졌는지 확인합니다. 패키지 이름만 바꿔 `src/test/java/demo/AutoCommitCheckTest.java`로 넣으세요. 애플리케이션 전체가 시작되므로 이 테스트도 테스트용 DB에서 실행해야 합니다.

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

두 번째는 행이 실제로 남는지 보는 테스트입니다. 관리자, DataSource, 영속성 유닛의 이름과 엔티티, 테이블을 자기 것으로 바꿉니다. 실패하면 행이 남으므로 테스트용 DB에서만 실행하세요. `src/test/java/demo/AuditRollbackTest.java`입니다.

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

4.2.0에서는 둘 다 실패했습니다. 요약 부분의 실제 출력입니다.

```text
[ERROR] Failures:
[ERROR]   AuditRollbackTest.rollbackRemovesFlushedRow:43 [rows left after rollback]
expected: 0
 but was: 1
[ERROR]   AutoCommitCheckTest.everyTransactionTurnsAutoCommitOff:38 [auto-commit is still on inside a transaction]
Expecting empty but was: ["auditEntityManagerFactory"]
[ERROR] Tests run: 2, Failures: 2, Errors: 0, Skipped: 0
```

4.2.1과, 플래그를 `false`로 명시한 4.2.0에서는 둘 다 통과했습니다. 전체 플래그를 `true`로 둔 4.2.1은 둘 다 실패해, 잘못된 직접 설정도 잡아냈습니다. PostgreSQL의 4.2.0에서는 첫 테스트가 같은 메시지로 실패했고, 두 번째는 행을 세기 전에 롤백 예외로 실패했습니다.

주의할 점은 두 가지입니다.

- **풀 설정이 운영과 같아야 합니다.** 테스트 프로필이 풀을 바꾸거나 auto-commit을 다르게 두면 문제를 놓칩니다.
- **JTA 구성에는 그대로 쓸 수 없습니다.** 첫 테스트는 `EntityManager`의 트랜잭션을 직접 엽니다.

실패했다면 이미 저장된 데이터도 살펴보세요. 수정은 앞으로의 롤백만 바로잡습니다. 엔티티 변경이 flush 때 SQL로 반영되는 방식은 [Spring Data JPA, MyBatis, Spring Data JDBC 비교](/ko/posts/2026-12-03-jpa-mybatis-jdbc-comparison/)에서 다뤘습니다.

HikariCP가 아닌 풀, JTA, 풀을 감싼 DataSource는 시험하지 않았습니다. PostgreSQL 실습을 했다면 컨테이너를 지웁니다.

```sh
docker stop autocommit-pg
```
