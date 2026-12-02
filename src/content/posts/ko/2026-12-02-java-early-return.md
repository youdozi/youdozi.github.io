---
{
  "title": "Java Early Return 패턴 — 중첩 if에서 실패 조건 먼저 처리하기",
  "description": "Java 주문 취소 예제에서 가드 절로 중첩 if를 펼치고, 실패 조건의 순서와 반환값이 유지되는지 다섯 입력으로 확인합니다.",
  "language": "ko",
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
  "reviewScope": "Java 언어 명세의 return 구문을 확인했고, Zulu OpenJDK 21.0.1에서 두 메서드를 다섯 기대값과 대조했습니다.",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Java 주문 취소 메서드의 중첩을 가드 절로 줄이려면 실패를 기존 순서대로 확인하세요. 주문 없음, 결제 전, 배송 완료 순이고, `PENDING`인데 이미 배송된 주문도 `NOT_PAID`를 반환해야 합니다. **조기 반환**은 메서드 끝에 도달하기 전에 빠져나가는 방식입니다. **가드 절**은 다음 단계로 진행할 수 없는 조건을 만나면 이렇게 반환합니다. [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## 중첩 `if`를 가드 절로 바꾸기

`canCancelBefore`는 주문이 있고, 결제됐고, 아직 발송되지 않았을 때 가장 안쪽에서 `ALLOWED`를 반환합니다. 검사에 실패하면 각 단계에서 해당 사유를 반환합니다. `canCancel`은 같은 세 조건을 위에서부터 검사해 처음 발견한 실패 사유를 반환합니다. 조건은 세 개 그대로이고, 중첩 깊이와 코드를 읽는 순서가 달라집니다.

![주문을 받아 null, 미결제, 발송 완료 순서로 검사합니다. 처음 참인 조건에서 각각 NOT_FOUND, NOT_PAID, ALREADY_SHIPPED를 반환하고, 모두 거짓이면 ALLOWED를 반환합니다.](/assets/img/architecture/java-early-return-ko.svg)

왼쪽 경로는 조건이 거짓일 때만 이어집니다. `ALLOWED`에 도달하려면 세 가드 절을 모두 통과해야 합니다.

## 실패 조건의 순서 유지하기

`order == null`을 먼저 검사하면 주문이 없을 때 `order.status()`나 `order.shipped()`를 호출하지 않습니다. 미결제 검사도 발송 검사보다 앞에 둡니다. 데이터가 불일치해 `PENDING`인데 `shipped`가 `true`여도 기존 메서드의 결과는 `NOT_PAID`입니다. 두 검사의 순서를 바꾸면 `ALREADY_SHIPPED`를 반환하므로, 이 값을 API 오류에 연결하는 호출자의 동작도 달라질 수 있습니다.

## 다섯 입력으로 두 메서드 검증하기

아래 코드를 `OrderCancellation.java`에 저장하고 Java 21에서 `java OrderCancellation.java`를 실행합니다. `main`은 두 메서드의 결과를 각각 같은 기대값과 비교하고, 하나라도 다르면 `AssertionError`를 던집니다.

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

| 주문 입력 | 기대 결과 |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

Zulu OpenJDK 21.0.1에서 실행한 결과, 두 메서드가 표의 다섯 기대값을 모두 충족했습니다. 실제 출력은 `Both methods passed all 5 cases.`입니다.

## 가드 절이 잘 맞는 경우

첫 실패에서 처리를 끝내도 되는 입력 검증, 조회 결과 없음, 허용되지 않는 상태 전이에 가드 절을 쓰기 좋습니다. 모든 검증 오류를 모으는 메서드에 중간 반환을 넣으면 뒤쪽 오류가 결과에서 빠질 수 있습니다. 성공과 실패에서 공통으로 남기는 감사 로그가 있다면, 반환 위치를 옮겨 해당 로그를 건너뛰는 경로가 생기는지 확인합니다.

## 관련 글

- [Java Optional로 조회 결과 없음 표현하기](/ko/posts/2026-11-30-java-optional/)
