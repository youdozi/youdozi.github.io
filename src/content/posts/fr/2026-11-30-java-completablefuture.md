---
{
  "title": "Java CompletableFuture en pratique — Exécuter les mêmes tâches sur des threads de plateforme et des threads virtuels",
  "description": "Exécutez le même traitement de commande sur deux exécuteurs de Java 21 pour composer les résultats, traiter les échecs et gérer les délais.",
  "language": "fr",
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
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the Java 21 API and JEP 444. Compiled and ran both examples on Zulu OpenJDK 21.0.1."
}
---

`CompletableFuture` relie les résultats asynchrones aux étapes suivantes. `ExecutorService` détermine où s’exécutent les tâches soumises. Sous Java 21, on peut passer le même traitement de commande à un pool de threads de plateforme, puis à un exécuteur de threads virtuels. Les deux exécutions ajoutent les frais de port de 3000 KRW au prix de 20000 KRW de la commande 42 et produisent un reçu de 23000 KRW. [API CompletableFuture de Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) · [API ExecutorService de Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

## Choisir une méthode

<div class="api-method-table">

| Méthode | Quand l’utiliser | Exemple |
| --- | --- | --- |
| `supplyAsync` / `runAsync` | Soumettre une tâche asynchrone. La première fournit une valeur, la seconde se termine avec le type `Void`. | Rechercher une commande / rafraîchir un cache |
| `thenApply` | Transformer une valeur obtenue en cas de succès. | Extraire l’identifiant de la commande |
| `thenCompose` | Lancer une autre tâche asynchrone à partir du résultat et composer son résultat avec l’étape précédente. | Émettre un reçu à partir du récapitulatif |
| `thenCombine` | Combiner les résultats de deux étapes déjà lancées quand toutes deux ont réussi. | Additionner le prix et les frais de port |
| `thenAccept` / `thenRun` | Exécuter un effet de bord après un succès. Seule la première reçoit la valeur. | Journaliser l’identifiant / incrémenter un compteur de fins de traitement |
| `allOf` | Se terminer quand toutes les étapes sont finies. Un échec entraîne une fin avec exception, et les valeurs individuelles restent dans leurs étapes. | Attendre le reçu et le journal d’audit |
| `whenComplete` / `exceptionally` / `handle` | Observer les deux issues / traiter les seuls échecs / transformer les deux issues. | Journaliser un échec / appliquer des frais de port prévus au contrat / renvoyer un statut |
| `orTimeout` / `completeOnTimeout` | À l’échéance, terminer le même Future encore en attente avec une exception ou une valeur de secours. | Signaler un dépassement de délai / afficher une valeur par défaut pour un champ facultatif |

</div>

## Soumettre les mêmes tâches à deux exécuteurs

JDK 21 est nécessaire. Les recherches de la commande et des frais de port sont soumises séparément avec `supplyAsync` et peuvent avancer indépendamment. Le premier exécuteur réutilise deux threads de plateforme, le second crée un thread virtuel pour chaque tâche. Tous deux utilisent try-with-resources. La méthode `close()` amorce un arrêt ordonné et attend la fin des tâches. [API Executors de Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html) · [API ExecutorService de Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html)

![Le prix de 20000 KRW et les frais de port de 3000 KRW de la commande 42 sont récupérés séparément. Le programme affiche 23000 KRW une fois l’audit et le reçu terminés.](/assets/img/architecture/2026-11-30-java-completablefuture-fr.svg)

Le schéma suit le traitement de la commande. `thenApply` extrait l’identifiant que `thenAccept` inscrit dans le journal d’audit. En parallèle, `thenCombine` attend les frais de port et les ajoute au prix. `thenCompose` utilise le total pour soumettre la tâche de reçu au même exécuteur et y rattache son résultat. Après la réussite de `allOf(receipt, audit).join()`, `receipt.join()` lit la valeur déjà disponible. Le test d’une tâche unique avec `submit/get` et l’exemple de délai qui suivent figurent dans le code.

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

## Observer un échec, le traiter et appliquer un délai

`whenComplete` journalise l’échec et transmet le résultat initial si son rappel se termine normalement. Ici, l’échec atteint `exceptionally`, qui renvoie 3000. `handle` s’attache à l’étape initiale en échec et la transforme en `unavailable`. Pour une facturation réelle, n’appliquez des frais de port de secours que si un contrat explicite le prévoit.

Dans le premier exemple, aucune tâche ne termine le Future. `completeOnTimeout` fixe un délai de 30 ms et le termine normalement avec `fallback`. Dans le second, `orTimeout` termine le même type de Future avec une `TimeoutException`. Le dépassement du délai d’un Future n’annule pas automatiquement un appel HTTP ou un accès à la base de données. Configurez les délais et l’annulation séparément dans le client HTTP ou le pilote de base de données. [API CompletableFuture de Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)

`FutureFailureExample.java`

```java
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.TimeUnit;

public class FutureFailureExample {
    public static void main(String[] args) {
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

        try {
            new CompletableFuture<Integer>()
                    .orTimeout(30, TimeUnit.MILLISECONDS)
                    .join();
        } catch (CompletionException e) {
            System.out.println(e.getCause().getClass().getSimpleName());
        }
    }
}
```

## Exécuter les exemples

Enregistrez les deux fichiers dans le même répertoire et lancez ces commandes.

```sh
javac --release 21 FutureExample.java FutureFailureExample.java
java FutureExample
java FutureFailureExample
```

Cette sortie provient d’une exécution effectuée après compilation avec Zulu OpenJDK 21.0.1.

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
```

Les tâches `order`, `shipping` et `receipt` doivent afficher `virtual=false` sur les threads de plateforme et `virtual=true` sur les threads virtuels. Les deux exécutions doivent afficher le même reçu de 23000 KRW. L’ordre d’affichage des tâches indépendantes et du journal d’audit peut varier. `submit` renvoie le `Future` d’une tâche, et `get` attend sa valeur. Le test affiche le résultat de `isVirtual()` pour cette tâche.

## Threads des étapes suivantes et attente

- Sur un `CompletableFuture` ordinaire, les méthodes asynchrones comme `thenApplyAsync` appelées sans exécuteur ne reprennent pas celui de l’étape précédente. Elles passent par `ForkJoinPool.commonPool()` par défaut. Si le degré de parallélisme du pool commun est inférieur à deux, un thread est créé par tâche. Une sous-classe peut redéfinir `defaultExecutor()` pour les méthodes asynchrones d’instance. Indiquez explicitement l’exécuteur quand le lieu d’exécution compte.
- Les étapes non asynchrones comme `thenApply` et `thenCombine` ne sont liées à aucun thread fixe. Le thread qui termine le Future courant ou un autre appelant d’une méthode de complétion peut les exécuter. Quand l’étape est déjà terminée, le thread qui enregistre la suite peut l’exécuter immédiatement.
- `join()` et `get()` peuvent attendre un résultat encore indisponible. Pour un échec ordinaire comme celui de l’exemple, `join()` lève une `CompletionException` non vérifiée et `get()` une `ExecutionException` vérifiée. `get()` signale une interruption pendant l’attente avec `InterruptedException`. `get(timeout, unit)` peut limiter la durée d’attente de l’appelant. [API CompletableFuture de Java 21](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html)
- `Thread.sleep(30)` simule une attente d’E/S. L’exemple ne mesure pas les performances. Les threads virtuels permettent de gérer de nombreuses tâches en attente. Le nombre de connexions à la base et les limites de concurrence des services externes continuent de s’appliquer. [OpenJDK JEP 444](https://openjdk.org/jeps/444) · [Threads virtuels et limites de connexions à la base](/fr/posts/2026-11-03-virtual-threads-db-semaphore/)
