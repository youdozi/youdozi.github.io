---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-legacy-order-modernization-part-2",
  "routeSlug": "2026-11-29-legacy-order-modernization-part-2",
  "kind": "post",
  "title": "Modernisation d’un système historique, partie 2 : ajouter une outbox à la transaction de commande",
  "description": "Enregistrez ensemble les modifications et les événements, puis vérifiez la livraison, les doublons, l’ordre et le retour arrière avant d’activer notifications et statistiques.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-modernization-part-2.md",
  "sourceSha256": "15b60de13eabe91c38dd43438155282757997e57f910c00c974619821541b4a7",
  "draftSha256": "985ec202f9c2b5ed90fcf218eb75bb0b21d50eb39d1256bad4c7f5db9e8f55de",
  "manifestPath": ".pipeline/technical-translations/batch-213/manifest.json",
  "manifestSha256": "d22743aaafdc316b7b0a2866607492e4508d81d813cd79402c32f76e15f5ee38",
  "publishedAt": "2026-11-29T14:51:43.996Z",
  "updatedAt": "2026-11-29T14:51:43.996Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 240,
    "approvedAt": "2026-11-29T14:51:43.996Z",
    "basis": "항목 213 작업 지시에 전달된 소유자의 명시적 게시 승인. 이 시리즈 1·2편의 9개 언어판에 한함."
  }
}
---

La commande est enregistrée, mais le processus de notification n’en sait rien. À l’inverse, le client peut recevoir un accusé de réception alors que la commande n’a pas été enregistrée. Si l’écriture dans la base et l’envoi du message se font séparément, une panne entre les deux peut provoquer l’un ou l’autre cas.

