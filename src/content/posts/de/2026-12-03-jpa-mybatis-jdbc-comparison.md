---
{
  "title": "Spring Data JPA, MyBatis und Spring Data JDBC im Vergleich — Was passiert bei einer Änderung des Bestellstatus?",
  "description": "Drei Persistenzwerkzeuge im Vergleich. Wie viel schreiben sie bei einer Stornierung, wie lesen sie die Bestellliste und was sollte man prüfen?",
  "language": "de",
  "translationKey": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "routeSlug": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "kind": "post",
  "publishedAt": "2026-12-03T10:28:51+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-data-jpa",
    "mybatis",
    "spring-data-jdbc"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "Die offiziellen Dokumentationen dienten zur Prüfung des Schreib- und Leseverhaltens. Das Bestellbeispiel dient der Erklärung. Das Beispiel wurde nicht ausgeführt und tatsächliches SQL und Leistung wurden nicht gemessen.",
  "reviewSources": [
    "https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html",
    "https://mybatis.org/mybatis-3/sqlmap-xml.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html",
    "https://mybatis.org/spring/transactions.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html"
  ]
}
---

Bei einer Stornierung ändert sich womöglich nur ein Wert, nämlich `orders.status`. Welches SQL die Datenbank erreicht, hängt davon ab, wie die Anwendung die Bestellung speichert. Spring Data JPA übernimmt Änderungen an Entitäten, die der Persistenzkontext verwaltet. MyBatis führt das selbst geschriebene `UPDATE` aus. Spring Data JDBC speichert die Bestellung und ihre Positionen mit dem standardmäßigen `save()` als Einheit.

## Dasselbe Bestellmodell als Grundlage

Angenommen, `orders` enthält Status und Kunden-ID. In `order_items` stehen SKU, Stückpreis und Menge zum Kaufzeitpunkt. Bestellung und Positionen werden gemeinsam verwaltet. Kunden und Produkte können mehreren Bestellungen zugeordnet sein und werden separat verwaltet. An diesem Modell lassen sich Stornierung und Bestellsuche für die Verwaltung vergleichen. [Datenbankdesign für den Onlinehandel](/de/posts/2026-11-22-commerce-database-design/)

| Kriterium | Spring Data JPA | MyBatis | Spring Data JDBC |
| --- | --- | --- | --- |
| Standardvorgehen | Entitäten und Beziehungen abbilden. Der JPA-Provider erzeugt SQL. | SQL schreiben und die Abbildung der Ergebnisse festlegen. | Das Repository erzeugt grundlegendes CRUD-SQL für das Aggregat. |
| Status einer bestehenden Bestellung ändern | Änderungen an einer verwalteten Entität beim Flush in der Transaktion übernehmen. | Ein `UPDATE` für den Status ausführen und die Anzahl betroffener Zeilen erhalten. | Das standardmäßige `save()` löscht die Positionen, aktualisiert die Bestellung und fügt die Positionen wieder ein. |
| Bestellsuche für die Verwaltung | Abgeleitete Abfragen, JPQL-Abfragen für DTOs oder natives SQL verwenden. | Joins, Aggregationen und dynamische Bedingungen in SQL schreiben und das Ergebnis auf ein DTO abbilden. | Einfache Abfragen im Repository belassen und für komplexe Ansichten eigenes SQL und ein DTO verwenden. |

