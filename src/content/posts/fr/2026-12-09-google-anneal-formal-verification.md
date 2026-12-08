---
{
  "title": "Comment se fier au code Rust écrit par une IA ? La vérification formelle avec Google Anneal",
  "description": "Comment Google Anneal relie le code Rust aux preuves Lean 4, pourquoi relire la spécification et ce que prend en charge la version alpha.",
  "language": "fr",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Le README, le guide de l’alpha, l’architecture et les principes de vérification ainsi que le modèle de menace ont été consultés au commit 874f2bb du dépôt officiel de Google. Les résultats de zero() sont ceux du guide officiel. L’exemple n’a pas été exécuté séparément.",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

Imaginons que vous demandiez à une IA d’écrire une fonction qui prend deux nombres et renvoie le plus grand. Tous les tests passent pour les entrées choisies. Que faut-il de plus pour établir que la fonction respecte l’exigence pour toutes les entrées possibles ?

Google a publié **Anneal**, un outil open source en version alpha, pour poser cette question à propos de code Rust. Il utilise Lean 4 pour vérifier que la fonction étudiée ne présente pas de comportement indéfini et satisfait les conditions formulées par le développeur. L’IA peut participer à la construction de la preuve. Le noyau de Lean en vérifie la validité. [Dépôt officiel de Google Anneal](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## Que se passe-t-il si la fonction change et que la preuve reste la même ?

Le guide officiel donne un exemple de preuve que `zero()` renvoie `0`. Voici la fonction Rust fournie avec cet exemple.

```rust
pub fn zero() -> u64 {
    0
}
```

Le guide officiel vérifie l’exemple sous Linux x86-64 avec des versions d’outils fixées, puis invite à remplacer la valeur de retour par `1` et à vérifier de nouveau la même spécification et la même preuve. D’après le guide, le code initial réussit la vérification de la fonction, tandis que le code modifié produit `[FAIL]` (code de sortie `1`). L’énoncé à démontrer contient le comportement de la fonction extrait du code source réel. [Exemple du guide officiel de l’alpha](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![Anneal capture le MIR à partir du code Rust de zero() et vérifie la même spécification et la même preuve dans Lean 4. La vérification réussit avec 0 et échoue avec 1.](/assets/img/architecture/google-anneal-verification-fr.svg)

Anneal capture le **MIR**, une représentation intermédiaire du compilateur Rust, et le convertit dans une forme exploitable par Lean. À partir des branchements et des opérations tels que le compilateur les interprète, Anneal vérifie que la preuve établit le respect de la spécification. Le noyau ne peut accepter la preuve que si elle établit l’énoncé en question. Une explication plausible ou une réussite annoncée par l’IA elle-même ne suffit pas pour passer la vérification. [Architecture de vérification d’Anneal](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## Même si la preuve est valide, la spécification doit être relue

Revenons à la fonction qui doit renvoyer le maximum. Si la spécification dit seulement **« le résultat est l’une des deux entrées »**, une fonction qui renvoie systématiquement la première entrée la satisfait. Pour exprimer le comportement attendu, il faut aussi préciser que **« le résultat est supérieur ou égal à chacune des deux entrées »**. Si l’IA écrit l’implémentation et la spécification, la revue doit vérifier que la preuve passe et que la spécification traduit bien l’exigence d’origine. [Spécifications trop faibles dans le modèle de menace d’Anneal](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

La preuve dépend aussi des hypothèses du vérificateur. Le code qui capture le MIR doit être correct, et le modèle du comportement de Rust utilisé dans Lean doit convenir au code vérifié. Anneal consigne les composants dont il suppose la correction et les hypothèses qu’il utilise dans le journal d’audit de la **base informatique de confiance (TCB)**. Les résultats permettent de retrouver les fonctions et les paramètres de compilation vérifiés ainsi que les hypothèses retenues. D’après la documentation officielle, le relevé automatique exhaustif des points à soumettre à une revue humaine est encore en développement. [Principes de vérification du projet](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [Guide de l’alpha](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## Pour un premier essai, choisir une petite fonction

Au 9 décembre 2026, le profil par défaut de la version alpha permet de vérifier un sous-ensemble de **code Rust scalaire sans pointeurs sous Linux x86-64**. De petites fonctions qui manipulent des entiers ou des booléens constituent un point de départ. Un profil expérimental prend en charge certains usages des tranches empruntées et des pointeurs bruts. La vérification rejette les constructions non prises en charge. Le projet n’a pas encore terminé d’audit de sécurité indépendant de sa TCB et déconseille de prendre les résultats de l’alpha pour une garantie de sécurité en production. [Périmètre pris en charge par l’alpha](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

Si votre CI exécute déjà des tests et des analyses statiques, vous pouvez essayer Anneal sur une fonction dont **une phrase suffit à énoncer la condition indispensable**. Inscrivez cette condition dans la spécification, puis vérifiez si la preuve passe toujours après une modification de l’implémentation. En revue, vous pourrez alors préciser ce qui a été vérifié dans le code modifié par l’IA. [À lire aussi · Améliorer la qualité du code Java écrit par une IA](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*Périmètre de la vérification · Le README, le guide de l’alpha, l’architecture et les principes de vérification ainsi que le modèle de menace ont été consultés au commit `874f2bb` du dépôt officiel de Google. Les résultats de `zero()` sont ceux du guide officiel. L’exemple n’a pas été exécuté séparément.*
