---
{
  "title": "Java CompletableFuture：选择执行器与处理超时",
  "description": "在 Java 21 的平台线程和虚拟线程上运行同一流程，再验证 CompletableFuture 超时后，已提交的任务能否完成。",
  "language": "zh-CN",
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

显式传入 `ExecutorService` 来指定异步任务在哪里运行，再用 `CompletableFuture` 串联结果。Java 21 示例分别用平台线程和虚拟线程处理同一订单，两次都输出 23000 KRW 的收据。另一个示例验证了超时的影响：即使 `join()` 抛出的异常以 `TimeoutException` 为原因，已提交的任务仍然可以完成。 [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## 如何选择方法

<div class="api-method-table">

| 方法 | 使用场景 | 实际例子 |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | 提交异步任务，前者返回结果值，后者以 `Void` 完成。 | 查询订单／刷新缓存 |
| `thenApply` | 转换成功结果。 | 提取订单 ID |
| `thenCompose` | 根据成功结果发起下一项异步工作，并接入它的结果。 | 根据订单摘要开具收据 |
| `thenCombine` | 两个已启动的阶段都成功后，合并结果。 | 商品价格加上运费 |
| `thenAccept` / `thenRun` | 成功后执行副作用，只有前者接收结果值。 | 记录订单 ID／增加完成计数 |
| `allOf` | 所有阶段结束后完成。有阶段失败时以异常完成，不收集各阶段的值。 | 等待收据和审计日志都完成 |
| `whenComplete` / `exceptionally` / `handle` | 观察成功或失败／只从失败中恢复／转换两种结果。 | 记录失败／采用合同约定的备用运费／返回状态 |
| `orTimeout` / `completeOnTimeout` | 到期仍未完成时，将同一个 Future 分别以异常或备用值完成。 | 报告超时错误／显示可选字段的默认值 |

</div>

## 把同一组任务提交给两种执行器

需要 JDK 21。订单查询和运费查询分别通过 `supplyAsync` 提交，可以独立推进。第一个执行器复用两个平台线程，第二个为每个任务创建一个虚拟线程。两者都使用 try-with-resources，`close()` 会启动有序关闭并等待任务结束。[Java 21 Executors API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![分别查询订单 42 的商品价格 20000 KRW 和运费 3000 KRW。审计和收据步骤均完成后，程序输出 23000 KRW。](/assets/img/architecture/2026-11-30-java-completablefuture-zh-CN.svg)

图中展示了订单处理过程。`thenApply` 提取 ID 并交给 `thenAccept` 写审计日志，同时 `thenCombine` 等待运费并将其计入总价。`thenCompose` 用总价把收据任务提交给同一个执行器，并接入该任务的完成结果。`allOf(receipt, audit).join()` 成功后，`receipt.join()` 读取已完成的值。之后代码还用 `submit/get` 检查单项任务并演示超时，这两步省略在图外。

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

## 观察失败、恢复和超时

`whenComplete` 记录失败。回调正常返回时，原有结果继续传递。本例中 `exceptionally` 收到失败并返回 3000。`handle` 接到原本失败的阶段，将其转换为 `unavailable`。实际计费只有在合同明确允许时才使用备用运费。

第一个示例中，`completeOnTimeout` 在 30 ms 后用 `fallback` 正常完成仍在等待的 Future。第二个示例中，已提交的任务在门闩处等待，直到 `orTimeout` 以 `TimeoutException` 完成 Future。门闩放行后任务完成，但 Future 已经超时，因此 `complete` 返回 `false`。HTTP 或数据库操作的期限和取消机制应在负责该操作的客户端或驱动程序中配置。 超时示例先等待任务启动，再设置期限。 [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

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

## 运行示例

将两个文件保存在同一目录，然后执行以下命令。

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

下面是用 Zulu OpenJDK 21.0.1 编译后一次实际运行的输出。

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

预期结果是 `order`、`shipping` 和 `receipt` 在平台线程上均显示 `virtual=false`，在虚拟线程上均显示 `virtual=true`。两次都输出 23000 KRW 的收据。独立任务和审计日志的输出顺序可能变化。`submit` 返回单项任务的 `Future`，`get` 等待并取得结果。探测任务会报告自己的 `isVirtual()` 返回值。

## 后续步骤在哪个线程执行，如何等待

- 对普通 `CompletableFuture` 使用 `thenApplyAsync` 等异步方法时，省略执行器不会继承前一阶段的执行器。默认使用 `ForkJoinPool.commonPool()`。如果公共池的并行度不足 2，则为每项任务创建一个线程。子类可用 `defaultExecutor()` 更改实例异步方法的默认执行器。需要指定执行位置时，显式传入执行器。
- `thenApply` 和 `thenCombine` 等非异步回调没有固定的执行线程。完成当前 Future 的线程或调用完成方法的其他线程都可能执行它们。如果阶段已经结束，注册回调的线程也可能立即执行它。
- 结果尚未就绪时，`join()` 和 `get()` 都可能等待。本例的普通失败会让 `join()` 抛出非受检的 `CompletionException`，让 `get()` 抛出受检的 `ExecutionException`。`get()` 等待时被中断会抛出 `InterruptedException`，也可用 `get(timeout, unit)` 限制调用方的等待时间。[Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` 模拟 I/O 等待。示例没有进行性能测试。虚拟线程可容纳大量等待中的任务，数据库连接数和外部服务的并发上限仍然有效。[OpenJDK JEP 444](https://openjdk.org/jeps/444) · [虚拟线程与数据库连接限制](/zh-CN/posts/2026-11-03-virtual-threads-db-semaphore/)
