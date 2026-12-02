---
{
  "title": "Refactoring in Java — Code für Versandkosten vereinfachen und Regeln beibehalten",
  "description": "Grundgebühr und Zuschlag für abgelegene Gebiete getrennt berechnen und beide Java-Varianten mit 16 Fällen an und um die Grenze von 50.000 Won prüfen.",
  "language": "de",
  "translationKey": "2026-12-02-java-shipping-refactoring",
  "routeSlug": "2026-12-02-java-shipping-refactoring",
  "kind": "post",
  "publishedAt": "2026-12-02T15:40:02+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Die Definition von Refactoring und die Java-Spezifikation für numerische Vergleiche wurden geprüft. Beide Methoden wurden unter Zulu OpenJDK 21.0.1 mit 16 Erwartungswerten verglichen. Eine Kopie der überarbeiteten Methode mit > statt >= scheiterte an der Grenze.",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

Refactoring verbessert die Codestruktur und erhält das beobachtbare Verhalten. Dazu zählen Rückgabewerte, Ausnahmen, Schreibvorgänge und die Reihenfolge von Ereignissen. Im Versandkostenbeispiel lösen wir die verschachtelten Verzweigungen auf, berechnen Grundgebühr und Zuschlag getrennt und addieren beide Beträge.

## Versandregeln

Die Eingaben sind der bereits validierte Bestellwert `long subtotalWon` in koreanischen Won, der Mitgliedsstatus `boolean member` und die Angabe `boolean remoteArea`, ob das Ziel in einem abgelegenen Gebiet liegt.

Die Grundgebühr beträgt 3.000 Won. Für Mitglieder entfällt sie ab einem Bestellwert von 50.000 Won. Für ein abgelegenes Lieferziel kommen unabhängig von der Befreiung 4.000 Won hinzu.

## Verschachtelte Verzweigungen in zwei Berechnungen aufteilen

`shippingFeeBefore` prüft das Lieferziel sowohl im Zweig für die Befreiung als auch auf dem Pfad, auf dem die Grundgebühr anfällt. `shippingFee` legt die Schwelle und die Beträge als Konstanten fest und prüft mit `isBaseFeeWaived`, ob die Grundgebühr entfällt. Der Methodenname macht deutlich, für welche Gebühr die Befreiung gilt. Die Befreiungsbedingung und die Zuschlagsberechnung stehen jeweils an einer Stelle.

![Flussdiagramm mit 0 oder 3.000 Won Grundgebühr anhand von Bestellwert und Mitgliedschaft, 4.000 oder 0 Won Zuschlag anhand des Lieferziels und der Summe beider Beträge](/assets/img/architecture/java-shipping-refactoring-de.svg)

Zuerst wird die Grundgebühr bestimmt, anschließend der Zuschlag anhand des Lieferziels. Die Methode gibt die Summe zurück.

## Grenzwert prüfen

Jede Tabellenzelle enthält die erwarteten Versandkosten für die entsprechenden Eingaben. Alle Beträge sind in koreanischen Won angegeben.

<div style="overflow-wrap: normal">

| Bestellwert | Ohne Mitgliedschaft · Standard | Ohne Mitgliedschaft · abgelegen | Mitglied · Standard | Mitglied · abgelegen |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3.000 | 7.000 | 3.000 | 7.000 |
| 49.999 | 3.000 | 7.000 | 3.000 | 7.000 |
| 50.000 | 3.000 | 7.000 | 0 | 4.000 |
| 50.001 | 3.000 | 7.000 | 0 | 4.000 |

</div>

Den folgenden Code als `ShippingFeeDemo.java` speichern und mit JDK 21 ausführen. `main` vergleicht für alle 16 Eingaben aus der Tabelle beide Rückgabewerte mit dem jeweiligen Erwartungswert.

```java
public class ShippingFeeDemo {
    private static final long BASE_FEE_WAIVER_MIN_WON = 50_000L;
    private static final int BASE_SHIPPING_FEE_WON = 3_000;
    private static final int REMOTE_SURCHARGE_WON = 4_000;

    public static int shippingFeeBefore(long subtotalWon, boolean member, boolean remoteArea) {
        if (member && subtotalWon >= 50_000L) {
            if (remoteArea) {
                return 4_000;
            }
            return 0;
        }
        if (remoteArea) {
            return 3_000 + 4_000;
        }
        return 3_000;
    }

    public static int shippingFee(long subtotalWon, boolean member, boolean remoteArea) {
        int baseFee = isBaseFeeWaived(subtotalWon, member) ? 0 : BASE_SHIPPING_FEE_WON;
        int surcharge = remoteArea ? REMOTE_SURCHARGE_WON : 0;
        return baseFee + surcharge;
    }

    private static boolean isBaseFeeWaived(long subtotalWon, boolean member) {
        return member && subtotalWon >= BASE_FEE_WAIVER_MIN_WON;
    }

    public static void main(String[] args) {
        long[] subtotals = {0L, 49_999L, 50_000L, 50_001L};
        int[][] expectedFees = {
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 0, 4_000},
            {3_000, 7_000, 0, 4_000}
        };
        for (int row = 0; row < subtotals.length; row++) {
            long subtotal = subtotals[row];
            for (int column = 0; column < expectedFees[row].length; column++) {
                boolean member = column >= 2;
                boolean remoteArea = column % 2 == 1;
                int expected = expectedFees[row][column];
                int before = shippingFeeBefore(subtotal, member, remoteArea);
                int after = shippingFee(subtotal, member, remoteArea);
                if (before != expected || after != expected) {
                    throw new AssertionError(
                        "subtotalWon=%d, member=%b, remoteArea=%b, expected=%d, before=%d, after=%d"
                            .formatted(subtotal, member, remoteArea, expected, before, after)
                    );
                }
            }
        }
        System.out.println("Both methods matched all 16 expected fees.");
    }
}
```

```sh
javac --release 21 ShippingFeeDemo.java
java ShippingFeeDemo
```

Unter Zulu OpenJDK 21.0.1 lieferten beide Methoden alle 16 erwarteten Werte. Die tatsächliche Ausgabe lautete `Both methods matched all 16 expected fees.`. Als in einer Kopie des überarbeiteten Codes `>=` durch `>` ersetzt wurde, berechnete die Methode für ein Mitglied mit 50.000 Won Bestellwert und einem Standardlieferziel 3.000 statt 0 Won. Die Prüfung schlug fehl.

Beim Übertragen auf bestehenden Code bleibt die von Aufrufern verwendete API-Signatur erhalten. Änderungen an der Befreiungsschwelle oder an den Versandregeln erfolgen separat.

## Weiterführender Artikel

- [Early Return in Java — Fehlerbedingungen bei verschachtelten if-Abfragen zuerst behandeln](/de/posts/2026-12-02-java-early-return/)

## Quellen

- [Martin Fowlers Definition von Refactoring](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Numerische Vergleichsoperatoren in der Java-Sprachspezifikation](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
