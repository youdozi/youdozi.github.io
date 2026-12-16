---
kind: post
publishedAt: "2026-12-16T13:15:32+09:00"
language: ko
translationKey: 2026-12-16-superpowers-order-api
routeSlug: 2026-12-16-superpowers-order-api
title: "Superpowers로 주문 API 검증하기 — 테스트 4개가 놓친 수량 100개"
description: "Claude Code와 Codex에서 Superpowers를 시작하고, Spring Boot와 MockMvc로 주문 수량 상한 오류를 재현합니다. 실패를 먼저 확인한 뒤 한 줄을 고쳐 결과를 비교합니다."
categories: [dev]
tags: [superpowers, codex, claude-code, spring-boot, tdd]
reviewedAt: "2026-12-16"
reviewStatus: source-audited
reviewScope: "Superpowers v7.1.0 공식 문서의 절차를 수동으로 적용하고 JDK 21과 Maven으로 MockMvc 테스트를 세 차례 실행했다. 플러그인 자동 호출과 모델별 성능은 측정하지 않았다."
reviewSources:
  - https://github.com/obra/superpowers/releases/tag/v7.1.0
  - https://github.com/obra/superpowers/blob/v7.1.0/README.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/test-driven-development/SKILL.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/using-git-worktrees/SKILL.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/requesting-code-review/SKILL.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/verification-before-completion/SKILL.md
---

주문을 한 번에 1개부터 100개까지 받기로 했다. 99개 주문은 성공하고 101개 주문은 거절된다. 테스트가 모두 통과했는데 고객은 왜 100개를 살 수 없을까?

AI에게 수량 검증을 구현하고 테스트까지 작성하라고 한 번에 맡기면 구현과 테스트가 같은 가정을 공유할 수 있다. 이번에는 **100개 주문의 기대 응답을 먼저 고정**하고, 수정 전 코드에서 그 테스트가 실패하는지 확인했다.

## Superpowers를 어디에 쓰나

