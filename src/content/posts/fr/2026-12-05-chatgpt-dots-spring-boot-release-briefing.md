---
{
  "title": "Qu’est-ce que ChatGPT Dots ? Programmer une veille sur les versions de Spring Boot",
  "description": "Planifiez une veille sur les versions officielles de Spring Boot et vérifiez le point de départ et les sources de chaque compte rendu.",
  "language": "fr",
  "translationKey": "2026-12-05-chatgpt-dots-spring-boot-release-briefing",
  "routeSlug": "2026-12-05-chatgpt-dots-spring-boot-release-briefing",
  "kind": "post",
  "publishedAt": "2026-12-05T14:43:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-boot"
  ],
  "reviewedAt": "2026-12-05",
  "reviewStatus": "source-audited",
  "reviewScope": "Annonces officielles, aide et liste des versions de Spring Boot vérifiées au 5 décembre 2026. L’exécution planifiée de la consigne n’a pas été vérifiée dans un compte Dots.",
  "reviewSources": [
    "https://help.openai.com/en/articles/20001530-getting-started-with-your-dot",
    "https://openai.com/index/introducing-dots/",
    "https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/",
    "https://chatgpt.com/dots",
    "https://github.com/spring-projects/spring-boot/releases"
  ]
}
---

Quand une version de Spring Boot paraît, il faut lire les notes de version et repérer les changements qui concernent les fonctions utilisées par votre service. Si la tâche revient souvent, vous pouvez définir à l’avance la source à consulter et les critères du compte rendu, sans avoir à coller chaque fois le lien dans ChatGPT. **ChatGPT Dots est un assistant IA qui prend en charge ces tâches en arrière-plan et restitue dans la conversation les résultats et les points qui demandent une décision.** [Guide Dots d’OpenAI](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

OpenAI a présenté Dots le 29 septembre 2026 et a étendu sa disponibilité à ChatGPT Plus dans le monde entier le 2 décembre. L’annonce de cette extension couvre Plus, Pro, Business Standard et Business Premium et précise que Dots est activé par défaut sur Enterprise. L’accès effectif dépend de la région prise en charge et de l’éligibilité du compte. Pour les comptes professionnels, les paramètres de l’espace de travail s’appliquent également. [Annonce initiale](https://openai.com/index/introducing-dots/) · [Extension à Plus](https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/) · [Conditions d’accès par compte](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

## Quelles tâches confier à Dots ?

Un dot dispose de son propre ordinateur et de son navigateur dans le cloud et peut accéder aux applications que vous connectez. Il peut poursuivre son travail entre deux conversations ou effectuer des vérifications à intervalles réguliers. Dans **Activity**, vous pouvez suivre chaque tâche, repérer les décisions qui vous reviennent et mettre en pause ou reprendre une tâche planifiée. L’accès à votre ordinateur local est désactivé par défaut. [Guide Dots d’OpenAI](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

Pour une équipe de développement, une première tâche consiste à **consulter une source publique définie et à signaler les changements avec leurs références**. Une veille sur les versions peut commencer sans connecter le dépôt ou l’environnement de production, et le compte rendu se vérifie directement dans les notes de version.

## Exemple · Vérifier les versions de Spring Boot chaque matin du lundi au vendredi

Ouvrez Dots dans un navigateur sur ordinateur, configurez-le, puis saisissez la consigne ci-dessous. Dans l’exemple, le projet utilise déjà la version `4.1.3`. Remplacez-la par celle de votre projet et adaptez la liste des fonctions à surveiller. [Ouvrir Dots](https://chatgpt.com/dots) · [Versions officielles de Spring Boot](https://github.com/spring-projects/spring-boot/releases)

![À 9 h du lundi au vendredi (Asia/Seoul), consulter les publications officielles sur GitHub. Signaler tout échec de consultation. Au premier succès, enregistrer un état de référence et indiquer la version stable actuelle. Ensuite, signaler les nouvelles versions stables avec leurs sources ou indiquer leur absence.](/assets/img/architecture/chatgpt-dots-release-briefing-fr.svg)

La consigne demande d’enregistrer un état de référence à la première vérification réussie. Les vérifications suivantes portent sur les versions stables publiées depuis le dernier contrôle réussi.

```text
Du lundi au vendredi à 9 h (Asia/Seoul), consulte la page officielle
GitHub Releases de Spring Boot. Utilise uniquement cette source :
https://github.com/spring-projects/spring-boot/releases

Notre projet utilise Spring Boot 4.1.3.
Distingue les nouveaux correctifs de la série 4.1 des nouvelles versions
stables des séries supérieures. Exclus les jalons, les versions candidates
(RC) et les versions snapshot.

Pour chaque version parue depuis la dernière vérification réussie, indique
son numéro, sa date de publication et le lien vers la publication officielle.
Résume brièvement les changements qui concernent Spring MVC, Actuator ou la
configuration de la connexion à PostgreSQL en citant les notes de version.
Si les éléments manquent pour établir l’effet sur le projet, indique « Impact non confirmé ».

À la première exécution, enregistre l’état de référence et indique seulement
la version stable actuelle. Ensuite, distingue « Aucune nouvelle version »
et « Échec de la consultation de la source ». Garde les résultats dans cette
conversation uniquement. Ne modifie ni le code, ni les dépendances, ni les tickets, ni les PR.
```

À la réception du premier compte rendu, vérifiez **les jours et le fuseau horaire enregistrés dans Activity**. Lorsqu’une nouvelle version est signalée, ouvrez le lien pour vérifier le tag, la date de publication et les passages des notes de version qui étayent le résumé. Par exemple, un correctif MVC demande encore de vérifier si le service utilise le réglage concerné. Une fois les changements à examiner repérés, décidez d’effectuer ou non la mise à niveau selon la configuration des dépendances et les résultats des tests de votre projet. [Gérer les tâches planifiées](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) · [Versions officielles de Spring Boot](https://github.com/spring-projects/spring-boot/releases)

## Faire correspondre les permissions au périmètre de la consigne

Lorsque vous connectez une application, votre dot peut consulter ses informations de sa propre initiative et les réutiliser dans d’autres tâches. OpenAI précise qu’il utilise des outils en lecture seule pour la *proactive research*, lorsqu’il cherche en arrière-plan comment vous aider. Pour les tâches que vous lui confiez séparément, vérifiez les permissions des applications connectées et les règles qui encadrent ses actions. OpenAI a présenté ces règles sous le nom de **Custom Rules**. L’aide actuelle explique comment indiquer dans **Custom Instructions** les actions que le dot peut effectuer seul et celles qui exigent une approbation. Pour les tâches impliquant un envoi externe ou une modification de données, décidez quelles actions autoriser et lesquelles soumettre à approbation. Une veille sur les versions publiques peut se limiter aux sources accessibles sans application connectée ni accès à l’ordinateur local. [Accès et règles d’approbation de Dots](https://openai.com/index/introducing-dots/) · [Gérer les applications connectées et les approbations](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

*Les annonces officielles et l’aide d’OpenAI ont été vérifiées au 5 décembre 2026. La consigne de veille est un exemple pratique. Son exécution planifiée n’a pas été vérifiée dans un compte Dots.*

À lire aussi · [Vérifier les mises à jour de sécurité de Spring Boot](/fr/posts/2026-12-03-spring-boot-cve-guide/)
