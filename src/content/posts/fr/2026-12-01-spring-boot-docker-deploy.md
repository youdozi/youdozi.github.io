---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "fr",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Déployer Spring Boot avec Docker — du build du JAR au retour à l’image précédente",
  "description": "Construisez une application Spring Boot existante avec Maven, déployez-la par digest d’image sur un hôte Linux et revenez à la version précédente si nécessaire.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "maven",
    "deployment",
    "rollback"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Vérification à partir de la documentation officielle de Spring Boot, Docker et GitHub. Sur macOS ARM64, vérification de l’empaquetage Maven, du JAR exécutable, des deux réponses HTTP et de la résolution de l’image et du port par Compose.",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html",
    "https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html",
    "https://docs.docker.com/build/building/multi-stage/",
    "https://docs.docker.com/reference/cli/docker/buildx/build/",
    "https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry",
    "https://docs.docker.com/dhi/core-concepts/digests/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://docs.docker.com/engine/network/port-publishing/"
  ]
}
---

Pour déployer une application Spring Boot avec Docker, enregistrez le digest de l’image poussée par la machine de build et utilisez-le sur le serveur. Si les réponses ne sont pas celles attendues, réappliquez le dernier digest fonctionnel dans le même projet Compose pour rétablir l’image précédente. Ce guide suppose une application Maven existante sous Java 21 et Spring Boot 3.5.16, ainsi qu’un seul hôte Linux équipé de Docker Engine et Compose.

![Maven vérifie les sources et produit un JAR exécutable. Construisez et poussez l’image, enregistrez son digest et déployez-la avec Compose. Vérifiez la santé et la route applicative. En cas d’échec, réappliquez le dernier digest fonctionnel et répétez les vérifications.](/assets/img/architecture/spring-boot-docker-deploy-fr.svg)

L’image nouvelle et l’image précédente passent par les mêmes étapes Compose et les mêmes contrôles des réponses.

## Construire le JAR exécutable avec Maven