[Superpowers](https://github.com/obra/superpowers/releases/tag/v7.1.0)는 코딩 에이전트가 요구사항을 정리하고 작업을 계획한 뒤 테스트와 리뷰를 진행하도록 돕는 스킬 모음이다. 2026년 12월 12일 공개된 v7.1.0은 작은 수정에 대해 설계 문서와 계획을 생략하고 제안한 변경을 먼저 확인받을 수 있도록 했다.

[공식 설치 안내](https://github.com/obra/superpowers/blob/v7.1.0/README.md)에 따르면 Claude Code에서는 `/plugin install superpowers@claude-plugins-official`을 실행한다. Codex CLI에서는 `/plugins`에서 `superpowers`를 검색해 **Install Plugin**을 선택한다. Codex 앱은 사이드바의 Plugins에서 찾는다. 이번 실습에서는 설치 후 자동 호출까지 시험하지 않고 [테스트 주도 개발 절차](https://github.com/obra/superpowers/blob/v7.1.0/skills/test-driven-development/SKILL.md)를 직접 따랐다.

기존 프로젝트라면 먼저 [Git 작업 트리](https://github.com/obra/superpowers/blob/v7.1.0/skills/using-git-worktrees/SKILL.md)로 수정을 분리할 수 있다. 저장소 루트에서 `git worktree add -b fix/order-limit ../order-limit HEAD`를 실행하고 새 폴더에서 작업한다. 커밋하지 않은 변경은 따라오지 않는다. 아래 독립 실습은 빈 폴더로 충분하다.

에이전트에 전달할 작업 범위는 이렇게 좁힐 수 있다.

> POST /orders의 정수 qty는 1~100을 양 끝 포함해 허용한다. 허용하면 201, 범위 밖이면 400이다. 먼저 기대값 표를 보여 줘. 기존 구현은 건드리지 말고 상한값 실패를 재현한 뒤, 실패 이유와 최소 수정안을 알려 줘. 저장과 결제는 범위에서 제외해.

## 1. 통과하는 테스트에서 시작하기

macOS에서 JDK 21과 Maven 3.10.0을 사용했다. 아래 두 파일을 저장한다. Spring Boot 3.5.10의 의존성으로 MVC 컨트롤러만 구성하므로 서버 포트나 데이터베이스가 필요 없다. 첫 실행에는 Maven 의존성 다운로드가 필요할 수 있다.

`pom.xml`

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.5.10</version>
  </parent>
  <groupId>lab</groupId>
  <artifactId>orders</artifactId>
  <version>1</version>
  <properties><java.version>21</java.version></properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

`src/test/java/OrderTest.java`

```java
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OrderTest {
    @RestController
    static class Orders {
        @PostMapping("/orders")
        ResponseEntity<Void> create(@RequestParam("qty") int qty) {
            if (qty < 1 || qty >= 100) {
                return ResponseEntity.badRequest().build();
            }
            return ResponseEntity.status(201).build();
        }
    }

    @ParameterizedTest
    @CsvSource({"0,400", "1,201", "99,201", "101,400"})
    void quantity(int qty, int expected) throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new Orders()).build();
        mvc.perform(post("/orders").param("qty", Integer.toString(qty)))
           .andExpect(status().is(expected));
    }
}
```

실습용으로 상한 비교에 오류를 심었다. 두 파일을 저장한 폴더에서 `mvn test`를 실행하면 4건이 통과한다. 0과 1은 하한을 확인하지만 99와 101만으로는 100을 포함하는지 알 수 없다.

## 2. 구현을 그대로 두고 실패 확인하기

`@CsvSource` 한 줄만 아래처럼 교체하고 `mvn test`를 다시 실행한다.

```java
@CsvSource({"0,400", "1,201", "99,201", "100,201", "101,400"})
```

실제 실패 메시지는 `Response status expected:<201> but was:<400>`이었다. 의존성 다운로드 오류나 컴파일 실패라면 아직 수량 검증까지 도달하지 못한 것이다.

## 3. 비교 연산자 하나만 바꾸기

컨트롤러의 조건문 첫 줄을 다음과 같이 교체한다. 100개는 통과하고 101개부터 거절된다. 다섯 입력을 그대로 두고 `mvn test`를 실행한다.

```java
if (qty < 1 || qty > 100) {
```

![100개 주문에서 실패하는 테스트를 추가한 뒤 비교 연산자를 고쳐 5개 테스트가 모두 통과하는 흐름](/assets/img/architecture/superpowers-order-ko.svg)

| 실행 | 통과 | 실패 | 100개 주문 |
|---|---:|---:|---|
| 기존 조건 | 4 | 0 | 검사 안 함 |
| 테스트만 추가 | 4 | 1 | 400 |
| 조건 수정 | 5 | 0 | 201 |

핵심은 두 번째 실행이다. 처음부터 구현과 테스트를 함께 바꿨다면 새 테스트가 예전 오류를 잡는지 확인하기 어렵다. 이 수치는 같은 예제에 대한 실행 기록이다. 두 AI 모델을 비교하거나 플러그인의 생산성 향상을 측정한 결과로 해석할 수 없다.

## 리뷰에서 확인할 한 가지

[리뷰 요청](https://github.com/obra/superpowers/blob/v7.1.0/skills/requesting-code-review/SKILL.md)에는 변경 전후 조건과 세 번의 결과를 붙이고 “새 조건을 원래대로 돌리면 어느 테스트가 실패해야 하는가?”라고 물어보자. 이 예제에서는 100개 주문 한 건이다. [완료 전 검증](https://github.com/obra/superpowers/blob/v7.1.0/skills/verification-before-completion/SKILL.md)에서는 마지막 수정 뒤 실행한 테스트 수와 실패 수를 확인한다.

MockMvc가 확인한 것은 요청 파라미터와 HTTP 상태다. 201을 반환해도 주문 행은 저장되지 않는다. 같은 요청이 두 번 도착했을 때 실제 주문과 결제가 한 번만 생기는지는 [결제 멱등성 키 실습](../2026-12-14-payment-idempotency-key/)에서 이어서 살펴볼 수 있다.
