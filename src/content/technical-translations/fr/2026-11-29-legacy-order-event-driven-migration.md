---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-legacy-order-event-driven-migration",
  "routeSlug": "2026-11-29-legacy-order-event-driven-migration",
  "kind": "post",
  "title": "Migrer un système de commandes vers une architecture événementielle",
  "description": "Un plan par étapes pour préserver le contrat de l’API et introduire une outbox transactionnelle, un modèle de lecture, les notifications et la responsabilité des écritures.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-event-driven-migration.md",
  "sourceSha256": "ed91e21207f7c23b3fc4a2f82cdbf39ced8319b31c3d29f8a5558a50466a19a3",
  "draftSha256": "817c2e1a04af7b7d7622ef17f6cc85136ba31c484597a51f4bcd2db58c8ff198",
  "manifestPath": ".pipeline/technical-translations/batch-170/manifest.json",
  "manifestSha256": "ee44bc1d1749d9e7e02986c050be0177835808ed24669365fdd4f54cad8688f6",
  "publishedAt": "2026-11-29T12:38:56.774Z",
  "updatedAt": "2026-11-29T12:38:56.774Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 237,
    "approvedAt": "2026-11-29T12:38:56.774Z",
    "basis": "The owner explicitly approved item 197 and requested publication of the article in nine languages. PR #237 records the selected article and its seven pinned translations."
  }
}
---

Pour introduire des événements dans un système de commandes en service, **commencez par la liste des commandes dans l’interface d’administration**. Le système existant continue de recevoir et de confirmer les commandes. Il enregistre un événement à chaque changement. Un nouveau consommateur construit la liste à partir de ces événements. On peut ainsi repérer les omissions, les doublons et le retard sans modifier le traitement des commandes ou des paiements.

