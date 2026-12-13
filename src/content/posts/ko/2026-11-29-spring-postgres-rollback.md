---
kind: "post"
publishedAt: "2026-11-29T01:15:54Z"
language: "ko"
translationKey: "2026-11-29-spring-postgres-rollback"
routeSlug: "2026-11-29-spring-postgres-rollback"
title: "PostgreSQL 스키마 변경 후 Spring Boot 롤백을 검증하는 방법"
description: "마이그레이션한 PostgreSQL에 실제 롤백 빌드를 연결합니다. 이전 앱이 새 앱이 쓴 행을 읽고 수정하는지, 파생 값까지 갱신됐는지 확인합니다."
categories: ["springboot"]
tags: ["postgresql", "database-migrations", "rollback"]
updatedAt: "2026-12-13T04:41:28+00:00"
reviewedAt: "2026-12-01"
reviewStatus: "source-audited"
reviewScope: "PostgreSQL DDL과 Spring Boot 데이터베이스 초기화 동작을 공식 문서와 대조했습니다. HTTP 결과는 합성 예제를 사용한 로컬 실습에서 얻었습니다."
reviewSources:
  - "https://www.postgresql.org/docs/17/sql-commit.html"
  - "https://www.postgresql.org/docs/17/sql-altertable.html"
  - "https://www.postgresql.org/docs/17/ddl-generated-columns.html"
  - "https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html"
---

Spring Boot 이미지를 이전 버전으로 되돌려도 PostgreSQL에는 커밋된 스키마와 데이터가 남습니다. 마이그레이션한 데이터베이스에서 새 앱이 쓴 행을 실제 롤백 빌드가 읽고 수정할 수 있고, 수정 뒤 저장 값과 파생 값이 모두 예상과 일치해야 롤백을 승인할 수 있습니다. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## 두 가지 스키마 변경의 결과

macOS arm64에서 Java 21, Docker, Spring Boot 3.5.16, PostgreSQL 17.12로 합성 예제를 실행했고 HTTP 통합 테스트 두 건이 통과했습니다. 두 경우 모두 `name` 열이 있는 `items` 테이블에서 시작했습니다. 각각 초기 스키마를 별도로 준비하고 다음 마이그레이션 중 하나를 적용한 뒤 커밋했습니다.

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

열 이름을 바꿔도 저장된 값은 그대로였습니다. 이전 앱은 SQL에서 여전히 `name`을 사용했기 때문에 GET과 PUT 모두 HTTP 500을 반환했습니다. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

생성 열을 추가한 경우 이전 앱의 읽기와 쓰기는 HTTP 200을 반환했습니다. 두 버전 모두 `name`에 썼고, PostgreSQL이 `display_name`을 계산해 저장했습니다. 새 앱이 행을 쓴 뒤 이전 앱을 다시 시작하니 그 행을 읽고 수정할 수 있었습니다. 생성 열을 사용하는 예제에서 롤백이 가능한 동안에는 두 앱 버전 모두 `name`에 써야 합니다. PostgreSQL이 `display_name`을 계산하며, 이 열에 값을 직접 지정하면 거부합니다. 새 앱이 `display_name`에 직접 써야 한다면 이 마이그레이션 방식으로는 그 요구를 충족할 수 없습니다. [PostgreSQL 17 생성 열](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![열 이름을 바로 바꾸면 이전 앱의 GET과 PUT은 HTTP 500을 반환합니다. name을 유지하고 생성 열을 추가하면 이전 앱이 새 앱이 쓴 행을 읽고 수정할 수 있습니다.](/assets/img/architecture/spring-postgres-rollback-ko.svg)

두 경로는 같은 초기 스키마에서 출발합니다. 생성 열을 추가한 경로에서는 새 앱이 쓴 행을 이전 앱이 재시작 후 읽고 수정하는 과정을 보여줍니다.

## 배포 전에 확인할 항목

1. 테스트 데이터베이스에서 예정된 마이그레이션을 적용하고 커밋합니다. 롤백에 사용할 빌드를 시작할 때 어떤 스키마 초기화 설정이 적용되고 어떤 마이그레이션 도구가 실행되는지 확인합니다. [Spring Boot 3.5 데이터베이스 초기화](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. 새 앱으로 행을 하나 씁니다. 같은 데이터베이스에 연결해 실제 롤백에 사용할 빌드를 시작합니다.
3. 이전 API로 그 행을 읽고 수정합니다. HTTP 응답이 예상과 일치하는지 확인하고 행을 다시 읽어 저장 값과 파생 값을 검증합니다.

Spring 없이 읽기 실패를 재현하려면 폐기 가능한 PostgreSQL 17 데이터베이스에 `psql`로 연결하고, 같은 세션에서 아래 문장을 순서대로 입력하세요. 기본 대화형 설정을 사용하면 예상 오류 뒤에 `ROLLBACK`을 입력할 수 있습니다.

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
INSERT INTO items (id, name) VALUES (42, 'before');
ALTER TABLE items RENAME COLUMN name TO display_name;
SELECT name FROM items WHERE id = 42;
ROLLBACK;
```

`SELECT`의 예상 결과는 PostgreSQL SQLSTATE `42703`(`undefined_column`)입니다. PostgreSQL 17.5를 쓰는 PGlite에서 이 코드를 확인했습니다. 마지막 `ROLLBACK`으로 실패한 트랜잭션을 종료하면 임시 테이블도 사라집니다. 커밋된 마이그레이션에서 실제 이전 빌드가 이 오류를 낸다면 이미지 롤백을 중단하세요. 현재 버전이 정상이라면 그대로 서비스하면서 복제 데이터베이스에서 호환되는 후속 마이그레이션을 연습하고, 이전 API의 읽기와 수정을 다시 확인하세요. 임시 테이블 실습은 실제 스키마에 영향을 주지 않습니다.

생성 열이 있는 경로를 확인하려면 빈 테스트 데이터베이스에서 아래 SQL을 실행하세요. 수정 후 예상 행은 `42 | after | after`입니다. SQL은 PostgreSQL 동작만 따로 확인합니다. 앞의 HTTP 결과는 Spring Boot 실습에서 얻었습니다. PGlite의 PostgreSQL 17.5에서 SQL을 실행해 예상한 행을 확인했습니다.

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
INSERT INTO items (id, name) VALUES (42, 'before');
UPDATE items SET name = 'after' WHERE id = 42;
SELECT id, name, display_name FROM items WHERE id = 42;
ROLLBACK;
```

이 실습에서 확인한 범위는 로컬 환경에서의 읽기와 쓰기 호환성입니다. 운영 환경에서의 잠금과 테이블 재작성 영향, 대용량 테이블, 백업 복원, 무중단 배포는 테스트 범위에서 제외했습니다. [다이제스트로 앱 이미지 교체와 롤백 연습하기](../2026-12-02-spring-docker-rehearsal/)

요청 단계에서는 [잘못된 입력이 서비스 호출 전에 400을 반환하는지 검사](/ko/posts/2026-11-28-spring-boot-request-validation/)하세요. 유효한 요청이 마이그레이션 이후에 실패하면 서버에서 원인을 확인해야 합니다.

제가 판매하는 롤백 키트는 미화 15달러입니다. 전체 로컬 실습과 HTTP 통합 테스트 두 건, 수정할 수 있는 릴리스 체크리스트가 들어 있습니다. [롤백 키트 보기](https://dozi3.gumroad.com/l/cldhfl?utm_source=youdozi-blog&utm_medium=article&utm_campaign=rollback-readiness-kit&utm_content=spring-postgres-rollback-ko)
