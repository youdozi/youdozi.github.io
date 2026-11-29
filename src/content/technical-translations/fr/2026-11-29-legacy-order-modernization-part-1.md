---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-11-29-legacy-order-modernization-part-1",
  "routeSlug": "2026-11-29-legacy-order-modernization-part-1",
  "kind": "post",
  "title": "Moderniser un monolithe historique, partie 1 : migrer d’abord la liste des commandes",
  "description": "Basculez la liste des commandes dans la même application, comparez les résultats et déployez par groupes de comptes avec une procédure de retour arrière.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-modernization-part-1.md",
  "sourceSha256": "fdaa94528f65a44bfd31c6f8511b77da020df8798fcb3d94d2c8400f421bfd53",
  "draftSha256": "fd45650c0eb25fee54e9f50f2761c938af3489d6f0ba1971a2244ca00e9bea4d",
  "manifestPath": ".pipeline/technical-translations/batch-213/manifest.json",
  "manifestSha256": "7ff71ea56340c55f252b8fe51e2fa616cf30ad6cec73001aa8989c87b76e93dd",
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

Si ajouter un statut de livraison à la liste des commandes oblige à retester le paiement et le stock, la consultation de cette liste est un bon point de départ. Créez un module de lecture dans la même application et conservez l’URL et le format de réponse de l’écran actuel. Comparez les résultats des deux modules, puis basculez un groupe d’utilisateurs. En cas de problème, redirigez ses requêtes vers l’ancien module.

