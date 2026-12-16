---
kind: post
publishedAt: "2026-12-16T17:34:00+09:00"
language: en
translationKey: 2026-12-16-bigdecimal-hashmap-price
routeSlug: 2026-12-16-bigdecimal-hashmap-price
title: "Why a Java HashMap misses a BigDecimal lookup for 2.00 after storing 2.0"
description: "Reproduce a price lookup miss in Java 21, combine quantities of 3 and 4 under one key, and reject prices that would require rounding."
categories: [dev]
tags: [java, bigdecimal, hashmap]
reviewedAt: "2026-12-16"
reviewStatus: source-audited
reviewScope: "Ran the lookup, aggregation, exact scale conversion and rejection cases on OpenJDK 21.0.1 and checked the Java SE 21 API."
reviewSources:
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html
  - https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html
---

Two orders for the same product arrive at the same unit price. One contains 3 units at `2.0`, the other 4 at `2.00`. Looking up `2.00` returns only 4 units. Where did the first 3 go?

They are still under the key `2.0`. For these values, [BigDecimal.compareTo](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html) returns zero, but `equals` distinguishes their scales of 1 and 2. Under the [key equality rule for Map.get](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html), a HashMap keeps the two keys separate.

## Check the lookup before the second order

Query the map just after the first insert to isolate the cause. The diagram shows the final quantities after both orders in each run.

![Raw keys split 3 units at 2.0 and 4 at 2.00. Both keys at scale 2 give 7 units at 2.00.](/assets/img/architecture/price-key-en.svg)

Save this as `PriceKey.java` and run `java PriceKey.java` with JDK 21. The string inputs preserve the original decimal places.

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

This is the output from OpenJDK 21.0.1.

```text
0 false
null
2 4
1 7
2.000 -> 2.00
2.001 -> rejected
```

The first lookup returns `null`. Since this map never stores null quantities, the key is missing. The next `merge` inserts 4 without calling the addition function. The line `2 4` means two keys exist and the requested key holds 4 units.

## Apply the rule on both writes and reads

Suppose a unit price must be exactly representable in increments of 0.01. The `key` function uses [setScale](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html) to return a value with two decimal places. Both orders now share a key, so the second `merge` calls the addition function. The line `1 7` means one key holds all 7 units.

Normalizing only the lookup still misses a previously stored `2.0`. Here `clear()` separates two experiments. To migrate an existing aggregate, iterate over its entries, merge each quantity into a new map using the normalized key, and compare total quantities before and after. Using `put` would overwrite an earlier quantity when keys converge.

## Why 2.000 passes and 2.001 fails

`UNNECESSARY` raises an exception when rounding would be required. Dropping the final zero from `2.000` leaves its value intact. If the API limits the input spelling to two fractional digits, validate the original text before conversion.

This example covers one product and one currency. For mixed orders, include product ID and currency in the key and choose the allowed scale from the pricing contract. As in the [order quantity boundary exercise](/en/posts/2026-12-16-superpowers-order-api/), keep an accepted value and a neighboring rejected value in the tests so a rule change is easy to spot.
