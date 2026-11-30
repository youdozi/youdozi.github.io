---
{
  "title": "Modernisation d’un système historique, partie 4 : calculer les statistiques de commande en parallèle avant la bascule",
  "description": "Définissez les règles de paiement et de remboursement, alignez l’instantané et le flux de modifications, puis rapprochez les deux rapports.",
  "language": "fr",
  "translationKey": "2026-11-30-legacy-order-modernization-part-4",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-4",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:14+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "postgresql",
    "idempotency"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/current/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS"
  ]
}
---

Une commande de 50 000 wons sud-coréens (KRW) payée le 30 novembre fait l’objet d’un remboursement partiel de 10 000 KRW le 1er décembre. Le rapport basé sur la date de paiement comptabilise 50 000 KRW en novembre. Celui basé sur la date de remboursement comptabilise 10 000 KRW en décembre. Le montant net cumulé pour cette commande est de 40 000 KRW. Ces trois chiffres proviennent de la même commande et répondent à des questions différentes.

Avant de changer de calcul, **définissez ce qui est compté à quelle date et comparez le même ensemble de transactions dans les deux rapports**. Dans cette boutique fictive, commencez par un seul rapport opérationnel qui totalise les paiements et remboursements confirmés.

## 1. Consigner les règles de calcul dans la documentation et les tests

Utilisez l’heure de confirmation du paiement pour les paiements et celle du remboursement pour les remboursements. Définissez aussi la limite de la journée d’activité et les règles de clôture. Cet exemple prend minuit, heure de Corée, comme limite. Pour les transactions arrivées après la clôture, recalculez la période concernée ou consignez une régularisation, selon la règle définie par la personne responsable.

Une commande peut donner lieu à deux remboursements partiels. Dédupliquer par identifiant de commande supprimerait le second remboursement, pourtant légitime. Utilisez l’identifiant d’événement pour détecter les doubles livraisons et des clés de transaction source pour le calcul, comme l’identifiant de transaction de paiement ou l’identifiant du remboursement. Si la même clé arrive avec un montant différent, vérifiez s’il s’agit d’une correction ou d’un conflit de données avant tout écrasement.

## 2. Aligner la frontière entre l’historique et les nouvelles modifications

Les commandes continuent d’arriver pendant la copie des transactions historiques. Fixez ensemble l’état de référence lu dans l’historique et la position de départ dans le flux de modifications. Le décodage logique de PostgreSQL permet de lire l’état initial dans l’instantané exporté à la création d’un slot de réplication, puis de recevoir les modifications suivantes. Si vous utilisez des événements applicatifs, définissez comment garantir cette même frontière. Une copie délimitée uniquement par `created_at` peut omettre des transactions validées tardivement ou des modifications de transactions existantes. [Décodage logique et instantanés exportés dans PostgreSQL](https://www.postgresql.org/docs/current/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS)

1. Chargez un instantané cohérent dans un espace de calcul distinct et consignez la position correspondante dans le flux.
2. Appliquez les modifications à partir de cette position. Dans la mesure du possible, répercutez l’opération et enregistrez la position de traitement dans la même transaction de base de données. Un message livré à nouveau après validation ne doit jamais entraîner un double comptage.
3. Alignez l’heure de clôture et le périmètre des transactions des deux rapports. Comparez les volumes et les montants par période, type de transaction et devise. Remontez jusqu’aux identifiants de transaction pour rapprocher les groupes où subsistent des écarts.

## Procédure de bascule du rapport

<div class="runbook-table">

| Situation | Action et vérification |
|---|---|
| **Avant la publication du nouveau rapport** | La personne responsable des statistiques vérifie les paiements, les remboursements partiels, les changements de mois et les arrivées tardives. L’équipe d’exploitation doit pouvoir voir jusqu’à quel point les données source ont été intégrées. |
| **Les volumes concordent, les montants diffèrent** | Reportez la publication. Comparez les devises, chaque remboursement et les montants par transaction. Même si le total mensuel concorde, vérifiez si les écarts de deux transactions distinctes se sont compensés. |
| **Retards ou omissions après la publication** | Redirigez les consultations vers l’ancien rapport s’il remplit les critères de validation. Sinon, indiquez le dernier point vérifié. Recalculez la période touchée dans un espace distinct, vérifiez le résultat, puis remplacez les données concernées. |

</div>

La concordance du total mensuel est un contrôle parmi d’autres. L’équipe d’exploitation doit pouvoir **expliquer quelles transactions composent un chiffre et recalculer uniquement la période nécessaire**. Les consultations, les notifications et les statistiques ayant été vérifiées séparément, la prochaine partie aborde le transfert de la responsabilité de modifier l’état des commandes.

Article précédent — [Modernisation d’un système historique, partie 3 : migrer les notifications de commande sans envoi en double](../2026-11-30-legacy-order-modernization-part-3/)

Article suivant — [Modernisation d’un système historique, partie 5 : transférer les écritures de création et d’annulation de commande](../2026-11-30-legacy-order-modernization-part-5/)
