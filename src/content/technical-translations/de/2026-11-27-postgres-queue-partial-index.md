---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "Was bringt ein partieller Index, wenn sich erledigte Jobs in PostgreSQL ansammeln?",
  "description": "Ausführungspläne und Pufferzugriffe beim Abruf der ältesten wartenden Jobs vor und nach dem Anlegen eines partiellen Index.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "postgresql",
    "sql",
    "job-queue"
  ],
  "sourcePath": "src/content/posts/en/2026-11-27-postgres-queue-partial-index.md",
  "sourceSha256": "c8489007dd05ff04874b37e7a39254f6119877f88ba627917171f8f3822a8496",
  "draftSha256": "a73b2e8795709ee562598fdb31b847571c840bee767f2e3897929e8ed750948a",
  "manifestPath": ".pipeline/technical-translations/batch-2122/manifest.json",
  "manifestSha256": "a069e66fb523bff443110e9589a0826e4839cf54a038ebb3b3cd48941013d3ef",
  "publishedAt": "2026-11-27T05:22:32.895Z",
  "updatedAt": "2026-12-01T02:24:56.445+00:00",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 206,
    "approvedAt": "2026-11-27T05:22:32.895Z",
    "basis": "Explicit publication request for all nine editions of the PostgreSQL pending queue partial index experiment."
  }
}
---

Wenn die meisten Jobs abgeschlossen sind, kann ein Index mit ausschließlich wartenden Zeilen PostgreSQL die ältesten 20 ohne Sortierung liefern. Filtert die Abfrage stets nach wartenden Jobs, kommt ein partieller Index über die Sortierspalten infrage. Das Beispiel umfasst 300.000 Jobs insgesamt, davon 3.000 in der Warteschlange.

## Dieselbe Abfrage zweimal ausführen

Die folgenden SQL-Anweisungen der Reihe nach in einer leeren Datenbank ausführen. `ANALYZE` aktualisiert die Tabellenstatistik. Der zwischen den Abfragen angelegte Index enthält nur Zeilen, die `status = 'pending'` erfüllen. [Partielle Indexe](https://www.postgresql.org/docs/19/indexes-partial.html)

```sql
CREATE TABLE jobs (id bigserial PRIMARY KEY, status text NOT NULL, created_at timestamptz NOT NULL);
INSERT INTO jobs (status, created_at)
SELECT CASE WHEN n % 100 = 0 THEN 'pending' ELSE 'done' END,
       timestamptz '2026-01-01 00:00:00+00' + n * interval '1 second'
FROM generate_series(1, 300000) AS g(n);
ANALYZE jobs;

EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at, id LIMIT 20;

CREATE INDEX jobs_pending_created_idx ON jobs (created_at, id) WHERE status = 'pending';

EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM jobs WHERE status = 'pending' ORDER BY created_at, id LIMIT 20;
```

Speichern Sie die SQL-Anweisungen für den In-Memory-Test in einem leeren Verzeichnis als `demo.sql`. Installieren Sie dort mit Node.js 24 die angegebene PGlite-Version. Speichern Sie den JavaScript-Code als `demo.mjs` und führen Sie ihn dort aus.

```sh
npm install @electric-sql/pglite@0.6.0
```

```javascript
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  const version = await db.query('SHOW server_version');
  console.log(version.rows[0].server_version);

  const results = await db.exec(readFileSync('demo.sql', 'utf8'));
  for (const result of results) {
    for (const row of result.rows) {
      console.log(row['QUERY PLAN']);
    }
  }
} finally {
  await db.close();
}
```

```sh
node demo.mjs
```

## Was ändert sich im Plan?

![Vor dem Anlegen des Index: Seq Scan → Sort → Limit. Mit partiellem Index: Index Only Scan → Limit.](/assets/diagrams/technical/de-2026-11-27-postgres-queue-partial-index.svg)

Der erste Plan liest die gesamte Tabelle, filtert erledigte Jobs aus und sortiert die übrigen Kandidaten. Der Index liefert die wartenden Jobs in der Reihenfolge `(created_at, id)`. Damit kann der zweite Plan bei Erreichen von `LIMIT 20` abbrechen.

| Ausführungsplan | Vor dem Anlegen des Index | Mit partiellem Index |
| --- | --- | --- |
| Gemeinsame Puffer am obersten Knoten | `shared hit=1911` | `shared hit=13 read=2` |
| Messwert am Scan-Knoten | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| Ergebniszeilen | 20 | 20 |

Jede Abfrage lief einmal in einer isolierten PGlite-Instanz im Arbeitsspeicher mit `@electric-sql/pglite 0.6.0`. `SHOW server_version` ergab `19.0`. Der Wert `read` zählt die in die gemeinsamen PostgreSQL-Puffer eingelesenen Blöcke. Daraus lässt sich bei diesem Versuch kein physischer Plattenzugriff ableiten. [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

Das Skript führt das SQL in einem Stapel aus. Im Plan mit Index wurden 20 Heap-Zugriffe beobachtet. Auch ein Index-Only Scan muss die Tabelle prüfen, wenn die Visibility Map eine Seite nicht als vollständig sichtbar markiert. [PostgreSQL zu Index-Only Scans](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

Beide Pläne sollten am obersten Knoten tatsächlich 20 Zeilen zurückgeben. Prüfen Sie, ob der Plan nach dem Indexaufbau `jobs_pending_created_idx` verwendet und ohne eigenen Sortierschritt auskommt. Weicht der Plan in Ihrer Anwendung ab, prüfen Sie das Prädikat und die aktuellen Statistiken und sehen Sie sich dann den tatsächlichen Plan der vorbereiteten Abfrage an. Ein generischer Plan mit `status = $1` kann nicht ableiten, dass der Parameter stets `status = 'pending'` erfüllt. Auch der Anteil wartender Zeilen und die Kostenschätzungen beeinflussen die Planwahl.

Gemessen wurde die Leseabfrage. Das Reservieren von Jobs mit `FOR UPDATE SKIP LOCKED`, Statusänderungen und der gleichzeitige Betrieb mehrerer Worker erfordern eigene Messungen. [Jobs in zwei Sitzungen mit SKIP LOCKED reservieren](../2026-11-26-postgres-skip-locked-queue/)
