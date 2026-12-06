---
{
  "title": "Utiliser Archify pour créer des diagrammes d’architecture dont on peut retrouver les sources dans le code",
  "description": "Découvrez comment Archify v3.3.5 produit des diagrammes rattachés au code, avec un exemple d’instruction pour une API de création de commandes et les points à vérifier en revue.",
  "language": "fr",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Périmètre de la vérification. La documentation, le JSON d’exemple et le code source du HTML généré ont été comparés pour la version v3.3.5, publiée le 6 décembre 2026. L’instruction ci-dessus est un exemple. La vérification n’a inclus ni l’installation d’Archify, ni la génération d’un nouveau diagramme, ni un essai de ses interactions dans un navigateur.",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

Quand on dessine la structure d’une API de commandes pour l’équipe, on commence souvent par une flèche entre le contrôleur et la base de données. Les questions importantes arrivent pendant la revue. Où la commande est-elle enregistrée exactement ? Quelle branche s’exécute si le paiement échoue ? **Archify est une compétence open source qui transforme le code et la configuration lus par un agent de programmation IA en un fichier HTML interactif où l’on peut explorer les composants et leurs connexions.** Dans un diagramme fondé sur le code, on peut aussi indiquer le commit et les fichiers qui justifient ce que l’on a dessiné. [Dépôt Archify](https://github.com/tt-a1i/archify) · [Guide des références au code du dépôt](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## L’agent lit la structure et le moteur de rendu dessine le diagramme

Archify s’utilise avec Claude Code, Codex CLI, Cursor, OpenCode et d’autres agents. L’agent lit les besoins ou le dépôt et décrit les composants et leurs connexions dans une **représentation intermédiaire (IR) en JSON**. Le moteur de rendu produit du HTML à partir de ce JSON. La commande `finalize` livre le résultat après la validation du schéma, la génération du HTML, la vérification du livrable et la vérification dans le navigateur. [Définition de la compétence Archify](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [Contrat de validation du livrable](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![Parcours de livraison lorsque les contrôles réussissent. Besoins ou dépôt → L’agent rédige l’IR en JSON → Valider le schéma → Générer le HTML → Vérifier le livrable → Vérifier dans le navigateur → Livrer le HTML interactif.](/assets/img/architecture/archify-guide-fr.svg)

L’exemple officiel comprend le JSON qui décrit Archify lui-même et le rendu HTML correspondant. Le JSON d’exemple de `v3.3.5` contient 11 `components` et 10 `connections`. Les scripts sont intégrés dans le fichier HTML, sans balise de script dotée d’un `src` externe. Selon la documentation officielle, il est possible d’ouvrir le fichier HTML dans un navigateur sans installer Archify. Une connexion réseau est nécessaire pour ouvrir les liens vers la documentation externe. [Exemple JSON](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [HTML correspondant](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [Démonstration officielle](https://archify.si/)

## Choisissez d’abord la question à laquelle le diagramme doit répondre

Archify prend en charge dix types de diagrammes. Pour une même fonction de commande, le choix dépend de la question du lecteur. [Types de diagrammes et schémas](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| Question | Type adapté | Contenu du diagramme |
|---|---|---|
| Quel service gère les commandes et de quoi dépend-il ? | Architecture | API de commandes, service, dépôt de données, intégrations externes et frontières |
| Dans quel ordre les appels se font-ils à la réception d’une commande ? | Séquence | Ordre des appels, réponse en cas de succès et branche d’échec |
| Dans quelles conditions une commande passe-t-elle à l’état annulé ? | Transitions d’état | Conditions de transition, nouvelles tentatives et états finaux |
| Comment les commandes et leurs lignes sont-elles liées ? | ERD | Clés primaires et étrangères, cardinalités des relations |

Pour traiter plusieurs questions ensemble, un **Explainer** rassemble conclusions, tableaux, code et diagrammes dans un même fichier HTML. **Architecture Diagnosis** sert à examiner les cycles de dépendances ou le couplage dans un dépôt. Un **PR walkthrough** sert à expliquer les parcours d’appels qui ont changé pendant la revue d’une PR. [README officiel d’Archify](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## Exercice · Dessiner un parcours de l’API de création de commandes

Suivez le guide officiel pour ajouter Archify à votre agent. Pour un premier essai, vous pouvez limiter l’installation à un seul projet. Après l’installation, choisissez un point d’entrée facile à examiner, comme la création d’une commande, avant de représenter tout le dépôt. Voici un exemple d’instruction pour un dépôt Spring Boot. [Guide officiel d’installation](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
Avec Archify, crée un diagramme de séquence pour l’API de création de commandes de ce dépôt.

À partir du commit actuel, suis le parcours depuis le point d’entrée de création
jusqu’à l’enregistrement de la commande, puis jusqu’à la réponse HTTP.
Inclus le parcours nominal et une branche d’échec vérifiable dans le code.

Pour chaque appel et branche importants, ajoute un lien vers le fichier
et les lignes qui les justifient. Si tu vois un appel de paiement externe,
vérifie le code qui l’effectue. Si tu ne trouves que la configuration
ou si l’implémentation ne peut pas être vérifiée, indique-le.

Lis le code de l’application sans le modifier. Fournis le JSON et le HTML du diagramme.
```

Quand vous recevez le diagramme, **commencez par vérifier deux flèches dans le code source**. Vérifiez que la flèche d’enregistrement mène à la méthode d’écriture ou à la requête SQL effectivement utilisée. Vérifiez ensuite que la condition et le résultat renvoyé sur le parcours d’échec correspondent au code. Le guide Archify rattache les références à un commit précis. Si le diagramme doit expliquer des modifications non commitées, vérifiez à part les éléments qui correspondent au code de l’arbre de travail actuel. [Guide des références au code du dépôt](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## Ce que les contrôles établissent et ce qu’il reste à vérifier en revue

Lorsque les contrôles réussissent, le livrable satisfait aux exigences de schéma et de rendu. Si l’équipe veut s’appuyer sur le diagramme pour justifier la conception, elle doit vérifier que le code cité est appelé dans la configuration réelle et que l’enregistrement et les branches d’échec sont représentés dans leur intégralité. Par exemple, la configuration peut déclarer un client de paiement. Ouvrez le site d’appel pour vérifier si le parcours de création de commandes l’utilise effectivement. [Contrat de validation du livrable](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [Guide des références pour les parcours d’appels](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*Périmètre de la vérification. La documentation, le JSON d’exemple et le code source du HTML généré ont été comparés pour la version `v3.3.5`, publiée le 6 décembre 2026. L’instruction ci-dessus est un exemple. La vérification n’a inclus ni l’installation d’Archify, ni la génération d’un nouveau diagramme, ni un essai de ses interactions dans un navigateur.* [Version v3.3.5](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
