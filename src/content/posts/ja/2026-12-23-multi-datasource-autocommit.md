---
{
  "language": "ja",
  "translationKey": "2026-12-23-multi-datasource-autocommit",
  "routeSlug": "2026-12-23-multi-datasource-autocommit",
  "title": "トランザクションをロールバックしたのに行が残る：Spring Boot の複数 DataSource と auto-commit の落とし穴",
  "description": "Spring Boot 4.2.0 で主プールの auto-commit だけをオフにすると、副 DB への INSERT がロールバック後も残る条件を再現します。プール設定 4 通りと修正版、H2・PostgreSQL・MySQL を比較し、回避策と診断テストを紹介します。",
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
  "reviewScope": "macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 で、Spring Boot 3.5.16、4.0.10、4.0.11、4.1.3、4.1.4、4.2.0、4.2.1 を H2 で実行しました。PostgreSQL 19.0 と MySQL 8.1.0 は 4.2.0 と 4.2.1 で実行しました。HikariCP 以外のプール、JTA、プールをラップした DataSource は試していません。",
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

副データベースへの INSERT をロールバックしたのに行が残っている。そんなとき、疑うべきなのはトランザクションマネージャーだけではありません。Spring Boot 4.2.0 で、**主プールの auto-commit をオフ、副プールをオンにし、自動構成された `EntityManagerFactoryBuilder` で 2 つの `EntityManagerFactory` を作る**と、副側の INSERT がロールバック後も残りました。H2 では例外も出ませんでした。

複数の DataSource を使う構成がすべて危険なわけではありません。プール設定の 4 通りのうち行が残ったのはこの 1 通りだけで、2026 年 12 月 18 日に公開された 4.0.11、4.1.4、4.2.1 では同じコードが正しくロールバックされました。すぐにアップグレードできない場合は、副側の `EntityManagerFactory` にプロパティを 1 つ明示すれば回避できます。

HikariCP の auto-commit は既定でオンです。主プールでオフにしておらず、後述のフラグも自分で設定していなければ、この条件には当てはまりません。自分のプロジェクトが該当するかどうかは、[後半の診断テスト](#diagnose)で確認できます。

結果はすべて 2026 年 12 月 23 日に、macOS 27.2.1（Apple M2）、Java 21.0.1、Maven 3.10.0 で実行して得たものです。ソースやドキュメントで確認しただけの内容は、そのつど明記します。

## 原因：主プールを見て副プールの状態を判断していた

Hibernate は通常、トランザクションの開始時に接続を借りて現在の auto-commit の値を控え、`setAutoCommit(false)` を呼びます。もともとオンだった場合は、トランザクションの終了後に元へ戻します。プールが最初からオフの接続を渡すなら、この処理は不要です。それを Hibernate に伝えるプロパティが `hibernate.connection.provider_disables_autocommit` です。この記事では**フラグ**と呼びます。

フラグが `true` だと、Hibernate はこの処理を省き、最初の SQL が必要になるまで接続も借りません。その代わり、実際には auto-commit がオンでも気づけません。[Hibernate のソースの説明](https://github.com/hibernate/hibernate-orm/blob/7.4.15/hibernate-core/src/main/java/org/hibernate/cfg/JdbcSettings.java)にも、その場合は SQL がトランザクションの外で実行されるおそれがあると書かれています。

Spring Boot は、プールの auto-commit がオフならフラグを自動で設定します。ところが修正前のバージョンは、ビルダーにどの DataSource を渡しても主プールしか確認していませんでした。[修正 PR #52824](https://github.com/spring-projects/spring-boot/pull/52824) で、渡された DataSource を確認するようになりました。

![副側の EntityManagerFactory を作るとき、4.2.0 は主プールを、4.2.1 は渡されたプールを確認する。auto-commit がオンならフラグは設定されず、トランザクション開始時に接続を借りて setAutoCommit(false) を呼ぶため、ロールバック後の行は 0 行になる。オフならフラグが true になり、Hibernate は auto-commit を確認しない。接続の auto-commit もオフなら、ロールバック後の行は 0 行になる。オンなら INSERT が即コミットされ、ロールバック後も 1 行残る。H2 では例外が出ず、PostgreSQL と MySQL では例外が出る。](/assets/img/architecture/2026-12-23-multi-datasource-autocommit-ja.svg)

図は副側の `EntityManagerFactory` の流れです。主プールがオフ、副プールがオンのとき、4.2.0 は左側を最後まで進みます。

## 再現用プロジェクト

JDK 21 と Maven が必要です。空のフォルダーに次のファイルを作ります。DB はメモリー上で動く H2 で、PostgreSQL と MySQL のドライバーは後の比較でだけ使います。Spring Boot のバージョンは、コマンドラインで変えられるようにプロパティにしています。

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

`src/main/java/demo/App.java` は、注入された 1 つのビルダーで `main` と `audit` を作り、トランザクションマネージャーもそれぞれに用意します。`app.audit.flag` は、後で回避策を試すときにだけ使います。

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

`src/main/java/demo/RollbackLab.java` は、プール設定の 4 通りごとにアプリケーションを起動し直し、行を入れて flush してからロールバックします。行数は別の接続で数えます。通常の保存も確認できるよう、コミットする行も 1 つ入れます。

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

## 結果：行が残るのは 4 通りのうち 1 つだけ

```sh
mvn -q compile exec:java
mvn -q -Dspring-boot.version=4.2.1 compile exec:java
```

4.2.0 の実際の出力です。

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

各列の意味は次のとおりです。

- `main/audit`：2 つのプールの auto-commit 設定
- `unit`、`tx`：行を書いた側と、使ったトランザクションマネージャー
- `flag`：Hibernate に渡されたフラグ。`null` は未設定
- `held`：トランザクション開始直後、SQL を送る前にそのプールから借りていた接続数
- `autoCommit`：トランザクション内で読み取った、接続の実際の auto-commit
- `visible`：ロールバック前に別の接続から見えた行数
- `rollback`、`commit`：ロールバックした行とコミットした行のうち、最後に残った数

問題は `false/true  audit  audit` の行です。トランザクション内なのに auto-commit が `true` で、ロールバックする前から別の接続に行が見えていました。flush した INSERT がすでにコミットされていたということです。

**トランザクションマネージャーの選び間違いではありません。** この行では `audit` のマネージャーを使っています。すぐ下の行ではわざと `main` のマネージャーを使いましたが、症状は異なります。flush で `TransactionRequiredException` が発生し、行は残りません。

4.2.1 で変わったのは次の 3 行だけです。

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  null   1     false       0        0         1
false/true   audit  main   null   0     -           -        0         0
true/false   audit  audit  true   0     false       0        0         1
```

| プールの auto-commit（主 / 副） | 4.2.0 の副側フラグ | 4.2.0 ロールバック後 | 4.2.1 の副側フラグ | 4.2.1 ロールバック後 |
| --- | --- | ---: | --- | ---: |
| オフ / オフ | `true` | 0 | `true` | 0 |
| **オフ / オン** | **`true`** | **1** | なし | 0 |
| オン / オフ | なし | 0 | `true` | 0 |
| オン / オン | なし | 0 | なし | 0 |

逆の組み合わせであるオン / オフでは、行は残りません。その代わり、4.2.0 は副プールに設定できるはずのフラグを設定しないため、SQL がなくてもトランザクションを始めた時点で接続を借ります（`held` が 1）。4.2.1 では 0 になります。影響するのはデータではなく、接続を占有する時間です。

2 つのバージョンでは Hibernate のバージョンも異なります。そこで 4.2.1 のまま `spring-boot-hibernate` モジュールだけを 4.2.0 に戻したところ、問題が再び現れました。原因はこのモジュールにあります。

## PostgreSQL と MySQL ではコミットも失敗する

同じコードを PostgreSQL で実行するコマンドです。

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

オフ / オンの組み合わせで `audit` のマネージャーを使った部分の実際の出力です。

```text
main/audit   unit   tx     flag   held  autoCommit  visible  rollback  commit
false/true   audit  audit  true   0     true        1        1         1
  rollback: JpaSystemException <- Cannot rollback when autoCommit is enabled.
  commit:   JpaSystemException <- Cannot commit when autoCommit is enabled.
```

ドライバーのメッセージは、JVM の言語設定によって翻訳されて表示されることがあります。上の出力は `MAVEN_OPTS=-Duser.language=en` で実行した結果です。

行が残るのは H2 と同じですが、auto-commit がオンの接続ではドライバーがロールバックとコミットを拒否するため、例外が発生します。`commit` 列が 1 である点にも注意してください。**アプリケーションからはコミット失敗に見えますが、行はすでに保存されています。** この例外を受けて再試行すると、重複が生じるおそれがあります。

MySQL 8.1.0 でも接続情報だけを変えて実行しました。同じように行が残り、メッセージは `Can't call rollback when autocommit=true` と `Can't call commit when autocommit=true` でした。どちらの DB も 4.2.1 では正常でした。

そのため、これらの DB では通常の保存でも例外が出て、早い段階で気づく可能性が高いでしょう。H2 では何の兆候も出ないので、ロールバック後の行を数えるか、トランザクション内の auto-commit を確認する必要があります。

## 確認したバージョン

同じコードを H2 で、バージョンだけを変えて実行しました。

| 系列 | 行が残ったバージョン | 正常なバージョン |
| --- | --- | --- |
| 4.2 | 4.2.0 | 4.2.1 |
| 4.1 | 4.1.3 | 4.1.4 |
| 4.0 | 4.0.10 | 4.0.11 |
| 3.5 | 3.5.16 | 確認できたものなし |

3.5.16 でも再現します。12 月 23 日時点で 3.5 系最後のオープンソース版なので、このバージョンを使う場合は以下の回避策が必要です。商用サポート向けの 3.5 系パッチは確認していません。3.5 で実行するには、`App.java` の import を `org.springframework.boot.orm.jpa.EntityManagerFactoryBuilder` に変えてください。表にないバージョンは実行していません。

[公式ドキュメントの複数 EntityManagerFactory の例](https://docs.spring.io/spring-boot/how-to/data-access.html#howto.data-access.use-multiple-entity-managers)は、自動構成されたビルダーを注入せず、新しく作ります。4.2.0 で副側のビルダーをこの方式に変えると、フラグは設定されず、4 通りとも行は残りませんでした。

## 直し方

**1. アップグレードします。** 4.0.11、4.1.4、4.2.1 以降にするのが最も簡単です。オフ / オンの組み合わせでは、副側がトランザクション開始時に接続を借りるようになります。

**2. アップグレードできないなら、副側のフラグを `false` と明示します。** 自分で設定したプロパティは、Boot が入れる値より優先されます。`App.java` では次の部分です。

```java
return builder.dataSource(dataSource).packages(Note.class).persistenceUnit("audit")
        .properties(Map.of("hibernate.connection.provider_disables_autocommit", "false"))
        .build();
```

このサンプルではオプションで指定できます。

```sh
mvn -q compile exec:java -Dexec.args="--app.audit.flag=false"
```

4.2.0 と 3.5.16 のどちらでも 0 行になりました。主側の設定は変わりません。

**3. 設定ファイルしか変えられないなら、フラグを全体で `false` にします。** 4.2.0 の 4 通りすべてで正常でした。ただし、主側もトランザクションを始めた時点で接続を借りるようになります。

```properties
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=false
```

**4. 2 つのプールの auto-commit をそろえます。** 両方オフでも両方オンでも正常でした。ただし副プールをオフにする前に、そのプールをトランザクションなしで使う JDBC コードがないか確認してください。auto-commit をオフにした HikariCP プールで、トランザクションなしに `JdbcTemplate.update()` を実行したところ、戻り値は 1 でしたが、もう一度検索すると行はありませんでした。

**逆に、フラグを全体で `true` にしていると、アップグレードしても直りません。** 接続を借りるのを遅らせる目的で次のように設定しているなら、削除してください。4.2.1 でも、auto-commit がオンのプールでは主・副を問わず行が残りました。

```properties
# Do not set this unless every pool has auto-commit off.
spring.jpa.properties.hibernate.connection.provider_disables_autocommit=true
```

<a id="diagnose"></a>

## 自分のプロジェクトを診断する

1 つ目のテストは、エンティティ名を知らなくても使え、自分ではデータを書き込みません。すべての `EntityManagerFactory` でトランザクションを開き、接続の auto-commit がオフになったかを確認します。パッケージ名を変えて `src/test/java/demo/AutoCommitCheckTest.java` として追加してください。アプリケーション全体が起動するので、このテストもテスト用の DB で実行します。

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

2 つ目は、行が実際に残るかどうかを見るテストです。マネージャー、DataSource、永続性ユニットの名前と、エンティティ、テーブルを自分のものに置き換えます。失敗すると行が残るので、テスト用の DB でだけ実行してください。ファイルは `src/test/java/demo/AuditRollbackTest.java` です。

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

4.2.0 では両方とも失敗しました。要約部分の実際の出力です。

```text
[ERROR] Failures:
[ERROR]   AuditRollbackTest.rollbackRemovesFlushedRow:43 [rows left after rollback]
expected: 0
 but was: 1
[ERROR]   AutoCommitCheckTest.everyTransactionTurnsAutoCommitOff:38 [auto-commit is still on inside a transaction]
Expecting empty but was: ["auditEntityManagerFactory"]
[ERROR] Tests run: 2, Failures: 2, Errors: 0, Skipped: 0
```

4.2.1 と、フラグを `false` と明示した 4.2.0 では両方とも成功しました。フラグを全体で `true` にした 4.2.1 では両方とも失敗し、誤った設定も検出できました。PostgreSQL の 4.2.0 では、1 つ目が同じメッセージで失敗し、2 つ目は行を数える前にロールバックの例外で失敗しました。

注意点は 2 つあります。

- **プール設定を本番と同じにする必要があります。** テスト用プロファイルがプールを差し替えたり、auto-commit を別の値にしたりしていると、問題を見逃します。
- **JTA 構成ではそのまま使えません。** 1 つ目のテストは `EntityManager` のトランザクションを直接開きます。

テストが失敗したら、すでに保存されたデータも確認してください。修正で正しくなるのは、これからのロールバックだけです。エンティティの変更が flush 時に SQL へ反映される仕組みは、[Spring Data JPA、MyBatis、Spring Data JDBC の比較](/ja/posts/2026-12-03-jpa-mybatis-jdbc-comparison/)で説明しています。

HikariCP 以外のプール、JTA、プールをラップした DataSource は試していません。PostgreSQL でも試した場合は、コンテナを削除します。

```sh
docker stop autocommit-pg
```
