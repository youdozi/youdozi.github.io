---
{
  "title": "Java Early Return Pattern — Handle Failure Conditions Before Nested Logic",
  "description": "Flatten nested if statements with Java guard clauses and verify that failure priority and return values stay the same for five order inputs.",
  "language": "en",
  "translationKey": "2026-12-02-java-early-return",
  "routeSlug": "2026-12-02-java-early-return",
  "kind": "post",
  "publishedAt": "2026-12-02T07:54:34+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the Java Language Specification for return and ran both methods against five expected results on Zulu OpenJDK 21.0.1.",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Use guard clauses to flatten this Java cancellation method while keeping the first failure in the same order: missing order, unpaid order, then shipped order. In particular, a `PENDING` order already marked as shipped must still return `NOT_PAID`. An **early return** exits the method before its end. A **guard clause** uses that exit to handle a condition that prevents the next step. [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## Replace nested `if` statements with guard clauses

`canCancelBefore` returns `ALLOWED` from the innermost block when the order exists, has been paid for, and has yet to ship. When a check fails, the method returns the corresponding reason at that level. `canCancel` checks the same three conditions from top to bottom and returns the first failure it finds. Both methods have three conditions, but the nesting depth and reading order change.

![Take an order and check for null, lack of payment, and shipment in that order. The first true condition returns NOT_FOUND, NOT_PAID, or ALREADY_SHIPPED, respectively. If all three are false, return ALLOWED.](/assets/img/architecture/java-early-return-en.svg)

A false condition continues down the left side. Reaching `ALLOWED` requires passing all three guards.

## Preserve the order of failure checks

Checking `order == null` first avoids calling `order.status()` or `order.shipped()` on a missing order. Keep the payment check before the shipment check. If inconsistent data marks an order as `PENDING` with `shipped` set to `true`, the original method returns `NOT_PAID`. Swapping the two checks would return `ALREADY_SHIPPED`, which can change the behavior of callers that map the result to an API error.

## Verify both methods with five inputs

Save the code below as `OrderCancellation.java` and run `java OrderCancellation.java` with Java 21. For each input, `main` compares the two results individually against the same expected value and throws an `AssertionError` if either differs.

```java
public class OrderCancellation {
    enum Status { PENDING, PAID }

    enum Result { NOT_FOUND, NOT_PAID, ALREADY_SHIPPED, ALLOWED }

    record Order(Status status, boolean shipped) {}

    static Result canCancelBefore(Order order) {
        if (order != null) {
            if (order.status() == Status.PAID) {
                if (!order.shipped()) {
                    return Result.ALLOWED;
                }
                return Result.ALREADY_SHIPPED;
            }
            return Result.NOT_PAID;
        }
        return Result.NOT_FOUND;
    }

    static Result canCancel(Order order) {
        if (order == null) {
            return Result.NOT_FOUND;
        }
        if (order.status() != Status.PAID) {
            return Result.NOT_PAID;
        }
        if (order.shipped()) {
            return Result.ALREADY_SHIPPED;
        }
        return Result.ALLOWED;
    }

    public static void main(String[] args) {
        check(null, Result.NOT_FOUND);
        check(new Order(Status.PENDING, false), Result.NOT_PAID);
        check(new Order(Status.PENDING, true), Result.NOT_PAID);
        check(new Order(Status.PAID, true), Result.ALREADY_SHIPPED);
        check(new Order(Status.PAID, false), Result.ALLOWED);
        System.out.println("Both methods passed all 5 cases.");
    }

    private static void check(Order order, Result expected) {
        Result before = canCancelBefore(order);
        Result after = canCancel(order);
        if (before != expected || after != expected) {
            throw new AssertionError(
                "%s: expected %s, before %s, after %s"
                    .formatted(order, expected, before, after)
            );
        }
    }
}
```

| Order input | Expected result |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

Both methods matched all five expected results on Zulu OpenJDK 21.0.1. The actual output was `Both methods passed all 5 cases.`

## When guard clauses fit

Guard clauses work well for input validation, missing lookup results, and rejected state transitions when processing can stop at the first failure. Returning early from a method that collects all validation errors can leave later errors out of the result. If success and failure share an audit log, check whether moving a return creates a path that skips the log.

## Related reading

- [Represent a missing lookup result with Java Optional](/en/posts/2026-11-30-java-optional/)
