---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-27-postgres-queue-partial-index",
  "routeSlug": "2026-11-27-postgres-queue-partial-index",
  "kind": "post",
  "title": "Que gagne une file de tâches PostgreSQL à utiliser un index partiel quand les tâches terminées s’accumulent ?",
  "description": "Comparaison des plans et des accès aux tampons pour lire les plus anciennes tâches en attente avant et après la création d’un index partiel.",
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
  "draftSha256": "395464796aa2f79d969263c8d0fcc10323907c2011e31bf5cd3b69946793ee04",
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

Quand la plupart des tâches sont terminées, un index limité aux lignes en attente peut permettre à PostgreSQL de renvoyer les 20 plus anciennes sans tri. Envisagez un index partiel sur les colonnes de tri si la requête filtre toujours les tâches en attente. Sur les 300 000 lignes de cet exemple, 3 000 sont en attente.

## Exécuter deux fois la même requête

Exécutez les instructions SQL ci-dessous dans l’ordre, dans une base vide. `ANALYZE` met à jour les statistiques de la table. L’index créé entre les deux requêtes contient uniquement les lignes qui vérifient `status = 'pending'`. [Index partiels](https://www.postgresql.org/docs/19/indexes-partial.html)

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

Pour reproduire l’essai en mémoire, enregistrez le SQL dans un fichier `demo.sql` dans un répertoire vide. Dans ce répertoire, installez la version indiquée de PGlite avec Node.js 24. Enregistrez le JavaScript sous le nom `demo.mjs` et exécutez-le depuis le même répertoire.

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

## Comment le plan change-t-il ?

![Avant la création de l’index: Seq Scan → Sort → Limit. Avec l’index partiel: Index Only Scan → Limit.](/assets/diagrams/technical/fr-2026-11-27-postgres-queue-partial-index.svg)

Le premier plan parcourt la table entière, écarte les tâches terminées et trie les candidates restantes. L’index fournit les tâches en attente dans l’ordre `(created_at, id)`. Le second plan peut donc s’arrêter dès que `LIMIT 20` est atteint.

| Plan d’exécution | Avant la création de l’index | Avec l’index partiel |
| --- | --- | --- |
| Tampons partagés au nœud racine | `shared hit=1911` | `shared hit=13 read=2` |
| Détail du nœud de parcours | `Rows Removed by Filter=297000` | `Heap Fetches=20` |
| Lignes renvoyées | 20 | 20 |

Chaque requête a été exécutée une fois dans une instance PGlite isolée, en mémoire, avec `@electric-sql/pglite 0.6.0`. `SHOW server_version` a renvoyé `19.0`. Le compteur `read` indique combien de blocs PostgreSQL a lus dans ses tampons partagés. Cette mesure en mémoire ne permet pas de quantifier les entrées-sorties physiques sur disque. [EXPLAIN](https://www.postgresql.org/docs/19/sql-explain.html) · [PGlite](https://pglite.dev/docs/about)

Le script exécute le SQL en un seul lot et le plan avec index a effectué 20 accès au tas. Un parcours sur index seul peut quand même consulter la table lorsque la carte de visibilité ne marque pas la page comme entièrement visible. [Parcours sur index seul dans PostgreSQL](https://www.postgresql.org/docs/19/indexes-index-only-scans.html)

Les deux plans doivent indiquer 20 lignes effectivement renvoyées au nœud racine. Vérifiez que le plan avec index utilise `jobs_pending_created_idx` et ne comporte plus de tri séparé. Si le plan de votre application diffère, vérifiez le prédicat et les statistiques actuelles, puis examinez le plan réellement utilisé par la requête préparée. Un plan générique avec `status = $1` ne peut pas établir que le paramètre remplit toujours la condition `status = 'pending'`. La proportion de lignes en attente et les coûts estimés influencent aussi le choix du plan.

L’expérience porte sur une requête en lecture. La réservation avec `FOR UPDATE SKIP LOCKED`, les mises à jour de statut et l’exécution simultanée de plusieurs workers demandent des mesures distinctes. [Réserver des tâches avec SKIP LOCKED dans deux sessions](../2026-11-26-postgres-skip-locked-queue/)
