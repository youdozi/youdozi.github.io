---
{
  "title": "Architektur für den eigenen Onlineshop, Teil 3: Engpässe messen und mit dem Traffic skalieren",
  "description": "Katalogabfragen verbessern und Lesezugriffe schrittweise umstellen, während Schreibzugriffe eine eindeutige Zuständigkeit behalten.",
  "language": "de",
  "translationKey": "2026-11-30-own-store-architecture-part-3",
  "routeSlug": "2026-11-30-own-store-architecture-part-3",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/indexes-ordering.html",
    "https://www.postgresql.org/docs/17/sql-explain.html",
    "https://www.postgresql.org/docs/17/warm-standby.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "PostgreSQL-Dokumentation zu sortierenden Indizes, EXPLAIN und Replikation wurde geprüft. Die Katalogabfrage wurde lokal ausgeführt."
}
---

Bei steigendem Traffic gilt es, **langsame Geschäftsabläufe der Ressource zuzuordnen, auf die sie warten**. Stauen sich Katalog- und Bestellabfragen, zuerst die Leselast verringern. Über das letzte Stück `TOTE-NVY` entscheidet weiterhin die primäre PostgreSQL-Instanz. Bestellung 9001 bleibt ein Stück von SKU 101 für 18.000 KRW.

## Die Änderung aus dem Engpass ableiten

Im gleichen Messfenster Stichprobenzahl, sichtbare Fehlerquote und p95 erfolgreicher Anfragen je Geschäftsablauf erfassen. Dazu DB-Sperrwartezeit, Wartezeit und Auslastung des Verbindungspools sowie das Alter des ältesten Auftrags in der Warteschlange betrachten. Die Tabelle zeigt Diagnosebeispiele.

| Ablauf und Signal | Maßnahme | Verbleibende Grenze |
|---|---|---|
| Katalog-p95 und Lese-I/O steigen | Spaltenauswahl, Indizes und Cursor prüfen. CDN und Cache für Bilder und öffentliche Antworten nutzen. | Preis und Bestand können verzögert erscheinen. Beim Kauf die Primärdaten prüfen. |
| Bestellfehler, SKU-Sperren und Poolwartezeit steigen | Transaktionen verkürzen und Poolbudget und parallele Annahme begrenzen. | Ein Schreibverantwortlicher serialisiert den Zugriff auf das letzte Stück je SKU. |
| Abgleich- und Benachrichtigungswarteschlangen altern | Outbox-Worker aufteilen und Parallelität und Wiederholungsgrenzen anpassen. | Grenzen des Zahlungsdienstes und Deduplizierung bleiben relevant. Größere Warteschlangen können die Wartezeit verlängern. |

## Zuerst die Katalogabfrage verbessern

![Erste Kataloganfrage → Aktive SKUs nach Zeit und ID → Letzte Zeit und ID speichern → Zeilen unter dem Cursor](/assets/img/architecture/2026-11-30-own-store-architecture-part-3-de.svg)

In PostgreSQL 17 die beiden SKU-Testzeilen aus Teil 1 verwenden. Die öffentliche Liste filtert nach `listed` und sortiert nach `published_at DESC, id DESC`. Die erste Anfrage verwendet keinen Cursor. Danach werden die beiden Werte der letzten Zeile übergeben. Die Seitengröße beträgt im Beispiel 1.

```sql
CREATE INDEX sku_list_cursor ON sku (published_at DESC, id DESC)
WHERE listed;

SELECT id, code, price_minor, published_at
FROM sku WHERE listed
ORDER BY published_at DESC, id DESC LIMIT 1;

PREPARE list_after(timestamptz, bigint) AS
SELECT id, code, price_minor, published_at
FROM sku
WHERE listed AND (published_at, id) < ($1, $2)
ORDER BY published_at DESC, id DESC LIMIT 1;

EXECUTE list_after('2026-11-01 00:00:00+00', 102);
EXPLAIN (COSTS OFF) EXECUTE list_after('2026-11-01 00:00:00+00', 102);
```