L’exemple est une petite boutique en ligne dont une seule application gère la prise de commandes, les paiements, le stock et les consultations. Le changement porte sur la liste des commandes dans l’interface d’administration. La création et la modification des commandes continuent de passer par les circuits existants. Commencez par répartir les requêtes au sein de l’application. Si le module de lecture doit un jour être déployé à part, une façade pourra orienter les requêtes propres à cette fonction vers le nouveau système. [Modèle Strangler Fig du Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

Commencer par la lecture permet de vérifier le nouveau circuit et de revenir en arrière tout en conservant le circuit d’écriture des commandes. La série suit six étapes : lectures → événements de commande → notifications → statistiques → création et annulation des commandes → retrait du système historique. La prochaine partie ajoutera une trace de publication à la transaction existante et vérifiera que toutes les traces sont transmises avant de raccorder les notifications et les statistiques.

## 1. Consigner les comportements dont dépendent les équipes métier

Observer comment les opérateurs retrouvent une même commande est plus instructif que lire les noms des fonctions dans l’ancien code. Ouvrez la liste avec deux comptes administrateurs. Essayez les filtres courants et passez d’une page à l’autre. Les résultats forment un contrat que le nouveau module doit respecter.

| Comportement à vérifier | Cas de test à conserver |
|---|---|
| Qui peut voir quelles commandes ? | Si un compte de la boutique A recherche une commande de la boutique B, elle ne figure pas dans les résultats. |
| Que signifient les filtres de date et de statut ? | Les commandes aux bornes de date, annulées ou partiellement annulées, sont incluses ou exclues selon les règles métier existantes. |
| Dans quel ordre la liste s’affiche-t-elle ? | Deux commandes du même horodatage restent dans le même ordre relatif après actualisation ou changement de page. |
| Quelle réponse reçoit-on pour une recherche vide ou invalide ? | L’écran reçoit la réponse attendue dans chacun des cas : première page vide ou critères de recherche invalides. |

Si un comportement vous semble étrange, demandez d’abord à la personne responsable qui en dépend. Traitez le remplacement du module et la modification des règles métier dans deux PR distinctes pour retrouver plus facilement l’origine d’un écart.

## 2. Créer le nouveau circuit de lecture dans le même déploiement

Ajoutez le module derrière le point d’entrée existant de l’écran. Tant que le paramètre de bascule est désactivé, tout le monde reçoit les résultats de l’ancien module. Le nouveau applique les mêmes règles d’autorisation et lit d’abord la base de commandes existante. Vérifiez dans le code et les traces d’exécution qu’il ne change pas d’état, ne crée pas de tâche d’export et n’envoie pas de notification. En migrant uniquement les lectures, vous pouvez reporter la copie des données vers une nouvelle base et le transfert des écritures.

Commencez par transmettre les mêmes entrées aux deux modules avec des données de test approuvées. Comparez les identifiants de commande et leur ordre, les statuts, les totaux et les réponses d’erreur. Lors de la duplication de requêtes de production, limitez l’échantillon et la concurrence. Exécuter deux lectures peut accroître la charge de la base. Une commande modifiée entre les deux lectures peut faire apparaître un écart alors que la mise à jour est normale. Comparez autant que possible au même instant de référence et notez les cas où l’alignement est impossible pour les revérifier.

![Vérifier les droits et choisir le module selon le paramètre et le groupe. Les deux modules consultent la même base et renvoient le format existant.](/assets/diagrams/technical/fr-2026-11-29-legacy-order-modernization-part-1.svg)

Vérifier les droits et choisir le module selon le paramètre et le groupe. Les deux modules consultent la même base et renvoient le format existant.

Le pseudocode montre le routage d’une requête de liste. Il laisse de côté les requêtes de comparaison.

```text
authorize(request.account)
if rollout.enabled and rollout.includes(request.account):
    module = newOrderReadModule
else:
    module = legacyOrderReadModule
return module.list(request, existingOrderDB).asExistingResponse()
```

## 3. Basculer des groupes stables de comptes

Commencez par les comptes internes d’exploitation. Affectez chaque compte à un circuit qui reste le même après actualisation. Ainsi, les versions ne se mélangent pas pendant la pagination et les requêtes des comptes concernés restent traçables.

Comparez **le taux d’erreur, le temps de réponse et la charge de la base** sur la même période. Cherchez aussi les problèmes rencontrés par les utilisateurs, comme l’absence d’une commande annulée ou l’exposition d’une commande d’une autre boutique. Fixez les seuils acceptables et la fenêtre d’observation avant d’élargir. L’échantillon doit couvrir les créneaux habituellement chargés et les opérations fréquentes. Évaluer un petit groupe avant de décider d’élargir s’appelle un déploiement canari. [Canarying Releases dans le Google SRE Workbook](https://sre.google/workbook/canarying-releases/)

## Procédure pour le jour de la bascule

| Étape | Responsable | Action et vérification |
|---|---|---|
| Préparer | Responsable du déploiement | Consigner la version, les comptes cibles, l’emplacement du paramètre et les liens vers les tableaux de bord. Vérifier en préproduction que désactiver le paramètre envoie les nouvelles requêtes vers l’ancien module. |
| Démarrer | Personne d’astreinte | Basculer les comptes internes et noter l’heure. Vérifier les lectures ordinaires, les refus d’accès, les bornes de date et la pagination. |
| Élargir | Astreinte et responsable métier | Passer au groupe suivant si le taux d’erreur, la latence, la charge de la base et le rapprochement des résultats respectent les critères sur la fenêtre convenue. Garder le périmètre actuel si l’échantillon est insuffisant ou si l’écart reste inexpliqué. |
| Suspendre | Personne d’astreinte | Arrêter l’élargissement si des commandes d’une autre boutique sont exposées, si des commandes nécessaires manquent ou si les seuils d’erreur, de latence ou de charge sont dépassés. |
| Revenir en arrière | Responsable du déploiement | Désactiver le paramètre et vérifier que l’actualisation et la pagination repassent par l’ancien circuit pour les comptes basculés. Si la charge est en cause, désactiver aussi les lectures de comparaison. |
| Confirmer le rétablissement | Astreinte et responsable métier | Vérifier que le nouveau circuit ne reçoit plus de requêtes et que les lectures essentielles et les indicateurs sont rétablis. En cas d’exposition, déclencher la réponse à incident et déterminer son périmètre. |

La redirection suffit ici parce que **les écritures de commandes et le schéma de la base restent identiques et que le nouveau circuit ne lance aucun traitement externe**. Si une bascule ultérieure change ces conditions, déterminez d’abord comment préserver les écritures acceptées par le nouveau système et rapprocher les effets déjà transmis à l’extérieur.

Après la bascule, vérifiez avant de retirer l’ancien circuit si des traitements par lots, des exports ou de vieux clients appellent directement la même requête. Une fois les dépendances restantes et les éléments de restauration vérifiés, retirez le circuit et son paramètre. Le nouveau module de lecture pourra servir d’exemple pour la prochaine fonction à migrer.

Article suivant — [Modernisation d’un système historique, partie 2 : ajouter une outbox à la transaction de commande](../2026-11-29-legacy-order-modernization-part-2/)
