---
{
  "title": "Java Optional : quand utiliser orElseGet si un résultat manque ?",
  "description": "Utiliser Java Optional pour une recherche sans résultat, transmettre les erreurs et comparer orElse et orElseGet avec un exemple de recherche d’acheteur.",
  "language": "fr",
  "translationKey": "2026-11-30-java-optional",
  "routeSlug": "2026-11-30-java-optional",
  "kind": "post",
  "publishedAt": "2026-11-30T14:00:59+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "optional"
  ],
  "reviewSources": [
    "https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier)"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Contrats et versions d’introduction comparés dans les documents Oracle Java 8 et 25. Exemple exécuté avec Zulu OpenJDK 21.0.1.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

Renvoyez un `Optional` lorsqu’une recherche peut réussir sans trouver de correspondance. Dans l’exemple, le nom de l’acheteur est renvoyé sous la forme `Optional<String>`. Utilisez `orElse` si la valeur de repli est déjà disponible et `orElseGet` pour la calculer seulement en l’absence de résultat. Transmettez les échecs de recherche ou de validation sous forme d’exceptions ou de résultats d’erreur explicites, et renvoyez toujours une instance d’`Optional`. [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## Créer avec `empty`, `of` et `ofNullable`

Utilisez `Optional.empty()` lorsque l’absence est connue et `Optional.of(value)` lorsque la valeur est obligatoire. `of(null)` déclenche immédiatement une `NullPointerException`. Utilisez `ofNullable(value)` à la frontière d’une interface susceptible de renvoyer `null`, comme la recherche ci-dessous pour un identifiant inconnu.

## Vérifier et extraire avec `isPresent`, `isEmpty` et `get`

`isPresent()` vaut vrai si une valeur existe. `isEmpty()`, depuis Java 11, indique l’inverse. Un appel à `get()` après une vérification de `isPresent()` fonctionne sur la même instance. Pour une transformation ou une valeur de repli simple, `map` et `orElseGet` expriment directement l’intention. Si chaque branche comporte plusieurs étapes, une condition explicite qui vérifie et extrait la même variable locale est souvent plus lisible. Sur une instance vide, `get()` déclenche une `NoSuchElementException`.

## Transformer avec `filter`, `map` et `flatMap`

`filter` conserve les valeurs qui satisfont une condition. Par exemple, `filter(name -> !name.trim().isEmpty())` écarte les noms qui sont vides après suppression des espaces aux extrémités. `map(String::trim)` transforme la valeur et un résultat `null` donne un `Optional` vide. Si la recherche suivante renvoie déjà un `Optional`, `flatMap` évite l’imbrication. Cette recherche doit renvoyer `Optional.empty()` en l’absence de résultat. Si le rappel de `flatMap` renvoie `null`, une `NullPointerException` est déclenchée. Avec une entrée vide, aucun des trois rappels ne s’exécute, mais les trois méthodes exigent un rappel différent de `null`. Les exceptions des rappels remontent à l’appelant. `Optional` ne prévient donc pas toutes les NPE.

## Exécuter une action avec `ifPresent` ou `ifPresentOrElse`

Utilisez `ifPresent` pour afficher un nom uniquement s’il existe. Depuis Java 9, `ifPresentOrElse` accepte aussi une action si le nom manque. Seul le rappel de la branche choisie est utilisé. Les effets de bord, comme la journalisation ou les notifications, sont plus visibles dans ces méthodes ou dans une branche explicite que dans `map`. Quand une longue chaîne masque une règle métier, nommez les étapes avec des méthodes ou des variables locales.

## Prévoir un repli avec `or`, `orElse` et `orElseGet`

Depuis Java 9, `or` prend un repli qui renvoie lui aussi un `Optional`, par exemple une recherche dans une source secondaire. Le fournisseur est appelé si le résultat initial est vide. Un fournisseur `null` ou un résultat `null` déclenche une `NullPointerException`. `orElse("Guest")` convient à une valeur de repli déjà disponible. Dans `orElse(guest("eager"))`, Java évalue l’argument avant l’appel, donc `guest` s’exécute même si un acheteur existe. Le corps de la lambda dans `orElseGet(() -> guest("lazy"))` ne s’exécute qu’en l’absence de valeur. En revanche, `makeSupplier()` dans `orElseGet(makeSupplier())` suit les règles habituelles d’évaluation des arguments. `orElse(null)` est permis. Hors d’une interface explicite avec du code ancien, l’appelant suivant doit de nouveau gérer `null`.

## Exiger une valeur avec les deux surcharges d’`orElseThrow`

Lorsque l’absence constitue une erreur pour l’opération en cours, `orElseThrow()`, depuis Java 10, déclenche la même `NoSuchElementException` que `get()` et rend ce cas visible au point d’appel. `orElseThrow(supplier)`, disponible dès Java 8, permet de créer une exception adaptée à l’opération. Le fournisseur est appelé seulement si la valeur manque. Dans ce cas un fournisseur ou son résultat à `null` déclenche une `NullPointerException`.

## Regrouper les résultats avec `stream`

Depuis Java 9, `stream()` produit un flux séquentiel à un élément ou vide. Si une recherche groupée renvoie un `Stream<Optional<T>>`, `flatMap(Optional::stream)` conserve les résultats présents dans leur ordre de parcours.

## Contrats de `equals`, `hashCode` et `toString`

Deux instances vides sont égales. Si les deux contiennent une valeur, l’égalité suit le `equals` des valeurs. Le hachage est celui de la valeur ou `0` pour une instance vide. `Optional` est une classe fondée sur la valeur. Évitez `==` pour tester l’absence ou l’égalité et évitez de prendre les instances comme verrous. `toString()` sert au débogage et son format est indéfini. Évitez de l’utiliser comme format de stockage ou d’analyse.

## Exécuter la recherche d’acheteur

![Pour l’identifiant 7 ou 8, renvoyer le nom s’il existe, sinon appeler guest puis renvoyer Guest.](/assets/img/architecture/2026-11-30-java-optional-fr.svg)

Le schéma montre les deux chemins de `orElseGet`. L’identifiant 7 utilise directement le nom. Seul l’identifiant 8 appelle `guest`. Le code compare aussi `orElse` et met en œuvre d’autres méthodes.

Enregistrez le code dans `OptionalDemo.java`. L’exemple complet nécessite le JDK 11 ou une version ultérieure.

```java
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class OptionalDemo {
    static Optional<String> findBuyer(int id) {
        String name = id == 7 ? "Mina" : null;
        return Optional.ofNullable(name);
    }

    static String guest(String label) {
        System.out.println("fallback: " + label);
        return "Guest";
    }

    public static void main(String[] args) {
        Optional<String> buyer = findBuyer(7);
        Optional<String> missing = findBuyer(8);

        System.out.println("eager: " + buyer.orElse(guest("eager")));
        System.out.println("lazy: " +
                buyer.orElseGet(() -> guest("lazy")));
        System.out.println("missing: " +
                missing.orElseGet(() -> guest("missing")));

        System.out.println("map null is empty: " +
                buyer.map(name -> null).isEmpty());
        try {
            buyer.flatMap(name -> null);
        } catch (NullPointerException e) {
            System.out.println("flatMap: NullPointerException");
        }
        try {
            missing.get();
        } catch (NoSuchElementException e) {
            System.out.println("get: NoSuchElementException");
        }
        try {
            missing.orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("orElseThrow: NoSuchElementException");
        }
        try {
            missing.orElseThrow(() -> new IllegalStateException("buyer 8"));
        } catch (IllegalStateException e) {
            System.out.println("custom: " + e.getMessage());
        }

        String names = Stream.of(buyer, missing)
                .flatMap(Optional::stream)
                .collect(Collectors.joining(", "));
        System.out.println("stream: " + names);
    }
}
```

```sh
javac -version
java -version
javac --release 11 OptionalDemo.java
java OptionalDemo
```

Voici la sortie obtenue sur Zulu OpenJDK 21.0.1. Des compilations distinctes avec `javac --release` du même JDK ont vérifié les seuils de disponibilité des API de Java 8, 9, 10 et 11. Un petit exemple séparé de la surcharge avec fournisseur d’exception a aussi été compilé et exécuté avec Java 8.

```text
fallback: eager
eager: Mina
lazy: Mina
fallback: missing
missing: Guest
map null is empty: true
flatMap: NullPointerException
get: NoSuchElementException
orElseThrow: NoSuchElementException
custom: buyer 8
stream: Mina
```

Pour l’identifiant 7, `fallback: eager` s’affiche alors que `Mina` existe. Avec le même identifiant, l’appel à `orElseGet` affiche `lazy: Mina` sans appeler `guest`. Seul l’appel à `orElseGet` pour l’identifiant 8 affiche `fallback: missing` et renvoie `Guest`.

## Référence des méthodes

Le nombre entre parenthèses est la version de Java qui a introduit la méthode. Pour les méthodes de fabrique, la dernière colonne décrit le résultat ou une entrée `null`.

| Méthode | Rôle et comportement à vide |
| --- | --- |
| `empty()` (8) | Renvoyer un résultat vide. |
| `of(value)` (8) | Encapsuler une valeur requise. NPE pour `null`. |
| `ofNullable(value)` (8) | Encapsuler une valeur pouvant être `null`. Vide pour `null`. |
| `isPresent()` (8) | Tester la présence. Faux si vide. |
| `isEmpty()` (11) | Tester l’absence. Vrai si vide. |
| `get()` (8) | Extraire la valeur. `NoSuchElementException` si vide. |
| `filter(predicate)` (8) | Conserver une valeur conforme. Vide si l’entrée est vide. |
| `map(mapper)` (8) | Transformer la valeur. Vide sans valeur ou avec un résultat `null`. |
| `flatMap(mapper)` (8) | Enchaîner une recherche qui renvoie un `Optional`. Vide si l’entrée est vide. |
| `ifPresent(action)` (8) | Agir si une valeur existe. Aucune action si vide. |
| `ifPresentOrElse(…)` (9) | Choisir une action. Exécuter l’action prévue pour le cas vide. |
| `or(supplier)` (9) | Choisir un `Optional` de repli. Appeler le fournisseur si vide. |
| `orElse(value)` (8) | Choisir une valeur de repli. Renvoyer l’argument fourni si vide. |
| `orElseGet(supplier)` (8) | Calculer une valeur de repli. Appeler le fournisseur si vide. |
| `orElseThrow()` (10) | Exiger une valeur. `NoSuchElementException` si vide. |
| `orElseThrow(supplier)` (8) | Exiger une valeur. Déclencher l’exception fournie si vide. |
| `stream()` (9) | Obtenir un flux séquentiel. Aucun élément si vide. |
| `equals(other)` (8) | Comparer le contenu. Une instance vide égale un autre `Optional` vide. |
| `hashCode()` (8) | Hacher le contenu. Renvoyer `0` si vide. |
| `toString()` (8) | Produire une chaîne de débogage qui indique l’absence si vide. |

## Choisir le contrat de retour

Si une recherche aboutit et que l’acheteur n’a aucune commande, une liste vide suffit. Utilisez `Optional<List<T>>` quand l’absence de liste et une liste obtenue sans aucun élément ont des sens différents. Par exemple, renvoyez un `Optional` vide si l’acheteur n’existe pas et un `Optional` contenant une liste vide s’il existe sans avoir passé de commande.

Le JDK prévoit `Optional` avant tout comme type de retour. Les champs et les paramètres peuvent porter l’absence dans leur type, au prix d’un encapsulage en entrée, et l’appelant peut encore transmettre une référence `null`. Pour les DTO et les entités, vérifiez comment le sérialiseur ou l’ORM lit et écrit les champs omis, les `null` explicites et les valeurs. Si l’omission et `null` ont des sens différents dans l’API, choisissez un modèle qui conserve les deux états.

## Références

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
