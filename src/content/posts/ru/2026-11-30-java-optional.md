---
{
  "title": "Java Optional: когда использовать orElseGet при отсутствии результата",
  "description": "Java Optional для штатного отсутствия результата с сохранением ошибок поиска. Пример с покупателем показывает разницу между orElse и orElseGet.",
  "language": "ru",
  "translationKey": "2026-11-30-java-optional",
  "routeSlug": "2026-11-30-java-optional",
  "kind": "post",
  "publishedAt": "2026-11-30T14:00:59+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "optional"
  ],
  "reviewSources": [
    "https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier)"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Контракты и версии сверены с Oracle Java 8 и 25 API. Пример выполнен на Zulu OpenJDK 21.0.1.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

Возвращайте `Optional`, если поиск может завершиться успешно и ничего не найти. В примере имя покупателя возвращается как `Optional<String>`. Используйте `orElse` для готового значения по умолчанию и `orElseGet`, чтобы вычислить его только при пустом результате. Передавайте ошибки поиска или проверки через исключение или явный результат с ошибкой и всегда возвращайте экземпляр `Optional`. [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## Создание: `empty`, `of`, `ofNullable`

Если результата заведомо нет, используйте `Optional.empty()`, а если значение обязательно, используйте `Optional.of(value)`. Вызов `of(null)` сразу выбрасывает `NullPointerException`. На границе со старым интерфейсом, который может вернуть `null`, используйте `ofNullable(value)`. Так устроен поиск неизвестного ID в примере ниже.

## Проверка и извлечение: `isPresent`, `isEmpty`, `get`

`isPresent()` возвращает истину при наличии значения. Метод `isEmpty()` из Java 11 возвращает обратный результат. Вызов `get()` после проверки `isPresent()` работает на одном и том же экземпляре. Для простого преобразования или подстановки запасного значения `map` и `orElseGet` выражают намерение напрямую. Если в каждой ветке несколько действий, проще читать явное условие, которое проверяет и раскрывает одну и ту же локальную переменную. Вызов `get()` у пустого экземпляра приводит к `NoSuchElementException`.

## Преобразование: `filter`, `map`, `flatMap`

`filter` сохраняет значение, если оно удовлетворяет условию. Например, `filter(name -> !name.trim().isEmpty())` отсеивает имена, которые пусты после обрезки. `map(String::trim)` преобразует значение. Если функция преобразования вернула `null`, результатом будет пустой `Optional`. Если следующий поиск уже возвращает `Optional`, используйте `flatMap`, чтобы избежать вложенности. При отсутствии результата такой поиск должен вернуть `Optional.empty()`. Если функция в `flatMap` вернёт `null`, возникнет `NullPointerException`. При пустом входе ни одна из трёх функций не выполняется, но все три метода требуют передать функцию, отличную от `null`. Исключения из функций доходят до вызывающего кода, поэтому `Optional` не предотвращает все NPE.

## Выбор действия: `ifPresent` и `ifPresentOrElse`

Чтобы вывести имя только при его наличии, используйте `ifPresent`. В `ifPresentOrElse` из Java 9 можно передать и действие на случай отсутствия имени. Используется только функция выбранной ветки. Побочные эффекты, например запись в журнал или отправку уведомления, легче заметить в этих методах или в явной ветке, чем внутри `map`. Если в длинной цепочке теряется бизнес-правило, выделите шаги в именованные методы или локальные переменные.

## Запасной результат: `or`, `orElse`, `orElseGet`

Метод `or` из Java 9 подходит, если запасной поиск, например во втором хранилище, тоже возвращает `Optional`. Функция-поставщик вызывается при пустом исходном результате. Если поставщик или результат его вызова равен `null`, возникнет `NullPointerException`. Вызов `orElse("Guest")` удобен для готового значения. Аргумент `orElse(guest("eager"))` вычисляется до вызова метода, поэтому `guest` выполнится даже при найденном покупателе. Тело лямбды в `orElseGet(() -> guest("lazy"))` выполняется только при отсутствии значения. Сам вызов `makeSupplier()` в `orElseGet(makeSupplier())` подчиняется обычным правилам вычисления аргументов. Вызов `orElse(null)` разрешён. За пределами явной границы со старым интерфейсом он снова заставляет следующий вызывающий код обрабатывать `null`.

## Исключения: две перегрузки `orElseThrow`

Если отсутствие значения для текущей операции считается ошибкой, `orElseThrow()` из Java 10 выбрасывает ту же `NoSuchElementException`, что и `get()`, и делает этот путь заметным в месте вызова. В `orElseThrow(supplier)` из Java 8 можно передать функцию, которая создаёт подходящее исключение. Она вызывается только при отсутствии значения. Тогда `null` вместо поставщика или его результата ведёт к `NullPointerException`.

## Объединение результатов: `stream`

Метод `stream()` из Java 9 возвращает последовательный поток с одним элементом или без элементов. Если пакетный поиск даёт `Stream<Optional<T>>`, вызов `flatMap(Optional::stream)` сохраняет найденные значения в порядке обхода.

## Контракты объекта: `equals`, `hashCode`, `toString`

Два пустых экземпляра равны. Если в обоих есть значения, сравнение делегируется их `equals`. Хеш берётся у значения, а для пустого экземпляра он равен `0`. `Optional` относится к классам, основанным на значениях. Не проверяйте отсутствие или равенство через `==` и не используйте экземпляры для синхронизации. Формат `toString()` не задан. Эта строка предназначена для отладки и не подходит как контракт хранения или разбора.

## Запускаем поиск покупателя

![После поиска ID 7 или 8 вернуть найденное имя, а при пустом результате вызвать guest и вернуть Guest.](/assets/img/architecture/2026-11-30-java-optional-ru.svg)

На схеме показаны две ветки `orElseGet` из примера. Для ID 7 сразу возвращается имя. Только для ID 8 вызывается `guest`. Код также сравнивает этот вызов с `orElse` и проверяет другие методы.

Сохраните код в `OptionalDemo.java`. Для полного примера нужен JDK 11 или новее.

```java
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class OptionalDemo {
    static Optional<String> findBuyer(int id) {
        String name = id == 7 ? "Mina" : null;
        return Optional.ofNullable(name);
    }

    static String guest(String label) {
        System.out.println("fallback: " + label);
        return "Guest";
    }

    public static void main(String[] args) {
        Optional<String> buyer = findBuyer(7);
        Optional<String> missing = findBuyer(8);

        System.out.println("eager: " + buyer.orElse(guest("eager")));
        System.out.println("lazy: " +
                buyer.orElseGet(() -> guest("lazy")));
        System.out.println("missing: " +
                missing.orElseGet(() -> guest("missing")));

        System.out.println("map null is empty: " +
                buyer.map(name -> null).isEmpty());
        try {
            buyer.flatMap(name -> null);
        } catch (NullPointerException e) {
            System.out.println("flatMap: NullPointerException");
        }
        try {
            missing.get();
        } catch (NoSuchElementException e) {
            System.out.println("get: NoSuchElementException");
        }
        try {
            missing.orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("orElseThrow: NoSuchElementException");
        }
        try {
            missing.orElseThrow(() -> new IllegalStateException("buyer 8"));
        } catch (IllegalStateException e) {
            System.out.println("custom: " + e.getMessage());
        }

        String names = Stream.of(buyer, missing)
                .flatMap(Optional::stream)
                .collect(Collectors.joining(", "));
        System.out.println("stream: " + names);
    }
}
```

```sh
javac -version
java -version
javac --release 11 OptionalDemo.java
java OptionalDemo
```

Это вывод, полученный на Zulu OpenJDK 21.0.1. В отдельных проверках компиляции `javac --release` из того же JDK подтвердил границы доступности API в Java 8, 9, 10 и 11. Небольшой пример перегрузки с поставщиком исключения также скомпилирован и запущен на Java 8.

```text
fallback: eager
eager: Mina
lazy: Mina
fallback: missing
missing: Guest
map null is empty: true
flatMap: NullPointerException
get: NoSuchElementException
orElseThrow: NoSuchElementException
custom: buyer 8
stream: Mina
```

Для ID 7 выводится `fallback: eager`, хотя имя `Mina` найдено. Вызов `orElseGet` с тем же ID выводит `lazy: Mina` без вызова `guest`. Только при ID 8 вызов `orElseGet` выводит `fallback: missing` и возвращает `Guest`.

## Справочник по методам

В скобках указана версия Java, в которой появился метод. Для фабричных методов последний столбец описывает результат или входное значение `null`.

| Метод | Назначение и поведение без значения |
| --- | --- |
| `empty()` (8) | Вернуть пустой результат. |
| `of(value)` (8) | Обернуть обязательное значение. NPE при `null`. |
| `ofNullable(value)` (8) | Обернуть значение, допускающее `null`. Пусто при `null`. |
| `isPresent()` (8) | Проверить наличие. Ложь для пустого экземпляра. |
| `isEmpty()` (11) | Проверить отсутствие. Истина для пустого экземпляра. |
| `get()` (8) | Извлечь значение. `NoSuchElementException`, если пусто. |
| `filter(predicate)` (8) | Сохранить значение по условию. Пустой вход даёт пустой результат. |
| `map(mapper)` (8) | Преобразовать значение. Пустой результат при пустом входе или результате `null`. |
| `flatMap(mapper)` (8) | Связать поиски, возвращающие `Optional`. Пустой вход остаётся пустым. |
| `ifPresent(action)` (8) | Выполнить действие при значении. Пустой экземпляр ничего не запускает. |
| `ifPresentOrElse(…)` (9) | Выполнить одну из двух веток. Если пусто, выбрать ветку отсутствия. |
| `or(supplier)` (9) | Выбрать запасной `Optional`. Если пусто, вызвать поставщика. |
| `orElse(value)` (8) | Выбрать запасное значение. Если пусто, вернуть переданный аргумент. |
| `orElseGet(supplier)` (8) | Вычислить запасное значение. Если пусто, вызвать поставщика. |
| `orElseThrow()` (10) | Потребовать значение. Если пусто, выбросить `NoSuchElementException`. |
| `orElseThrow(supplier)` (8) | Потребовать значение. Если пусто, выбросить созданное исключение. |
| `stream()` (9) | Получить последовательный поток. Если пусто, элементов нет. |
| `equals(other)` (8) | Сравнить содержимое. Пустой экземпляр равен другому пустому `Optional`. |
| `hashCode()` (8) | Получить хеш содержимого. Если пусто, вернуть `0`. |
| `toString()` (8) | Получить строку для отладки. Если пусто, указать отсутствие. |

## Выбор контракта возврата

Если запрос заказов выполнен успешно и у покупателя нет заказов, достаточно пустого списка. Используйте `Optional<List<T>>`, когда отсутствие списка и найденный список без элементов означают разное. Например, верните пустой `Optional`, если покупатель не найден, и `Optional` с пустым списком, если покупатель существует, но заказов нет.

В JDK `Optional` задуман прежде всего как тип возвращаемого значения. Поля и параметры могут выражать отсутствие через тип, но тогда вход нужно оборачивать, и вызывающий код всё ещё может передать ссылку `null`. Для DTO и сущностей проверьте, как сериализатор или ORM читает и записывает пропущенные поля, явные `null` и значения. Если отсутствие поля и `null` имеют разные смыслы в API, модель должна сохранять оба состояния.

## Источники

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
