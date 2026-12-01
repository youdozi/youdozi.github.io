---
{
  "title": "Java CompletableFuture: elegir un ejecutor y gestionar los tiempos de espera",
  "description": "Ejecuta el mismo flujo de Java 21 en hilos de plataforma y virtuales y comprueba si una tarea acaba después de vencer el plazo del CompletableFuture.",
  "language": "es",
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

Indica con un `ExecutorService` explícito dónde se ejecutan las tareas asíncronas y conecta sus resultados con `CompletableFuture`. El ejemplo de Java 21 procesa el mismo pedido en hilos de plataforma y virtuales. En ambos casos genera un recibo por 23000 KRW. Otro ejemplo muestra que la tarea enviada puede terminar aunque `join()` ya haya lanzado una excepción cuya causa es `TimeoutException`. [API de CompletableFuture en Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [API de ExecutorService en Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## Cómo elegir un método

<div class="api-method-table">

| Método | Cuándo usarlo | Ejemplo práctico |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | Enviar una tarea asíncrona. El primero produce un valor y el segundo una finalización de tipo `Void`. | Consultar un pedido / actualizar una caché |
| `thenApply` | Transformar el valor de una etapa exitosa. | Extraer el ID del pedido |
| `thenCompose` | Iniciar otra tarea asíncrona a partir de un resultado exitoso y encadenar su resultado. | Emitir un recibo desde el resumen del pedido |
| `thenCombine` | Combinar dos etapas ya iniciadas cuando ambas terminan con éxito. | Sumar el precio del artículo y los gastos de envío |
| `thenAccept` / `thenRun` | Ejecutar un efecto secundario tras el éxito. Solo el primero recibe el valor. | Registrar el ID / incrementar un contador de operaciones completadas |
| `allOf` | Completar cuando terminan todas las etapas. Un fallo causa una finalización con excepción. Los valores individuales quedan en sus etapas. | Esperar el recibo y el registro de auditoría |
| `whenComplete` / `exceptionally` / `handle` | Observar ambos resultados / recuperarse solo de un fallo / transformar ambos resultados. | Registrar un fallo / usar un importe de envío pactado / devolver un estado |
| `orTimeout` / `completeOnTimeout` | Si se agota el plazo, completar el mismo Future pendiente con una excepción o un valor alternativo, respectivamente. | Informar de un plazo vencido / mostrar el valor predeterminado de un campo opcional |

</div>

## Enviar las mismas tareas a dos ejecutores

Necesitas JDK 21. Las consultas del pedido y de los gastos de envío se envían por separado con `supplyAsync` y pueden avanzar de forma independiente. El primer ejecutor reutiliza dos hilos de plataforma. El segundo crea un hilo virtual para cada tarea. Ambos usan try-with-resources. `close()` inicia un cierre ordenado y espera a que terminen las tareas. [API de Executors en Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [API de ExecutorService en Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![Se consultan por separado el precio del artículo de 20000 KRW y los gastos de envío de 3000 KRW del pedido 42. El programa imprime 23000 KRW al terminar la auditoría y el recibo.](/assets/img/architecture/2026-11-30-java-completablefuture-es.svg)

El diagrama muestra el proceso del pedido. `thenApply` extrae el ID para que `thenAccept` lo anote en el registro de auditoría. A la vez, `thenCombine` espera los gastos de envío y los suma al precio. `thenCompose` usa ese total para enviar la tarea del recibo al mismo ejecutor y encadena su finalización. Tras el éxito de `allOf(receipt, audit).join()`, `receipt.join()` lee el valor ya disponible. El código continúa con una prueba de una sola tarea mediante `submit/get` y un ejemplo de tiempo de espera que no aparecen en el diagrama.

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

## Observar un fallo, recuperarse y aplicar un plazo

`whenComplete` registra el fallo y transmite el resultado original si la función de devolución termina normalmente. Aquí el fallo llega a `exceptionally`, que devuelve 3000. `handle` se conecta a la etapa original que falló y la transforma en `unavailable`. En una facturación real, usa gastos de envío alternativos solo si un contrato explícito los autoriza.

En el primer ejemplo, `completeOnTimeout` completa normalmente un Future pendiente con `fallback` transcurridos 30 ms. En el segundo, la tarea enviada espera en un `CountDownLatch` hasta que `orTimeout` completa el Future con `TimeoutException`. Al abrirse el bloqueo, la tarea termina y `complete` devuelve `false` porque el Future ya agotó su plazo. Configura los plazos y la cancelación de las operaciones HTTP o de base de datos en el cliente o controlador que las realiza. La prueba espera a que arranque la tarea antes de fijar el plazo. [API de CompletableFuture en Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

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

## Ejecutar los ejemplos

Guarda ambos archivos en el mismo directorio y ejecuta estos comandos.

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

Esta salida corresponde a una ejecución real tras compilar con Zulu OpenJDK 21.0.1.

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

El resultado esperado es que `order`, `shipping` y `receipt` muestren `virtual=false` con hilos de plataforma y `virtual=true` con hilos virtuales. Ambas ejecuciones imprimen el mismo recibo de 23000 KRW. El orden de salida de las tareas independientes y del registro de auditoría puede cambiar. `submit` devuelve el `Future` de una tarea, y `get` espera su valor. La prueba muestra el resultado de `isVirtual()` para esa tarea.

## Hilos de las etapas posteriores y espera

- En un `CompletableFuture` normal, un método asíncrono como `thenApplyAsync` sin ejecutor explícito no hereda el de la etapa anterior. Por defecto usa `ForkJoinPool.commonPool()`. Si el paralelismo del grupo común es inferior a dos, se crea un hilo por tarea. Una subclase puede redefinir `defaultExecutor()` para los métodos asíncronos de instancia. Indica el ejecutor cuando importe dónde se ejecuta la tarea.
- Las continuaciones síncronas como `thenApply` y `thenCombine` no tienen un hilo fijo. Las puede ejecutar el hilo que completa el Future actual u otro que invoque un método de finalización. Si la etapa ya ha terminado, el hilo que registra la continuación puede ejecutarla inmediatamente.
- Tanto `join()` como `get()` pueden esperar un resultado pendiente. En un fallo habitual como el del ejemplo, `join()` lanza una `CompletionException` no comprobada y `get()` una `ExecutionException` comprobada. Si se interrumpe la espera de `get()`, se lanza `InterruptedException`. `get(timeout, unit)` puede limitar cuánto espera el código que llama. [API de CompletableFuture en Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` simula una espera de E/S. El ejemplo no mide el rendimiento. Los hilos virtuales permiten mantener muchas tareas en espera. Siguen vigentes los límites de conexiones a la base de datos y de peticiones simultáneas a servicios externos. [OpenJDK JEP 444](https://openjdk.org/jeps/444) · [Hilos virtuales y límites de conexiones a la base de datos](/es/posts/2026-11-03-virtual-threads-db-semaphore/)
