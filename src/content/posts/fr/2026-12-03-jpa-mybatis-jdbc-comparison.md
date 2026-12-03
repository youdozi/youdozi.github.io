---
{
  "title": "Spring Data JPA, MyBatis et Spring Data JDBC — Que se passe-t-il quand le statut d’une commande change ?",
  "description": "Comparez les écritures, les options de requête et les points à vérifier pour une même annulation et une même liste de commandes.",
  "language": "fr",
  "translationKey": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "routeSlug": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "kind": "post",
  "publishedAt": "2026-12-03T10:28:51+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-data-jpa",
    "mybatis",
    "spring-data-jdbc"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "Le comportement en écriture et en lecture a été vérifié dans la documentation officielle. Le scénario est illustratif. L’exemple n’a pas été exécuté et aucune mesure du SQL réel ni des performances n’a été effectuée.",
  "reviewSources": [
    "https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html",
    "https://mybatis.org/mybatis-3/sqlmap-xml.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html",
    "https://mybatis.org/spring/transactions.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html"
  ]
}
---

Annuler une commande peut ne changer qu’une valeur, `orders.status`. Le SQL envoyé à la base dépend de la façon dont l’application enregistre la commande. Spring Data JPA répercute les changements des entités gérées par le contexte de persistance. MyBatis exécute l’`UPDATE` que vous écrivez. Le `save()` par défaut de Spring Data JDBC enregistre la commande et ses lignes comme un tout.

## Comparer les outils sur le même modèle de commande

Supposons que `orders` contienne le statut et l’identifiant client, et que `order_items` conserve le SKU, le prix unitaire et la quantité de chaque ligne au moment de l’achat. La commande et ses lignes sont gérées ensemble. Les clients et les produits, que plusieurs commandes peuvent partager, sont gérés séparément. Comparons l’annulation et la recherche de commandes dans l’interface d’administration à partir de ce modèle. [Conception de la base de données d’un site marchand](/fr/posts/2026-11-22-commerce-database-design/)

| Critère | Spring Data JPA | MyBatis | Spring Data JDBC |
| --- | --- | --- | --- |
| Usage par défaut | Mapper les entités et les relations. Le fournisseur JPA génère le SQL. | Écrire le SQL et définir le mappage des résultats. | Le dépôt génère le SQL de base pour les opérations CRUD sur l’agrégat. |
| Changer le statut d’une commande existante | Appliquer les changements d’une entité gérée lors du flush dans la transaction. | Exécuter un `UPDATE` sur le statut et obtenir le nombre de lignes touchées. | Le `save()` par défaut supprime les lignes, met à jour la commande, puis réinsère les lignes. |
| Rechercher des commandes pour l’administration | Utiliser des requêtes dérivées, des requêtes JPQL qui renvoient des DTO ou du SQL natif. | Écrire les jointures, les agrégations et les conditions dynamiques en SQL, puis mapper le résultat vers un DTO. | Garder les requêtes simples dans le dépôt et employer du SQL dédié et un DTO pour les écrans complexes. |

