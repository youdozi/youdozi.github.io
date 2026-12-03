---
{
  "title": "Découvrir GraphQL — Récupérer uniquement les champs utiles à l’écran de commande",
  "description": "Une commande sert d’exemple pour comprendre la sélection de champs, les valeurs null et les erreurs partielles, puis découvrir le mappage et les chargements groupés dans Spring Boot.",
  "language": "fr",
  "translationKey": "2026-12-03-graphql-order-detail",
  "routeSlug": "2026-12-03-graphql-order-detail",
  "kind": "post",
  "publishedAt": "2026-12-03T21:28:04+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "graphql",
    "spring-boot",
    "api"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "La spécification GraphQL et les documentations officielles de GraphQL et de Spring ont été consultées. Le schéma, la requête, les variables et la réponse ont été comparés. L’exemple n’a pas été exécuté sur un serveur Spring Boot ni avec une base de données.",
  "reviewSources": [
    "https://graphql.org/learn/schema/",
    "https://graphql.org/learn/queries/",
    "https://spec.graphql.org/September2025/#sec-Type-System",
    "https://graphql.org/learn/mutations/",
    "https://graphql.org/learn/subscriptions/",
    "https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors",
    "https://docs.spring.io/spring-boot/reference/web/spring-graphql.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping",
    "https://graphql.org/learn/performance/",
    "https://graphql.org/learn/authorization/",
    "https://graphql.org/learn/pagination/",
    "https://graphql.org/learn/security/"
  ]
}
---