Pour réduire ce risque tout en continuant à prendre des commandes, **enregistrez la modification de la commande et l’événement à publier dans la même transaction de base de données**. Un processus distinct lit et transmet les événements validés. C’est le modèle de **l’outbox transactionnelle**. Cette boutique fictive permet d’exposer les vérifications à faire avant tout envoi de notification et toute mise à jour des statistiques de production. [Modèle Transactional Outbox d’AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## 1. Recenser les circuits qui modifient les commandes

L’ajout d’une outbox à la seule API client laisse de côté les annulations administratives, les rappels des prestataires de paiement et les tâches planifiées. S’ils écrivent directement dans la table, la commande change sans générer d’événement.

Repérez d’abord où sont enregistrés l’acceptation de la commande, la confirmation du paiement et l’achèvement de l’annulation. Incluez les traitements par lots, les déclencheurs de base et les scripts de reprise manuelle. **Faites passer les circuits du pilote par une logique commune de modification.** Traitez les écritures directes restantes avant de vous appuyer sur les événements de ces circuits.

Les noms des événements doivent décrire des faits déjà survenus. Par exemple, `OrderCancellationRequested` et `OrderCancelled` désignent deux faits différents. Si la boutique exige une confirmation de remboursement pour terminer l’annulation, enregistrer `OrderCancelled` dès la demande peut déclencher l’avis de fin trop tôt.

## 2. Enregistrer ensemble la modification et l’événement

Le pseudocode montre l’ordre des opérations. Chaque modification qui produit un événement incrémente le numéro de publication propre à la commande. Une modification sans événement, comme une note interne, ne l’incrémente pas.

![Verrouiller la commande ou vérifier sa version, valider la transition et écrire la commande avec l’outbox. Un échec annule les deux écritures.](/assets/diagrams/technical/fr-2026-11-29-legacy-order-modernization-part-2.svg)

Verrouiller la commande ou vérifier sa version, valider la transition et écrire la commande avec l’outbox. Un échec annule les deux écritures.

```text
beginTransaction()
    order = lockOrderOrCheckVersion(orderId)
    requireAllowedTransition(order.status, requestedStatus)
    order.status = requestedStatus
    order.publicationSequence += 1
    save(order)
    outbox.insert(eventFor(order, order.publicationSequence))
commitTransaction()
```

Inscrivez dans l’outbox `event_id`, `order_id`, le numéro de publication par commande, le type d’événement, la version du schéma et l’heure de survenue. Posez une contrainte d’unicité sur `event_id` et une autre sur le couple (identifiant de commande, numéro de publication). N’incluez que les données métier nécessaires à la transmission. Évitez de recopier l’intégralité de l’adresse de livraison ou des coordonnées.

Si l’écriture de la commande ou de l’outbox échoue, les deux sont annulées. Le processus ne lit que les écritures validées. Même si l’application s’arrête juste après la validation, l’événement à publier subsiste. L’état du processus de livraison ne détermine pas si la commande du client a été acceptée.

## 3. Prévoir les doublons et les livraisons hors ordre

Le processus réserve les enregistrements à transmettre et envoie les messages. Il marque comme publiés uniquement ceux que le courtier a confirmés. Pour un envoi par lots, **contrôlez le résultat événement par événement**. Après redémarrage, retentez les enregistrements inachevés avec leur `event_id` initial.

Si le processus s’arrête juste après que le courtier a accepté un événement, l’outbox n’indique pas encore que le traitement est terminé. Un nouvel essai peut livrer le même événement. Dans sa base, le consommateur de vérification enregistre le traitement de `event_id` et son effet dans la même transaction. Il accuse réception après validation, ce qui lui permet de reconnaître un événement déjà traité en cas de nouvelle livraison. Un envoi externe d’e-mail ou de SMS ne peut pas faire partie de cette transaction. La partie suivante traitera le journal d’envoi distinct et son rapprochement.

Les consommateurs qui exigent un ordre contrôlent **le numéro de publication propre à la commande**. Si le dernier numéro appliqué est 4 et que 6 arrive, mettez 6 en attente et vérifiez si 5 est en retard ou absent. Cela suppose que le consommateur de vérification reçoit tous les événements de commande. Un abonnement à certains types seulement peut présenter des sauts normaux et exige son propre contrat d’ordre.

## 4. Rapprocher les données avant d’activer notifications et statistiques

Au premier déploiement, alimentez l’outbox et laissez **uniquement le consommateur de vérification** recevoir les événements. Il consigne la réception sans contacter les clients ni modifier les indicateurs de production. Comparez **les transitions d’état devant être publiées** dans l’historique des commandes avec l’outbox et les traces de réception. Un total peut masquer un événement manquant pour une commande et un doublon pour une autre. Faites le rapprochement par commande et par transition.

| Situation à reproduire | Résultat attendu |
|---|---|
| Échec d’écriture dans l’outbox | La modification de la commande est annulée aussi et aucun événement n’est à transmettre. |
| Arrêt juste après validation de la commande | La commande et l’outbox subsistent. L’événement est livré après la reprise. |
| Arrêt juste après l’acceptation par le courtier | Le même identifiant peut être livré de nouveau et l’effet de vérification n’est appliqué qu’une fois. |
| Le numéro 6 arrive avant 5 | Mettre 6 en attente, vérifier 5 et appliquer les événements dans l’ordre. |
| Un traitement par lots change l’état en contournant la publication | Le rapprochement de l’historique et de l’outbox révèle l’événement manquant. |
| Courtier temporairement indisponible | Les enregistrements non publiés subsistent et l’arriéré diminue après rétablissement. |

## Procédure d’exploitation

| Situation | Action | Vérification avant reprise |
|---|---|---|
| **Les événements non publiés s’accumulent** | L’astreinte vérifie leur nombre, l’âge du plus ancien et les erreurs d’envoi récentes. Après rétablissement du processus ou du courtier, relancer un volume limité avec les identifiants d’origine. | Les événements les plus anciens passent d’abord, l’arriéré baisse et la charge de la base reste acceptable. |
| **Une transition de l’historique n’a pas d’événement** | Suspendre l’élargissement. L’équipe des commandes identifie le circuit d’écriture. Corriger l’absence uniquement si des traces établissent la transition initiale. | Le périmètre et les corrections sont explicables, et le test de reproduction passe sur le circuit concerné. |
| **Des doublons ou trous de séquence apparaissent** | Suspendre l’application des effets par ce consommateur. Noter l’identifiant de commande, celui de l’événement et le dernier numéro appliqué. Rapprocher l’outbox et l’historique de réception pour délimiter le rejeu. | Reprendre après avoir vérifié que les doublons sont empêchés et les trous résolus. |
| **L’outbox perturbe les écritures de commande** | Arrêter l’élargissement. Revenir à l’ancien circuit, consigner l’étendue et le début de l’interruption des écritures dans l’outbox et arrêter aussi le consommateur de vérification. | La création et l’annulation fonctionnent de nouveau. Rapprocher la période non enregistrée pour établir les effets sur les futurs consommateurs. |

L’étape est terminée quand vous pouvez expliquer chaque transition publiable de l’historique et vérifier qu’après un arrêt, renvoyer le même événement ne produit son effet de vérification qu’une fois. La prochaine partie pourra alors rapprocher la file d’envoi existante et transférer la responsabilité des notifications au nouveau processus, canal par canal.

Article précédent — [Moderniser un monolithe historique, partie 1 : migrer d’abord la liste des commandes](../2026-11-29-legacy-order-modernization-part-1/)

Article suivant — [Modernisation d’un système historique, partie 3 : migrer les notifications de commande sans envoi en double](../2026-11-30-legacy-order-modernization-part-3/)