L’article précédent distinguait la réception de la confirmation et expliquait quelles opérations doivent se terminer avant la réponse de l’API. Ici, on conserve le contrat de l’API de commandes et on examine dans quel ordre déplacer les lectures, les notifications et les écritures. Le système de commandes est fictif et les critères ci-dessous servent à planifier la migration. [L’architecture événementielle et le traitement après réception d’une commande](https://youdozi.github.io/en/posts/2026-11-29-event-driven-architecture/)

## 1. Décrire le contrat actuel des commandes

Qu’attend le client lorsque `POST /orders` renvoie un succès ? Si l’API actuelle renvoie **une commande dont le stock est réservé et le paiement autorisé**, la même réponse doit garder ce sens après l’introduction des événements. Si la commande doit être reçue avant le traitement du paiement, précisez d’abord dans l’interface client et le contrat de l’API la signification de `PENDING` et le comportement en cas d’échec.

L’exemple retient les critères de migration suivants.

| Opération | Comportement à préserver pendant la migration |
| --- | --- |
| Confirmation de la commande | L’API existante répond après avoir vérifié les résultats de la réservation et du paiement. |
| Liste d’administration | Un bref retard est acceptable. S’il dépasse le délai admis, la lecture peut revenir au chemin existant. |
| Notifications de commande | Une notification donnée est envoyée une fois par commande. La règle s’applique aussi aux nouvelles tentatives et au transfert de responsabilité. |

Une fois ces limites définies, on peut ajouter la production et la consommation d’événements dans la même application, puis déplacer les fonctions une par une après les avoir vérifiées. [Le modèle Strangler Fig de Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. Ajouter une outbox à la transaction de commande existante

Quand le code existant met à jour `orders`, il écrit aussi un événement dans `outbox` **au sein de la même transaction de base de données**. Par exemple, si la commande est enregistrée à l’état `CONFIRMED`, un événement `OrderConfirmed` reste à publier. Si la transaction est annulée, ni la modification de la commande ni la ligne d’outbox ne prend effet. Un processus distinct lit les lignes validées et les envoie au courtier de messages. [Le modèle d’outbox transactionnelle d’AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

Chaque événement contient `eventId`, `orderId`, `orderVersion`, `eventType` et `schemaVersion`. `eventId` permet de reconnaître une nouvelle livraison du même événement. `orderVersion` indique jusqu’où le modèle de lecture a suivi les changements de la commande. Examinez le code de mise à jour et les traitements par lots pour vérifier que tout changement d’état est inscrit dans l’outbox.

Si le processus de publication s’arrête juste après l’envoi au courtier, il peut renvoyer le message, car la ligne n’a pas été marquée comme publiée. Les consommateurs doivent prévoir les doublons. Dans l’exemple, le consommateur du modèle de lecture **valide l’enregistrement de l’`eventId` traité et la mise à jour de la table de lecture dans la même transaction**, puis confirme le traitement au courtier. S’il s’arrête avant la validation, le message est retraité. Si le message revient après la validation, l’enregistrement permet de l’ignorer. [Les remarques d’AWS sur les doublons et l’ordre des événements dans l’outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![Le consommateur reçoit un événement de commande et ignore les doublons. Pour un nouvel événement, il enregistre son identifiant et vérifie la version avant de valider et de confirmer le traitement.](/assets/diagrams/technical/fr-2026-11-29-legacy-order-event-driven-migration.svg)

Le schéma et le pseudocode décrivent le consommateur de lecture. L’événement d’entrée contient tout l’état de commande nécessaire à la liste. Une contrainte d’unicité sur l’identifiant protège l’enregistrement de traitement. La table de lecture compare et met à jour la version de chaque commande de façon atomique. En cas d’échec, la transaction est annulée et le courtier ne reçoit aucune confirmation.

```text
consume(event):
    transaction:
        if insert_processed_if_absent(event.eventId):
            upsert_admin_order_if_newer(
                event.orderId, event.orderVersion, event.adminState
            )
    acknowledge(event)
```

## 3. Comparer les résultats avant de basculer les lectures

L’interface d’administration continue de lire la base existante. Pendant ce temps, un instantané des commandes alimente une table de lecture distincte et le consommateur applique les changements suivants. **Déterminez ensemble le point de référence de l’instantané et la position de départ des changements** pour inclure les commandes qui arrivent pendant le chargement initial.

Dans cet exemple, chaque événement contient tout l’état de la commande dont la liste a besoin. Le consommateur applique uniquement une valeur de `orderVersion` supérieure. Une fois la version 4 « livrée » appliquée, une version 3 « expédiée » tardive laisse l’état affiché intact. Si les événements ne contiennent que les différences, vérifiez si les versions sautées sont nécessaires, puis définissez comment les récupérer ou les rejouer.

Avant la bascule, comparez l’état et le montant pour la même commande à la même version. Si le modèle de lecture est en retard, consignez un **retard de projection** et examinez les écarts qui persistent après le délai admis. Donnez d’abord accès à la nouvelle liste aux équipes internes et comparez aussi le filtrage, le tri et la pagination. En cas de problème, désactivez le paramètre de bascule des lectures pour revenir à l’ancienne liste. Les écritures restent sous la même responsabilité à cette étape. Les commandes récemment enregistrées peuvent rester en place.

## 4. Transférer l’envoi des notifications par étapes

Une fois les lectures durablement concordantes, passez aux notifications. Au début, le nouveau consommateur **calcule et consigne seulement ce qu’il enverrait**. Le code existant assure l’envoi. Comparez les intentions d’envoi à l’historique pour repérer celles qui manquent ou apparaissent en double.

Lors de la bascule, affectez un chemin de notification fixe à chaque commande. Par exemple, le nouveau consommateur prend en charge les commandes reçues après l’activation du paramètre, et l’ancien chemin termine celles reçues avant. Si les deux chemins peuvent envoyer la même notification, utilisez une **clé métier commune**, comme `orderId + notificationType`, pour contrôler les doublons. L’`eventId` du message ne permet pas à lui seul de reconnaître une notification déjà envoyée par l’ancien chemin.

Lorsqu’une requête d’envoi de courriel expire, le prestataire peut l’avoir acceptée même si l’application voit un échec. S’il prend en charge l’idempotence, réessayez avec la même clé. Si le résultat est consultable, vérifiez-le avant de décider de réessayer. Si les deux options sont indisponibles, suspendez les renvois automatiques et traitez le cas par rapprochement manuel. Pour revenir en arrière, **réaffectez les nouvelles commandes à l’ancien chemin d’envoi**. Les notifications déjà en file se terminent sur le chemin qui leur a été attribué, ou sont transférées après rapprochement de leur état d’envoi.

## 5. Vérifier ce qui peut être rétabli avant de transférer les écritures

Si la séparation de la liste d’administration et des notifications règle le problème opérationnel, les écritures de commande peuvent rester dans le système existant. Si les écritures de réservation ou de paiement doivent aussi migrer, commencez par un périmètre qu’**un seul côté peut prendre en charge**, comme une fonction ou un tenant. Définissez la frontière selon le stock ou l’état de paiement réellement modifié. Si deux tenants modifient le même stock, le routage par tenant laisse la responsabilité des écritures partagée.

Le retour au routage existant reste possible tant que l’ancien code peut lire le nouvel état et que les écritures en cours peuvent être attribuées sans ambiguïté. Une fois qu’un état illisible pour l’ancien code a été écrit ou qu’un paiement externe a été autorisé, le routage seul ne rétablit plus le système. Traitez les opérations en cours, rapprochez-les de la source de référence, puis procédez si nécessaire à une compensation métier, par exemple libérer une réservation de stock ou annuler un paiement. [Le modèle de remplacement progressif de Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

### Pannes à reproduire avant la bascule

| Comment provoquer la panne | Critère de réussite |
| --- | --- |
| Annuler la transaction de commande | Ni le changement de la commande ni l’événement à publier ne prend effet. |
| Arrêter le processus de publication juste après l’envoi au courtier | L’envoi reprend à partir des lignes non marquées comme publiées. Une nouvelle livraison ne réapplique pas la modification au modèle de lecture. |
| Envoyer une ancienne version après la plus récente | L’affichage conserve l’état le plus récent. |
| Faire expirer la requête d’envoi de courriel | Une nouvelle tentative automatique est permise uniquement si la même clé d’idempotence ou une vérification de l’envoi évite le doublon. |
| Arrêter le nouveau consommateur juste après la bascule | Les nouvelles commandes peuvent revenir à l’ancien chemin et les commandes et notifications en cours restent traçables. |

Le premier déploiement reste limité. **Ajoutez l’outbox à la transaction de commande existante et construisez un modèle de lecture interne pour comparer les listes.** Vérifiez qu’il se met à jour sans omission, qu’il écarte les doublons et que la lecture peut revenir en arrière avant de choisir la prochaine fonction à déplacer.
