---
{
  "title": "Modernisation d’un système historique, partie 6 : retirer l’ancien système de commandes en toute sécurité",
  "description": "Répétez les opérations rares et la restauration de sauvegarde, puis mettez hors service l’ancien système de commandes par étapes.",
  "language": "fr",
  "translationKey": "2026-11-30-legacy-order-modernization-part-6",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-6",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:16+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture"
  ],
  "reviewSources": [
    "https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig"
  ]
}
---

Dans cette boutique fictive, même le jour où toutes les nouvelles commandes arrivent dans le nouveau système, la fonction d’administration qui rembourse les commandes du mois précédent ou le traitement de fin de mois peut encore utiliser l’ancien serveur. Avant de retirer le système historique, **vérifiez les volumes récents de requêtes et assurez-vous que même les opérations peu fréquentes peuvent aboutir sur le nouveau circuit**.

## 1. Repérer les appels et les accès qui subsistent

Au-delà des requêtes visibles dans les journaux du routeur, vérifiez les comptes de base de données, les tâches planifiées, les points de réception des webhooks, les files de nouvelles tentatives et les scripts d’exploitation. Répétez avec des données représentatives les opérations difficiles à observer au quotidien, comme la clôture mensuelle et le remboursement de commandes anciennes.

Pour chaque dépendance restante, consignez l’appelant actuel, le circuit de remplacement, le résultat de la dernière exécution ou de la répétition et la personne responsable du retrait. Si des clients externes doivent continuer à utiliser l’ancienne URL, désignez une personne responsable du circuit de compatibilité qui transmet les requêtes au nouveau système. L’adresse publique peut rester disponible après l’arrêt du serveur interne. [Modèle Strangler Fig et adaptateur de compatibilité de Microsoft](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. Ouvrir les éléments nécessaires à la restauration

Rassemblez les historiques de commande, les rapports de clôture, les positions des événements et des tâches, le dernier artefact déployé et la procédure de restauration selon le périmètre de conservation. Consignez aussi les droits d’accès et les critères de suppression. La personne responsable restaure une sauvegarde dans un environnement isolé, consulte l’historique d’annulation d’une commande ancienne précise et retrouve les données qui sous-tendent le calcul de fin de mois. Notez la durée de la restauration et les données consultables afin de vérifier si elles peuvent être récupérées dans le délai nécessaire à l’activité.

Les données restaurées pendant cet exercice servent à l’investigation et à la récupération. Les utiliser pour écraser les données de production actuelles pourrait faire perdre des transactions validées après la bascule. Si une restauration réelle est nécessaire, rapprochez séparément les commandes acceptées et les opérations externes engagées après le point de restauration.

## Procédure de retrait

<div class="runbook-table">

| Étape | Exécution et critères de passage |
|---|---|
| **Arrêt des écritures** | L’exploitation désactive les écritures, les envois et les traitements par lots historiques et rapproche les tâches déjà en cours. La création, la consultation et l’annulation des commandes, les notifications et les statistiques doivent fonctionner sur le nouveau circuit. |
| **Exploitation limitée** | Traitez les demandes restantes sur les anciennes commandes via les circuits de lecture approuvés ou les archives. La personne responsable vérifie les requêtes reçues par l’ancien système et les erreurs d’autorisation. |
| **Blocage des accès** | Révoquez progressivement les anciens comptes de connexion et bloquez les circuits internes. Si un consommateur n’a pas encore migré, différez la suppression et vérifiez le circuit de remplacement. Raccordez au nouveau système les circuits de compatibilité nécessaires. |
| **Retrait définitif** | La personne responsable métier confirme qu’aucune opération ni connexion externe ne reste à migrer. L’exploitation vérifie l’exercice de restauration et les critères de conservation. Après accord sur le retrait, supprimez l’ancien service et les ressources inutilisées. |

</div>

Le contrôle final est simple. Quand un client pose une question sur une ancienne commande, la personne qui la traite doit pouvoir **retrouver la commande, expliquer son historique d’annulation, de remboursement et de notification, et consulter le rapport qui inclut la transaction** via le nouveau circuit. La boutique pourra ainsi continuer à gérer ses commandes après l’arrêt de l’ancien système.

Article précédent — [Modernisation d’un système historique, partie 5 : transférer les écritures de création et d’annulation de commande](../2026-11-30-legacy-order-modernization-part-5/)