Die Tabelle beschreibt das Standardvorgehen der drei Werkzeuge. [JPA-Persistenzdokumentation](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html) · [MyBatis-Mapper-Dokumentation](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC-Persistenzdokumentation](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Was eine Stornierung über Schreibvorgänge zeigt

Mit Spring Data JPA kann man die Bestellung in einer Transaktion laden und `order.cancel()` aufrufen. Wenn der Persistenzkontext die Entität verwaltet, erkennt er Feldänderungen und schreibt sie beim Flush in die Datenbank. Das heißt Dirty Checking. Die Entitätsmethode kann festlegen, in welchen Zuständen eine Stornierung zulässig ist. Optimistisches Sperren mit `@Version` kann verhindern, dass parallele Anfragen Änderungen überschreiben. Die Spalten im tatsächlichen `UPDATE` und die Zahl der Leseabfragen hängen vom Mapping und den Einstellungen des JPA-Providers ab. [JPA-Transaktionsdokumentation](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html)

Mit MyBatis kann die Übergangsbedingung direkt im SQL stehen. Das folgende Mapper-XML-Fragment storniert Bestellungen, die noch auf Zahlung warten. Es gehört in den Namensraum eines bei MyBatis registrierten Mappers und wird an die Methode `int cancelPending(...)` gebunden, die die Bestell-ID über `@Param("orderId")` erhält. Das Beispiel setzt voraus, dass `orders.id` der Primärschlüssel ist und `PENDING` für ausstehende Zahlung steht. [MyBatis-Mapper-Dokumentation](https://mybatis.org/mybatis-3/sqlmap-xml.html)

Das Diagramm zeigt, wie sich die Anzahl betroffener Zeilen eines bedingten Updates interpretieren lässt.

![Die Zeile mit passender Bestell-ID wird nur im Status PENDING aktualisiert. Eine Zeile bedeutet storniert. Bei null Zeilen fehlt die Bestellung oder hat einen anderen Status.](/assets/img/architecture/jpa-mybatis-jdbc-cancellation-de.svg)

```xml
<update id="cancelPending">
  UPDATE orders
  SET status = 'CANCELLED'
  WHERE id = #{orderId}
    AND status = 'PENDING'
</update>
```

Eine betroffene Zeile bedeutet, dass die Stornierung wirksam wurde. Bei null Zeilen fehlt die Bestellung oder ihr aktueller Status lässt keine Stornierung zu. Muss die API beide Fälle unterscheiden, braucht sie eine separate Abfrage und eine Regel für die Antwort. Soll auch der Stornierungsverlauf erfasst werden, kann MyBatis-Spring Update und Verlaufseintrag in derselben Service-Transaktion ausführen. [MyBatis-Spring-Transaktionsdokumentation](https://mybatis.org/spring/transactions.html)

Spring Data JDBC speichert ein Aggregat mit der Bestellung als Wurzel und den Positionen als untergeordneten Entitäten. Gemeinsam genutzte Daten wie Kunden lassen sich per ID oder `AggregateReference` referenzieren. Selbst bei einer reinen Statusänderung löscht das standardmäßige `save()` die Positionen, aktualisiert die Bestellung und fügt die Positionen wieder ein. Bei vielen Positionen und häufigen Statuswechseln lohnt es sich, den Schreibaufwand zu prüfen und ein eigenes `UPDATE` zu erwägen. Für eigenes SQL müssen Statusbedingung und Versionsprüfung gemeinsam entworfen werden. [JDBC-Mapping-Dokumentation](https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html) · [JDBC-Persistenzdokumentation](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Was die Bestellsuche über Lesevorgänge zeigt

Eine Verwaltungsansicht soll zu den 50 neuesten Bestellungen nur Bestellnummer, Status, Kundenname und Anzahl der Positionen anzeigen. Greift bei JPA eine Schleife nach dem Laden der Bestellungen auf verzögert geladene Kunden und Positionen zu, können nach der ersten Abfrage weitere folgen. Das ist das N+1-Problem. Man kann nur die benötigten Werte in ein DTO laden. Benötigt die Ansicht Entitäten, lässt sich der Ladeumfang etwa mit `@EntityGraph` festlegen und das tatsächliche SQL prüfen. MyBatis kann Joins und Aggregationen im Mapper definieren und dasselbe DTO zurückgeben. Mit eigenem SQL kann auch Spring Data JDBC die Ansicht bedienen, ohne das gesamte Bestellaggregat zu laden. [JPA-Abfragedokumentation](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html) · [MyBatis-Mapper-Dokumentation](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [JDBC-Persistenzdokumentation](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Auswahlkriterien für das Projekt

- **Spring Data JPA** passt, wenn Domänenobjekte oft ihren Zustand ändern und Entity-Mapping sowie Dirty Checking gefragt sind. Für wichtige Ansichten sollte man Ladeumfang und ausgeführtes SQL prüfen.
- **MyBatis** passt bei komplexen Suchen und Aggregationen oder wenn bewährtes SQL aus Altsystemen erhalten bleiben soll. Im Code-Review sollten Statusbedingungen und Ergebnismapping gemeinsam betrachtet werden.
- **Spring Data JDBC** passt, wenn über- und untergeordnete Entitäten denselben Lebenszyklus haben und kleine Aggregate häufig als Ganzes gelesen und gespeichert werden. Bei vielen untergeordneten Entitäten sollte man den Schreibaufwand partieller Änderungen prüfen.

Vor der Wahl empfiehlt sich ein Vergleich mit denselben Daten für einen Statuswechsel und eine Seite der Verwaltungsliste. Prüfen sollte man, ob bei konkurrierenden Stornierungen nur ein Erfolg erfasst wird, welche Schreibvorgänge der Statuswechsel an Positionen auslöst und wie viele SQL-Anweisungen die Liste ausführt.

Die offiziellen Dokumentationen dienten zur Prüfung des Schreib- und Leseverhaltens. Das Bestellbeispiel dient der Erklärung. Das Beispiel wurde nicht ausgeführt und tatsächliches SQL und Leistung wurden nicht gemessen.
