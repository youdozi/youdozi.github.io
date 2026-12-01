---
{
  "title": "Java CompletableFuture で実行先を選び、タイムアウトを扱う",
  "description": "Java 21 で同じ処理をプラットフォームスレッドと仮想スレッドで実行し、Future のタイムアウト後もタスクが完了できるか確認します。",
  "language": "ja",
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

非同期タスクの実行先は `ExecutorService` で明示し、結果は `CompletableFuture` でつなぎます。Java 21 の例では同じ注文処理をプラットフォームスレッドと仮想スレッドで実行し、どちらも 23000 KRW の領収書を出力します。別の例では、`join()` で発生した例外の原因が `TimeoutException` でも、投入したタスクは最後まで実行できることを確認します。 [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## メソッドの選び方

<div class="api-method-table">

| メソッド | 用途 | 実務での例 |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | タスクを非同期で投入します。前者は値を返し、後者は `Void` で完了します。 | 注文の照会／キャッシュの更新 |
| `thenApply` | 成功時の値を変換します。 | 注文 ID を取り出す |
| `thenCompose` | 成功時の値から次の非同期処理を開始し、その結果をつなぎます。 | 注文の集計から領収書を発行する |
| `thenCombine` | 開始済みの二つのステージが成功したら、結果を合成します。 | 商品代金と送料を合算する |
| `thenAccept` / `thenRun` | 成功後に副作用を実行します。値が渡るのは前者だけです。 | 注文 ID を記録する／完了件数を増やす |
| `allOf` | 全ステージの終了を待ちます。失敗があれば例外で完了し、個別の値は集めません。 | 領収書と監査ログの両方を待つ |
| `whenComplete` / `exceptionally` / `handle` | 成否を観察する／失敗のみ回復する／成否の両方を変換する。 | 失敗の記録／契約で定めた代替送料／ステータス応答 |
| `orTimeout` / `completeOnTimeout` | 期限までに終わらなければ、同じ Future を例外または代替値で完了させます。 | 期限切れエラー／任意項目の既定表示 |

</div>

## 同じ処理を二つのエグゼキューターに投入する

JDK 21 が必要です。注文取得と送料取得はそれぞれ `supplyAsync` に投入するため、独立して進められます。最初のエグゼキューターは二つのプラットフォームスレッドを再利用し、次のエグゼキューターはタスクごとに仮想スレッドを作ります。両方とも try-with-resources を使います。`close()` は順序立ったシャットダウンを開始し、タスクの終了を待ちます。[Java 21 Executors API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [Java 21 ExecutorService API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![注文 42 の商品代金 20000 KRW と送料 3000 KRW を別々に取得して合算し、監査ログと領収書の処理が終わったら 23000 KRW を出力します。](/assets/img/architecture/2026-11-30-java-completablefuture-ja.svg)

図は注文処理の流れを示しています。`thenApply` が ID を取り出して `thenAccept` で監査ログに書き込む一方で、`thenCombine` は送料を待って商品代金に加算します。`thenCompose` はその合計額を使って同じエグゼキューターに領収書タスクを投入し、その完了をつなぎます。`allOf(receipt, audit).join()` が成功した後、`receipt.join()` で完了済みの値を取得します。後に続く単一タスクの `submit/get` とタイムアウトの実習は図では省略しています。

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

## 失敗の観察、回復、タイムアウト

`whenComplete` で失敗を記録します。コールバックが正常に戻れば元の結果が引き継がれます。この例では失敗が `exceptionally` に届き、戻り値は 3000 になります。`handle` は元の失敗したステージにつなぎ、`unavailable` に変換します。実際の請求に代替送料を使うのは、明示的な契約で認められている場合に限ります。

最初の例では、`completeOnTimeout` が 30 ms 後に保留中の Future を `fallback` で正常に完了させます。次の例では、投入したタスクは `orTimeout` が Future を `TimeoutException` で完了させるまでラッチで待ちます。ラッチが開くとタスクは完了し、Future はすでにタイムアウトしているため `complete` は `false` を返します。HTTP やデータベース操作の期限とキャンセルは、その操作を担うクライアントやドライバーで設定します。 タイムアウトの例では、タスクの開始を待ってから期限を設定します。 [Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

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

## 実行と出力

二つのファイルを同じディレクトリに保存し、次のコマンドを実行します。

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

以下は Zulu OpenJDK 21.0.1 でコンパイルし、実際に実行した一回分の出力です。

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

想定される結果は、`order`、`shipping`、`receipt` がプラットフォームスレッドで `virtual=false`、仮想スレッドで `virtual=true` を表示することです。どちらの実行も、23000 KRW の領収書を出力します。独立したタスクと監査ログの出力順は変わることがあります。`submit` は単一タスクの `Future` を返し、`get` はその値を待って取得します。ここではそのタスクの `isVirtual()` の結果も確認します。

## 後続ステージの実行スレッドと待機

- 通常の `CompletableFuture` で `thenApplyAsync` などの非同期メソッドにエグゼキューターを渡さないと、前段のエグゼキューターは引き継がれません。既定値は `ForkJoinPool.commonPool()` で、その並列度が 2 未満ならタスクごとに新しいスレッドが作られます。サブクラスでは `defaultExecutor()` を使ってインスタンスの非同期メソッドの既定値を変更できます。実行先が重要な場合は明示的に指定します。
- `thenApply` や `thenCombine` などの非 async の継続処理に、固定されたスレッドはありません。現在の Future を完了させたスレッドや、完了メソッドを呼び出した別のスレッドで実行されることがあります。完了済みのステージに登録すると、その登録を行ったスレッドで直ちに実行されることもあります。
- 結果がまだなければ `join()` と `get()` はどちらも待機する可能性があります。この例のような通常の失敗では `join()` が非検査例外の `CompletionException` を、`get()` が検査例外の `ExecutionException` を送出します。`get()` は待機中の割り込みを `InterruptedException` で通知します。`get(timeout, unit)` で呼び出し側の待機時間を制限できます。[Java 21 CompletableFuture API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` は I/O 待ちを模擬します。この例では性能を測定していません。仮想スレッドで多くの待機タスクを扱えても、データベースの接続数や外部サービスの同時実行上限は引き続き適用されます。[OpenJDK JEP 444](https://openjdk.org/jeps/444) · [仮想スレッドと DB 接続の上限](/ja/posts/2026-11-03-virtual-threads-db-semaphore/)
