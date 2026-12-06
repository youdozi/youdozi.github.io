---
{
  "title": "Quatre façons d’utiliser Spring AI pour le support d’une boutique en ligne — RAG, appels d’outils, sessions et streaming",
  "description": "Retrouvez les conditions de retour, consultez les commandes, conservez le contexte de la conversation et diffusez les réponses avec Spring AI.",
  "language": "fr",
  "translationKey": "2026-12-06-spring-ai-customer-support",
  "routeSlug": "2026-12-06-spring-ai-customer-support",
  "kind": "post",
  "publishedAt": "2026-12-06T21:02:45+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "rag"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Les extraits ont été comparés à la documentation officielle de Spring AI 2.1. La vérification n’incluait aucun appel réel à un modèle ni exécution intégrée avec PostgreSQL, le système de commandes et un navigateur.",
  "reviewSources": [
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html",
    "https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html",
    "https://docs.spring.io/spring-ai/reference/api/tools.html",
    "https://docs.spring.io/spring-ai/reference/api/session/chat-client.html",
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html"
  ]
}
---

Un client demande « Puis-je retourner l’article que j’ai reçu hier ? Et les frais de port ? » Pour répondre, il faut consulter les conditions de retour de la boutique et, au besoin, retrouver la commande dans le système. Il faut aussi savoir à quelle commande se rapporte la question sur les frais de port. Avec Spring AI, vous pouvez **retrouver les conditions avec le RAG, consulter une commande par un appel d’outil, poursuivre la conversation grâce aux sessions et afficher la réponse au fil de sa génération.**

Les exemples utilisent **Java 21, Spring Boot 4.2 et Spring AI 2.1**. Ces extraits raccordent chaque fonctionnalité au `ChatClient` du guide d’introduction. Ils supposent que l’application a configuré séparément le stockage vectoriel, le service de consultation des commandes et le service de sessions avec son stockage. [Débuter avec Spring AI — Obtenir une première réponse avec ChatClient](/fr/posts/2026-12-06-spring-ai-chatclient/) · [Annonce de Spring AI 2.1](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![Le RAG retrouve les documents avant que le modèle réponde. L’appel d’outil consulte la commande et transmet le résultat au modèle. La session charge l’historique et enregistre le nouvel échange. Le streaming livre la réponse par fragments pendant sa génération.](/assets/img/architecture/spring-ai-customer-support-fr.svg)

Le schéma résume les quatre exemples indépendants. Le parcours de l’appel d’outil suppose que le modèle demande une consultation. Celui du streaming montre l’envoi de fragments au navigateur par SSE.

## 1. Répondre aux questions sur les retours avec le RAG

Pour répondre à « Qui paie les frais de retour si j’ai changé d’avis ? », il faut connaître les conditions en vigueur. Consignez le délai de retour, les frais de retour et les conditions d’échange dans des documents distincts et ajoutez-les au stockage vectoriel. Enregistrez le titre et le lien vers l’original avec chaque document pour que l’interface d’assistance puisse afficher la source.

Avec PostgreSQL, vous pouvez raccorder le stockage vectoriel grâce à `spring-ai-starter-vector-store-pgvector`. Configurez pgvector dans PostgreSQL et prévoyez un `EmbeddingModel` pour créer les représentations vectorielles des documents. Ajoutez `spring-ai-vector-store-advisor` et passez le `VectorStore` déjà alimenté à `QuestionAnswerAdvisor`. Cet advisor retrouve les documents pertinents et les fournit au modèle pour sa réponse. [Documentation du RAG dans Spring AI](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [Configuration de pgvector](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("Réponds à partir des conditions retrouvées. Si elles ne suffisent pas, indique qu’une vérification est nécessaire.")
        .user("Qui paie les frais de retour si j’ai changé d’avis ?")
        .advisors(policyAdvisor)
        .call()
        .content();
```

Commencez par une question couverte par les conditions de retour, puis comparez les documents retrouvés et la réponse au texte d’origine. Posez ensuite une question absente des documents, par exemple « Combien coûte un retour depuis l’étranger ? », et vérifiez si le modèle invente un montant. Pour afficher les sources, utilisez les liens des documents présents dans les résultats. Si une recherche sans résultat doit toujours produire un message prédéfini, vérifiez le résultat de la recherche et traitez ce cas dans l’application.

## 2. Vérifier l’état réel d’une commande par un appel d’outil

La réponse à « La commande `A-1234` a-t-elle été expédiée ? » se trouve dans le système de commandes. Exposez la méthode de consultation avec `@Tool` de Spring AI. Un modèle compatible avec les appels d’outils peut alors demander la consultation et `ChatClient` lui transmettre le résultat. [Documentation des appels d’outils dans Spring AI](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "Consulter l’état d’expédition à partir du numéro de commande du client actuel")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("Aucune commande ne peut être consultée.");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("Indique si la commande a été expédiée en te basant sur le résultat de la consultation.")
        .user("La commande A-1234 a-t-elle été expédiée ?")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` est le service de consultation des commandes de l’application. Le serveur tire `customerId` de l’identité authentifiée. Le service cherche la commande à partir de l’identifiant client et du numéro de commande. Essayez une commande du client connecté puis une commande d’un autre client. Seule la première doit renvoyer un état d’expédition.

## 3. Conserver le contexte de « Et les frais de port ? » avec une session

Si le client dit d’abord « J’ai changé d’avis et je voudrais retourner l’article », puis demande « Et les frais de port ? », la seconde requête a besoin du contexte de la première. Avec Spring AI 2.1, `SessionAdvisors` du module `spring-ai-session-advisor` permet de poursuivre la conversation dans la même session. Dans cet extrait, l’application doit avoir configuré `sessionService`. [Sessions Spring AI avec ChatClient](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("Et les frais de port ?")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

Envoyez les deux messages avec le même identifiant de session. Dans une nouvelle session, envoyez uniquement « Et les frais de port ? », puis comparez les résultats. La nouvelle session ne doit pas reprendre le contenu de la précédente. Dans une application réelle, le serveur vérifie à qui appartient la session. Si la conversation doit reprendre après un redémarrage, utilisez un stockage persistant et refaites l’essai après avoir redémarré l’application.

## 4. Afficher la réponse pendant sa génération

Pour une réponse d’assistance longue, vous pouvez afficher le texte du modèle à mesure que les fragments arrivent. La méthode `stream().content()` de `ChatClient` renvoie un `Flux<String>`. Par exemple, un point de terminaison Spring WebFlux peut envoyer ces fragments sous forme d’événements envoyés par le serveur (SSE). Le navigateur les ajoute alors à la réponse dès leur réception. [Documentation du streaming dans ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("Explique en trois étapes comment retourner un article.")
        .stream()
        .content();
```

Vérifiez dans le navigateur que le premier fragment apparaît avant la fin de la réponse. Si la connexion est coupée en cours de route et qu’une partie du texte reste visible, vérifiez que l’interface ne marque pas la réponse comme **terminée**. Notez séparément l’heure d’affichage du premier texte et celle de la fin de la réponse pour observer l’effet du streaming.

*Les extraits ont été comparés à la documentation officielle de Spring AI 2.1. La vérification n’incluait aucun appel réel à un modèle ni exécution intégrée avec PostgreSQL, le système de commandes et un navigateur.*