Dans une application mobile, une carte de commande n’a besoin que du numéro et du statut. L’écran de détail affiche aussi les produits, les quantités et le statut d’expédition. Avec GraphQL, les deux écrans utilisent le même champ `order` et sélectionnent les champs dont ils ont besoin. Le serveur définit les champs et les types disponibles dans un schéma. Il utilise des résolveurs pour obtenir les valeurs. [Schémas GraphQL](https://graphql.org/learn/schema/) · [Requêtes GraphQL](https://graphql.org/learn/queries/)

## Définir le contrat de l’API dans le schéma

Dans ce schéma, l’identifiant de commande est obligatoire et `order` peut renvoyer `null`. Même si la commande existe, `shipment` peut valoir `null` tant qu’elle n’a pas été expédiée. Avec `items: [OrderItem!]!`, ni la liste ni ses éléments ne peuvent valoir `null`. Une liste vide est valide. [Système de types de la spécification GraphQL](https://spec.graphql.org/September2025/#sec-Type-System)

```graphql
type Query {
  order(id: ID!): Order
}

type Order {
  id: ID!
  status: OrderStatus!
  items: [OrderItem!]!
  shipment: Shipment
}

enum OrderStatus {
  PAID
  SHIPPED
  CANCELLED
}

type OrderItem {
  sku: String!
  quantity: Int!
}

type Shipment {
  status: String!
}
```

L’exemple définit uniquement une opération de lecture dans `Query`. Une modification d’état, comme l’annulation d’une commande, peut être définie dans `Mutation`. Pour recevoir les changements du statut d’expédition sous forme d’événements, on peut utiliser `Subscription`. [Mutations GraphQL](https://graphql.org/learn/mutations/) · [Abonnements GraphQL](https://graphql.org/learn/subscriptions/)

## Sélectionner les champs utiles à l’écran

L’écran de détail envoie la requête suivante avec `{"id":"9001"}` comme variables. Une carte dans la liste des commandes peut utiliser le même champ `order(id: $id)` et sélectionner uniquement `id` et `status`. [Requêtes et variables GraphQL](https://graphql.org/learn/queries/)

```graphql
query OrderDetail($id: ID!) {
  order(id: $id) {
    id
    status
    items {
      sku
      quantity
    }
    shipment {
      status
    }
  }
}
```

![L’écran de détail envoie OrderDetail avec l’identifiant 9001. Le serveur résout Query.order selon le schéma et renvoie les champs sélectionnés, dont le statut PAID et shipment à null.](/assets/img/architecture/graphql-order-detail-fr.svg)

Le schéma illustre le parcours de la requête jusqu’à la réponse pour une commande en attente d’expédition.

Voici un exemple de réponse pour une commande payée et encore en attente d’expédition. Le champ sélectionné `shipment` figure dans la réponse avec la valeur `null`, car aucune donnée d’expédition n’est disponible. Si la requête omet `shipment`, la réponse l’omet également.

```json
{
  "data": {
    "order": {
      "id": "9001",
      "status": "PAID",
      "items": [
        {"sku": "TOTE-NVY", "quantity": 1}
      ],
      "shipment": null
    }
  }
}
```

Le client doit vérifier à la fois `data` et `errors`. Si l’appel au service d’expédition échoue, le serveur peut renvoyer les données de commande, laisser `shipment` à `null` et indiquer l’échec dans `errors`. L’écran peut ainsi distinguer une expédition en attente d’un échec de récupération des données d’expédition. Une erreur sur un champ marqué `!` peut remonter jusqu’à un champ parent qui accepte `null`. [Gestion des erreurs d’exécution dans GraphQL](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Associer les champs dans Spring Boot

Dans Spring Boot, placez le fichier de schéma sous `src/main/resources/graphql/`. Les annotations de Spring for GraphQL permettent de relier les champs à des méthodes Java. [Configuration GraphQL de Spring Boot](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Contrôleurs de Spring for GraphQL](https://docs.spring.io/spring-graphql/reference/controllers.html)

| Champ du schéma | Association dans Spring |
| --- | --- |
| `Query.order` | Une méthode annotée `@QueryMapping` reçoit l’identifiant et renvoie une commande que l’utilisateur courant est autorisé à consulter. |
| `Order.id`, `Order.status` | Spring lit les propriétés correspondantes de l’objet commande renvoyé. |
| `Order.shipment` | Si un autre service détient les données d’expédition, `@SchemaMapping` permet de les récupérer quand le champ est demandé. |
| `Order.shipment` dans une liste de commandes | Si les statuts d’expédition de plusieurs commandes peuvent être récupérés ensemble, regroupez les lectures avec `@BatchMapping`. |

Comptez séparément les champs de la réponse et les requêtes à la base. Omettre `items` ne réduit pas le travail de la base si la recherche de la commande lit déjà ses articles. Si une liste demande le statut d’expédition et déclenche une recherche distincte pour chaque commande, un problème N+1 peut survenir. Une recherche par commande s’ajoute alors à la requête initiale. Après le regroupement, vérifiez que le nombre d’instructions SQL exécutées et d’appels externes diminue réellement. [Chargement groupé dans Spring](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [Performances de GraphQL](https://graphql.org/learn/performance/)

## Quand envisager GraphQL

GraphQL mérite d’être envisagé si l’application mobile, le site web et l’interface d’administration ont souvent besoin de différentes combinaisons des mêmes données de commande. Avec peu d’écrans et un format de réponse stable, une API REST comme `GET /orders/{id}` permet aussi de garder un contrat simple.

Commencez par comparer le détail et la liste des commandes. Vérifiez qu’un utilisateur ne peut pas consulter la commande d’un autre client, mesurez les requêtes à la base et les appels aux API externes qu’ajoute un champ, puis vérifiez que l’écran affiche toujours la commande si seule la récupération du statut d’expédition échoue. Fixez une taille de page maximale pour les listes et envisagez des limites de profondeur ou de coût pour les API aux requêtes fortement imbriquées. [Autorisation dans GraphQL](https://graphql.org/learn/authorization/) · [Pagination dans GraphQL](https://graphql.org/learn/pagination/) · [Sécurité de GraphQL](https://graphql.org/learn/security/)

Le schéma et la réponse illustrent le comportement. L’exemple n’a pas été exécuté sur un serveur Spring Boot ni avec une base de données.
