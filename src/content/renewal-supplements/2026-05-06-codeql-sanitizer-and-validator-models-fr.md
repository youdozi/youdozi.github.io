---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

## Choisir le modèle selon le flux de données

Prenons une application web Python qui utilise deux fonctions auxiliaires. La première échappe du texte destiné à l’affichage HTML. `barrierModel` décrit la valeur échappée en sortie pour la requête concernée. La seconde compare une destination de redirection à une liste d’autorisation. `barrierGuardModel` indique dans quelle branche l’argument d’origine est considéré comme validé.

| Exemple | Comportement attendu et portée du modèle |
| --- | --- |
| Texte `A & B` | La fonction renvoie `A &amp; B` et la page affiche le texte d’origine. La requête HTML concernée arrête le suivi de la valeur renvoyée. L’argument brut et les flux des autres types de requêtes restent suivis. |
| Chemin autorisé `/help` | Dans la branche `true`, l’application peut utiliser le chemin d’origine pour rediriger. Seule cette branche traite l’argument comme validé pour la requête sur les redirections. |
| Chemin refusé `/other` | Dans la branche `false`, l’application doit rejeter la demande avant toute redirection. L’argument reste non fiable pour l’analyse de cette branche. |

Dans son annonce du 21 avril 2026, GitHub indiquait comme minimum à cette date CodeQL 2.25.2, publié le 15 avril. L’annonce couvre C/C++, C#, Go, Java/Kotlin, JavaScript/TypeScript, Python, Ruby et Rust. Depuis la version 2.27.3 du 20 octobre, les extensions de données acceptent aussi bien JSON que YAML. Vérifiez dans le guide du langage les positions de l’argument et de la valeur de retour ainsi que le type de requête couvert. Consultez ensuite le journal d’analyse pour connaître la version de la CLI et le pack de modèles réellement chargés. Ces flux sont ceux attendus d’après la documentation. Ni l’application ni une analyse CodeQL n’ont été exécutées pour cet article.

[Guide de modélisation Python](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/) · [Annonce du 21 avril](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [CodeQL 2.25.2](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [CodeQL 2.27.3](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[Article CodeQL du 6 mai en coréen](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
