---
{
  "title": "Ранний возврат в Java — сначала обработка ошибок во вложенных if",
  "description": "На примере отмены заказа разберём, как защитные условия убирают вложенность и как на пяти входных данных проверить приоритет ошибок и возвращаемые значения.",
  "language": "ru",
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
  "reviewScope": "Проверили описание return в спецификации Java и сравнили результаты обоих методов с пятью ожидаемыми значениями на Zulu OpenJDK 21.0.1.",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Чтобы убрать вложенность из метода отмены заказа в Java, используйте защитные проверки и сохраните порядок причин отказа: заказ отсутствует, не оплачен, затем уже отправлен. Если заказ со статусом `PENDING` отмечен как отправленный, метод по-прежнему должен вернуть `NOT_PAID`. **Ранний возврат** завершает метод до его конца. **Защитная проверка** использует его, когда условие не позволяет перейти к следующему шагу. [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## Заменяем вложенные `if` защитными условиями

`canCancelBefore` возвращает `ALLOWED` в самом глубоком блоке, если заказ существует, оплачен и ещё не отправлен. Если проверка не проходит, метод возвращает соответствующую причину на том же уровне. `canCancel` проверяет те же три условия сверху вниз и возвращает первую найденную причину отказа. Число условий остаётся прежним. Меняются глубина вложенности и порядок чтения кода.

![Принять заказ и последовательно проверить, равен ли он null, не оплачен ли он и отправлен ли он. Первое истинное условие даёт соответственно NOT_FOUND, NOT_PAID или ALREADY_SHIPPED. Если все три условия ложны, метод возвращает ALLOWED.](/assets/img/architecture/java-early-return-ru.svg)

Если условие ложно, проверка продолжается вниз по левой ветви. Чтобы получить `ALLOWED`, нужно пройти все три защитных условия.

## Сохраняем порядок проверок

Первая проверка `order == null` позволяет избежать вызова `order.status()` или `order.shipped()` при отсутствии заказа. Оплату проверяем до отправки. Даже если данные противоречивы и у заказа со статусом `PENDING` поле `shipped` равно `true`, исходный метод вернёт `NOT_PAID`. Если поменять эти проверки местами, результатом будет `ALREADY_SHIPPED`. Это может изменить поведение вызывающего кода, который сопоставляет результат с ошибкой API.

## Проверяем оба метода на пяти входных данных

Сохраните код ниже в файл `OrderCancellation.java` и выполните команду `java OrderCancellation.java` в Java 21. Для каждого входного значения `main` отдельно сравнивает оба результата с одним и тем же ожидаемым значением и выбрасывает `AssertionError`, если хотя бы один результат отличается.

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

| Входной заказ | Ожидаемый результат |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

На Zulu OpenJDK 21.0.1 оба метода вернули все пять ожидаемых результатов из таблицы. Фактический вывод — `Both methods passed all 5 cases.`

## Когда подходят защитные условия

Защитные условия удобны при проверке входных данных, обработке отсутствующего результата поиска и отклонении недопустимого перехода состояния, если обработку можно завершить при первом сбое. Если метод собирает все ошибки валидации, ранний возврат может исключить из результата ошибки последующих проверок. Если при успехе и при отказе используется общая запись в журнале аудита, проверьте, не появится ли после переноса `return` путь, который пропускает эту запись.

## Читайте также

- [Как представить отсутствие результата поиска через Java Optional](/ru/posts/2026-11-30-java-optional/)
