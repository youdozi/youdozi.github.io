---
{
  "title": "Java CompletableFuture: выбор исполнителя и обработка тайм-аутов",
  "description": "Запустите один сценарий Java 21 в платформенных и виртуальных потоках и проверьте, завершится ли задача после тайм-аута CompletableFuture.",
  "language": "ru",
  "translationKey": "2026-11-30-java-completablefuture",
  "routeSlug": "2026-11-30-java-completablefuture",
  "kind": "post",
  "publishedAt": "2026-11-30T15:40:45+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "completablefuture",
    "virtual-threads"
  ],
  "reviewSources": [
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html",
    "https://openjdk.org/jeps/444"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the Java 21 API and JEP 444. Compiled and ran both examples on Zulu OpenJDK 21.0.1.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

Задайте `ExecutorService`, чтобы выбрать, где выполняются асинхронные задачи, и свяжите их результаты с помощью `CompletableFuture`. В примере на Java 21 один и тот же заказ обрабатывается в платформенных и виртуальных потоках. В обоих случаях сумма в квитанции составляет 23000 KRW. Отдельный пример показывает, что отправленная задача может завершиться, даже когда `join()` уже выбросил исключение с причиной `TimeoutException`. [API CompletableFuture в Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [API ExecutorService в Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## Как выбрать метод

<div class="api-method-table">

| Метод | Когда использовать | Пример |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | Передать задачу на асинхронное выполнение. Первый метод даёт значение, второй — завершение с типом `Void`. | Найти заказ / обновить кэш |
| `thenApply` | Преобразовать результат успешного этапа. | Извлечь идентификатор заказа |
| `thenCompose` | Запустить следующую асинхронную задачу по успешному результату и связать её результат с цепочкой. | Выписать квитанцию по сводке заказа |
| `thenCombine` | Объединить результаты двух уже запущенных этапов, когда оба завершатся успешно. | Сложить цену товара и стоимость доставки |
| `thenAccept` / `thenRun` | Выполнить действие с побочным эффектом после успеха. Значение получает только первый метод. | Записать идентификатор / увеличить счётчик завершений |
| `allOf` | Дождаться завершения всех этапов. Любой сбой приводит к завершению с исключением. Отдельные значения остаются в своих этапах. | Дождаться квитанции и записи аудита |
| `whenComplete` / `exceptionally` / `handle` | Наблюдать оба исхода / восстановиться только после ошибки / преобразовать оба исхода. | Записать ошибку / применить договорную стоимость доставки / вернуть статус |
| `orTimeout` / `completeOnTimeout` | По истечении срока завершить тот же ещё ожидающий Future исключением или запасным значением соответственно. | Сообщить об истечении срока / показать значение по умолчанию для необязательного поля |

</div>

## Передаём одинаковые задачи двум исполнителям

Понадобится JDK 21. Запросы заказа и стоимости доставки отправляются по отдельности через `supplyAsync` и могут выполняться независимо. Первый исполнитель повторно использует два платформенных потока, второй создаёт виртуальный поток для каждой задачи. Оба открываются через try-with-resources. Метод `close()` запускает штатное завершение работы и ждёт окончания задач. [API Executors в Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [API ExecutorService в Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![Для заказа 42 цена товара 20000 KRW и стоимость доставки 3000 KRW запрашиваются отдельно. Когда запись аудита и квитанция готовы, программа выводит 23000 KRW.](/assets/img/architecture/2026-11-30-java-completablefuture-ru.svg)

На схеме показана обработка заказа. `thenApply` извлекает идентификатор, а `thenAccept` записывает его в журнал аудита. Параллельно `thenCombine` ждёт стоимость доставки и прибавляет её к цене товара. `thenCompose` использует сумму, чтобы передать задачу создания квитанции тому же исполнителю и связать её завершение с цепочкой. После успешного `allOf(receipt, audit).join()` вызов `receipt.join()` читает готовое значение. Дальнейшая проверка одной задачи через `submit/get` и пример тайм-аута показаны в коде.

`FutureExample.java`

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class FutureExample {
    record Order(int id, int price) {}
    record Summary(int orderId, int total) {}

    public static void main(String[] args) throws Exception {
        try (var pool = Executors.newFixedThreadPool(
                2, Thread.ofPlatform().name("platform-", 0).factory())) {
            demo("platform", pool);
        }
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            demo("virtual", executor);
        }
    }

    static void demo(String name, ExecutorService executor) throws Exception {
        System.out.println("[" + name + "]");

        var order = CompletableFuture.supplyAsync(
                () -> {
                    blockingStep("order");
                    return new Order(42, 20_000);
                }, executor);

        var shipping = CompletableFuture.supplyAsync(
                () -> {
                    blockingStep("shipping");
                    return 3_000;
                }, executor);

        var summary = order.thenCombine(shipping,
                (o, fee) -> new Summary(o.id(), o.price() + fee));

        var receipt = summary.thenCompose(s -> CompletableFuture.supplyAsync(
                () -> {
                    blockingStep("receipt");
                    return "order %d: %d KRW".formatted(s.orderId(), s.total());
                }, executor));

        var audit = order.thenApply(Order::id)
                .thenAccept(id -> System.out.println("audit: " + id));

        CompletableFuture.allOf(receipt, audit).join();
        System.out.println(receipt.join());

        var probe = executor.submit(() -> Thread.currentThread().isVirtual());
        System.out.println("submit/get: " + probe.get());

        // 완료시키는 작업이 없는 Future로 대기 시간 초과만 재현한다.
        String fallback = new CompletableFuture<String>()
                .completeOnTimeout("fallback", 30, TimeUnit.MILLISECONDS)
                .join();
        System.out.println("timeout: " + fallback);
    }

    static void blockingStep(String task) {
        System.out.printf("%s virtual=%s%n",
                task, Thread.currentThread().isVirtual());
        try {
            Thread.sleep(30); // I/O 대기를 흉내 낸다.
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new CompletionException(e);
        }
    }
}
```

## Наблюдаем сбой, обрабатываем его и задаём тайм-аут

`whenComplete` записывает ошибку и передаёт исходный результат дальше, если обратный вызов возвращается нормально. Здесь ошибка доходит до `exceptionally`, который возвращает 3000. `handle` подключается к исходному этапу с ошибкой и преобразует его в `unavailable`. При реальных расчётах запасную стоимость доставки можно применять только при наличии явного договорного условия.

В первом примере `completeOnTimeout` штатно завершает ожидающий Future значением `fallback` через 30 мс. Во втором отправленная задача ожидает на `CountDownLatch`, пока `orTimeout` не завершит Future с `TimeoutException`. Когда защёлка открывается, задача завершается. Вызов `complete` возвращает `false`, поскольку срок Future уже истёк. Настройте сроки и отмену операций HTTP или базы данных в клиенте или драйвере, который выполняет операцию. В этом примере отсчёт начинается после запуска задачи. [API CompletableFuture в Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

`FutureFailureExample.java`

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public class FutureFailureExample {
    public static void main(String[] args) throws Exception {
        var failed = CompletableFuture.<Integer>failedFuture(
                new IllegalStateException("shipping unavailable"));

        int recovered = failed
                .whenComplete((value, error) ->
                        System.out.println("failed: " + (error != null)))
                .exceptionally(error -> 3_000)
                .join();
        System.out.println("recovered: " + recovered);

        String status = failed.handle((value, error) ->
                error == null ? "ok: " + value : "unavailable").join();
        System.out.println(status);

        var started = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var result = new CompletableFuture<String>();
        try (var executor = Executors.newSingleThreadExecutor()) {
            var task = executor.submit(() -> {
                started.countDown();
                release.await();
                return result.complete("finished");
            });
            try {
                started.await();
                result.orTimeout(30, TimeUnit.MILLISECONDS).join();
            } catch (CompletionException e) {
                System.out.println(e.getCause().getClass().getSimpleName());
            } finally {
                release.countDown();
            }
            System.out.println("task finished, late value accepted: " + task.get());
        }
    }
}
```

## Запуск и результат

Сохраните оба файла в одном каталоге и выполните команды.

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

Ниже приведён вывод одного реального запуска после компиляции в Zulu OpenJDK 21.0.1.

```text
[platform]
order virtual=false
shipping virtual=false
audit: 42
receipt virtual=false
order 42: 23000 KRW
submit/get: false
timeout: fallback
[virtual]
order virtual=true
shipping virtual=true
audit: 42
receipt virtual=true
order 42: 23000 KRW
submit/get: true
timeout: fallback
failed: true
recovered: 3000
unavailable
TimeoutException
task finished, late value accepted: false
```

Для `order`, `shipping` и `receipt` ожидается `virtual=false` на платформенных потоках и `virtual=true` на виртуальных. Оба запуска выводят квитанцию на 23000 KRW. Порядок вывода независимых задач и записи аудита может меняться. `submit` возвращает `Future` одной задачи, а `get` ждёт её значение. Проверка выводит результат `isVirtual()` для этой задачи.

## Потоки последующих этапов и ожидание

- В обычном `CompletableFuture` асинхронные методы вроде `thenApplyAsync` без явного исполнителя не наследуют исполнителя предыдущего этапа. По умолчанию используется `ForkJoinPool.commonPool()`. Если уровень параллелизма общего пула ниже двух, для каждой задачи создаётся новый поток. Подкласс может переопределить `defaultExecutor()` для асинхронных методов экземпляра. Указывайте исполнителя явно, если место выполнения важно.
- У неасинхронных продолжений вроде `thenApply` и `thenCombine` нет закреплённого потока. Их может выполнить поток, завершающий текущий Future, или другой поток, вызвавший метод завершения. Если этап уже завершился, продолжение может сразу выполнить поток, который его зарегистрировал.
- `join()` и `get()` могут ждать ещё не готовый результат. При обычной ошибке из примера `join()` выбрасывает непроверяемое исключение `CompletionException`, а `get()` — проверяемое `ExecutionException`. При прерывании ожидания `get()` сообщает об этом через `InterruptedException`. Вариант `get(timeout, unit)` ограничивает время ожидания вызывающего кода. [API CompletableFuture в Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` имитирует ожидание ввода-вывода. Производительность в примере не измеряется. Виртуальные потоки позволяют обслуживать много ожидающих задач. Лимиты подключений к базе и одновременных запросов к внешним сервисам продолжают действовать. [OpenJDK JEP 444](https://openjdk.org/jeps/444) · [Виртуальные потоки и лимиты подключений к БД](/ru/posts/2026-11-03-virtual-threads-db-semaphore/)
