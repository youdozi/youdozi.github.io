---
{
  "title": "Pourquoi Java n’introduit-il pas toute sa nouvelle syntaxe d’un coup ?",
  "description": "Retour sur la conférence de Brian Goetz à JavaOne 2026, sur le choix de faire travailler les lambdas avec les API existantes et sur l’arrivée progressive du filtrage par motif.",
  "language": "fr",
  "translationKey": "2026-12-08-javaone-goetz-language-design",
  "routeSlug": "2026-12-08-javaone-goetz-language-design",
  "kind": "post",
  "publishedAt": "2026-12-08T11:04:24+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "lambda",
    "pattern-matching"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "La spécification officielle de Java et les JEP ont été vérifiés. Les extraits ont été intégrés à des programmes minimaux et exécutés sous JDK 8 pour la lambda et JDK 17 pour le motif instanceof. Ce dernier a aussi été compilé avec javac --release 16 sous JDK 21.",
  "reviewSources": [
    "https://dev.java/community/javaone-2026/sessions/key1452/",
    "https://www.youtube.com/watch?v=fJP3s1A5jGY",
    "https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3",
    "https://openjdk.org/jeps/394",
    "https://openjdk.org/jeps/440",
    "https://openjdk.org/jeps/441"
  ]
}
---

*Retour sur la conférence plénière de Brian Goetz à JavaOne 2026*

Passer une lambda à `List.sort(...)` est devenu courant en Java. Au moment de concevoir les lambdas, l’une des pistes consistait à ajouter un type pour représenter les fonctions elles-mêmes. Java a choisi d’associer les lambdas à des interfaces existantes comme `Comparator`. Même les API écrites avant l’arrivée des lambdas ont ainsi pu profiter de la nouvelle syntaxe, dès lors qu’elles acceptaient une interface fonctionnelle.

Brian Goetz, architecte du langage Java chez Oracle, explique comment ces choix se font dans sa conférence de mars 2026 à JavaOne. Pour les développeurs Java qui connaissent déjà les lambdas et le filtrage par motif, c’est l’occasion de comprendre pourquoi ce code familier a pris sa forme actuelle. [Session officielle de JavaOne](https://dev.java/community/javaone-2026/sessions/key1452/) · [Vidéo de la conférence](https://www.youtube.com/watch?v=fJP3s1A5jGY)

## Le code qu’on aimerait écrire donne un indice sur le problème

Au début de la conférence, Goetz présente une proposition appelée `undeclare`. Elle permettrait de retirer une variable locale de sa portée afin de réutiliser son nom. La difficulté immédiate se comprend. Mais si le langage résolvait lui-même la question de la réutilisation des noms dans les méthodes longues, chaque développeur Java devrait ensuite tenir compte d’une règle supplémentaire pour lire la portée des variables. Si une méthode fait trop de choses, la découper traite le problème plus directement. [Vidéo à 06:51](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=411s)

Ce raisonnement s’applique aussi aux revues de conception en équipe. Quand quelqu’un propose une API commune, on peut commencer par comparer quelques sites d’appel pour repérer ce qui coince de façon récurrente. Une API commune peut aider si la même règle se répète à plusieurs endroits. Si la difficulté touche un seul appel, il peut suffire de revoir la responsabilité et les limites de ce code. Goetz insiste lui aussi sur la nécessité de cerner d’abord le problème pour que l’équipe puisse décider ensemble. [Vidéo à 17:44](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=1064s)

## Les lambdas ont changé l’usage des bibliothèques existantes

Les lambdas de Java 8 ciblent des interfaces fonctionnelles comme `Runnable` et `Comparator`, qui expriment un comportement à l’aide d’une seule méthode abstraite. Si `names` est une `List<String>` qui peut être triée, on peut lui passer le critère de comparaison suivant pour classer les chaînes par longueur.

```java
names.sort((left, right) -> Integer.compare(left.length(), right.length()));
```

Le compilateur détermine le type cible de la lambda à partir du type du paramètre de `sort`. Ce qui frappe dans l’explication de Goetz, c’est qu’il prend aussi en compte les coûts au-delà de la spécification et du compilateur. Les bibliothèques Java transmettaient déjà des comportements via des interfaces. En s’appuyant sur cet usage, les auteurs de bibliothèques ont pu se passer d’API propres aux lambdas, tandis que les utilisateurs ont pu employer la nouvelle syntaxe avec des API familières. [Vidéo à 40:46](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2446s) · [Type cible des lambdas dans la spécification du langage Java](https://docs.oracle.com/javase/specs/jls/se8/html/jls-15.html#jls-15.27.3)

## Le filtrage par motif a d’abord changé une pratique courante

Le motif de type de `instanceof`, devenu définitif dans Java 16, raccourcit le code habituel qui vérifie le type puis effectue une conversion explicite. Dans l’exemple, `value` est déclaré de type `Object`. La variable `name` est accessible sur le chemin où le test de type réussit, ce qui inclut la partie droite de `&&`.

```java
if (value instanceof String name && !name.isBlank()) {
    System.out.println(name);
}
```

Dans un premier temps, les développeurs ont pu découvrir la portée des variables de motif en utilisant l’opérateur `instanceof` qu’ils connaissaient déjà. Java 21 a ensuite finalisé les motifs d’enregistrement et le filtrage par motif dans `switch`. Selon Goetz, la conception de plusieurs des fonctionnalités présentées s’est largement chevauchée, tandis que les utilisateurs les ont découvertes par étapes. Les notions assimilées lors de la première version ont facilité la compréhension des suivantes. Cela explique pourquoi l’ordre de mise à disposition peut différer de l’ordre de conception. [Vidéo à 46:32](https://www.youtube.com/watch?v=fJP3s1A5jGY&t=2792s) · [JEP 394](https://openjdk.org/jeps/394) · [JEP 440](https://openjdk.org/jeps/440) · [JEP 441](https://openjdk.org/jeps/441)

## Pourquoi regarder cette conférence

Les lambdas constituent l’exemple le plus convaincant de la conférence. Elles montrent que, pour juger de l’intérêt d’une fonctionnalité, il faut regarder le code qu’elle permet d’écrire et la part du code existant que l’on pourra continuer à utiliser telle quelle. Le « budget de complexité » dont parle Goetz est une appréciation qualitative. En équipe, on peut le rendre concret en précisant qui devra apprendre de nouvelles règles, quels appels existants changeront et quelles exceptions il faudra maintenir. Si vous manquez de temps, commencez par **la conception des lambdas à 40:46** et **l’introduction du filtrage par motif à 46:32**. [Vidéo de la conférence](https://www.youtube.com/watch?v=fJP3s1A5jGY)

---

Ce texte s’appuie sur les sous-titres anglais de la vidéo et sur le contenu officiel de la session. La spécification officielle de Java et les JEP ont été vérifiés. Les extraits ont été intégrés à des programmes minimaux et exécutés sous JDK 8 pour la lambda et JDK 17 pour le motif instanceof. Ce dernier a aussi été compilé avec javac --release 16 sous JDK 21.
