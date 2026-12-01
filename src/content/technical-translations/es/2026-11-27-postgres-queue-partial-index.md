---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "¿Cuánto ayuda un índice parcial cuando se acumulan trabajos terminados en PostgreSQL?",
  "description": "Comparamos los planes y los accesos a búferes al buscar los trabajos pendientes más antiguos antes y después de indexar solo los pendientes.",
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
  "draftSha256": "458732b487dd13cb8b92bf2c0af553a3b4c3a9457bc99951af19aa643a1db411",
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

Si la mayoría de las tareas ya ha terminado, un índice que incluya solo filas pendientes puede permitir a PostgreSQL devolver las 20 más antiguas sin ordenar. Considera un índice parcial sobre las columnas de ordenación si la consulta siempre filtra las tareas pendientes. De las 300.000 filas del ejemplo, 3.000 están pendientes.

## Ejecutar dos veces la misma consulta

Ejecuta el siguiente SQL en orden en una base de datos vacía. `ANALYZE` actualiza las estadísticas de la tabla. El índice creado entre las dos consultas solo contiene las filas que cumplen `status = 'pending'`. [Índices parciales](https://www.postgresql.org/docs/19/indexes-partial.html)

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

Para reproducir la ejecución en memoria, guarda el SQL como `demo.sql` en un directorio vacío. Instala allí la versión indicada de PGlite con Node.js 24. Guarda el JavaScript como `demo.mjs` y ejecútalo en ese directorio.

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

## ¿Qué cambió en el plan?

![Antes de crear el índice: Seq Scan → Sort → Limit. Con el índice parcial: Index Only Scan → Limit.](/assets/diagrams/technical/es-2026-11-27-postgres-queue-partial-index.svg)

El primer plan recorre la tabla, descarta los trabajos terminados y ordena los candidatos restantes. El índice entrega los pendientes en el orden de `(created_at, id)`, de modo que el segundo plan puede detenerse en cuanto alcanza `LIMIT 20`.

| Plan de ejecución | Antes de crear el índice | Con el índice parcial |
| --- | --- | --- |
| Búferes compartidos en el nodo raíz | `shared hit=1911` | `shared hit=13 read=2` |
| Detalle del nodo de exploración | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| Filas devueltas | 20 | 20 |

Cada consulta se ejecutó una vez en una instancia aislada de PGlite en memoria con `@electric-sql/pglite 0.6.0`. `SHOW server_version` devolvió `19.0`. El contador `read` indica cuántos bloques se leyeron en los búferes compartidos de PostgreSQL. Esta medición en memoria no permite deducir la E/S física de disco. [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

El script ejecuta el SQL en un solo lote. En el plan con índice se observaron 20 accesos al montón. Un recorrido de solo índice aún puede consultar la tabla si el mapa de visibilidad no indica que toda la página sea visible. [Recorridos de solo índice en PostgreSQL](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

Ambos planes deben mostrar 20 filas devueltas en el nodo superior. Comprueba que el plan con índice use `jobs_pending_created_idx` y que no tenga un paso de ordenación separado. Si el plan de tu aplicación difiere, revisa el predicado y las estadísticas actuales y examina el plan que realmente usa la consulta preparada. Un plan genérico con `status = $1` no puede demostrar que el parámetro siempre satisfaga `status = 'pending'`. La proporción de filas pendientes y las estimaciones de coste también influyen en el plan elegido.

El experimento midió una consulta de lectura. La reserva de trabajos mediante `FOR UPDATE SKIP LOCKED`, la actualización de su estado y la ejecución concurrente de varios trabajadores requieren mediciones aparte. [Reservar trabajos con SKIP LOCKED en dos sesiones](../2026-11-26-postgres-skip-locked-queue/)
