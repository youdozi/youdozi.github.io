---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Vérifier le retour à une ancienne version de Spring Boot après une migration PostgreSQL",
  "description": "Tester l’artefact de retour arrière sur PostgreSQL après la migration, puis vérifier que l’ancienne application lit et modifie une ligne écrite par la nouvelle ainsi que sa valeur dérivée.",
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
  "draftSha256": "72460d2023fe960eba0b9f4f39588214421f36d1fb1735ed455ad87c19f70b11",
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

Revenir à l’ancienne image Spring Boot laisse en place le schéma et les données validés dans PostgreSQL. Autorisez le retour arrière seulement si la version exacte prévue pour celui-ci lit et modifie, dans la base migrée, une ligne écrite par la nouvelle application et si les valeurs stockée et dérivée obtenues sont celles attendues. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

Avec la colonne générée, les lectures et écritures de l’ancienne application ont renvoyé le statut HTTP 200. Les deux versions écrivaient dans `name` et PostgreSQL calculait et stockait `display_name`. Une fois qu’une ligne avait été écrite par la nouvelle application, l’ancienne a pu la lire et la modifier après redémarrage. Dans l’exemple avec une colonne générée, les deux versions doivent continuer à écrire dans `name` tant que le retour arrière est possible. PostgreSQL calcule `display_name` et refuse les valeurs fournies directement pour cette colonne. Si la nouvelle application doit écrire directement dans `display_name`, cette migration ne répond pas à ce besoin. [Colonnes générées dans PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![Un renommage direct fait échouer les requêtes GET et PUT de l’ancienne application avec un statut HTTP 500. En conservant name et en ajoutant une colonne générée, l’ancienne application peut lire et modifier une ligne écrite par la nouvelle.](/assets/diagrams/technical/fr-2026-11-29-spring-postgres-rollback.svg)

Les deux branches partent du schéma initial. La branche avec colonne générée suit la même ligne depuis l’écriture par la nouvelle application jusqu’à sa lecture et sa modification par l’ancienne application redémarrée.

## Que vérifier avant la mise en production

1. Appliquez la migration prévue sur une base de test et validez-la par un commit. Vérifiez quels paramètres d’initialisation du schéma s’appliqueront et quels outils de migration s’exécuteront au démarrage de l’artefact de retour arrière. [Initialisation de la base dans Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Faites écrire une ligne par la nouvelle application. Démarrez l’artefact exact prévu pour le retour arrière sur la même base migrée.
3. Lisez et modifiez cette ligne via l’ancienne API. Vérifiez les réponses HTTP, puis relisez la ligne pour contrôler la valeur enregistrée et la valeur dérivée.

Pour vérifier le cas de la colonne générée, exécutez le SQL ci-dessous dans une base de test vide. La ligne attendue après la mise à jour est `42 | after | after`. Le SQL vérifie le comportement de PostgreSQL de façon isolée. Les résultats HTTP précédents proviennent de l’exercice Spring Boot. Le test SQL a renvoyé cette ligne sur PostgreSQL 17.5 dans PGlite.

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

L’essai établit la compatibilité locale de ces opérations. Les effets des verrous et de la réécriture de tables en production, les tables volumineuses, les restaurations de sauvegardes et l’absence d’interruption de service étaient hors du périmètre des tests. [Répéter le changement d’image de l’application par digest](../2026-12-02-spring-docker-rehearsal/)
