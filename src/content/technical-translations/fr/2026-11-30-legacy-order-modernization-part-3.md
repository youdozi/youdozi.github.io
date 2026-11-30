---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-30-legacy-order-modernization-part-3",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-3",
  "kind": "post",
  "title": "Modernisation d’un système historique, partie 3 : migrer les notifications de commande sans envoi en double",
  "description": "Migrez les e-mails de confirmation de commande en rapprochant les files d’attente, en suivant séparément l’acceptation et la livraison, et en préparant le retour arrière.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-30-legacy-order-modernization-part-3.md",
  "sourceSha256": "f79a8d5d6a3e0f4229e85d606996ef8ddab9cc7e7d7233fd982b6a97af7ae45c",
  "draftSha256": "f7b0c670d9245affc3990056b4028343a29e6b013ac48c3923d2f36eb512d112",
  "manifestPath": ".pipeline/technical-translations/batch-218/manifest.json",
  "manifestSha256": "8555d96e8dda20b6b0bf79a93647906a0a29d11d26f3802badf0297afa0951fe",
  "publishedAt": "2026-11-29T15:30:10.086Z",
  "updatedAt": "2026-11-29T15:30:10.086Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 241,
    "approvedAt": "2026-11-29T15:30:10.086Z",
    "basis": "Orca 항목 218 작업 지시에 전달된 소유자의 명시적 게시 승인. 주문 알림 이전 3편의 9개 언어판에 한함."
  }
}
---

Au moment de confier les e-mails de confirmation de commande à un nouveau processus, il en reste à envoyer dans l’ancienne file. Certaines tâches n’ont pas démarré. Pour d’autres, le processus a déjà envoyé la requête au prestataire de messagerie, sans recevoir de réponse. Si le nouveau processus traite les deux groupes comme des envois à faire, le client risque de recevoir deux fois le même e-mail.

Dans cette boutique fictive, commencez avec **un seul type de notification, l’e-mail de confirmation de commande, et des comptes de test internes**. Créez les nouvelles tâches à partir des événements de commande vérifiés dans la partie 2. Rapprochez les données de l’ancienne file et transférez uniquement les tâches dont l’envoi n’a assurément pas eu lieu. Migrez ensuite les SMS et les notifications d’annulation par la même méthode dès que vous pouvez vérifier l’état des envois pour chaque canal.

## 1. Donner une clé métier à l’envoi

Le traitement par lots historique et le nouveau consommateur d’événements peuvent créer des identifiants de message différents pour la même commande. Une comparaison des seuls identifiants fera apparaître les deux tâches comme nouvelles. Définissez une **clé métier** commune aux deux circuits. Pour un e-mail de confirmation par commande, `orderId + ORDER_CONFIRMATION + EMAIL` suffit. Pour une notification à chaque annulation partielle, ajoutez l’identifiant de l’annulation à celui de la commande.