Déclarez `spring-boot-starter-web`, `spring-boot-starter-actuator` et `spring-boot-maven-plugin` dans le `pom.xml` existant. Définissez `<finalName>app</finalName>` dans `<build>`. Le parent `spring-boot-starter-parent` préconfigure l’exécution de `repackage`. Avec un autre POM parent, ajoutez explicitement l’objectif `repackage` sous `<executions>` dans le plugin. Lancez `mvn -B verify` à la racine du projet pour exécuter les contrôles configurés, empaqueter l’application et produire le fichier exécutable `target/app.jar`. [Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

Voici un exemple minimal à placer dans `src/main/java/example/deploy/DeployDemoApplication.java`. Pour votre application existante, utilisez son point d’entrée et une route représentative. Dans l’exemple, `GET /` renvoie `spring-deploy-demo` et la configuration par défaut d’Actuator fournit `/actuator/health`. [Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

```java
package example.deploy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class DeployDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DeployDemoApplication.class, args);
    }

    @GetMapping("/")
    public String home() {
        return "spring-deploy-demo";
    }
}
```

## Séparer le build et l’exécution dans le Dockerfile

Placez ce fichier `.dockerignore` à la racine du projet pour exclure du contexte de build les fichiers générés et les métadonnées Git.

```text
target/
.git/
build-metadata.json
release-*.env
```

Placez le `Dockerfile` dans le même répertoire. La première étape construit le JAR avec Maven. L’étape d’exécution copie uniquement ce JAR. Le processus s’exécute avec l’UID et le GID `10001`. Si votre application écrit des fichiers en production, accordez à ces identifiants l’accès en écriture aux répertoires ou volumes nécessaires. [Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

```dockerfile
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY src ./src
RUN mvn -B verify

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build /src/target/app.jar /app/app.jar
USER 10001:10001
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

## Pousser l’image au registre et enregistrer son digest

Exécutez les commandes dans la CI ou sur une machine de build équipée de Buildx et de `jq`. Remplacez `ghcr.io/example/spring-app` par votre chemin dans le registre et utilisez des identifiants disposant d’un accès en écriture. L’hôte Linux cible est ici en x86-64, d’où `linux/amd64`. Pour un hôte ARM64, indiquez `linux/arm64`. Le bloc s’arrête si l’envoi de l’image ou la lecture du digest échoue. [Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

```bash
(
  set -e
  IMAGE_REPO=ghcr.io/example/spring-app
  VERSION=1.0.0

  docker buildx build \
    --platform linux/amd64 \
    --tag "$IMAGE_REPO:$VERSION" \
    --metadata-file build-metadata.json \
    --push .

  DIGEST=$(jq -er '."containerimage.digest"' build-metadata.json)
  printf 'APP_IMAGE=%s@%s\n' "$IMAGE_REPO" "$DIGEST" > "release-$VERSION.env"
)
```

Le tag `1.0.0` permet de retrouver la version. Le déploiement utilise la référence `APP_IMAGE=registry-path@sha256:…` inscrite dans `release-1.0.0.env`. Conservez le fichier de la dernière version fonctionnelle ainsi que l’image correspondante dans le registre, pour que l’hôte puisse encore la récupérer. [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Déployer sur l’hôte Linux et vérifier les réponses

Placez `compose.yaml` et les fichiers de version dans le même répertoire de déploiement sur le serveur. Si l’image est privée, attribuez au serveur des identifiants de registre en lecture seule. Conservez les identifiants d’écriture du côté du build et injectez les secrets applicatifs via le système de gestion des secrets du serveur.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

Exécutez les commandes dans le même répertoire et le même projet Compose. `unset APP_IMAGE` empêche la variable du shell de prendre le pas sur la valeur du fichier de version. Vérifiez que `config --images` affiche le digest prévu, puis utilisez le même fichier pour récupérer l’image et remplacer le service. Si vous lancez les commandes une par une, arrêtez-vous dès qu’une étape échoue. [Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env pull app
  docker compose --env-file release-1.0.0.env up -d --no-build app
)
```

Relancez la requête de santé pendant le démarrage de l’application. Vérifiez que les réponses sont respectivement `{"status":"UP"}` et `spring-deploy-demo`. Si le démarrage ou l’une des réponses diffère de ce qui est attendu, consultez les journaux de démarrage avec `docker compose --env-file release-1.0.0.env logs --tail=100 app`.

```bash
(
  set -e
  curl -fsS --retry 12 --retry-delay 2 --retry-max-time 30 --retry-connrefused \
    --max-time 5 http://127.0.0.1:8080/actuator/health
  printf '\n'
  curl -fsS --max-time 5 http://127.0.0.1:8080/
  printf '\n'
)
```

Le port est publié sur `127.0.0.1:8080` sur l’hôte. Avec Docker Engine avant la version 28.0.0, les hôtes du même réseau de couche 2 peuvent également atteindre les ports publiés sur localhost. Pour un service public, vérifiez aussi la réponse d’une URL externe représentative via le proxy inverse. [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## Revenir au dernier digest fonctionnel

Si `release-0.9.0.env` correspond à la dernière version fonctionnelle, lancez les commandes ci-dessous dans le même répertoire et le même projet. Après le démarrage, vérifiez de nouveau les deux réponses et, pour un service public, la route via le proxy. Le remplacement d’un conteneur sur un hôte unique peut provoquer une brève interruption.

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env pull app
  docker compose --env-file release-0.9.0.env up -d --no-build app
)
```

Après le retour à l’image précédente, le schéma et les données de la base restent dans leur état courant. Avant le déploiement, vérifiez que l’ancienne application peut lire et écrire dans la base migrée. Si des données doivent être restaurées, utilisez la procédure de restauration propre à la base. [Exercice de retour arrière avec Spring Boot et PostgreSQL](/fr/posts/2026-11-29-spring-postgres-rollback/)

## Vérifications effectuées

Le 1er décembre (heure de Corée), `mvn -q -B verify` a réussi sur macOS ARM64 avec Zulu Java 21.0.1, Maven 3.9.5 et Spring Boot 3.5.16. L’exemple ne contenait aucun test applicatif. Après le lancement du fichier exécutable `target/app.jar` dans une JVM locale, le contrôle de santé a renvoyé `{"status":"UP"}` et `GET /` a renvoyé `spring-deploy-demo`. La commande `config` de Compose 2.20.2-desktop.1 a résolu le digest d’exemple et le mappage de port. Docker CLI 24.0.5 n’a pas pu joindre le moteur. Le build et l’exécution de l’image, l’envoi au registre, le déploiement à distance et le retour arrière sont présentés sous forme de procédure.
