---
{
  "title": "Débuter avec Spring AI — Obtenir une première réponse avec ChatClient",
  "description": "Envoyez une question à un modèle avec Spring AI ChatClient depuis une application console Spring Boot, puis affichez la réponse dans le terminal.",
  "language": "fr",
  "translationKey": "2026-12-06-spring-ai-chatclient",
  "routeSlug": "2026-12-06-spring-ai-chatclient",
  "kind": "post",
  "publishedAt": "2026-12-06T09:22:17+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "openai"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "La documentation officielle a été consultée et l’exemple a été vérifié avec Java 21.0.1, Maven 3.9.5 et un serveur simulé local compatible OpenAI.",
  "reviewSources": [
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html",
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html",
    "https://developers.openai.com/api/docs/models/gpt-5-mini",
    "https://developers.openai.com/api/docs/quickstart",
    "https://developers.openai.com/api/docs/guides/error-codes"
  ]
}
---

Au démarrage d’une application Spring Boot, envoyez une question à un modèle et affichez sa réponse dans le terminal. Avec le `ChatClient` de Spring AI, vous pouvez composer des messages en Java et extraire le texte de la réponse. Cet exercice commence par une application console qui fonctionne sans serveur web ni base de données. [Documentation de ChatClient dans Spring AI](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

## 1. Choisir des versions compatibles de Spring Boot et Spring AI

Cet exemple utilise **Java 21, Spring Boot 4.2.0, Spring AI 2.1.0 et Maven**. Spring AI 2.1 repose sur Spring Boot 4.2. Le `spring-ai-bom` gère les versions des bibliothèques Spring AI, ce qui dispense d’indiquer une version pour le starter OpenAI. [Annonce de Spring AI 2.1.0](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/) · [Documentation du starter OpenAI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

Créez un fichier `pom.xml` dans un répertoire vide.

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
    <modelVersion>4.0.0</modelVersion>
    <parent>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-parent</artifactId>
        <version>4.2.0</version>
    </parent>
    <groupId>example</groupId>
    <artifactId>spring-ai-hello</artifactId>
    <version>0.0.1-SNAPSHOT</version>

    <properties>
        <java.version>21</java.version>
    </properties>

    <dependencyManagement>
        <dependencies>
            <dependency>
                <groupId>org.springframework.ai</groupId>
                <artifactId>spring-ai-bom</artifactId>
                <version>2.1.0</version>
                <type>pom</type>
                <scope>import</scope>
            </dependency>
        </dependencies>
    </dependencyManagement>

    <dependencies>
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter</artifactId>
        </dependency>
        <dependency>
            <groupId>org.springframework.ai</groupId>
            <artifactId>spring-ai-starter-model-openai</artifactId>
        </dependency>
    </dependencies>

    <build>
        <plugins>
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

## 2. Configurer le modèle et la clé API

Créez `src/main/resources/application.properties`. Dans le fichier de configuration, indiquez seulement le nom de la variable d’environnement. Fournissez la clé elle-même depuis le terminal où vous lancez l’application. Cet exemple utilise `gpt-5-mini`, qui prend en charge Chat Completions. [Configuration d’OpenAI dans Spring AI](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html) · [Documentation du modèle GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini)

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=gpt-5-mini
```

Un appel réel nécessite une clé API OpenAI et un projet API ayant accès au modèle. L’utilisation de l’API peut entraîner des frais. [Guide de démarrage de l’API OpenAI](https://developers.openai.com/api/docs/quickstart)

## 3. Envoyer une question avec `ChatClient`

Créez `src/main/java/example/SpringAiHelloApplication.java`. Injectez le `ChatClient.Builder` configuré automatiquement par Spring Boot, puis utilisez un `CommandLineRunner` pour appeler le modèle une seule fois au démarrage. [Documentation de ChatClient dans Spring AI](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

![Au démarrage, l’application envoie une requête à Chat Completions avec un message système et un message utilisateur. Si la requête aboutit, elle affiche le texte de la réponse dans le terminal.](/assets/img/architecture/spring-ai-chatclient-fr.svg)

Le schéma montre le déroulement d’une requête réussie. Le tableau à la fin de l’exercice couvre les erreurs de démarrage et les erreurs de l’API.

```java
package example;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class SpringAiHelloApplication {

    public static void main(String[] args) {
        SpringApplication.run(SpringAiHelloApplication.class, args);
    }

    @Bean
    CommandLineRunner ask(ChatClient.Builder builder) {
        ChatClient chat = builder.build();

        return args -> {
            String answer = chat.prompt()
                    .system("Réponds en français en une seule phrase.")
                    .user("Explique ce qu’est la configuration automatique de Spring Boot.")
                    .call()
                    .content();

            System.out.println("Réponse du modèle : " + answer);
        };
    }
}
```

Utilisez `system()` pour les consignes, comme le format de la réponse, et `user()` pour la question elle-même. `call().content()` appelle le modèle de façon synchrone et renvoie le texte de la réponse sous forme de chaîne. Le starter OpenAI utilisé ici transforme les messages en requête Chat Completions. [Méthodes d’appel de ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html) · [Configuration d’OpenAI Chat](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html)

## 4. Exécuter l’application et vérifier le résultat

Lancez la compilation depuis le répertoire contenant `pom.xml`. Les commandes ci-dessous s’utilisent avec Bash ou Zsh. Saisir la clé avec `read -rs` permet de la masquer à l’écran.

```bash
mvn -B package

printf 'Saisissez votre clé API OpenAI : '
read -rs OPENAI_API_KEY
printf '\n'

OPENAI_API_KEY="$OPENAI_API_KEY" java -jar target/spring-ai-hello-0.0.1-SNAPSHOT.jar
unset OPENAI_API_KEY
```

Si l’appel aboutit, la réponse s’affiche après `Réponse du modèle :`. Sa formulation peut changer d’une exécution à l’autre.

```text
Réponse du modèle : La configuration automatique de Spring Boot configure les beans dont l’application a besoin à partir des bibliothèques présentes dans le classpath et des paramètres disponibles.
```

| Symptôme | Vérification |
| --- | --- |
| Au démarrage, une erreur indique que `OPENAI_API_KEY` est introuvable | Vérifiez que vous avez utilisé la même commande de lancement dans le terminal où vous avez saisi la clé. |
| L’API renvoie `401` | Vérifiez que la clé API est valide et qu’elle a été émise pour votre projet API. |
| L’API renvoie `429` | Consultez le message d’erreur dans la réponse pour déterminer si vous avez atteint la limite de débit des requêtes ou le quota d’utilisation de l’API. |

[Codes d’erreur de l’API OpenAI](https://developers.openai.com/api/docs/guides/error-codes)

**Périmètre de la vérification.** L’exemple a été compilé avec Java 21.0.1 et Maven 3.9.5, puis exécuté avec un serveur simulé local compatible OpenAI. L’application a envoyé le nom du modèle et les messages `system` et `user` à `/v1/chat/completions`, affiché la réponse simulée dans le terminal et quitté normalement. La phrase ci-dessus illustre le format de sortie. Aucun appel réel à l’API OpenAI n’a été effectué.