Utilisez la même clé pour rapprocher les anciennes tâches et les nouvelles. Le nouveau consommateur inscrit les tâches dans un registre d’envoi assorti d’une contrainte d’unicité sur la clé. Si la clé existe déjà, consultez l’entrée correspondante. Lorsqu’une personne de l’équipe renvoie délibérément un message, consignez-le comme un envoi distinct pour le différencier d’une relance normale. L’identifiant de l’événement d’outbox sert à suivre les livraisons répétées d’un événement. La clé métier d’envoi empêche les deux circuits de créer deux fois la même notification pour le client. [Modèle Transactional Outbox d’AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## 2. Rapprocher d’abord les requêtes restées sans réponse

Consignez dans le registre la clé métier, l’heure de la tentative, le circuit d’envoi, l’identifiant du message chez le prestataire et le dernier état confirmé. Distinguez les trois cas suivants.

| État de l’envoi | Action |
|---|---|
| Appel au prestataire jamais lancé | Le nouveau processus pourra envoyer la notification après le transfert. |
| Prise en charge confirmée par le prestataire | Excluez la tâche des nouveaux envois. Suivez la livraison via le registre du prestataire ou ses rappels. |
| Réponse perdue après l’appel | Désactivez le renvoi automatique pour cette tâche. Vérifiez si le prestataire l’a prise en charge à l’aide d’une clé de requête ou d’une recherche de message qu’il prend en charge. Si vous ne pouvez pas conclure, mettez la tâche en attente d’une décision de l’équipe d’exploitation. |

Si le prestataire gère des clés d’idempotence, vérifiez leur durée de validité et leur périmètre, puis réutilisez la même clé pour la même requête. S’il ne propose pas cette fonction ou que la requête est introuvable dans ses registres, une contrainte d’unicité en base locale ne suffit pas à prouver que l’envoi externe a eu lieu une seule fois. **Enregistrez séparément la prise en charge par le prestataire et la livraison au destinataire.** Twilio, par exemple, signale l’envoi et la livraison comme deux états distincts. [Documentation Twilio sur les rappels d’état des messages sortants](https://www.twilio.com/docs/messaging/guides/outbound-message-status-in-status-callbacks)

![Le dernier état confirmé indique si la tâche peut être transférée, si la livraison doit être suivie ou si la tâche attend un rapprochement.](/assets/diagrams/technical/fr-2026-11-30-legacy-order-modernization-part-3.svg)

Ce pseudocode classe les entrées d’envoi. Il passe sous silence les appels au prestataire et la vérification du droit d’envoi du nouveau processus.

```text
classify(lastConfirmedStatus):
    if lastConfirmedStatus == NOT_CALLED:
        return HANDOVER_CANDIDATE
    if lastConfirmedStatus == ACCEPTED:
        return TRACK_DELIVERY
    return HOLD_FOR_RECONCILIATION
```

## 3. Transférer uniquement le périmètre où l’ancien processus s’est arrêté

1. **Comparez les circuits en parallèle, sans envoyer depuis le nouveau.** Le nouveau consommateur détermine le destinataire, le type de notification et la décision d’envoi, puis écrit seulement dans le journal de vérification. Comparez avec le résultat historique. Incluez les cas où la décision peut changer au dernier moment, par exemple juste avant une annulation.
2. **Fixez le périmètre du transfert.** Notez les comptes, le type de notification et le canal. Empêchez le circuit historique de prendre de nouvelles tâches d’envoi dans ce périmètre et vérifiez s’il reste des exécutions ayant déjà réservé des tâches ou des appels encore programmés. Gardez en file les nouvelles tâches qui arrivent pendant ce temps.
3. **Classez les entrées restantes.** Rapprochez l’ancienne file, les tâches en cours et les registres d’acceptation du prestataire par clé métier. Séparez les tâches dont vous avez la certitude qu’elles n’ont pas été envoyées de celles en attente de vérification. Conservez la clé métier des tâches déplacées.
4. **Activez le nouveau circuit.** Assurez-vous que l’ancien processus ne peut plus appeler le prestataire dans ce périmètre, puis transférez le droit d’envoi au nouveau processus. Vérifiez l’acceptation et la livraison avec les comptes de test internes avant de passer au groupe suivant.

Un changement de configuration consigné ne permet pas à lui seul de conclure que le transfert est terminé. L’ancien processus peut avoir pris des tâches avant le changement et les exécuter plus tard. Au moment du transfert, vérifiez que toutes les anciennes exécutions sont terminées, ou empruntez un circuit commun qui vérifie le droit d’envoi juste avant l’appel au prestataire. Continuez de rapprocher les requêtes déjà envoyées, même en cas de réponse tardive.

## Runbook du jour de la bascule

| Signal | Action immédiate | Condition de reprise |
|---|---|---|
| **Le même e-mail de confirmation a été accepté deux fois** | Arrêtez les nouveaux envois dans le périmètre concerné. Mesurez l’impact avec la clé métier et l’identifiant du message chez le prestataire. | Le circuit responsable du doublon est bloqué et les requêtes déjà acceptées sont exclues des relances. |
| **Les réponses ou rappels du prestataire arrivent en retard** | Excluez les tâches dont l’acceptation est inconnue des relances automatiques. Rapprochez les tentatives d’envoi des rappels tardifs. | Les tâches acceptées, non acceptées et en attente sont distinguées. Un rappel tardif ne peut pas écraser par erreur un état établi. |
| **La file d’attente ne se résorbe pas** | Suspendez l’élargissement. Mesurez l’attente de la tâche la plus ancienne et examinez les erreurs du prestataire ainsi que le volume de relances. Corrigez la cause, puis reprenez avec un petit lot. | L’attente de la tâche la plus ancienne diminue et les notifications des nouvelles commandes sont traitées dans le délai convenu. |
| **Il faut revenir au circuit historique** | Coupez les nouveaux envois du nouveau processus et vérifiez les appels en cours. Excluez des relances historiques les tâches acceptées dans le nouveau circuit et celles en attente de vérification. Rendez seulement celles dont l’envoi n’a assurément pas eu lieu. | Seul l’ancien processus envoie dans le périmètre et les commandes représentatives sont traitées sans renvoi. |

Avant la bascule, simulez le cas où **le prestataire accepte la requête et le processus s’arrête avant de recevoir la réponse**. Si cette tâche reste exclue des renvois automatiques après le retour arrière, vous avez vérifié que les deux processus s’appuient sur le même historique d’envoi pour décider.

La partie suivante utilisera les mêmes événements de commande pour agréger des statistiques en parallèle. Avant de comparer le nombre de commandes, vérifiez **si les anciens et les nouveaux rapports comptabilisent les mêmes transactions sur la même période lors de remboursements partiels et au changement de mois**.

Article précédent — [Modernisation d’un système historique, partie 2 : ajouter une outbox à la transaction de commande](../2026-11-29-legacy-order-modernization-part-2/)

Article suivant — [Modernisation d’un système historique, partie 4 : calculer les statistiques de commande en parallèle avant la bascule](../2026-11-30-legacy-order-modernization-part-4/)
