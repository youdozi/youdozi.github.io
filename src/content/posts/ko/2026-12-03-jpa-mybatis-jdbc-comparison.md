---
{
  "title": "Spring Data JPA, MyBatis, Spring Data JDBC 비교 — 주문 상태 하나를 바꾸면 무엇이 달라질까?",
  "description": "같은 주문 취소와 관리자 목록을 세 도구로 구현할 때 쓰기 범위, 조회 방식, 검증할 지점을 비교한다.",
  "language": "ko",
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
  "reviewScope": "저장과 조회 동작은 공식 문서와 대조했다. 주문 사례는 설명용이며 예제를 실행하거나 실제 SQL과 성능을 측정하지 않았다.",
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

주문을 취소할 때 바뀌는 값은 `orders.status` 하나일 수 있다. 실제로 데이터베이스에 어떤 SQL이 나가는지는 저장 방식에 따라 달라진다. Spring Data JPA에서는 영속성 컨텍스트가 관리하는 엔티티의 변경을 반영하고, MyBatis에서는 개발자가 작성한 `UPDATE`를 실행한다. Spring Data JDBC의 기본 `save()`는 주문과 주문 항목을 한 묶음으로 저장한다.

## 같은 주문에서 비교하기

`orders`에는 주문 상태와 고객 ID를, `order_items`에는 주문 당시의 SKU·단가·수량을 저장한다고 하자. 주문과 주문 항목은 함께 관리하고, 여러 주문에서 공유하는 고객과 상품은 별도로 관리한다. 이 구조에서 주문 취소와 관리자 주문 검색을 비교해 보자. [주문과 상품의 데이터베이스 설계](/ko/posts/2026-11-22-commerce-database-design/)

| 비교 기준 | Spring Data JPA | MyBatis | Spring Data JDBC |
| --- | --- | --- | --- |
| 기본 사용 방식 | 엔티티와 관계를 매핑하고 JPA 구현체가 SQL을 생성한다 | 개발자가 SQL과 결과 매핑을 정의한다 | 저장소가 애그리게이트 단위의 기본 CRUD SQL을 생성한다 |
| 기존 주문의 상태 변경 | 트랜잭션에서 관리 중인 엔티티의 변경을 플러시할 때 반영한다 | 상태만 바꾸는 `UPDATE`를 실행하고 영향받은 행 수를 받는다 | 기본 `save()`는 소속 항목 삭제 → 주문 갱신 → 항목 재삽입 순으로 처리한다 |
| 관리자 주문 검색 | 파생 쿼리, JPQL DTO 조회, 네이티브 SQL을 사용할 수 있다 | 조인, 집계, 동적 조건을 SQL에 작성하고 결과를 DTO로 매핑한다 | 단순 조회는 저장소에 두고, 복잡한 화면은 전용 SQL과 DTO로 처리할 수 있다 |

표는 세 도구의 기본 사용 방식을 기준으로 한다. [JPA 저장 문서](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html) · [MyBatis 매퍼 문서](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC 저장 문서](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 주문 취소에서 드러나는 쓰기 차이

Spring Data JPA에서는 트랜잭션 안에서 주문을 읽고 `order.cancel()`을 호출할 수 있다. 영속성 컨텍스트가 관리하는 엔티티라면 필드 변경을 감지해 플러시할 때 데이터베이스에 반영한다. 이를 변경 감지라고 한다. 취소 가능 상태를 엔티티 메서드에 모으고, 다른 요청의 변경을 덮어쓰지 않도록 `@Version`을 사용해 낙관적 잠금을 적용할 수 있다. 실제 `UPDATE`의 열 목록과 조회 횟수는 매핑과 JPA 구현체 설정에 따라 달라진다. [JPA 트랜잭션 문서](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html)

MyBatis에서는 상태 전이 조건을 SQL에 넣을 수 있다. 다음은 결제 전 주문만 취소하는 매퍼 XML의 일부다. MyBatis에 등록한 매퍼의 이름공간 안에 두고, `@Param("orderId")`로 주문 ID를 받는 `int cancelPending(...)` 메서드에 연결한다. 예제는 `orders.id`가 기본 키이고 결제 전 상태가 `PENDING`이라고 가정한다. [MyBatis 매퍼 문서](https://mybatis.org/mybatis-3/sqlmap-xml.html)

그림은 한 번의 조건부 갱신에서 영향받은 행 수에 따라 어떤 결과를 해석할 수 있는지 보여 준다.

![주문 ID로 PENDING인 행만 갱신한다. 결과가 1행이면 취소가 반영됐고, 0행이면 주문이 없거나 상태가 다르다.](/assets/img/architecture/jpa-mybatis-jdbc-cancellation-ko.svg)

```xml
<update id="cancelPending">
  UPDATE orders
  SET status = 'CANCELLED'
  WHERE id = #{orderId}
    AND status = 'PENDING'
</update>
```

영향받은 행이 1이면 취소가 반영됐고, 0이면 주문이 없거나 현재 상태가 취소 조건을 충족하지 않은 것이다. API에서 두 경우를 구분해야 한다면 별도의 조회와 응답 규칙이 필요하다. 취소 이력도 기록한다면 MyBatis-Spring으로 갱신과 이력 기록을 같은 서비스 트랜잭션으로 묶을 수 있다. [MyBatis-Spring 트랜잭션 문서](https://mybatis.org/spring/transactions.html)

Spring Data JDBC에서는 주문을 루트로 하고 주문 항목을 소속 데이터로 묶은 애그리게이트를 저장한다. 고객처럼 여러 주문이 공유하는 데이터는 ID나 `AggregateReference`로 참조할 수 있다. 기존 주문의 상태만 바꾼 뒤 기본 `save()`를 호출해도 항목을 삭제하고 주문을 갱신한 다음 항목을 다시 삽입한다. 항목이 많고 상태 전이가 잦다면 쓰기 비용을 확인하고 전용 `UPDATE`를 고려한다. 전용 SQL에는 상태 조건과 버전 검사를 함께 설계해야 한다. [JDBC 매핑 문서](https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html) · [JDBC 저장 문서](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 관리자 주문 검색에서 드러나는 읽기 차이

관리자 화면이 최근 주문 50건의 주문 번호, 상태, 고객명, 항목 개수만 표시한다고 하자. JPA에서 주문을 조회한 뒤 반복문에서 지연 로딩된 고객과 항목에 접근하면 최초 조회 뒤 추가 쿼리가 이어지는 N+1 문제가 생길 수 있다. 필요한 값만 DTO로 조회하거나, 엔티티가 필요한 화면에는 `@EntityGraph` 등으로 조회 범위를 정하고 실제 SQL을 확인한다. MyBatis는 조인과 집계를 매퍼에 명시하고 같은 DTO로 받을 수 있다. Spring Data JDBC에서도 전용 SQL을 쓰면 주문 애그리게이트 전체를 읽을 필요가 없다. [JPA 쿼리 문서](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html) · [MyBatis 매퍼 문서](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC 저장 문서](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## 프로젝트에서 고르는 기준

- **Spring Data JPA**는 도메인 객체의 상태 변경이 많고 엔티티 매핑과 변경 감지를 활용하려 할 때 잘 맞는다. 주요 화면의 조회 범위와 실행 SQL을 확인한다.
- **MyBatis**는 복잡한 검색·집계가 많거나 검증한 레거시 SQL을 유지해야 할 때 잘 맞는다. 코드 리뷰에서 상태 전이 조건과 결과 매핑을 함께 확인한다.
- **Spring Data JDBC**는 부모와 자식의 수명 주기가 같고 작은 애그리게이트를 통째로 읽고 저장하는 일이 많을 때 잘 맞는다. 자식이 많다면 부분 변경의 쓰기 비용을 확인한다.

도입 전에 같은 데이터로 상태 변경 한 건과 관리자 목록 한 페이지를 비교해 보자. 취소 요청이 경합할 때 성공이 한 번만 기록되는지, 상태 변경이 주문 항목에 어떤 쓰기를 발생시키는지, 목록을 읽을 때 SQL이 몇 번 실행되는지 확인한다.

저장과 조회 동작은 공식 문서와 대조했다. 주문 사례는 설명용이며 예제를 실행하거나 실제 SQL과 성능을 측정하지 않았다.
