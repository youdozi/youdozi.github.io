---
{
  "title": "Comment l’ajout d’un seul champ peut-il casser une API ?",
  "description": "Une date de livraison, un nouvel état de commande et l’omission d’un null montrent leurs effets sur la lecture du JSON et l’écran des anciens clients.",
  "language": "fr",
  "translationKey": "2026-12-09-api-response-compatibility",
  "routeSlug": "2026-12-09-api-response-compatibility",
  "kind": "post",
  "publishedAt": "2026-12-09T06:37:09+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "api",
    "jackson",
    "compatibility"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Documentation officielle consultée et vérification avec le JDK 21 et Jackson Databind 2.20.0 des exceptions de champ et d’enum, ainsi que des résultats du DTO et de l’arbre JSON. L’écran et le cache servent d’illustration.",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

Nous avons ajouté une date de livraison estimée à l’API qui renvoie le détail d’une commande. Les champs existants restent identiques et le serveur renvoie `200 OK`. Pourtant, une ancienne version de l’application ne parvient plus à ouvrir l’écran de détail. Elle lève une exception en rencontrant un champ inconnu à la lecture du JSON.

Pour juger de la compatibilité d’une API, regardez **comment les clients déjà déployés lisent et utilisent la réponse du nouveau serveur**. Reprenons la même réponse et modifions un élément à la fois : ajout d’un champ, nouvel état, puis comparaison entre `null` et une clé absente.

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## Après l’ajout de la date de livraison, l’écran de détail ne s’ouvre plus

Le nouveau serveur envoie `"estimatedDeliveryDate": "2026-12-12"`. Le DTO de l’ancien client Java contient uniquement `orderId`, `status` et `trackingNumber`. Si l’option Jackson `FAIL_ON_UNKNOWN_PROPERTIES` est activée, le nouveau champ déclenche une `UnrecognizedPropertyException`. Si elle est désactivée, le client ignore ce champ et lit les trois champs existants. [Options de désérialisation de Jackson](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

Si les clients déjà déployés rejettent les champs inconnus, l’ajout d’un champ facultatif à la réponse peut suffire à les affecter. Vous pouvez conserver l’ancienne réponse et **envoyer le champ uniquement si un nouveau client le demande**, ou commencer par déployer des clients capables de lire une réponse enrichie.

## Le même champ `status` reçoit une nouvelle valeur

Cette fois, les champs restent identiques et `status` prend la valeur `RETURN_REQUESTED`. L’`enum` de l’ancien client contient seulement `PAID` et `SHIPPED`. Même si Jackson est configuré pour ignorer les **champs** inconnus, la désérialisation par défaut de l’enum lève une `InvalidFormatException` à la lecture de la nouvelle **valeur**. [Traitement des valeurs d’enum inconnues par Jackson](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

Savoir lire un nouvel état et décider des actions à autoriser dans cet état sont deux choses distinctes. L’application peut toujours afficher le détail de la commande quand elle reçoit un état inconnu. Si elle l’interprète comme `PAID` et active le bouton d’annulation, le comportement métier change. Avant d’ajouter des états, définissez **comment le client affiche un état inconnu et quelles actions il restreint**. [Recommandations de compatibilité de Google AIP-180](https://google.aip.dev/180)

## Omettre `null` laisse l’ancien numéro de suivi en place

Dans cet exemple, `"trackingNumber": null` et une réponse sans `trackingNumber` donnent tous deux `null` dans le champ `String` d’un DTO Java ordinaire. Avec `JsonNode` de Jackson, en revanche, `has("trackingNumber")` renvoie `true` pour un `null` explicite et `false` si la clé est absente. [Documentation Jackson de `JsonNode.has`](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

La différence se voit si l’écran conserve les données de la commande en cache et **remplace uniquement les clés présentes dans la réponse**. Un `null` efface le numéro de suivi enregistré. Si la clé manque, l’écran laisse cette donnée intacte et conserve l’ancien numéro. Avec ce contrat, modifier la sérialisation pour omettre tous les `null` peut changer le comportement de l’écran même si les tests individuels des DTO réussissent. [Recommandations de Google AIP-180 sur la compatibilité de la sérialisation](https://google.aip.dev/180)

## Exécuter l’exemple de compatibilité avec Jackson

L’ancien DTO lit le JSON de la commande avec deux configurations Jackson. L’arbre JSON permet aussi de vérifier la présence de la clé du numéro de suivi.

![Modifications de la réponse. Date ajoutée → strict : erreur / tolérant : OK. RETURN_REQUESTED → enum par défaut : erreur. null / clé absente → DTO : null dans les deux cas. has dans l’arbre JSON → true / false](/assets/img/architecture/api-response-compatibility-fr.svg)

Utilisez le JDK 21 et Jackson Databind 2.20.0. Ajoutez `com.fasterxml.jackson.core:jackson-databind:2.20.0` aux dépendances, enregistrez le code dans `OrderCompatibility.java`, puis exécutez-le avec les dépendances dans le classpath.

```java
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;

public class OrderCompatibility {
    public enum Status { PAID, SHIPPED }
    public record Order(String orderId, Status status, String trackingNumber) {}

    public static void main(String[] args) throws Exception {
        String original = """
            {
              "orderId": "O-42",
              "status": "PAID",
              "trackingNumber": null
            }
            """;
        String withDate = original.replace("null",
                "null, \"estimatedDeliveryDate\": \"2026-12-12\"");
        String newStatus = original.replace("PAID", "RETURN_REQUESTED");
        String withoutTracking = original.replace(",\n  \"trackingNumber\": null", "");

        var strict = new ObjectMapper()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        var lenient = strict.copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

        try {
            strict.readValue(withDate, Order.class);
            throw new AssertionError("Expected an unknown-field exception");
        } catch (UnrecognizedPropertyException e) {
            System.out.println(e.getClass().getSimpleName());
        }
        System.out.println(lenient.readValue(withDate, Order.class));

        try {
            lenient.readValue(newStatus, Order.class);
            throw new AssertionError("Expected an unknown-enum exception");
        } catch (InvalidFormatException e) {
            System.out.println(e.getClass().getSimpleName());
        }

        for (String response : new String[]{original, withoutTracking}) {
            Order order = strict.readValue(response, Order.class);
            boolean hasTracking = strict.readTree(response).has("trackingNumber");
            System.out.printf("DTO trackingNumber=%s, tree has=%s%n",
                    order.trackingNumber(), hasTracking);
        }
    }
}
```

Sortie observée

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## Lire la réponse avec l’ancien client avant le déploiement

Quand les tests du serveur confirment qu’il renvoie le JSON attendu, lisez la réponse avec **le DTO et la configuration de l’analyseur du client actuellement déployé**. Une fois la lecture réussie, vérifiez aussi l’affichage des boutons pour le nouvel état et la mise à jour du cache lorsqu’une valeur est vide. En soumettant la nouvelle réponse à l’ancien client, vous pouvez déterminer avant le déploiement si une petite modification du JSON dans une PR atteint l’interface utilisateur.

*Périmètre de la vérification · Le détail de commande est un cas fictif. Avec le JDK 21 et Jackson Databind 2.20.0, j’ai vérifié les exceptions dues à l’ajout d’un champ et d’une valeur d’état, ainsi que les résultats du DTO et de l’arbre JSON avec `null` ou une clé absente. Le comportement de l’écran et celui du cache illustrent ces résultats.*

## À lire aussi

- [Pourquoi Java n’introduit-il pas toute sa nouvelle syntaxe d’un coup ?](../2026-12-08-javaone-goetz-language-design/)
- [Découvrir GraphQL — Récupérer uniquement les champs utiles à l’écran de commande](../2026-12-03-graphql-order-detail/)
