---
{
  "title": "Modernisation d’un système historique, partie 5 : transférer les écritures de création et d’annulation de commande",
  "description": "Fixez le circuit des nouvelles tentatives, transférez les écritures de création et d’annulation et définissez les conditions de retour arrière.",
  "language": "fr",
  "translationKey": "2026-11-30-legacy-order-modernization-part-5",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-5",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:15+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "event-driven-architecture",
    "idempotency"
  ],
  "reviewSources": [
    "https://docs.stripe.com/api/idempotent_requests"
  ]
}
---

Dans cette boutique fictive, un client clique sur le bouton de commande. Le serveur enregistre la commande, mais la réponse se perd. Si le routage change avant la nouvelle tentative, le nouveau système peut accepter la même requête et créer une deuxième commande. Pour préparer la bascule, décidez d’abord **quel système prend en charge jusqu’au bout la même requête de création et les écritures sur le même identifiant de commande**.

## 1. Fixer le circuit des nouvelles tentatives avant la création

L’identifiant de commande n’est connu qu’après la création. Jusque-là, déterminez le circuit qui reçoit la première requête à partir du client et de la clé de requête. Dans un registre consultable par les deux circuits, associez **la clé de requête, le circuit de traitement, l’état de traitement et l’identifiant de commande**. Si la même clé revient avec un panier ou un montant différent, traitez-la comme un conflit de données d’entrée.

La création peut être validée alors que la connexion se coupe avant le retour de la confirmation de prise en charge. Conservez aussi la clé dans la transaction de création afin de retrouver la commande lors d’une nouvelle tentative. Élargir le groupe de comptes qui passe par le nouveau circuit ne change pas le circuit attribué aux demandes déjà acceptées.

## 2. Acheminer les annulations et les modifications administratives vers le système responsable de la commande

Dès que le nouveau module reçoit une partie des nouvelles commandes, acheminez les annulations, callbacks de paiement et modifications administratives ultérieurs vers le système responsable de chaque commande. Pour les commandes existantes, délimitez un périmètre et contrôlez les écritures et traitements asynchrones en cours avant le transfert. Arrêtez les anciens processus et vérifiez que les écritures déjà lancées sont terminées. Contrôlez la responsabilité au point d’écriture pour empêcher aussi toute modification par un processus qui se réveille tardivement.

Si la confirmation d’expédition et la demande d’annulation sont concurrentes, utilisez l’état de la commande pour décider quelle transition aboutit. Mettez à jour l’état sous verrou ou avec un contrôle de version. Inscrivez comme `annulation en cours` toute commande dont le remboursement ou la libération du stock reste à faire. Marquez l’annulation comme terminée une fois les opérations nécessaires prises en compte. Attribuez un identifiant distinct à chaque opération externe. En cas de perte de la réponse du prestataire de paiement, rapprochez la demande initiale ou la transaction de remboursement. Avant de réutiliser une clé d’idempotence du prestataire, vérifiez sa portée et sa durée de validité. [Exemple de contrat de requêtes idempotentes chez Stripe](https://docs.stripe.com/api/idempotent_requests)

## Procédure de bascule des écritures

<div class="runbook-table">

| Moment ou signal | Action |
|---|---|
| **Avant la bascule** | La personne responsable des commandes répète la nouvelle tentative après perte de réponse, la concurrence entre expédition et annulation, les remboursements partiels et les callbacks tardifs du prestataire de paiement. La personne chargée du déploiement vérifie que les anciens processus ne peuvent plus écrire et que les demandes tardives arrivent au système actuellement responsable. |
| **Les deux circuits écrivent sur la même commande** | Suspendez l’élargissement et les nouvelles écritures dans le périmètre concerné. Identifiez les opérations en cours, rapprochez l’historique des modifications et les effets externes, puis désignez un seul système autorisé à écrire. |
| **Panne avant validation sur le nouveau circuit** | Vérifiez que le nouveau circuit n’a validé aucune écriture ni engagé aucune requête externe. Si ces deux conditions sont remplies, revenez à l’ancien circuit. |
| **Panne après validation sur le nouveau circuit** | Limitez temporairement la prise en charge et préservez les commandes et annulations nouvellement validées ainsi que les opérations externes. Ne restituez la responsabilité d’écriture que si vous pouvez démontrer la compatibilité avec l’ancienne version et la possibilité de lui réappliquer les modifications. Sinon, corrigez le problème dans la nouvelle source de vérité et reprenez à partir de là. |

</div>

La bascule s’achève après l’arrivée réussie des premières nouvelles commandes. Traitez aussi les annulations de commandes créées avant la bascule et les callbacks de paiement tardifs, puis vérifiez si certaines opérations dépendent encore de l’ancien circuit.

Article précédent — [Modernisation d’un système historique, partie 4 : calculer les statistiques de commande en parallèle avant la bascule](../2026-11-30-legacy-order-modernization-part-4/)

Article suivant — [Modernisation d’un système historique, partie 6 : retirer l’ancien système de commandes en toute sécurité](../2026-11-30-legacy-order-modernization-part-6/)
