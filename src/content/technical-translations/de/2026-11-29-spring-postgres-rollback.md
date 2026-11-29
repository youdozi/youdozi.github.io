---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Lässt sich Spring Boot nach einer PostgreSQL-Schemaänderung zurückrollen?",
  "description": "Proben Sie den Rollback mit der migrierten PostgreSQL-Datenbank und prüfen Sie, ob die alte Spring-Boot-Version eine Zeile der neuen Version lesen und ändern kann.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "07bbab3de5c44fd2f2c9f7d5b2fb37fd1f83b154306e2ebb1e465561721d93ea",
  "draftSha256": "cfd104c57adb9a7fad581019b40a88b709985a5d8273667ef21a093507e36ee3",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "bd71f12d582f16b42590b0bdf8f11481a79d3f1edb4d4d28ae2ede42426f8c81",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-11-29T13:12:20.818Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic."
  }
}
---

Sobald PostgreSQL die Schemaänderung per Commit festgeschrieben hat, bleibt das migrierte Schema auch nach einem Rollback der Spring-Boot-Anwendung bestehen. Testen Sie vor dem Release Lese- und Schreibzugriffe auf die migrierte Datenbank mit genau dem Artefakt, das Sie für den Rollback einsetzen würden. Lassen Sie die neue Anwendung eine Zeile schreiben und prüfen Sie, ob die alte Version sie lesen und ändern kann. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

Mit der generierten Spalte lieferten die Lese- und Schreibzugriffe der alten Anwendung HTTP 200. Beide Versionen schrieben in `name`. PostgreSQL berechnete und speicherte `display_name`. Nachdem die neue Anwendung eine Zeile geschrieben hatte, konnte die neu gestartete alte Anwendung sie lesen und ändern. [Generierte Spalten in PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![Nach der direkten Umbenennung liefern GET und PUT der alten Version HTTP 500. Bleibt name erhalten und kommt eine generierte Spalte hinzu, kann die alte Anwendung eine Zeile der neuen lesen und ändern.](/assets/diagrams/technical/de-2026-11-29-spring-postgres-rollback.svg)

Beide Zweige beginnen mit dem ursprünglichen Schema. Der Zweig mit der generierten Spalte verfolgt dieselbe Zeile vom Schreibzugriff der neuen Anwendung bis zum Lesen und Ändern durch die neu gestartete alte Anwendung.

## Was vor dem Release zu prüfen ist

1. Wenden Sie die geplante Migration auf eine Testdatenbank an und führen Sie den Commit aus. Prüfen Sie, welche Einstellungen zur Schemainitialisierung beim Start des Rollback-Artefakts greifen und welche Migrationswerkzeuge dabei ausgeführt werden. [Datenbankinitialisierung in Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Lassen Sie die neue Anwendung eine Zeile schreiben. Starten Sie genau das für den Rollback vorgesehene Artefakt mit derselben migrierten Datenbank.
3. Lesen und ändern Sie die Zeile über die alte API. Vergleichen Sie die HTTP-Antworten mit den erwarteten Antworten und lesen Sie den Wert erneut, um zu prüfen, ob die Änderung gespeichert wurde.

Der Versuch zeigt die lokale Kompatibilität bei diesen Zugriffen. Die Auswirkungen von Sperren und Tabellenneuschreibungen in der Produktion, große Tabellen, die Wiederherstellung aus Sicherungen und der Betrieb ohne Ausfallzeit lagen außerhalb des Testumfangs.
