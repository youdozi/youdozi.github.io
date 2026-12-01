---
{
  "title": "Java CompletableFuture: Executor wählen und Timeouts behandeln",
  "description": "Denselben Java-21-Ablauf auf Plattform- und virtuellen Threads ausführen und prüfen, ob eine Aufgabe nach dem Timeout des CompletableFuture noch endet.",
  "language": "de",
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

Geben Sie mit `ExecutorService` an, wo asynchrone Aufgaben laufen, und verknüpfen Sie ihre Ergebnisse mit `CompletableFuture`. Im Java-21-Beispiel ergibt dieselbe Bestellung auf Plattform- wie auf virtuellen Threads einen Beleg über 23000 KRW. Ein weiteres Beispiel zeigt, dass die eingereichte Aufgabe noch enden kann, wenn `join()` bereits eine Ausnahme mit der Ursache `TimeoutException` meldet. [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## Welche Methode passt?

<div class="api-method-table">

| Methode | Einsatz | Praxisbeispiel |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | Asynchrone Arbeit einreichen. Die erste Methode liefert einen Wert, die zweite einen Abschluss vom Typ `Void`. | Bestellung abrufen / Cache aktualisieren |
| `thenApply` | Einen erfolgreichen Wert umwandeln. | Bestell-ID auslesen |
| `thenCompose` | Mit einem erfolgreichen Wert eine weitere asynchrone Aufgabe starten und deren Ergebnis einbinden. | Beleg aus der Bestellübersicht erstellen |
| `thenCombine` | Zwei bereits gestartete Stufen zusammenführen, sobald beide erfolgreich sind. | Artikelpreis und Versandkosten addieren |
| `thenAccept` / `thenRun` | Nach Erfolg eine Nebenwirkung ausführen. Nur die erste Methode erhält den Wert. | Bestell-ID protokollieren / Zähler abgeschlossener Vorgänge erhöhen |
| `allOf` | Schließt ab, wenn alle Stufen beendet sind. Bei einem Fehler schließt es mit einer Ausnahme ab und sammelt keine Einzelwerte. | Auf Beleg und Auditprotokoll warten |
| `whenComplete` / `exceptionally` / `handle` | Erfolg oder Fehler beobachten / nur Fehler behandeln / beide Ausgänge umwandeln. | Fehler protokollieren / vertragliche Ersatzversandkosten verwenden / Status zurückgeben |
| `orTimeout` / `completeOnTimeout` | Ist das Future bei Fristablauf noch offen, wird dasselbe Future mit einer Ausnahme bzw. einem Ersatzwert abgeschlossen. | Fristüberschreitung melden / Standardwert für ein optionales Feld anzeigen |

</div>

## Dieselben Aufgaben an zwei Executors übergeben

Voraussetzung ist JDK 21. Die Bestell- und Versandabfragen werden getrennt mit `supplyAsync` eingereicht und können unabhängig laufen. Der erste Executor verwendet zwei Plattform-Threads wieder, der zweite erstellt pro Aufgabe einen virtuellen Thread. Beide werden mit try-with-resources verwendet. `close()` leitet das geordnete Herunterfahren ein und wartet auf das Ende der Aufgaben. [Java 21 Executors API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![Für Bestellung 42 werden der Artikelpreis von 20000 KRW und die Versandkosten von 3000 KRW getrennt abgefragt. Sobald Auditprotokoll und Beleg fertig sind, gibt das Programm 23000 KRW aus.](/assets/img/architecture/2026-11-30-java-completablefuture-de.svg)

Die Grafik zeigt den Ablauf für die Bestellung. `thenApply` extrahiert die ID für das Auditprotokoll in `thenAccept`. Gleichzeitig wartet `thenCombine` auf die Versandkosten und addiert sie zum Artikelpreis. Mit der Summe reicht `thenCompose` die Belegaufgabe beim selben Executor ein und bindet ihren Abschluss ein. Nach erfolgreichem `allOf(receipt, audit).join()` liest `receipt.join()` den bereits vorliegenden Wert. Der anschließende Einzeltest mit `submit/get` und das Timeout-Beispiel stehen im Code.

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

## Fehler beobachten, behandeln und Zeitlimits setzen

`whenComplete` protokolliert den Fehler und reicht das ursprüngliche Ergebnis weiter, sofern der Callback normal zurückkehrt. Hier erreicht der Fehler `exceptionally`, das 3000 zurückgibt. `handle` wird an die ursprüngliche fehlgeschlagene Stufe angehängt und wandelt sie in `unavailable` um. Bei einer echten Abrechnung sind Ersatzversandkosten nur zulässig, wenn ein ausdrücklicher Vertrag sie vorsieht.

Im ersten Beispiel schließt `completeOnTimeout` ein ausstehendes Future nach 30 ms regulär mit `fallback` ab. Im zweiten wartet die eingereichte Aufgabe an einem Latch, bis `orTimeout` das Future mit `TimeoutException` abschließt. Sobald das Latch öffnet, endet die Aufgabe. `complete` liefert `false`, weil das Future bereits abgelaufen ist. Fristen und Abbruch für HTTP- oder Datenbankoperationen konfigurieren Sie im zuständigen Client oder Treiber. Im Timeout-Beispiel beginnt die Frist erst, nachdem die Aufgabe gestartet ist. [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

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

## Ausführen und Ausgabe prüfen

Beide Dateien im selben Verzeichnis speichern und diese Befehle ausführen.

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

Die folgende Ausgabe stammt aus einem tatsächlichen Durchlauf nach der Kompilierung mit Zulu OpenJDK 21.0.1.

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

Erwartet wird für `order`, `shipping` und `receipt` bei Plattform-Threads jeweils `virtual=false` und bei virtuellen Threads `virtual=true`. Beide Durchläufe geben denselben Beleg über 23000 KRW aus. Die Reihenfolge der unabhängigen Aufgaben und des Auditprotokolls kann sich ändern. `submit` liefert das `Future` einer einzelnen Aufgabe, `get` wartet auf den Wert. Der Einzeltest gibt das Ergebnis von `isVirtual()` für diese Aufgabe aus.

## Threads für Folgeschritte und Warteverhalten

- Bei einem gewöhnlichen `CompletableFuture` übernehmen asynchrone Methoden wie `thenApplyAsync` ohne Executor-Argument den Executor des vorherigen Schritts nicht. Standardmäßig verwenden sie `ForkJoinPool.commonPool()`. Liegt dessen Parallelitätsgrad unter zwei, entsteht für jede Aufgabe ein neuer Thread. Eine Unterklasse kann `defaultExecutor()` für asynchrone Instanzmethoden überschreiben. Wenn der Ausführungsort wichtig ist, den Executor ausdrücklich angeben.
- Nicht asynchrone Folgeschritte wie `thenApply` und `thenCombine` sind an keinen festen Thread gebunden. Der Thread, der das aktuelle Future abschließt, oder ein anderer Aufrufer einer Abschlussmethode kann sie ausführen. Ist die Stufe bereits abgeschlossen, kann der registrierende Thread den Folgeschritt sofort ausführen.
- `join()` und `get()` können beide auf ein ausstehendes Ergebnis warten. Bei einem gewöhnlichen Fehler wie im Beispiel wirft `join()` eine ungeprüfte `CompletionException`, während `get()` eine geprüfte `ExecutionException` wirft. `get()` meldet einen Interrupt beim Warten mit `InterruptedException`. `get(timeout, unit)` kann die Wartezeit des Aufrufers begrenzen. [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` simuliert das Warten auf I/O. Das Beispiel enthält keine Leistungsmessung. Virtuelle Threads erlauben viele wartende Aufgaben. Die Grenzen für Datenbankverbindungen und gleichzeitige Aufrufe externer Dienste gelten weiterhin. [OpenJDK JEP 444](https://openjdk.org/jeps/444) · [Virtuelle Threads und Datenbankverbindungslimits](/de/posts/2026-11-03-virtual-threads-db-semaphore/)