Die erste Seite liefert SKU 102 `TOTE-NAT`, die nächste SKU 101 `TOTE-NVY` mit gleichem Zeitstempel. Nach dem letzten Cursor bleibt die Seite leer. Die ID entscheidet bei gleichem Zeitstempel über die Reihenfolge. Sortierung und Filter müssen zum Cursor passen. Für eine feste Ansicht trotz geänderter Veröffentlichungszeiten oder Einträge ist eine eigene Snapshot-Regel nötig.

Lokal in 17.12 wurden Index-DDL, erste, nächste und leere Seite sowie `EXPLAIN` geprüft. Zwei Zeilen erlauben keine Aussage zur Leistung. Zuerst den geschätzten Plan betrachten. `EXPLAIN (ANALYZE, BUFFERS)` führt die Abfrage aus. Für den Vergleich schreibgeschützte Abfragen mit Zeitlimit an repräsentativen, isolierten Daten ausführen. Den Aufwand für Indexaufbau und zusätzliche Schreibarbeit mitprüfen.

## Lesezugriffe zuerst umstellen

Bilder und öffentliche Listen über das CDN ausliefern. Preise und Bestand beim Kauf am Primärsystem prüfen. Bleibt die Leselast hoch, Abfragen mit vereinbarter Verzögerungstoleranz auf ein Replikat verlagern. Unmittelbar nach der Bestellung vom Primärsystem lesen, damit Replikationsverzug die Bestellung nicht verdeckt. Suche oder Lesemodell erst bei begründetem Suchbedarf oder Lesedruck ergänzen. Ein Lesemodul kann bei Bedarf an unabhängigen Releases oder Ressourcenisolation zuerst ausgegliedert werden.

| Umstellungsschritt | Kriterium |
|---|---|
| Erweitern → Daten nachziehen | Den alten Pfad behalten und neue Lesestruktur und Änderungserfassung hinzufügen. Geordnete Primärschlüssel-Batches mit Fortschrittsmarke und versionsgeprüftem Upsert wiederholbar machen. Versionen und Löschmarker verhindern, dass ein alter Scan neuere Änderungen überschreibt. Fortschritt erst nach dem Anwenden des Batches speichern. Dazwischen einen Ausfall simulieren und beim Wiederholen das Ergebnis vergleichen. |
| Abgleichen → klein umschalten | Bis zum gleichen Änderungsstand aufholen und Schlüssel, Beträge, Mengen und Löschungen vergleichen. Mit wenig Traffic beginnen und Fehler, p95, Sperr- und Poolwartezeit, Warteschlangenalter und Replikationsverzug mit der Basislinie vergleichen. |
| Stoppen oder ausweiten → abbauen | Bei Abweichungen, Duplikaten oder Überverkauf sofort stoppen. Überschreiten Fehler oder Latenz das vereinbarte Budget, Lesezugriffe zum Primärsystem zurückleiten und dessen Kapazität prüfen. Nach stabilen Werten und einer Wiederherstellungsprobe ausweiten. Alte Felder und Pfade nach Wegfall der Abhängigkeiten entfernen. |

Bei jeder Leseumstellung bleibt für Bestellungen und Bestand je eine Schreibzuständigkeit bestehen. Müssen Schreibrechte wechseln, Bestellwiederholungen, Webhooks und Worker der aktuellen Zuständigkeit zuordnen, alte Schreibrechte sperren und laufende Arbeiten abschließen. Nach einem Commit oder externen Vorgang auf dem neuen Pfad kann eine reine Routing-Umkehr Änderungen verlieren oder wiederholen. Annahme begrenzen und neue Commits und externe Effekte abgleichen. Schreibrechte nur bei nachgewiesener Rückmigration und Kompatibilität zurückgeben. Ansonsten entlang der neuen maßgeblichen Datenquelle wiederherstellen.

## Verwandte Artikel

- [Schreibverantwortung bei der Modernisierung übergeben](../2026-11-30-legacy-order-modernization-part-5/)

## Offizielle Dokumentation

- [Indexes Ordering](https://www.postgresql.org/docs/17/indexes-ordering.html)
- [Sql Explain](https://www.postgresql.org/docs/17/sql-explain.html)
- [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html)

Zurück — [Architektur für den eigenen Onlineshop, Teil 2: Bestand und Zahlung in der ersten Produktion](../2026-11-30-own-store-architecture-part-2/)
