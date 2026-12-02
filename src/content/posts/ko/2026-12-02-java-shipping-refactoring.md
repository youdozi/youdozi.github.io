---
{
  "title": "Java 리팩터링 — 배송비 규칙을 바꾸지 않고 코드 정리하기",
  "description": "회원의 기본 배송비 면제와 도서산간 추가요금을 각각 계산하고, 50,000원 경계를 포함한 16개 입력에서 리팩터링 전후 결과를 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-02-java-shipping-refactoring",
  "routeSlug": "2026-12-02-java-shipping-refactoring",
  "kind": "post",
  "publishedAt": "2026-12-02T15:40:02+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "리팩터링의 정의와 Java 수치 비교 연산자 명세를 확인했습니다. Zulu OpenJDK 21.0.1에서 전후 메서드를 각각 16개 기대값과 대조하고, 면제 조건을 >로 바꾼 사본에서 경계값 검사가 실패하는지 확인했습니다.",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

리팩터링은 반환값, 예외, 데이터 저장과 이벤트 발생 순서처럼 호출자가 관찰할 수 있는 동작을 유지하면서 코드 구조를 개선하는 일입니다. 이 배송비 예제에서는 중첩된 분기에서 계산하던 기본요금과 도서산간 추가요금을 각각 구한 뒤 더합니다.

## 배송비 규칙

입력은 검증을 마친 주문 금액 `long subtotalWon`(원 단위), 회원 여부 `boolean member`, 도서산간 여부 `boolean remoteArea`입니다.

기본 배송비는 3,000원입니다. 회원의 주문 금액이 50,000원 이상이면 기본요금은 0원입니다. 도서산간 추가요금 4,000원은 기본요금 면제 여부와 관계없이 적용합니다.

## 중첩 분기를 두 요금 계산으로 정리하기

`shippingFeeBefore`는 기본요금 면제 분기 안에서 도서산간 여부를 확인하고, 면제되지 않는 경로에서도 같은 조건을 확인합니다. `shippingFee`는 기준 금액과 요금을 상수로 선언하고, `isBaseFeeWaived`로 기본요금 면제 여부를 계산합니다. 메서드 이름에 면제 대상이 기본요금임을 드러냅니다. 면제 조건과 추가요금 계산이 각각 한 곳에 모입니다.

![주문 금액과 회원 여부로 기본요금 0원 또는 3,000원을 고르고, 도서산간 여부로 추가요금 4,000원 또는 0원을 골라 합산하는 흐름도](/assets/img/architecture/java-shipping-refactoring-ko.svg)

먼저 기본요금을 정하고, 도서산간 여부로 추가요금을 정한 뒤 두 금액의 합계를 반환합니다.

## 경계값 검증

표의 각 셀은 해당 입력에서 기대하는 배송비입니다. 모든 금액은 원 단위입니다.

<div style="overflow-wrap: normal">

| 주문 금액 | 비회원 · 일반 | 비회원 · 도서산간 | 회원 · 일반 | 회원 · 도서산간 |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3,000 | 7,000 | 3,000 | 7,000 |
| 49,999 | 3,000 | 7,000 | 3,000 | 7,000 |
| 50,000 | 3,000 | 7,000 | 0 | 4,000 |
| 50,001 | 3,000 | 7,000 | 0 | 4,000 |

</div>

JDK 21에서 아래 코드를 `ShippingFeeDemo.java`로 저장하고 실행합니다. `main`은 표의 16개 입력에 대해 두 메서드의 반환값을 각각 기대값과 비교합니다.

```java
public class ShippingFeeDemo {
    private static final long BASE_FEE_WAIVER_MIN_WON = 50_000L;
    private static final int BASE_SHIPPING_FEE_WON = 3_000;
    private static final int REMOTE_SURCHARGE_WON = 4_000;

    public static int shippingFeeBefore(long subtotalWon, boolean member, boolean remoteArea) {
        if (member && subtotalWon >= 50_000L) {
            if (remoteArea) {
                return 4_000;
            }
            return 0;
        }
        if (remoteArea) {
            return 3_000 + 4_000;
        }
        return 3_000;
    }

    public static int shippingFee(long subtotalWon, boolean member, boolean remoteArea) {
        int baseFee = isBaseFeeWaived(subtotalWon, member) ? 0 : BASE_SHIPPING_FEE_WON;
        int surcharge = remoteArea ? REMOTE_SURCHARGE_WON : 0;
        return baseFee + surcharge;
    }

    private static boolean isBaseFeeWaived(long subtotalWon, boolean member) {
        return member && subtotalWon >= BASE_FEE_WAIVER_MIN_WON;
    }

    public static void main(String[] args) {
        long[] subtotals = {0L, 49_999L, 50_000L, 50_001L};
        int[][] expectedFees = {
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 0, 4_000},
            {3_000, 7_000, 0, 4_000}
        };
        for (int row = 0; row < subtotals.length; row++) {
            long subtotal = subtotals[row];
            for (int column = 0; column < expectedFees[row].length; column++) {
                boolean member = column >= 2;
                boolean remoteArea = column % 2 == 1;
                int expected = expectedFees[row][column];
                int before = shippingFeeBefore(subtotal, member, remoteArea);
                int after = shippingFee(subtotal, member, remoteArea);
                if (before != expected || after != expected) {
                    throw new AssertionError(
                        "subtotalWon=%d, member=%b, remoteArea=%b, expected=%d, before=%d, after=%d"
                            .formatted(subtotal, member, remoteArea, expected, before, after)
                    );
                }
            }
        }
        System.out.println("Both methods matched all 16 expected fees.");
    }
}
```

```sh
javac --release 21 ShippingFeeDemo.java
java ShippingFeeDemo
```

Zulu OpenJDK 21.0.1에서 두 메서드 모두 표의 16개 기대값과 일치했습니다. 실제 출력은 `Both methods matched all 16 expected fees.`입니다. 개선 코드의 `>=`를 `>`로 바꾼 사본은 주문 금액이 50,000원인 일반 지역 회원의 배송비로 0원 대신 3,000원을 반환해 검사에 실패했습니다.

실제 코드에 적용할 때는 호출자가 쓰는 기존 API 시그니처를 유지합니다. 면제 기준이나 요금 정책 변경은 별도 변경으로 다룹니다.

## 관련 글

- [Java Early Return 패턴 — 중첩 if에서 실패 조건 먼저 처리하기](/ko/posts/2026-12-02-java-early-return/)

## 참고 자료

- [Martin Fowler의 리팩터링 정의](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Java 언어 명세의 수치 비교 연산자](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
