---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Peut-on revenir à une version antérieure de Spring Boot après une modification du schéma PostgreSQL ?",
  "description": "Testez un retour arrière de Spring Boot sur la base PostgreSQL migrée en lisant et en modifiant une ligne écrite par la nouvelle version.",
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
  "draftSha256": "fd29fa918b93f3e5ff838484d4311978d9b7316cdff7477b32f561b9e6b9669b",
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

Une fois la modification du schéma validée par un commit dans PostgreSQL, le schéma migré reste en place même si vous revenez à l’ancienne version de l’application Spring Boot. Avant la mise en production, testez les lectures et écritures sur la base migrée avec l’artefact exact que vous utiliseriez pour revenir en arrière. Faites écrire une ligne par la nouvelle application, puis vérifiez que l’ancienne peut la lire et la modifier. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## Deux migrations, deux résultats

Deux tests d’intégration HTTP ont réussi dans un environnement de test local utilisant des données synthétiques, sur macOS arm64 avec Java 21, Docker, Spring Boot 3.5.16 et PostgreSQL 17.12. Chaque scénario est parti d’une copie neuve de la table `items` contenant une colonne `name`. L’une des migrations suivantes a été appliquée puis validée par un commit.

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

Le renommage a conservé les valeurs stockées. L’ancienne application utilisait toujours `name` dans ses requêtes SQL. GET et PUT ont donc tous deux renvoyé le statut HTTP 500. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

Avec la colonne générée, les lectures et écritures de l’ancienne application ont renvoyé le statut HTTP 200. Les deux versions écrivaient dans `name` et PostgreSQL calculait et stockait `display_name`. Une fois qu’une ligne avait été écrite par la nouvelle application, l’ancienne a pu la lire et la modifier après redémarrage. [Colonnes générées dans PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![Un renommage direct fait échouer les requêtes GET et PUT de l’ancienne application avec un statut HTTP 500. En conservant name et en ajoutant une colonne générée, l’ancienne application peut lire et modifier une ligne écrite par la nouvelle.](/assets/diagrams/technical/fr-2026-11-29-spring-postgres-rollback.svg)

Les deux branches partent du schéma initial. La branche avec colonne générée suit la même ligne depuis l’écriture par la nouvelle application jusqu’à sa lecture et sa modification par l’ancienne application redémarrée.

## Que vérifier avant la mise en production

1. Appliquez la migration prévue sur une base de test et validez-la par un commit. Vérifiez quels paramètres d’initialisation du schéma s’appliqueront et quels outils de migration s’exécuteront au démarrage de l’artefact de retour arrière. [Initialisation de la base dans Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Faites écrire une ligne par la nouvelle application. Démarrez l’artefact exact prévu pour le retour arrière sur la même base migrée.
3. Lisez et modifiez cette ligne via l’ancienne API. Vérifiez que les réponses HTTP correspondent aux réponses attendues, puis relisez la valeur pour confirmer que la modification a été enregistrée.

L’essai établit la compatibilité locale de ces opérations. Les effets des verrous et de la réécriture de tables en production, les tables volumineuses, les restaurations de sauvegardes et l’absence d’interruption de service étaient hors du périmètre des tests.
