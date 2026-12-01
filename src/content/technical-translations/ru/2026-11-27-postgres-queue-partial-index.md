---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "Что даёт частичный индекс, когда в очереди PostgreSQL накапливаются завершённые задания?",
  "description": "Сравним планы и обращения к буферам при поиске старейших ожидающих заданий до и после создания частичного индекса.",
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
  "draftSha256": "e80e8753c7f8f201281e0377a379c028ef2d24b8874c4b4185985106ce872097",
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

Когда большинство заданий выполнено, индекс только по ожидающим строкам может помочь PostgreSQL вернуть 20 самых старых заданий без сортировки. Если запрос всегда отбирает ожидающие задания, рассмотрите частичный индекс по столбцам сортировки. В примере из 300 000 строк ожидают 3 000.

## Дважды выполните один запрос

Выполните SQL ниже по порядку в пустой базе. Команда `ANALYZE` обновляет статистику таблицы. Индекс, созданный между двумя запросами, содержит только строки, удовлетворяющие условию `status = 'pending'`. [Частичные индексы](https://www.postgresql.org/docs/19/indexes-partial.html)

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

Для запуска в памяти сохраните SQL в пустом каталоге под именем `demo.sql`. В том же каталоге установите указанную версию PGlite с помощью Node.js 24. Сохраните JavaScript как `demo.mjs` и запустите его в этом каталоге.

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

## Как изменился план?

![До создания индекса: Seq Scan → Sort → Limit. С частичным индексом: Index Only Scan → Limit.](/assets/diagrams/technical/ru-2026-11-27-postgres-queue-partial-index.svg)

В первом плане PostgreSQL просматривает всю таблицу, отбрасывает завершённые задания и сортирует оставшиеся строки. Индекс выдаёт ожидающие задания в порядке `(created_at, id)`, поэтому во втором плане чтение можно остановить, как только выполнено условие `LIMIT 20`.

| План выполнения | До создания индекса | С частичным индексом |
| --- | --- | --- |
| Общие буферы корневого узла | `shared hit=1911` | `shared hit=13 read=2` |
| Статистика узла сканирования | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| Строк в результате | 20 | 20 |

Каждый запрос выполнили один раз в изолированной базе PGlite в памяти с пакетом `@electric-sql/pglite 0.6.0`. Команда `SHOW server_version` вернула `19.0`. Счётчик `read` показывает, сколько блоков было прочитано в общие буферы PostgreSQL. По этому опыту в памяти нельзя судить о физических обращениях к диску. [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

Скрипт выполняет SQL одним пакетом. В плане с индексом наблюдалось 20 обращений к таблице. Даже при Index Only Scan PostgreSQL может читать таблицу, если страница не помечена в карте видимости как полностью видимая. [Index Only Scan в PostgreSQL](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

В обоих планах верхний узел должен вернуть 20 строк. Проверьте, что план с индексом использует `jobs_pending_created_idx` и в нём нет отдельной сортировки. Если приложение получает другой план, проверьте предикат и актуальную статистику, затем посмотрите, какой план фактически использует подготовленный запрос. Общий план с `status = $1` не может установить, что параметр всегда удовлетворяет условию `status = 'pending'`. На выбор плана также влияют доля ожидающих строк и оценка стоимости.

Измерялся запрос на чтение. Получение заданий с `FOR UPDATE SKIP LOCKED`, обновление статуса и одновременная работа нескольких обработчиков требуют отдельных измерений. [Получение заданий с SKIP LOCKED в двух сеансах](../2026-11-26-postgres-skip-locked-queue/)
