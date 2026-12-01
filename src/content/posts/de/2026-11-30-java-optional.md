---
{
  "title": "Java Optional bei fehlenden Werten: orElse oder orElseGet?",
  "description": "Mit Java Optional einen regulär fehlenden Treffer ausdrücken, Suchfehler weitergeben und orElse sowie orElseGet am Beispiel einer Käufersuche vergleichen.",
  "language": "de",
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
  "reviewScope": "API-Verträge und Einführungsversionen in Oracle Java 8 und 25 abgeglichen. Das Beispiel mit Zulu OpenJDK 21.0.1 ausgeführt.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

Wenn eine erfolgreiche Suche ohne Treffer enden kann, geben Sie ein `Optional` zurück. Im Beispiel liefert die Suche den Käufernamen als `Optional<String>`. Verwenden Sie `orElse` für einen bereits vorliegenden Standardwert und `orElseGet`, wenn der Standardwert erst bei einem leeren Ergebnis berechnet werden soll. Geben Sie Such- und Validierungsfehler als Ausnahme oder ausdrückliches Fehlerergebnis weiter und liefern Sie stets eine `Optional`-Instanz zurück. [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## Erzeugen mit `empty`, `of` und `ofNullable`

Für ein fehlendes Ergebnis eignet sich `Optional.empty()`, für einen erforderlichen Wert `Optional.of(value)`. `of(null)` löst sofort eine `NullPointerException` aus. Verwende `ofNullable(value)` an einer Schnittstelle, die `null` liefern kann, etwa bei der unten gezeigten Suche für eine unbekannte ID.

## Prüfen und Auslesen mit `isPresent`, `isEmpty` und `get`

`isPresent()` ist bei vorhandenem Wert wahr. `isEmpty()` seit Java 11 liefert das Gegenteil. Prüfung mit `isPresent()` und anschließendes `get()` funktionieren bei derselben Instanz. Für einfache Transformationen oder Ersatzwerte drücken `map` und `orElseGet` die Absicht direkt aus. Fallen in jedem Zweig mehrere Schritte an, ist eine explizite Verzweigung mit derselben lokalen Variable für Prüfung und Zugriff oft klarer. Auf einer leeren Instanz löst `get()` eine `NoSuchElementException` aus.

## Transformieren mit `filter`, `map` und `flatMap`

`filter` behält Werte, die die Bedingung erfüllen. So entfernt `filter(name -> !name.trim().isEmpty())` Namen, die nach dem Trimmen leer sind. `map(String::trim)` verändert den Wert. Ein `null`-Ergebnis der Transformation führt zu einem leeren `Optional`. Liefert die nächste Suche bereits ein `Optional`, vermeidet `flatMap` die Verschachtelung. Bei einem fehlenden Ergebnis muss diese Suche `Optional.empty()` zurückgeben. Gibt der Callback von `flatMap` dagegen `null` zurück, entsteht eine `NullPointerException`. Bei leerer Eingabe läuft keiner der drei Callbacks, doch alle drei Methoden verlangen einen Callback ungleich `null`. Ausnahmen aus den Callbacks gelangen zum Aufrufer. `Optional` kann also nicht jede NPE verhindern.

## Aktionen mit `ifPresent` und `ifPresentOrElse`

`ifPresent` zeigt einen Namen nur an, wenn er vorhanden ist. `ifPresentOrElse` seit Java 9 nimmt zusätzlich eine Aktion für den leeren Fall an und verwendet nur den Callback des gewählten Zweigs. Seiteneffekte wie Protokollierung und Benachrichtigungen sind in diesen Methoden oder einer expliziten Verzweigung leichter zu erkennen als in `map`. Wenn eine lange Kette die Fachregel verdeckt, helfen benannte Methoden oder lokale Variablen für die Einzelschritte.

## Ersatz mit `or`, `orElse` und `orElseGet`

`or` seit Java 9 eignet sich etwa für eine Suche in einer zweiten Datenquelle, deren Ergebnis ebenfalls ein `Optional` ist. Der Supplier läuft beim leeren Original. Ein Supplier oder dessen Ergebnis mit dem Wert `null` löst eine `NullPointerException` aus. `orElse("Guest")` passt zu einem bereits vorliegenden Standardwert. Bei `orElse(guest("eager"))` wertet Java das Argument vor dem Aufruf aus, sodass `guest` selbst bei einem Treffer läuft. Der Lambda-Rumpf in `orElseGet(() -> guest("lazy"))` läuft nur, wenn der Wert fehlt. Ein Aufruf wie `makeSupplier()` in `orElseGet(makeSupplier())` folgt weiterhin der üblichen Argumentauswertung. `orElse(null)` ist zulässig. Außerhalb einer klaren Schnittstelle zu Altcode muss der nächste Aufrufer dadurch wieder `null` behandeln.

## Einen Wert verlangen mit den zwei `orElseThrow`-Überladungen

Wenn ein fehlender Wert für die aktuelle Operation ein Fehler ist, löst `orElseThrow()` seit Java 10 dieselbe `NoSuchElementException` wie `get()` aus und macht diesen Fehlerpfad am Aufruf sichtbar. Mit `orElseThrow(supplier)` seit Java 8 lässt sich eine zur Operation passende Ausnahme erzeugen. Der Supplier läuft nur bei einem fehlenden Wert. Dann führt `null` als Supplier oder Rückgabewert zu einer `NullPointerException`.

## Suchergebnisse mit `stream` zusammenführen

`stream()` seit Java 9 liefert einen sequenziellen Stream mit einem oder keinem Element. Ergibt eine Stapelsuche einen `Stream<Optional<T>>`, behält `flatMap(Optional::stream)` die vorhandenen Ergebnisse in ihrer ursprünglichen Reihenfolge.

## Objektverträge von `equals`, `hashCode` und `toString`

Zwei leere Instanzen sind gleich. Enthalten beide einen Wert, entscheidet dessen `equals`. Der Hashcode entspricht dem Hashcode des Werts oder ist bei leerer Instanz `0`. `Optional` ist eine wertbasierte Klasse. Vermeide `==` für Leerheit und Gleichheit sowie die Synchronisation auf Instanzen. `toString()` dient der Fehlersuche, sein Format ist nicht festgelegt. Verwende es weder als Speicherformat noch als Grundlage für einen Parser.

## Die Käufersuche ausführen

![Nach der Suche nach ID 7 oder 8 den vorhandenen Namen zurückgeben oder bei leerem Ergebnis guest aufrufen und Guest zurückgeben.](/assets/img/architecture/2026-11-30-java-optional-de.svg)

Die Grafik zeigt die beiden Wege durch `orElseGet`. Bei ID 7 wird der Name direkt verwendet, nur bei ID 8 läuft `guest`. Der Code vergleicht auch `orElse` und führt weitere Methoden aus.

Speichere den Code als `OptionalDemo.java`. Das vollständige Beispiel benötigt JDK 11 oder neuer.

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

Diese Ausgabe stammt von Zulu OpenJDK 21.0.1. Separate Kompilierproben mit `javac --release` desselben JDK prüften, welche Methoden Java 8, 9, 10 und 11 bereitstellen. Ein separates kleines Beispiel für die Überladung mit Ausnahme-Supplier wurde auch mit Java 8 selbst kompiliert und ausgeführt.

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

Obwohl ID 7 den Namen `Mina` liefert, erscheint `fallback: eager`. Bei derselben ID gibt der `orElseGet`-Aufruf `lazy: Mina` aus, ohne `guest` aufzurufen. Nur bei ID 8 gibt der `orElseGet`-Aufruf `fallback: missing` aus und liefert `Guest` zurück.

## Methodenübersicht

Die Zahl in Klammern ist die Java-Version, die die Methode eingeführt hat. Bei den Fabrikmethoden beschreibt die letzte Spalte das Ergebnis oder den Umgang mit einer `null`-Eingabe.

| Methode | Zweck und Verhalten ohne Wert |
| --- | --- |
| `empty()` (8) | Leeres Ergebnis zurückgeben. |
| `of(value)` (8) | Pflichtwert verpacken. NPE bei `null`. |
| `ofNullable(value)` (8) | Optionalen Eingabewert verpacken. Leer bei `null`. |
| `isPresent()` (8) | Auf Anwesenheit prüfen. Falsch bei leerer Instanz. |
| `isEmpty()` (11) | Auf Fehlen prüfen. Wahr bei leerer Instanz. |
| `get()` (8) | Wert auslesen. Leer führt zu `NoSuchElementException`. |
| `filter(predicate)` (8) | Passenden Wert behalten. Leere Eingabe bleibt leer. |
| `map(mapper)` (8) | Wert transformieren. Leer bei fehlendem Wert oder `null`-Ergebnis. |
| `flatMap(mapper)` (8) | Suche mit `Optional`-Rückgabe verketten. Leere Eingabe bleibt leer. |
| `ifPresent(action)` (8) | Aktion für einen Wert ausführen. Ohne Wert passiert nichts. |
| `ifPresentOrElse(…)` (9) | Eine von zwei Aktionen ausführen. Ohne Wert läuft die Leer-Aktion. |
| `or(supplier)` (9) | Ersatz-`Optional` wählen. Ohne Wert läuft der Supplier. |
| `orElse(value)` (8) | Ersatzwert wählen. Ohne Wert das übergebene Argument zurückgeben. |
| `orElseGet(supplier)` (8) | Ersatzwert berechnen. Ohne Wert läuft der Supplier. |
| `orElseThrow()` (10) | Wert verlangen. Ohne Wert `NoSuchElementException`. |
| `orElseThrow(supplier)` (8) | Wert verlangen. Ohne Wert die erzeugte Ausnahme auslösen. |
| `stream()` (9) | Sequenziellen Stream erzeugen. Ohne Wert enthält er kein Element. |
| `equals(other)` (8) | Inhalte vergleichen. Leer ist gleich einem anderen leeren `Optional`. |
| `hashCode()` (8) | Hashcode des Inhalts liefern. Ohne Wert ergibt sich `0`. |
| `toString()` (8) | Debug-Zeichenkette erzeugen. Sie zeigt einen fehlenden Wert an. |

## Den Rückgabevertrag wählen

Ist die Bestellsuche erfolgreich und hat der Käufer keine Bestellungen, genügt eine leere Liste. Verwende `Optional<List<T>>`, wenn eine fehlende Liste und eine abgefragte Liste mit null Elementen Verschiedenes bedeuten. So kann eine unbekannte Käufer-ID ein leeres `Optional` liefern und ein bekannter Käufer ohne Bestellungen ein `Optional` mit leerer Liste.

Das JDK sieht `Optional` vor allem als Rückgabetyp vor. Felder und Parameter können damit Fehlen im Typ ausdrücken. Dafür müssen Eingabewerte verpackt werden und ein Aufrufer kann weiterhin eine `null`-Referenz übergeben. Prüfe bei DTOs und Entitäten, wie Serializer oder ORM ausgelassene Felder, explizites `null` und Werte lesen und schreiben. Haben ausgelassene Felder und `null` in der API unterschiedliche Bedeutungen, sollte das Modell beide Fälle erhalten.

## Quellen

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
