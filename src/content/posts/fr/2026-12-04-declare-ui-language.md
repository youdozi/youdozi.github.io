---
{
  "title": "Declare et les interfaces générées par IA — que peut vérifier le compilateur ?",
  "description": "Un compteur de clics montre comment Declare actualise les propriétés dépendantes et ce que declare-verify peut contrôler après la compilation.",
  "language": "fr",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "La vérification s’appuie sur le guide du langage, le code du compilateur et du moteur d’exécution, l’exemple du calendrier et la documentation du vérificateur au commit 91a0be6. Elle ne comprend ni l’exécution de l’exemple ni des mesures de performance ou d’accessibilité.",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

Une IA peut produire rapidement des boutons et des écrans. Il reste à vérifier quels éléments se mettent à jour ensemble lorsque l’état change. Declare, créé par David Temkin, est un langage dédié à la structure des interfaces, à leur état et aux propriétés qui en dépendent. Un fichier `.declare` décrit l’écran et TypeScript sert à traiter les événements et à effectuer les calculs. Le compilateur contrôle les relations déclarées dans l’interface. Un outil distinct pilote l’application en cours d’exécution et vérifie son état et son rendu. [Dépôt de Declare](https://github.com/davidtemkin/declarelang)

## Que se passe-t-il à l’écran quand on clique sur le bouton ?

Ce compteur reprend l’exemple du guide du langage. `App` est l’élément racine et `count: number = 0` déclare un état numérique initialisé à zéro. Les crochets `[...]` regroupent les propriétés, les gestionnaires et les éléments enfants. `View` dispose le bouton et le texte à la verticale. Dans `onClick() { ... }`, les accolades contiennent le code TypeScript exécuté lors d’un clic. Dans `text = { ... }`, elles contiennent une expression qui lit `app.count` pour former le message affiché. [Compteur du guide du langage](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "Ajouter un clic",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `Nombre de clics : ${app.count}` }
        ]
    ]
]
```

![Le clic déclenche onClick, qui ajoute un à count. Le moteur d’exécution recalcule Text.text et affiche le nouveau total.](/assets/img/architecture/declare-counter-fr.svg)

Au premier clic, `count` passe de zéro à un. Le moteur d’exécution recalcule `Text.text`, qui dépend de cette valeur. Le résultat attendu est « Nombre de clics : 1 ». L’expression dans `text = { ... }` est une contrainte maintenue par le moteur d’exécution. Si l’activation d’un bouton ou un message d’aide lit le même état, cette propriété est aussi recalculée quand la valeur change. Le moteur peut utiliser les dépendances reliées à l’avance par le compilateur ou suivre les valeurs que l’expression lit à l’exécution. [Code source du compilateur](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [Code source du moteur réactif](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

Le calendrier officiel applique le même modèle. Les vues jour, semaine, mois et année partagent une surface sur laquelle on peut se déplacer et zoomer en continu. Dans le compteur, l’état change le message. Dans le calendrier, l’état du glisser-déposer et le niveau de zoom déterminent la position et la plage visible de la vue. [Démo du calendrier](https://davidtemkin.github.io/declarelang/apps/calendar/), [Code source du calendrier](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## Que vérifier après la compilation ?

`declare-verify` commence par les contrôles les moins coûteux et s’arrête au premier échec. Il vérifie la syntaxe et les types avant de lancer l’application. Avec des scripts, il peut aussi vérifier l’effet d’entrées réelles et comparer des états de l’écran. [Documentation de declare-verify](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| Étape | Points vérifiés |
| --- | --- |
| 1–3 Structure, résolution des noms et analyse | Erreurs de syntaxe, noms non résolus et erreurs de type, entre autres |
| 4 Démarrage | Affichage de l’écran initial, texte visible qui déborde ou est tronqué et zones d’interaction trop petites en mode tactile |
| 5 Comportement | État obtenu après les clics ou les glissements du script |
| 6 Comparaison visuelle | Correspondance entre les états d’écran désignés et les images de référence |

Le démarrage peut réussir même si déplacer un événement vers un autre jour ne change pas la date enregistrée. Un script de vérification du comportement doit couvrir cette exigence. Le script doit aussi ouvrir les écrans absents au démarrage. L’Inspector en direct permet de retrouver l’expression et les entrées dont provient une valeur. Un script de vérification peut ensuite consigner le problème pour repérer une éventuelle réapparition. [Site officiel de Declare](https://davidtemkin.github.io/declarelang/)

## Sur quels projets essayer Declare ?

Un petit écran de paramètres ou un prototype interactif dont plusieurs propriétés dépendent du même état constitue un bon point de départ. Prenez un panneau avec un changement d’état, des commandes au clavier et une mise en page pour écran étroit. Voyez si le même script permet de vérifier ces trois aspects après une modification par l’IA. Avant d’adopter Declare dans une application, vérifiez la gestion du focus et le comportement du lecteur d’écran avec le moteur de rendu prévu. Le projet prend en charge le rendu DOM et Canvas. Il présente WebGPU et macOS natif comme expérimentaux. Le dépôt est sous licence MIT. [Dépôt de Declare](https://github.com/davidtemkin/declarelang), [Guide d’accessibilité](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [Licence MIT](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

Le site officiel présente deux implémentations d’un même cahier des charges pour l’achat de billets, l’une en Declare et l’autre en React. Le projet publie une seule comparaison. Les chiffres correspondent donc à cette tâche. Pour évaluer Declare en équipe, examinez quelles exigences vous avez pu traduire en contrôles et quels comportements vous avez pu vérifier de nouveau après une modification par l’IA. [Site officiel de Declare](https://davidtemkin.github.io/declarelang/)

La vérification s’appuie sur le guide du langage, le code du compilateur et du moteur d’exécution, l’exemple du calendrier et la documentation du vérificateur au commit 91a0be6. Elle ne comprend ni l’exécution de l’exemple ni des mesures de performance ou d’accessibilité.

À lire aussi — [Améliorer le code Java généré par IA](/fr/posts/2026-12-04-ai-java-code-quality/)
