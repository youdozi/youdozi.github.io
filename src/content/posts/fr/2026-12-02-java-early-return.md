---
{
  "title": "Retour anticipé en Java — Traiter les échecs avant les if imbriqués",
  "description": "Un exemple d’annulation de commande montre comment aplatir des if avec des clauses de garde et vérifier la priorité des échecs et les valeurs de retour sur cinq entrées.",
  "language": "fr",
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
  "reviewScope": "Vérification de l’instruction return dans la spécification Java et comparaison des deux méthodes à cinq résultats attendus sur Zulu OpenJDK 21.0.1.",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ]
}
---

En renvoyant la raison pour laquelle une commande ne peut pas être annulée dès le début de la méthode, on peut lire les vérifications de haut en bas. Un **retour anticipé** (*early return*) utilise `return` pour quitter une méthode avant d’en atteindre la fin. Une **clause de garde** (*guard clause*) traite une condition qui empêche de passer à l’étape suivante. Ici, chaque clause de garde renvoie immédiatement un motif de refus. [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## Remplacer les `if` imbriqués par des clauses de garde

`canCancelBefore` renvoie `ALLOWED` dans le bloc le plus imbriqué si la commande existe, a été payée et reste à expédier. Si une vérification échoue, la méthode renvoie le motif correspondant à ce niveau. `canCancel` évalue les trois mêmes conditions de haut en bas et renvoie le premier motif d’échec rencontré. Le nombre de conditions reste le même. La profondeur d’imbrication et l’ordre de lecture changent.

![Prendre une commande et vérifier dans l’ordre si elle est nulle, impayée ou expédiée. La première condition vraie renvoie respectivement NOT_FOUND, NOT_PAID ou ALREADY_SHIPPED. Si elles sont toutes fausses, le résultat est ALLOWED.](/assets/img/architecture/java-early-return-fr.svg)

Si la condition est fausse, le parcours continue vers le bas à gauche. Il faut franchir les trois clauses de garde pour atteindre `ALLOWED`.

## Conserver l’ordre des vérifications d’échec

Vérifier `order == null` en premier évite d’appeler `order.status()` ou `order.shipped()` en l’absence de commande. La vérification du paiement précède celle de l’expédition. Même si les données sont incohérentes et indiquent `PENDING` avec `shipped` à `true`, la méthode d’origine renvoie `NOT_PAID`. Inverser les deux vérifications donnerait `ALREADY_SHIPPED`, ce qui peut modifier le comportement du code appelant s’il associe ce résultat à une erreur d’API.

## Vérifier les deux méthodes avec cinq entrées

Enregistrez le code ci-dessous dans `OrderCancellation.java`, puis lancez `java OrderCancellation.java` avec Java 21. Pour chaque entrée, `main` compare séparément les deux résultats à la même valeur attendue et lève une `AssertionError` si l’un d’eux diffère.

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

| Commande | Résultat attendu |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

Sur Zulu OpenJDK 21.0.1, les deux méthodes ont donné les cinq résultats attendus du tableau. La sortie observée était `Both methods passed all 5 cases.`

## Quand utiliser des clauses de garde

Les clauses de garde conviennent à la validation des entrées, à l’absence de résultat d’une recherche et au refus d’une transition d’état, lorsque le traitement peut s’arrêter au premier échec. Dans une méthode qui recueille toutes les erreurs de validation, un retour anticipé peut écarter les erreurs détectées plus loin. Si un journal d’audit est commun aux succès et aux échecs, vérifiez qu’en déplaçant un `return` vous ne créez pas de chemin qui contourne cette journalisation.

## À lire aussi

- [Représenter une absence de résultat avec Java Optional](/fr/posts/2026-11-30-java-optional/)
