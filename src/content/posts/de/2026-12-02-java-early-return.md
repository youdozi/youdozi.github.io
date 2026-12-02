---
{
  "title": "Early Return in Java — Fehlerbedingungen bei verschachtelten if-Abfragen zuerst behandeln",
  "description": "Ein Beispiel zur Bestellstornierung zeigt, wie Guard Clauses die Verschachtelung auflösen und fünf Eingaben die Fehlerpriorität und Rückgabewerte prüfen.",
  "language": "de",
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
  "reviewScope": "Die return-Anweisung in der Java-Sprachspezifikation geprüft und beide Methoden unter Zulu OpenJDK 21.0.1 mit fünf Erwartungswerten verglichen.",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Mit Guard-Klauseln lässt sich die Java-Methode zur Stornierung vereinfachen. Die erste Ablehnung muss dieselbe bleiben: Bestellung fehlt, Zahlung fehlt, dann Versand erfolgt. Eine als versandt markierte Bestellung mit Status `PENDING` muss deshalb weiterhin `NOT_PAID` liefern. Ein **Early Return** beendet die Methode vorzeitig. Eine **Guard-Klausel** nutzt ihn, wenn eine Bedingung den nächsten Schritt verhindert. [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## Verschachtelte `if`-Abfragen durch Guard Clauses ersetzen

`canCancelBefore` gibt im innersten Block `ALLOWED` zurück, wenn die Bestellung existiert, bezahlt und noch nicht versandt ist. Schlägt eine Prüfung fehl, gibt die Methode auf der jeweiligen Ebene den passenden Grund zurück. `canCancel` prüft dieselben drei Bedingungen von oben nach unten und gibt den ersten Ablehnungsgrund zurück. Die Zahl der Bedingungen bleibt gleich. Verschachtelungstiefe und Lesereihenfolge ändern sich.

![Eine Bestellung entgegennehmen und der Reihe nach prüfen, ob sie null, unbezahlt oder bereits versandt ist. Die erste zutreffende Bedingung liefert entsprechend NOT_FOUND, NOT_PAID oder ALREADY_SHIPPED. Trifft keine zu, lautet das Ergebnis ALLOWED.](/assets/img/architecture/java-early-return-de.svg)

Bei einer falschen Bedingung geht es links nach unten weiter. `ALLOWED` wird nach allen drei Prüfungen erreicht.

## Reihenfolge der Fehlerprüfungen beibehalten

Die erste Prüfung `order == null` verhindert Aufrufe von `order.status()` und `order.shipped()`, wenn die Bestellung fehlt. Die Zahlungsprüfung bleibt vor der Versandprüfung. Auch bei widersprüchlichen Daten mit `PENDING` und `shipped` gleich `true` liefert die ursprüngliche Methode `NOT_PAID`. Werden beide Prüfungen vertauscht, liefert sie `ALREADY_SHIPPED`. Dadurch kann sich das Verhalten von Aufrufern ändern, die das Ergebnis einem API-Fehler zuordnen.

## Beide Methoden mit fünf Eingaben prüfen

Den folgenden Code als `OrderCancellation.java` speichern und mit Java 21 über `java OrderCancellation.java` ausführen. `main` vergleicht beide Ergebnisse einzeln mit demselben Erwartungswert und löst bei einer Abweichung einen `AssertionError` aus.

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

| Bestellung | Erwartetes Ergebnis |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

Unter Zulu OpenJDK 21.0.1 lieferten beide Methoden alle fünf erwarteten Ergebnisse aus der Tabelle. Die tatsächliche Ausgabe lautete `Both methods passed all 5 cases.`

## Wann Guard Clauses passen

Guard Clauses eignen sich für Eingabeprüfungen, fehlende Suchergebnisse und abgelehnte Zustandsübergänge, wenn die Verarbeitung beim ersten Fehler enden darf. Ein früher Rücksprung aus einer Methode, die alle Validierungsfehler sammelt, kann spätere Fehler aus dem Ergebnis ausschließen. Gibt es einen gemeinsamen Audit-Log-Eintrag für Erfolg und Fehlschlag, sollte geprüft werden, ob ein verschobenes `return` diesen Eintrag umgeht.

## Weiterlesen

- [Fehlende Suchergebnisse mit Java Optional darstellen](/de/posts/2026-11-30-java-optional/)
