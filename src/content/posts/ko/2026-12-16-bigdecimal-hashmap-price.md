---
kind: post
publishedAt: "2026-12-16T17:34:00+09:00"
language: ko
translationKey: 2026-12-16-bigdecimal-hashmap-price
routeSlug: 2026-12-16-bigdecimal-hashmap-price
title: "Java HashMap에서 BigDecimal 2.0으로 넣고 2.00으로 찾으면 왜 null일까?"
description: "가격이 같은 주문 3개와 4개가 서로 다른 키로 집계되는 현상을 Java 21로 재현하고, 반올림 없이 가격 키를 통일해 수량 7개를 복구합니다."
categories: [dev]
tags: [java, bigdecimal, hashmap]
reviewedAt: "2026-12-16"
reviewStatus: source-audited
reviewScope: "OpenJDK 21.0.1에서 예제의 조회, 합산, 정확한 소수 두 자리 변환과 예외를 실행하고 Java SE 21 API와 대조했다."
reviewSources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html
---

같은 상품의 주문 두 건을 단가별로 합산했다. 첫 주문은 단가 `2.0`에 3개, 다음 주문은 `2.00`에 4개다. 합계는 7개인데 화면에 `2.00`을 입력하면 4개만 나온다. 첫 주문이 사라졌을까?

첫 주문은 `2.0` 키에 그대로 남아 있다. [BigDecimal의 equals와 compareTo](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html)는 같은 두 숫자에 서로 다른 답을 준다. `compareTo`는 수치가 같아 0을 돌려주지만, `equals`는 소수 자릿수(scale) 1과 2를 구분한다. [Map.get의 키 비교 규칙](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html)에 따라 이 두 키는 HashMap에서 별개다.

## 첫 주문 직후에 조회해 보기

두 번째 주문을 넣기 전에 조회하면 원인을 좁힐 수 있다. 아래 그림은 조회 전후로 수량을 합산한 두 실험의 최종 상태다.

![가격 키를 그대로 쓰면 2.0에 3개와 2.00에 4개로 나뉘고 두 자리로 맞추면 2.00에 7개가 모인다.](/assets/img/architecture/price-key-ko.svg)

아래 코드를 `PriceKey.java`로 저장하고 JDK 21에서 `java PriceKey.java`를 실행한다. 입력은 문자열로 고정해 소수 자릿수를 보존했다.

```java
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;

class PriceKey {
    static BigDecimal key(BigDecimal price) {
        return price.setScale(2, RoundingMode.UNNECESSARY);
    }

    public static void main(String[] args) {
        var a = new BigDecimal("2.0");
        var b = new BigDecimal("2.00");
        System.out.println(a.compareTo(b) + " " + a.equals(b));

        var stock = new HashMap<BigDecimal, Integer>();
        stock.put(a, 3);
        System.out.println(stock.get(b));
        stock.merge(b, 4, Integer::sum);
        System.out.println(stock.size() + " " + stock.get(b));

        stock.clear();
        stock.merge(key(a), 3, Integer::sum);
        stock.merge(key(b), 4, Integer::sum);
        System.out.println(stock.size() + " " + stock.get(key(a)));

        for (String s : new String[]{"2.000", "2.001"}) {
            try {
                System.out.println(s + " -> " + key(new BigDecimal(s)));
            } catch (ArithmeticException e) {
                System.out.println(s + " -> rejected");
            }
        }
    }
}
```

OpenJDK 21.0.1에서 직접 실행한 결과다.

```text
0 false
null
2 4
1 7
2.000 -> 2.00
2.001 -> rejected
```

첫 번째 조회 결과가 `null`이다. 이 예제에서는 수량에 null을 저장하지 않으므로 해당 키가 없다는 뜻이다. 이어서 `merge`는 기존 수량을 더할 기회를 얻지 못하고 새 키에 4를 넣는다. 출력 `2 4`는 키가 두 개이고 조회한 키에 4개가 있다는 의미다.

## 저장과 조회 양쪽에 같은 규칙 적용하기

단가가 0.01 단위로 정확히 표현돼야 한다고 정했다. `key`는 [setScale](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html)로 소수 두 자리를 맞춘 새 값을 반환한다. 두 주문이 같은 키를 쓰므로 두 번째 `merge`가 합산 함수를 호출한다. 출력 `1 7`은 키 하나에 수량 7개가 담겼다는 뜻이다.

조회할 때만 `key`를 적용하면 이전에 저장한 `2.0`은 여전히 찾지 못한다. 예제의 `clear()`는 두 실험을 분리하기 위한 코드다. 운영 중인 집계는 기존 항목을 순회해 새 맵에 `merge`로 옮기고 전후 총수량을 대조한다. `put`으로 옮기면 나중 값이 먼저 넣은 값을 덮어쓴다.

## 2.000은 허용하고 2.001은 거절하는 이유

`UNNECESSARY`는 반올림이 필요한 경우에만 예외를 낸다. 마지막 0을 떼어도 값이 같은 `2.000`은 통과한다. 입력 형식 자체를 소수 두 자리까지로 제한하는 API라면 변환 전에 원문 형식을 따로 검사해야 한다.

여기서는 상품과 통화가 하나다. 여러 상품이나 통화를 함께 집계한다면 상품 ID와 통화도 키에 포함하고 단가의 허용 자릿수는 계약에 맞춘다. [주문 수량 경계값 실습](/ko/posts/2026-12-16-superpowers-order-api/)처럼 테스트에 허용할 값과 바로 옆의 거절할 값을 함께 남겨 두면 규칙을 바꿀 때 차이가 드러난다.
