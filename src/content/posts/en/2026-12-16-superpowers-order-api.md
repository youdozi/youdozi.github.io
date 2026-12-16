---
kind: post
publishedAt: "2026-12-16T13:15:32+09:00"
language: en
translationKey: 2026-12-16-superpowers-order-api
routeSlug: 2026-12-16-superpowers-order-api
title: "Testing an order API with Superpowers: the 100 units four tests missed"
description: "Set up Superpowers in Claude Code or Codex and reproduce an off-by-one error with Spring Boot and MockMvc. Add a failing boundary test and verify the fix."
categories: [dev]
tags: [superpowers, codex, claude-code, spring-boot, tdd]
reviewedAt: "2026-12-16"
reviewStatus: source-audited
reviewScope: "I followed the documented Superpowers v7.1.0 steps manually and ran MockMvc tests three times with JDK 21 and Maven. I did not measure plugin activation or model performance."
reviewSources:
  - https://github.com/obra/superpowers/releases/tag/v7.1.0
  - https://github.com/obra/superpowers/blob/v7.1.0/README.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/test-driven-development/SKILL.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/using-git-worktrees/SKILL.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/requesting-code-review/SKILL.md
  - https://github.com/obra/superpowers/blob/v7.1.0/skills/verification-before-completion/SKILL.md
---

An order can contain 1 through 100 units. An order for 99 succeeds and one for 101 fails. All four tests pass. Why can a customer still not buy 100 units?

When a coding agent writes both a validation rule and its tests in one pass, they can share the same assumption. I pinned down **what the API must return for exactly 100 units** and checked that the new test failed on the original code.

## Where Superpowers fits

[Superpowers](https://github.com/obra/superpowers/releases/tag/v7.1.0) is a collection of skills that guides coding agents through design, planning, testing and review. Version 7.1.0, released December 12, 2026, lets the agent propose a small fix for approval without a separate design document and plan.

The [installation guide](https://github.com/obra/superpowers/blob/v7.1.0/README.md) lists `/plugin install superpowers@claude-plugins-official` for Claude Code. In Codex CLI, open `/plugins`, search for `superpowers` and select **Install Plugin**. In the Codex app, start with Plugins in the sidebar. I followed the [test-driven development steps](https://github.com/obra/superpowers/blob/v7.1.0/skills/test-driven-development/SKILL.md) manually. I did not test automatic skill activation.

In an existing repository, isolate the change in a [Git worktree](https://github.com/obra/superpowers/blob/v7.1.0/skills/using-git-worktrees/SKILL.md). Run `git worktree add -b fix/order-limit ../order-limit HEAD` from the repository root and work in the new directory. Uncommitted edits stay behind. For this standalone exercise, an empty directory will do.

Here is the scope I would give an agent.

> POST /orders accepts an integer qty from 1 through 100 inclusive. Return 201 in range and 400 outside it. Show the expected outcomes first. Reproduce the upper-bound failure before editing the implementation, then explain the failure and propose the smallest fix. Leave persistence and payment out of scope.

## 1. Start with a passing suite

I used JDK 21 and Maven 3.10.0 on macOS. Save the two files below. The test uses Spring Boot 3.5.10 dependencies and sets up just the MVC controller. It needs no server port or database. Maven may download dependencies on the first run.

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

I deliberately put an off-by-one error in the upper bound. Run `mvn test` beside the POM. Four cases pass. Zero and one pin down the lower bound, but 99 and 101 leave the behavior at 100 unspecified by the tests.

## 2. Watch the test fail before editing the guard

Replace only the `@CsvSource` line with the following and run `mvn test` again.

```java
@CsvSource({"0,400", "1,201", "99,201", "100,201", "101,400"})
```

The assertion reported `Response status expected:<201> but was:<400>`. If the build stops at dependency resolution or compilation, it has yet to exercise the quantity rule.

## 3. Change one comparison

Replace the opening line of the controller guard as follows. It now accepts 100 and rejects 101. Keep all five inputs and run `mvn test` again.

```java
if (qty < 1 || qty > 100) {
```

![The new test for 100 units fails until the comparison changes, then all five tests pass](/assets/img/architecture/superpowers-order-en.svg)

| Run | Passed | Failed | Order for 100 |
|---|---:|---:|---|
| Original guard | 4 | 0 | Untested |
| New test only | 4 | 1 | 400 |
| Fixed guard | 5 | 0 | 201 |

The second run carries the evidence. Changing the guard and the test together would leave open whether the test caught the original defect. These counts describe three runs of one fixture. They cannot tell us which AI model works better or how much time a plugin saves.

## One question for review

Include both versions of the guard and all three results in a [review request](https://github.com/obra/superpowers/blob/v7.1.0/skills/requesting-code-review/SKILL.md). Ask which test should fail if the comparison is reverted. Here it is the order for exactly 100 units. For [verification before completion](https://github.com/obra/superpowers/blob/v7.1.0/skills/verification-before-completion/SKILL.md), check the test count and failure count from a fresh run after the last edit.

MockMvc checked request binding and HTTP status. The controller returns 201 without storing an order. To explore what happens when a request arrives twice, continue with the [payment idempotency key exercise](../2026-12-14-payment-idempotency-key/).