Le tableau décrit l’usage par défaut de chaque outil. [Documentation JPA sur la persistance](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html) · [Documentation MyBatis sur les mappers](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [Documentation JDBC sur la persistance](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Ce que l’annulation révèle sur les écritures

Avec Spring Data JPA, vous pouvez charger la commande dans une transaction et appeler `order.cancel()`. Si le contexte de persistance gère l’entité, il détecte les changements de ses champs et les écrit dans la base lors du flush. C’est la détection des modifications, ou dirty checking. La méthode de l’entité peut déterminer les statuts qui autorisent l’annulation. Le verrouillage optimiste avec `@Version` peut empêcher des requêtes concurrentes d’écraser des changements. Les colonnes de l’`UPDATE` effectivement exécuté et le nombre de lectures dépendent du mappage et de la configuration du fournisseur JPA. [Documentation JPA sur les transactions](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html)

Avec MyBatis, vous pouvez inclure la condition de transition dans le SQL. Cet extrait XML de mapper annule les commandes en attente de paiement. Placez-le dans l’espace de noms d’un mapper enregistré auprès de MyBatis et associez-le à une méthode `int cancelPending(...)` qui reçoit l’identifiant de commande avec `@Param("orderId")`. L’exemple suppose que `orders.id` est la clé primaire et que `PENDING` signifie « en attente de paiement ». [Documentation MyBatis sur les mappers](https://mybatis.org/mybatis-3/sqlmap-xml.html)

Le schéma montre comment interpréter le nombre de lignes touchées par une mise à jour conditionnelle.

![Seule une commande dont l’ID correspond et dont le statut est PENDING est modifiée. Une ligne touchée signifie que la commande est annulée. Zéro indique une commande absente ou un autre statut.](/assets/img/architecture/jpa-mybatis-jdbc-cancellation-fr.svg)

```xml
<update id="cancelPending">
  UPDATE orders
  SET status = 'CANCELLED'
  WHERE id = #{orderId}
    AND status = 'PENDING'
</update>
```

Une ligne touchée indique que l’annulation a été appliquée. Zéro indique que la commande est absente ou que son statut actuel ne permet pas de l’annuler. Si l’API doit distinguer ces cas, elle a besoin d’une lecture distincte et d’une règle pour choisir la réponse. Pour conserver aussi un historique, MyBatis-Spring permet de réunir la mise à jour et l’enregistrement de l’annulation dans la même transaction de service. [Documentation MyBatis-Spring sur les transactions](https://mybatis.org/spring/transactions.html)

Spring Data JDBC enregistre un agrégat dont la commande est la racine et les lignes sont les entités enfants. Les données partagées entre commandes, telles que le client, peuvent être référencées par leur identifiant ou par `AggregateReference`. Même si seul le statut change, le `save()` par défaut supprime les lignes, met à jour la commande, puis réinsère les lignes. Si les commandes comportent de nombreuses lignes et changent souvent de statut, vérifiez le coût des écritures et envisagez un `UPDATE` dédié. Pour le SQL personnalisé, concevez ensemble la condition sur le statut et le contrôle de version. [Documentation JDBC sur le mappage](https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html) · [Documentation JDBC sur la persistance](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Ce que la recherche de commandes révèle sur les lectures

Supposons que l’administration affiche le numéro de commande, le statut, le nom du client et le nombre de lignes des 50 commandes les plus récentes. Avec JPA, si une boucle accède aux clients et aux lignes chargés à la demande après la lecture des commandes, elle peut déclencher des requêtes supplémentaires. C’est le problème N+1. Récupérez uniquement les valeurs utiles au DTO. Si l’écran a besoin des entités, définissez le périmètre du chargement, par exemple avec `@EntityGraph`, et examinez le SQL exécuté. MyBatis permet de définir les jointures et les agrégations dans le mapper et de renvoyer le même DTO. Avec du SQL dédié, Spring Data JDBC peut aussi alimenter cet écran sans charger l’agrégat complet. [Documentation JPA sur les requêtes](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html) · [Documentation MyBatis sur les mappers](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [Documentation JDBC sur la persistance](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Comment choisir pour un projet

- **Spring Data JPA** convient si les objets du domaine changent souvent d’état et que vous souhaitez utiliser le mappage des entités et la détection des modifications. Vérifiez le périmètre du chargement et le SQL exécuté pour les écrans principaux.
- **MyBatis** convient aux recherches et agrégations complexes, ou lorsque vous devez conserver du SQL existant qui a fait ses preuves. Examinez les conditions de transition et le mappage des résultats lors de la revue de code.
- **Spring Data JDBC** convient si les parents et leurs enfants partagent le même cycle de vie et que vous lisez et enregistrez régulièrement de petits agrégats entiers. Vérifiez le coût d’écriture des changements partiels pour les agrégats qui ont beaucoup d’enfants.

Avant de choisir, comparez un changement de statut et une page de la liste d’administration avec les mêmes données. Vérifiez si un seul succès est enregistré lorsque des demandes d’annulation se concurrencent, quelles écritures le changement de statut déclenche sur les lignes et combien d’instructions SQL la liste exécute.

Le comportement en écriture et en lecture a été vérifié dans la documentation officielle. Le scénario est illustratif. L’exemple n’a pas été exécuté et aucune mesure du SQL réel ni des performances n’a été effectuée.
