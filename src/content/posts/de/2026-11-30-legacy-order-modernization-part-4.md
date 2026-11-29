---
{
  "title": "Legacy-Modernisierung, Teil 4: Bestellstatistiken parallel berechnen und Berichte umstellen",
  "description": "Zahlungs- und Erstattungsregeln festlegen, Snapshot und Änderungsstrom abstimmen und die Berichte abgleichen.",
  "language": "de",
  "translationKey": "2026-11-30-legacy-order-modernization-part-4",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-4",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:14+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "postgresql",
    "idempotency"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/current/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS"
  ]
}
---

Für eine Bestellung wurden am 30. November 50.000 südkoreanische Won (KRW) bezahlt. Am 1. Dezember folgte eine Teilerstattung über 10.000 KRW. Der Bericht nach Zahlungsdatum weist für November 50.000 KRW an Zahlungen aus. Der Bericht nach Erstattungsdatum weist für Dezember 10.000 KRW an Erstattungen aus. Für die Bestellung ergibt sich insgesamt ein Nettozahlungsbetrag von 40.000 KRW. Alle drei Zahlen stammen aus derselben Bestellung und beantworten verschiedene Fragen.

Vor der Umstellung **festlegen, welche Vorgänge welchem Tag zugeordnet werden, und in beiden Berichten dieselben Transaktionen vergleichen**. In diesem fiktiven Shop beginnt die Umstellung mit einem einzelnen Betriebsbericht über bestätigte Zahlungen und Erstattungen.

## 1. Berechnungsregeln in Dokumentation und Tests festhalten

Für Zahlungen gilt der Zeitpunkt der Zahlungsbestätigung, für Erstattungen der Zeitpunkt der Erstattungsbestätigung. Auch die Grenze des Geschäftstags und die Abschlussregeln werden festgelegt. Im Beispiel endet der Tag um Mitternacht koreanischer Zeit. Für verspätet eingetroffene Transaktionen wird nach der Regel der zuständigen Person entweder der betroffene Zeitraum neu berechnet oder eine Korrektur erfasst.

Zu einer Bestellung kann es zwei Teilerstattungen geben. Eine Deduplizierung nach Bestell-ID würde die reguläre zweite Erstattung verwerfen. Doppelte Zustellungen lassen sich anhand der Ereignis-ID erkennen. Für die Aggregation dienen Schlüssel aus dem Quellsystem, etwa die ID des Zahlungsvorgangs oder der Erstattung. Geht für denselben Schlüssel ein anderer Betrag ein, muss vor dem Überschreiben geklärt werden, ob eine Korrektur oder ein Datenkonflikt vorliegt.

## 2. Die Grenze zwischen historischen Daten und neuen Änderungen abstimmen

Während die historischen Transaktionen kopiert werden, gehen weiterhin Bestellungen ein. Der gelesene Stand der historischen Daten und die Startposition im Änderungsstrom müssen zusammenpassen. Beim logischen Dekodieren in PostgreSQL lässt sich der Anfangsstand aus dem Snapshot lesen, der beim Anlegen eines Replikationsslots exportiert wird. Danach folgen die Änderungen. Bei Anwendungsereignissen muss eigens festgelegt werden, wie dieselbe Grenze sichergestellt wird. Eine Kopie mit einer Grenze allein auf Basis von `created_at` kann spät festgeschriebene Transaktionen oder Änderungen an bestehenden Transaktionen übersehen. [Logisches Dekodieren und exportierte Snapshots in PostgreSQL](https://www.postgresql.org/docs/current/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS)

1. Einen konsistenten Snapshot in einen separaten Berichtsspeicher laden und die zugehörige Position im Änderungsstrom festhalten.
2. Änderungen ab dieser Position anwenden. Wenn möglich, den Vorgang und die Verarbeitungsposition in derselben Datenbanktransaktion speichern. Eine nach dem Commit erneut zugestellte Nachricht darf nicht zur doppelten Erfassung führen.
3. Abschlusszeitpunkt und einbezogene Transaktionen in beiden Berichten angleichen. Anzahl und Beträge nach Zeitraum, Transaktionstyp und Währung vergleichen. Abweichende Gruppen bis auf einzelne Transaktions-IDs abgleichen.

## Ablaufplan für die Berichtsumstellung

<div class="runbook-table">

| Situation | Maßnahme und Prüfung |
|---|---|
| **Vor Freigabe des neuen Berichts** | Die für das Berichtswesen zuständige Person prüft Zahlungen, Teilerstattungen, Monatswechsel und verspätete Eingänge. Das Betriebsteam muss erkennen können, bis zu welchem Stand die Quelldaten eingeflossen sind. |
| **Gleiche Anzahl, unterschiedliche Beträge** | Die Freigabe zurückstellen. Währungen, einzelne Erstattungen und Beträge je Transaktion abgleichen. Auch bei gleichen Monatssummen prüfen, ob sich die Abweichungen aus zwei verschiedenen Transaktionen aufgehoben haben. |
| **Verzögerte oder fehlende Daten nach Freigabe** | Abfragen auf den alten Bericht zurückleiten, sofern er die Prüfkriterien erfüllt. Andernfalls den letzten geprüften Stand anzeigen. Den betroffenen Zeitraum separat neu berechnen, prüfen und anschließend ersetzen. |

</div>

Eine passende Monatssumme ist nur ein Prüfkriterium. Das Betriebsteam muss **erklären können, welche Transaktionen in eine Zahl eingehen, und gezielt die nötigen Zeiträume neu berechnen**. Nachdem Abfragen, Benachrichtigungen und Statistiken einzeln geprüft wurden, geht es im nächsten Teil um die Verantwortung für Änderungen am Bestellstatus.

Vorheriger Artikel — [Legacy-Monolith modernisieren, Teil 3: Bestellbenachrichtigungen ohne doppelten Versand umstellen](../2026-11-30-legacy-order-modernization-part-3/)

Nächster Artikel — [Legacy-Modernisierung, Teil 5: Schreibverantwortung für Bestellerstellung und Stornierung übertragen](../2026-11-30-legacy-order-modernization-part-5/)
