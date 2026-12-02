---
{
  "title": "Рефакторинг в Java — как упростить расчёт доставки, сохранив её правила",
  "description": "Рассчитываем базовую плату и надбавку за доставку в отдалённый район отдельно и проверяем обе версии на 16 примерах, включая порог в 50 000 вон.",
  "language": "ru",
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
  "reviewScope": "Проверили определение рефакторинга и описание числовых сравнений в спецификации Java. Результаты обоих методов сверили с 16 ожидаемыми значениями на Zulu OpenJDK 21.0.1. Замена >= на > в копии нового метода привела к ошибке на пороге.",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

Рефакторинг улучшает структуру кода и сохраняет его наблюдаемое поведение: возвращаемые значения, исключения, запись данных и порядок событий. В этом примере вместо вложенных ветвлений отдельно вычислим базовую плату и надбавку за доставку в отдалённый район, а затем сложим их.

## Правила расчёта стоимости доставки

На вход поступают уже проверенная сумма заказа `long subtotalWon` в южнокорейских вонах, признак участия в программе `boolean member` и признак доставки в отдалённый район `boolean remoteArea`.

Базовая плата составляет 3 000 вон. Для участника программы при сумме заказа от 50 000 вон базовая плата равна нулю. Надбавка за доставку в отдалённый район составляет 4 000 вон и взимается даже при освобождении от базовой платы.

## Два расчёта вместо вложенных ветвлений

`shippingFeeBefore` проверяет, относится ли адрес к отдалённому району, в ветке освобождения от базовой платы и повторяет эту проверку там, где базовая плата взимается. `shippingFee` задаёт порог и суммы константами и вызывает `isBaseFeeWaived`, чтобы определить, взимается ли базовая плата. Из имени метода видно, от какой именно платы он освобождает. Условие освобождения и расчёт надбавки теперь находятся каждый в одном месте.

![Схема выбирает базовую плату 0 или 3 000 вон по сумме заказа и участию в программе, надбавку 4 000 или 0 вон по адресу и складывает результаты](/assets/img/architecture/java-shipping-refactoring-ru.svg)

Сначала определяем базовую плату, затем надбавку по адресу доставки и возвращаем их сумму.

## Проверка на границе

В каждой ячейке указана ожидаемая стоимость доставки для соответствующих входных данных. Все суммы указаны в южнокорейских вонах.

<div style="overflow-wrap: normal">

| Сумма заказа | Без участия · обычный район | Без участия · отдалённый район | Участник · обычный район | Участник · отдалённый район |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3 000 | 7 000 | 3 000 | 7 000 |
| 49 999 | 3 000 | 7 000 | 3 000 | 7 000 |
| 50 000 | 3 000 | 7 000 | 0 | 4 000 |
| 50 001 | 3 000 | 7 000 | 0 | 4 000 |

</div>

Сохраните код ниже в `ShippingFeeDemo.java` и запустите его с JDK 21. Для каждого из 16 наборов входных данных метод `main` сверяет результат каждого метода с ожидаемой стоимостью.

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

На Zulu OpenJDK 21.0.1 результаты обоих методов совпали со всеми 16 ожидаемыми значениями. Фактический вывод — `Both methods matched all 16 expected fees.`. После замены `>=` на `>` в копии нового кода проверка не прошла. Для участника с заказом на 50 000 вон и доставкой в обычный район метод вернул 3 000 вон вместо нуля.

При рефакторинге рабочего кода сохраняйте сигнатуру API, которой уже пользуются вызывающие методы. Изменения порога освобождения или правил тарификации вносите отдельно.

## По теме

- [Ранний возврат в Java — сначала обработка ошибок во вложенных if](/ru/posts/2026-12-02-java-early-return/)

## Источники

- [Определение рефакторинга Мартина Фаулера](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Операторы числового сравнения в спецификации Java](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
