---
{
  "title": "Architecture d’une boutique en ligne, partie 3 — Mesurer les goulots et évoluer avec le trafic",
  "description": "Optimiser le catalogue par pagination à curseur et basculer progressivement les lectures avec un seul responsable des écritures.",
  "language": "fr",
  "translationKey": "2026-11-30-own-store-architecture-part-3",
  "routeSlug": "2026-11-30-own-store-architecture-part-3",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/indexes-ordering.html",
    "https://www.postgresql.org/docs/17/sql-explain.html",
    "https://www.postgresql.org/docs/17/warm-standby.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Documentation PostgreSQL sur les index ordonnés, EXPLAIN et la réplication consultée. Requête de catalogue exécutée en local."
}
---

Quand le trafic augmente, associer **l’opération métier qui ralentit à la ressource qu’elle attend**. Si les consultations du catalogue et des commandes s’accumulent, réduire d’abord la charge de lecture. Le PostgreSQL primaire règle toujours la concurrence pour le dernier `TOTE-NVY`. La commande 9001 contient toujours une unité du SKU 101 à 18 000 KRW.

## Choisir en fonction du goulot

Sur la même fenêtre, relever par opération le nombre d’observations, le taux d’erreurs côté utilisateur et la latence p95 des succès. Les rapprocher de l’attente de verrous, de l’attente et de la saturation du pool de connexions et de l’âge du plus vieux travail en file. Le tableau donne des exemples de diagnostic.

| Opération et signal | Piste | Contrainte restante |
|---|---|---|
| Hausse du p95 et des lectures du catalogue | Examiner les colonnes, index et curseurs. Utiliser un CDN et un cache pour les images et réponses publiques. | Prix et disponibilité peuvent avoir du retard. La commande vérifie la source. |
| Erreurs de commande, verrous SKU et attente du pool en hausse | Raccourcir les transactions et revoir le budget du pool et la limite d’admission simultanée. | Un seul responsable sérialise les écritures pour la dernière unité du SKU. |
| Files de rapprochement et de notification vieillissantes | Séparer les processus d’outbox et ajuster la concurrence et le plafond de tentatives. | Limites du prestataire et gestion des doublons subsistent. Une file plus grande peut allonger l’attente. |

## Optimiser d’abord la requête du catalogue

![Première requête du catalogue → SKU publiés par date et ID → Mémoriser la date et l’ID finaux → Lignes inférieures au curseur](/assets/img/architecture/2026-11-30-own-store-architecture-part-3-fr.svg)

Dans PostgreSQL 17, reprendre les deux SKU de la première partie. La liste publique filtre sur `listed` et trie par `published_at DESC, id DESC`. La requête initiale se passe de curseur. La suite reprend les deux valeurs de la dernière ligne. La taille d’une page est de 1.

```sql
CREATE INDEX sku_list_cursor ON sku (published_at DESC, id DESC)
WHERE listed;

SELECT id, code, price_minor, published_at
FROM sku WHERE listed
ORDER BY published_at DESC, id DESC LIMIT 1;

PREPARE list_after(timestamptz, bigint) AS
SELECT id, code, price_minor, published_at
FROM sku
WHERE listed AND (published_at, id) < ($1, $2)
ORDER BY published_at DESC, id DESC LIMIT 1;

EXECUTE list_after('2026-11-01 00:00:00+00', 102);
EXPLAIN (COSTS OFF) EXECUTE list_after('2026-11-01 00:00:00+00', 102);
```

La première page contient le SKU 102 `TOTE-NAT`, la seconde le SKU 101 `TOTE-NVY` de même date. Après le dernier curseur, le résultat est vide. L’ID départage les dates égales. Conserver les mêmes filtres et le même tri pour un curseur. Si la vue doit rester fixe malgré des changements de dates de publication ou de catalogue, définir un contrat d’instantané.

Le DDL d’index, les première, suivante et dernière pages vide et `EXPLAIN` ont été vérifiés en local sous 17.12. Deux lignes ne démontrent aucune performance. Commencer par le plan estimé. `EXPLAIN (ANALYZE, BUFFERS)` exécute la requête. Comparer des requêtes en lecture seule, avec délai maximal, sur des données représentatives en environnement isolé. Examiner aussi le coût de création de l’index et son impact sur les écritures.

## Basculer d’abord les lectures

Servir les images et listes publiques depuis le CDN, puis confirmer prix et stock sur le primaire à la commande. Si la charge de lecture persiste, utiliser un réplica pour les requêtes assorties d’une tolérance au retard. Lire sur le primaire juste après la commande pour qu’elle reste visible malgré le retard de réplication. Ajouter la recherche ou un modèle de lecture si le besoin ou la charge le justifie. Le besoin avéré de déploiement indépendant ou d’isolation des ressources peut justifier de séparer le module de lecture.

| Étape | Critère |
|---|---|
| Étendre → remplir | Garder le chemin existant et ajouter la structure de lecture et la capture des changements. Reprendre des lots ordonnés par clé primaire depuis un point de contrôle avec des upserts conditionnés par la version. Garder versions et marqueurs de suppression pour qu’un ancien parcours n’écrase pas un changement récent. Enregistrer le point de contrôle après le lot. Simuler une panne entre les deux, rejouer le lot et vérifier que le résultat est identique. |
| Rapprocher → basculer une petite part | Rattraper un même point de changements et comparer clés, montants, quantités et suppressions. Commencer à faible trafic et comparer erreurs, p95, attentes des verrous et du pool, file et retard du réplica à la référence du métier. |
| Arrêter ou étendre → retirer | Arrêter immédiatement en cas d’écart, de doublon ou de survente. Si le budget de délai ou d’erreur est dépassé, réorienter les lectures vers le primaire et vérifier sa capacité. Étendre après avoir tenu les seuils et répété la reprise. Retirer anciens champs et chemins après disparition des dépendances. |

Un seul responsable continue d’écrire les commandes et le stock pendant la bascule des lectures. Pour transférer les écritures, acheminer les tentatives de commande, webhooks et processus vers le responsable courant, bloquer les anciennes écritures et terminer les opérations en cours. Dès que le nouveau chemin valide une écriture ou lance un effet externe, revenir au routage initial risque de perdre ou de répéter cette opération. Limiter les entrées et rapprocher les nouvelles écritures et effets externes. Rendre l’écriture à l’ancien système uniquement si la migration inverse et la compatibilité sont prouvées. Sinon, rétablir le service depuis la nouvelle source de référence.

## Articles associés

- [Transférer la responsabilité des écritures lors d’une modernisation](../2026-11-30-legacy-order-modernization-part-5/)

## Documentation officielle

- [Indexes Ordering](https://www.postgresql.org/docs/17/indexes-ordering.html)
- [Sql Explain](https://www.postgresql.org/docs/17/sql-explain.html)
- [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html)

Précédent — [Architecture d’une boutique en ligne, partie 2 — Réserver le stock et encaisser en production](../2026-11-30-own-store-architecture-part-2/)
