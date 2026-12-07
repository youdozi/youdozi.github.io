---
{
  "title": "Utiliser PixelCore pour créer du pixel art éclairé avec un agent IA",
  "description": "Découvrez comment le moteur WebGL2 de PixelCore combine les calques et l’éclairage, puis essayez un prompt pour créer une boucle de six secondes à un arrêt de bus après la pluie.",
  "language": "fr",
  "translationKey": "2026-12-07-pixelcore-guide",
  "routeSlug": "2026-12-07-pixelcore-guide",
  "kind": "post",
  "publishedAt": "2026-12-07T18:36:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "pixelcore",
    "pixel-art",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-07",
  "reviewStatus": "source-audited",
  "reviewScope": "Périmètre de la vérification. J’ai comparé le README, le point d’entrée du moteur et les scripts d’enregistrement et de vérification de l’environnement dans le commit indiqué de xikhar/pixelcore. Le prompt de l’arrêt de bus est un exemple. Je n’ai pas installé la compétence ni rendu de nouvelle scène.",
  "reviewSources": [
    "https://github.com/xikhar/pixelcore",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs",
    "https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/gfx/renderer.js",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/selftest.mjs",
    "https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/harness.mjs"
  ]
}
---

Par une nuit pluvieuse, la lampe de l’arrêt de bus s’allume et sa lumière se reflète dans une flaque. Quand la caméra bouge, le panneau proche et les bâtiments lointains défilent à des vitesses différentes. **PixelCore est une compétence open source qui permet de créer ce type de scène en pixel art avec un agent de programmation IA.** Elle fournit des instructions, un moteur de rendu WebGL2 et des outils de capture pour produire des images fixes, des animations en boucle et de petits jeux pour navigateur. [Dépôt officiel de PixelCore](https://github.com/xikhar/pixelcore)

## Décomposer la scène en calques, surfaces, lumière et mouvement

Pour créer la scène de l’arrêt de bus, commencez par attribuer des profondeurs différentes au panneau au premier plan, à l’abri au plan intermédiaire et aux bâtiments à l’arrière-plan. Lors d’un mouvement de caméra, le panneau proche se déplace davantage à l’écran, ce qui donne une impression de profondeur. Définissez ensuite la forme du toit et du sol, puis choisissez des matériaux adaptés aux surfaces dont l’aspect change avec la lumière, comme le sol mouillé.

Le moteur utilise la couleur, l’orientation, la profondeur et l’émission lumineuse des surfaces pour combiner l’éclairage et les ombres. Il ramène ensuite les couleurs finales à la palette choisie. Si vous déplacez la lampe, le moteur peut recalculer l’éclairage de toute la scène. Un exemple de la galerie officielle rassemble sur une seule planche la couleur de base, l’orientation des surfaces, la profondeur, l’émission, l’éclairage et l’image finale. [Point d’entrée du moteur](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/engine/pixelcore.js) · [Exemple de passes de rendu](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/assets/gallery/source/render-passes-sheet.png)

![Calques, surfaces, lumière et mouvement → Couleur, orientation, profondeur et émission → Combiner l’éclairage et les ombres → Image finale dans la palette choisie.](/assets/img/architecture/pixelcore-guide-fr.svg)

## Premier exercice · Un arrêt de bus de nuit en boucle sur six secondes

Le README officiel indique cette commande pour installer la compétence dans le projet en cours. Pour voir le résultat, il faut un navigateur compatible avec WebGL2. Les scripts de capture et d’enregistrement utilisent Node.js 22 ou une version ultérieure, ainsi que Chrome ou Chromium. Avec `ffmpeg`, vous pouvez créer une vidéo MP4 ou un GIF. Sans cet outil, le script d’enregistrement conserve une séquence d’images PNG. [Installation et prérequis](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/README.md) · [Script d’enregistrement](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

```bash
npx skills add xikhar/pixelcore
```

Pour commencer, **une scène avec une source lumineuse et un mouvement qui se répète** est plus facile à réaliser qu’un jeu entier. Précisez dans le prompt la résolution, la composition, l’élément à animer et les formats de sortie.

```text
Crée avec PixelCore une scène en pixel art de 320×180 pixels
et une animation de six secondes en boucle.

La scène se déroule à un petit arrêt de bus, la nuit, juste après la pluie.
Place un panneau au premier plan, l’arrêt et une flaque au plan intermédiaire,
puis des bâtiments à l’arrière-plan. Utilise des tons bleu marine foncé
en fond et fais se refléter la lampe orange de l’arrêt sur le sol mouillé.

Garde la caméra fixe et fais doucement onduler l’eau.
Évite tout saut de lumière ou de mouvement quand la boucle reprend
au bout de six secondes.

Fournis un fichier HTML consultable dans un navigateur et un PNG représentatif.
Si ffmpeg est disponible, crée aussi un MP4.
```

Sur une image fixe, vérifiez d’abord **la zone éclairée au sol et la position du reflet**. Repassez ensuite plusieurs fois le raccord entre la fin et le début de la séquence. Si les ondulations ou la luminosité sautent au raccord, commencez par ajuster la période de l’animation concernée. Le script `shot.mjs` de PixelCore peut capturer une image et des passes d’éclairage séparées. `record.mjs` enregistre des images à intervalles réguliers. [Script de capture](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/shot.mjs) · [Script d’enregistrement](https://github.com/xikhar/pixelcore/blob/d6ed15e496217985402e6ef0f6c37bb6d35d7b42/skills/pixelcore/scripts/record.mjs)

Pour un jeu, vous pouvez commencer par **un prototype sur un seul écran pour définir l’éclairage et le mouvement**. Une fois l’ambiance choisie, comparez les couleurs de la lampe, les ombres et les ondulations dans la même scène. Si vous ajoutez des commandes pour un personnage, jouez à la scène pour vérifier les touches, les déplacements et les collisions, ainsi que le rendu des images.

*Périmètre de la vérification. J’ai comparé le README, le point d’entrée du moteur et les scripts d’enregistrement et de vérification de l’environnement dans le commit indiqué de `xikhar/pixelcore`. Le prompt de l’arrêt de bus est un exemple. Je n’ai pas installé la compétence ni rendu de nouvelle scène.* [Commit examiné](https://github.com/xikhar/pixelcore/tree/d6ed15e496217985402e6ef0f6c37bb6d35d7b42)
