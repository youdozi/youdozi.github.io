---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-26-postgres-skip-locked-queue",
  "routeSlug": "2026-11-26-postgres-skip-locked-queue",
  "kind": "post",
  "title": "Eine Jobwarteschlange mit PostgreSQL SKIP LOCKED: Was passiert beim Ausfall eines Workers?",
  "description": "Zwei Sitzungen übernehmen je einen Job. Welche Zeile ist nach einem Rollback wieder verfügbar, und was bleibt nach einem Commit mit anschließendem Verbindungsabbruch zurück?",
  "categories": [
    "architecture"
  ],
  "tags": [
    "postgresql",
    "sql",
    "job-queue"
  ],
  "sourcePath": "src/content/posts/en/2026-11-26-postgres-skip-locked-queue.md",
  "sourceSha256": "38257c7e72b0467c999df9b9ad48d912649c820bd3c3fcec071c5b344dc045a2",
  "draftSha256": "5f79dc9578f5fe16c99941d20d0bbe08456b5c519644e8b0b82c98345c311ccc",
  "manifestPath": ".pipeline/technical-translations/batch-2099/manifest.json",
  "manifestSha256": "9a82ab8de029454ac6a6f777c376a7d56a2157bed67e751998acec9602b4f599",
  "publishedAt": "2026-11-26T08:25:16.518Z",
  "updatedAt": "2026-12-01T02:24:56.445+00:00",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 202,
    "approvedAt": "2026-11-26T08:25:16.518Z",
    "basis": "In item 99 the owner authorized publication of the PostgreSQL SKIP LOCKED job queue article in the eight existing blog languages."
  }
}
---

Wenn mehrere Worker unterschiedliche wartende Jobs übernehmen sollen, verwenden Sie `FOR UPDATE SKIP LOCKED` in einer kurzen Transaktion. Bei zwei Jobs sperrt A die erste Zeile und B übernimmt den zweiten Job, ohne auf diese Zeilensperre zu warten. Trennt B nach dem Commit die Verbindung, bevor der Job ausgeführt wurde, bleibt er auf `running`. Speichern Sie eine Frist für die Übernahme durch einen anderen Worker.

## In jeder Sitzung einen Job übernehmen

Sitzung A mit einer leeren Übungsdatenbank verbinden und die folgenden Anweisungen mit Autocommit ausführen. Sitzung B mit derselben Datenbank verbinden. Beide verwenden die voreingestellte Isolationsstufe `READ COMMITTED`.

```sql
CREATE TABLE queue_demo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending'
);
INSERT INTO queue_demo (status) VALUES ('pending'), ('pending');
```

Den nächsten Block zuerst in A ausführen und die Transaktion offen lassen. Dann denselben Block in B ausführen. Beide Transaktionen offen halten, bis die zurückgegebenen Zeilen vorliegen.

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH next_job AS (
  SELECT id FROM queue_demo
  WHERE status = 'pending'
  ORDER BY id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE queue_demo AS job
SET status = 'running'
FROM next_job
WHERE job.id = next_job.id
RETURNING job.id, job.status;
```

![A sperrt Job 1. B überspringt ihn und übernimmt Job 2. Nach dem Commit in B und dem Rollback in A wartet der erste Job wieder, während der zweite als laufend gilt.](/assets/diagrams/technical/de-2026-11-26-postgres-skip-locked-queue.svg)

`ORDER BY id` legt fest, in welcher Reihenfolge die Kandidaten geprüft werden. B kann zuerst committen, die Jobs können also in anderer Reihenfolge fertig werden. PostgreSQL beschreibt diesen Einsatz von Zeilensperren für mehrere Verbraucher, die auf eine Warteschlangentabelle zugreifen. [Sperrklausel von SELECT in PostgreSQL](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE)

Wenn B keine Zeile zurückgibt, prüfen Sie, ob nach dem Setup zwei wartende Jobs festgeschrieben wurden und beide Sitzungen dieselbe Datenbank verwenden. Wenn B wartet, prüfen Sie, ob die Abfrage `SKIP LOCKED` enthält und ob eine kollidierende Tabellensperre vorliegt. PostgreSQL überspringt kollidierende Zeilensperren und erwirbt weiterhin die benötigten Tabellensperren.

## Nach dem Commit die Verbindung schließen

In B `COMMIT;` ausführen, anschließend in A `ROLLBACK;`. Die Verbindung von B schließen und in A den Zustand abfragen.

```sql
SELECT id, status FROM queue_demo ORDER BY id;
```

Für diesen Versuch habe ich zwei Verbindungen zu einer isolierten lokalen Instanz von PostgreSQL 17.12 geöffnet. Bei der Übernahme lieferte A `(1, running)` und B `(2, running)`. Die abschließende Abfrage ergab diese Zeilen.

```text
id | status
1  | pending
2  | running
```

Das Rollback in A nahm die Statusänderung zurück. Das Commit in B gab die Sperre frei und schrieb die Änderung fest. Der nächste Worker sucht nach `pending` und überspringt daher weiterhin Job 2.

## Einen Job nach Ablauf der Frist neu vergeben

In einer produktiven Warteschlange hält die kurze Transaktion bei der Übernahme eine Frist und eine neue Versuchs-ID fest und erhöht den Versuchszähler. Die Arbeit beginnt nach dem Commit. Ein Worker zur Wiederherstellung sperrt einen laufenden Job mit abgelaufener Frist und prüft den Zustand erneut. Sind Versuche übrig, vergibt er eine neue Versuchs-ID und eine neue Frist. Ist das Limit erreicht, wird der Job zur Untersuchung als fehlgeschlagen markiert.

Ein verspäteter Worker darf den Abschluss nur eintragen, wenn Job-ID, laufender Status und eigene Versuchs-ID übereinstimmen. Nach einer Neuvergabe aktualisiert er damit keine Zeile. Er kann jedoch eine E-Mail versenden und ausfallen, bevor er den Abschluss einträgt. Bei jedem erneuten Versand derselben Nachricht muss der Maildienst denselben Idempotenzschlüssel erhalten und doppelte Sendungen anhand dieses Schlüssels unterdrücken. Bei der Neuvergabe ändert sich die Versuchs-ID, der Versandschlüssel bleibt gleich.

[Den Leseplan für wartende Jobs mit einem partiellen Index prüfen](../2026-11-27-postgres-queue-partial-index/)
