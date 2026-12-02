---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Spring-Boot-Rollback nach einer PostgreSQL-Schemaänderung prüfen",
  "description": "Den vorgesehenen Rollback-Build mit der migrierten PostgreSQL-Datenbank testen und prüfen, ob die alte App eine Zeile der neuen App samt abgeleitetem Wert aktualisiert.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "851077bd4a15521cf7e7916d139df0164e2f71f416b952f3f349d8f779d989d9",
  "draftSha256": "53b44a094a64c781da5f7520039445c217f6045a585ffb86acc6107278ad0b55",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "59de271265a6f906f1c2b562083f0526491b57b3cd98aa49567791adc3f48a01",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-12-02T00:51:50Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic. The original publication approval remains on record. The owner-requested editorial revision and its revised hashes are subject to a separate PR review."
  }
}
---

Beim Rollback des Spring-Boot-Images bleiben das festgeschriebene PostgreSQL-Schema und die vorhandenen Daten erhalten. Geben Sie den Rollback erst frei, wenn genau der vorgesehene alte Build in der migrierten Datenbank eine von der neuen App geschriebene Zeile lesen und ändern kann und sowohl der gespeicherte als auch der abgeleitete Wert danach stimmen. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## Zwei Migrationen, zwei Ergebnisse

Zwei HTTP-Integrationstests mit synthetischen Daten liefen in einer lokalen Testumgebung auf macOS arm64 mit Java 21, Docker, Spring Boot 3.5.16 und PostgreSQL 17.12 erfolgreich durch. Für jedes Szenario wurde eine frische Kopie der Tabelle `items` mit der Spalte `name` verwendet, eine der folgenden Migrationen angewandt und per Commit festgeschrieben.

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

Beim Umbenennen blieben die gespeicherten Werte erhalten. Die alte Anwendung verwendete in ihrem SQL weiterhin `name`, sodass sowohl GET als auch PUT den Status HTTP 500 zurückgaben. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

Mit der generierten Spalte lieferten die Lese- und Schreibzugriffe der alten Anwendung HTTP 200. Beide Versionen schrieben in `name`. PostgreSQL berechnete und speicherte `display_name`. Nachdem die neue Anwendung eine Zeile geschrieben hatte, konnte die neu gestartete alte Anwendung sie lesen und ändern. Im Beispiel mit generierter Spalte müssen beide App-Versionen während des Rollback-Zeitraums weiter in `name` schreiben. PostgreSQL berechnet `display_name` und lehnt einen direkt für diese Spalte angegebenen Wert ab. Muss die neue App direkt in `display_name` schreiben, erfüllt diese Migration die Anforderung nicht. [Generierte Spalten in PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![Nach der direkten Umbenennung liefern GET und PUT der alten Version HTTP 500. Bleibt name erhalten und kommt eine generierte Spalte hinzu, kann die alte Anwendung eine Zeile der neuen lesen und ändern.](/assets/diagrams/technical/de-2026-11-29-spring-postgres-rollback.svg)

Beide Zweige beginnen mit dem ursprünglichen Schema. Der Zweig mit der generierten Spalte verfolgt dieselbe Zeile vom Schreibzugriff der neuen Anwendung bis zum Lesen und Ändern durch die neu gestartete alte Anwendung.

## Was vor dem Release zu prüfen ist

1. Wenden Sie die geplante Migration auf eine Testdatenbank an und führen Sie den Commit aus. Prüfen Sie, welche Einstellungen zur Schemainitialisierung beim Start des Rollback-Artefakts greifen und welche Migrationswerkzeuge dabei ausgeführt werden. [Datenbankinitialisierung in Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Lassen Sie die neue Anwendung eine Zeile schreiben. Starten Sie genau das für den Rollback vorgesehene Artefakt mit derselben migrierten Datenbank.
3. Lesen und ändern Sie die Zeile über die alte API. Prüfen Sie die HTTP-Antworten und lesen Sie die Zeile erneut, um den gespeicherten und den abgeleiteten Wert zu kontrollieren.

Führen Sie für den Zweig mit generierter Spalte das folgende SQL in einer leeren Testdatenbank aus. Nach der Aktualisierung wird die Zeile `42 | after | after` erwartet. Das SQL prüft das PostgreSQL-Verhalten für sich. Die zuvor gezeigten HTTP-Ergebnisse stammen aus dem Spring-Boot-Labor. Die SQL-Prüfung lieferte diese Zeile unter PostgreSQL 17.5 in PGlite.

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
INSERT INTO items (id, name) VALUES (42, 'before');
UPDATE items SET name = 'after' WHERE id = 42;
SELECT id, name, display_name FROM items WHERE id = 42;
ROLLBACK;
```

Der Versuch zeigt die lokale Kompatibilität bei diesen Zugriffen. Die Auswirkungen von Sperren und Tabellenneuschreibungen in der Produktion, große Tabellen, die Wiederherstellung aus Sicherungen und der Betrieb ohne Ausfallzeit lagen außerhalb des Testumfangs. [Den Wechsel des App-Images per Digest proben](../2026-12-02-spring-docker-rehearsal/)
