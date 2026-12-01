---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-26-postgres-skip-locked-queue",
  "routeSlug": "2026-11-26-postgres-skip-locked-queue",
  "kind": "post",
  "title": "Une file de tâches avec PostgreSQL SKIP LOCKED : que se passe-t-il si un worker s’arrête ?",
  "description": "Deux sessions prennent chacune une tâche. Laquelle redevient disponible après une annulation et que reste-t-il après une validation suivie d’une déconnexion ?",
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
  "draftSha256": "a23966beab6c7d32d2e09ef1e759bcbabd02967d33628d67313c81fa5e6bd80f",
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

Quand plusieurs workers doivent prendre en charge des tâches distinctes, utilisez `FOR UPDATE SKIP LOCKED` dans une transaction courte. Avec deux tâches, A verrouille la première ligne et B récupère la seconde sans attendre ce verrou. Si B valide la transaction puis se déconnecte avant d’exécuter la tâche, celle-ci reste à l’état `running`. Enregistrez une échéance pour permettre à un autre worker de prendre le relais.

## Prendre une tâche par session

Connectez la session A à une base d’exercice vide et exécutez ces instructions en mode autocommit. Connectez B à la même base. Utilisez le niveau d’isolation par défaut, `READ COMMITTED`, dans les deux sessions.

```sql
CREATE TABLE queue_demo (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL DEFAULT 'pending'
);
INSERT INTO queue_demo (status) VALUES ('pending'), ('pending');
```

Exécutez le bloc suivant dans A et laissez la transaction ouverte. Exécutez ensuite le même bloc dans B. Gardez les deux transactions ouvertes jusqu’à ce que vous ayez vu les lignes renvoyées.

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

![A verrouille la tâche 1. B la saute et prend la tâche 2. Quand B valide et que A annule, la première tâche revient en attente et la seconde reste en cours.](/assets/diagrams/technical/fr-2026-11-26-postgres-skip-locked-queue.svg)

`ORDER BY id` fixe l’ordre d’examen des tâches candidates. B peut valider en premier, donc les tâches peuvent se terminer dans un autre ordre. PostgreSQL décrit cet usage des verrous de ligne lorsque plusieurs consommateurs se disputent les lignes d’une file. [Clause de verrouillage de SELECT dans PostgreSQL](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE)

Si B ne renvoie aucune ligne, vérifiez que les deux tâches en attente ont été enregistrées et que les deux sessions utilisent la même base. Si B attend, vérifiez la présence de `SKIP LOCKED` et recherchez un verrou de table incompatible. PostgreSQL ignore les verrous de ligne incompatibles et prend toujours les verrous de table nécessaires.

## Fermer la connexion après la validation

Exécutez `COMMIT;` dans B, puis `ROLLBACK;` dans A. Fermez la connexion de B et interrogez la table depuis A.

```sql
SELECT id, status FROM queue_demo ORDER BY id;
```

J’ai fait cet essai avec deux connexions à une instance locale isolée de PostgreSQL 17.12. Lors de la prise en charge, A a renvoyé `(1, running)` et B a renvoyé `(2, running)`. La dernière requête a donné les lignes suivantes.

```text
id | status
1  | pending
2  | running
```

L’annulation dans A a défait le changement d’état. La validation dans B a libéré le verrou et enregistré le changement. Le prochain worker cherche les lignes à l’état `pending` et passera donc encore sur la tâche 2 sans la prendre.

## Réattribuer une tâche dont le délai a expiré

En production, enregistrez une échéance et un nouvel identifiant de tentative, puis incrémentez le compteur de tentatives dans la courte transaction de prise en charge. Effectuez le travail après la validation. Un worker de reprise verrouille la tâche en cours dont le délai a expiré et revérifie son état. S’il reste des tentatives, il lui attribue un nouvel identifiant de tentative et une nouvelle échéance. Si la limite est atteinte, marquez la tâche en échec pour examen.

Pour enregistrer la fin d’une tâche, un worker qui revient tard vérifie dans la mise à jour l’identifiant de tâche, l’état en cours et son propre identifiant de tentative. Après réattribution, aucune ligne ne sera modifiée. Mais le worker peut envoyer un courriel et s’arrêter avant d’enregistrer la fin de la tâche. Réutilisez la même clé d’idempotence à chaque tentative d’envoi de ce courriel et faites dédupliquer les envois par le service de messagerie à partir de cette clé. L’identifiant de tentative change lors de la réattribution, la clé d’envoi reste la même.

[Vérifier le plan de lecture des tâches en attente avec un index partiel](../2026-11-27-postgres-queue-partial-index/)
