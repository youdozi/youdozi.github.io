---
{
  "title": "Planifier la refactorisation de Java hérité avec l’IA — Clean Code et prompts pratiques",
  "description": "Consignez le comportement d’une méthode héritée, choisissez un changement pour la première PR et relisez le plan avant de coder avec deux prompts réutilisables.",
  "language": "fr",
  "translationKey": "2026-12-02-ai-legacy-java-refactor-plan",
  "routeSlug": "2026-12-02-ai-legacy-java-refactor-plan",
  "kind": "post",
  "publishedAt": "2026-12-02T17:43:11+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring",
    "testing",
    "code-review"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "La définition de la refactorisation par Fowler et les entrées de son catalogue sur l’extraction de méthode et les clauses de garde ont été vérifiées. La commande et les prompts servent d’illustrations.",
  "reviewSources": [
    "https://refactoring.com/",
    "https://refactoring.com/catalog/extractFunction.html",
    "https://refactoring.com/catalog/replaceNestedConditionalWithGuardClauses.html"
  ]
}
---

Quand vous montrez du code hérité à un outil d’IA, commencez par demander **« Quel comportement devons-nous conserver et quel petit changement pouvons-nous faire en premier ? »** L’ordre des exceptions, les données qui subsistent après un échec et les appels aux systèmes externes peuvent faire partie du contrat. Les noms et le nombre de lignes en disent rarement assez. Le plan doit consigner ce contrat et préciser comment vérifier le comportement après chaque petit changement. [Introduction de Martin Fowler à la refactorisation](https://refactoring.com/)

## Prendre les principes de Clean Code comme critères de revue

Supposons que `OrderService.cancelOrder()` charge la commande, vérifie si elle peut être annulée, enregistre le nouvel état et publie une notification. Scinder le service au seul motif que la méthode est longue élargirait le changement. Partez d’un problème concret. **Les règles d’annulation sont difficiles à modifier.**

| Critère | Question à poser à l’IA |
| --- | --- |
| Des noms qui expriment l’intention | Quelle règle métier `check()` vérifie-t-elle ? `isCancellationAllowed()` décrit-il plus précisément son rôle ? |
| Une seule responsabilité | Peut-on extraire uniquement les conditions d’annulation, sans appel à la base ni à une API externe ? |
| Supprimer la duplication | Les conditions coïncident-elles aujourd’hui par hasard ou doivent-elles évoluer ensemble parce qu’elles expriment la même règle ? |
| Des branches lisibles | Les clauses de garde préservent-elles la priorité des erreurs quand plusieurs conditions échouent à la fois ? |

Si l’API renvoie `ALREADY_CANCELLED` lorsqu’une **commande est déjà annulée et que le délai d’annulation est dépassé**, vérifier le délai en premier peut changer la réponse. Ajoutez un test couvrant les deux conditions avant de déplacer les contrôles. [Remplacer les conditions imbriquées par des clauses de garde](https://refactoring.com/catalog/replaceNestedConditionalWithGuardClauses.html) · [Exemple de retour anticipé en Java](/fr/posts/2026-12-02-java-early-return/)

![Si la commande est déjà annulée et que le délai est dépassé, le contrôle du statut en premier renvoie ALREADY_CANCELLED. En contrôlant le délai en premier, l’exemple renvoie DEADLINE_EXCEEDED.](/assets/img/architecture/ai-legacy-java-refactor-plan-fr.svg)

Pseudocode illustratif. Seuls les deux contrôles qui se recouvrent sont montrés. `DEADLINE_EXCEEDED` est un code d’exemple pour ce cas.

```
Ordre actuel des contrôles
if alreadyCancelled: return ALREADY_CANCELLED
if deadlinePassed:    return DEADLINE_EXCEEDED

Délai contrôlé en premier
if deadlinePassed:    return DEADLINE_EXCEEDED
if alreadyCancelled: return ALREADY_CANCELLED
```

## Prompt à copier pour préparer la refactorisation

Rassemblez une méthode, ses appelants directs et les tests pertinents. Si elle écrit des données ou appelle un autre système, joignez le code qui délimite ces opérations. Retirez les secrets et les données des clients des journaux de tests et des exemples d’incidents.

```text
Rédige en français un plan de refactorisation pour ce code Java hérité.

Objectif
- [Exemple : faciliter la lecture et la modification des règles d’annulation.]
- Cible : [chemin du fichier et nom de la méthode].
- Lis les éléments fournis et produis uniquement un plan. Ne modifie aucun fichier
  et ne produis aucun patch.

Entrées
- Code cible : [colle le code ou indique son chemin dans le dépôt]
- Appelants directs et tests pertinents : [chemins ou code]
- Règles métier, incidents et environnement d’exécution connus : [informations disponibles]
- Commande de test : [exemple : ./gradlew test --tests '*OrderServiceTest']

Analyse
1. Décris le comportement actuel observable par les appelants.
   Inclus les entrées, valeurs de retour, exceptions et priorités, modifications
   en base, limites des transactions, nombre et ordre des appels externes
   et des événements. Cite les fichiers, méthodes ou tests qui servent de preuve.
   Distingue ce que montre le code, ce que confirment les tests exécutés
   et les hypothèses à vérifier.

2. Examine les noms, responsabilités, duplications et branches.
   Explique ce que chaque proposition facilite à lire ou à modifier.
   Si des conditions similaires peuvent exprimer des règles différentes,
   pose les questions à résoudre avant de les réunir.

3. Choisis un petit changement pour la première PR.
   Liste les tests qui fixent le comportement avant toute modification et les
   résultats attendus en cas de succès, de valeur limite, d’échecs simultanés
   et d’échec de l’enregistrement. Indique les dépendances entre les étapes suivantes
   et ordonne celles-ci pour pouvoir les vérifier et les annuler séparément.

Contraintes
- Préserve les signatures publiques, les réponses de l’API, la priorité des erreurs,
  les limites des transactions et l’ordre des écritures et des événements.
- Traite séparément corrections de bugs, modifications de règles et remplacements de dépendances.
- Signale les tests non exécutés. Si un résultat attendu est inconnu, précise
  quelles preuves manquent.

Livrables
- Tableau du comportement à préserver
- Périmètre de la première PR et liste de tests
- Étapes suivantes dans l’ordre et critères d’achèvement pour chacune
- Questions à résoudre avant de finaliser le plan
```

## La première PR dans l’exemple de l’annulation

Le tableau donne **un exemple du plan attendu**. Le service de commande est fictif. Cet exemple a été rédigé sans analyser de dépôt ni exécuter le prompt dans un outil d’IA.

| Étape | Travail | Critères d’achèvement |
| --- | --- | --- |
| 1. Consigner le comportement actuel | Préparer des tests pour une annulation réussie, une commande déjà annulée, la limite et le dépassement du délai, les deux échecs à la fois et un échec d’enregistrement. | Exécuter les tests sur le code actuel pour vérifier les réponses, la priorité des erreurs et la présence d’écritures et de notifications en cas d’échec. |
| 2. Extraire les conditions d’annulation | Déplacer uniquement la vérification de l’éligibilité à l’annulation dans une méthode nommée. | Les tests existants passent. L’ordre des appels, le comportement transactionnel et les réponses de l’API sont préservés. |
| 3. Simplifier les branches au besoin | Appliquer des clauses de garde si les conditions restent difficiles à lire. | Les deux échecs simultanés renvoient toujours la même erreur. |

Fixez les tests de l’étape 1 avant de modifier la méthode. La première PR de refactorisation porte sur l’extraction de l’étape 2. Gardez la simplification des branches pour la suite si elle s’avère utile.

Quand le code ne précise pas les limites de la transaction ou le moment de la notification, consignez les points à examiner. Un objet simulé permet de voir dans quel ordre sont appelés l’enregistrement et la publication. Pour savoir si un événement est effectivement livré après un échec d’enregistrement, un test d’intégration qui observe la transaction réelle peut aussi être nécessaire. [Extraire une méthode](https://refactoring.com/catalog/extractFunction.html)

## Relire le premier changement avant de l’implémenter

Un long plan généré par IA peut brouiller le périmètre de la première PR. Utilisez ce prompt pour repérer **où le comportement risque de changer** avant de modifier le code.

```text
Relis uniquement la première PR de ce plan de refactorisation.

[Colle le plan, le code cible et les tests pertinents.]

Commence par les entrées pour lesquelles le résultat pourrait changer.
Vérifie l’ordre des contrôles et des appels, surtout quand deux conditions
échouent ensemble ou que l’enregistrement échoue.
Pour chaque risque, donne la preuve dans le code existant, l’écart attendu
et un test qui le détecterait.
Si des éléments manquent, indique de quel code ou relevé d’exécution tu as besoin.
Termine en indiquant les changements qui peuvent rester hors de la première PR.
```

Commencez à coder quand les tests peuvent décrire le comportement à préserver dans la première PR. Pour un calcul comme les frais de livraison, couvrez les valeurs limites et les combinaisons d’entrées. Pour un changement d’état comme une annulation, vérifiez aussi les écritures et les événements. [Exercice Java de refactorisation des frais de livraison](/fr/posts/2026-12-02-java-shipping-refactoring/) · [Exécuter et vérifier une refactorisation avec un agent IA](/fr/posts/2026-10-31-ai-agent-refactoring/)
