---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "de",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Spring Boot mit Docker bereitstellen – vom JAR-Build bis zum Image-Rollback",
  "description": "Eine vorhandene Spring-Boot-Anwendung mit Maven bauen, per Image-Digest auf einem Linux-Host bereitstellen und bei Bedarf zurückrollen.",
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
  "reviewScope": "Abgleich mit der offiziellen Dokumentation von Spring Boot, Docker und GitHub. Auf macOS ARM64 wurden die Maven-Paketierung, das ausführbare JAR, beide HTTP-Antworten und die Auflösung von Image und Port durch Compose geprüft.",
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

Für die Bereitstellung einer Spring-Boot-Anwendung mit Docker speichern Sie den Digest des Images, das der Build-Host in die Registry gepusht hat, und verwenden ihn auf dem Server. Schlägt die Prüfung der Antworten fehl, können Sie im selben Compose-Projekt den letzten funktionsfähigen Digest anwenden und so das vorherige Image wiederherstellen. Voraussetzung sind eine vorhandene Maven-Anwendung mit Java 21 und Spring Boot 3.5.16 sowie ein einzelner Linux-Host mit Docker Engine und Compose.

![Maven prüft den Quellcode und erzeugt ein ausführbares JAR. Das Image wird gebaut und gepusht, sein Digest gespeichert und mit Compose bereitgestellt. Health-Endpunkt und Anwendungsroute prüfen. Bei einem Fehler den letzten funktionsfähigen Digest wieder anwenden und erneut prüfen.](/assets/img/architecture/spring-boot-docker-deploy-de.svg)

Die Compose-Schritte und die Prüfung der Antworten sind für das neue und das vorherige Image gleich.

## Das ausführbare JAR mit Maven bauen

Deklarieren Sie `spring-boot-starter-web`, `spring-boot-starter-actuator` und `spring-boot-maven-plugin` in der vorhandenen `pom.xml`. Setzen Sie `<finalName>app</finalName>` in `<build>`. Mit `spring-boot-starter-parent` ist die Ausführung von `repackage` bereits konfiguriert. Bei einer anderen Eltern-POM fügen Sie das Ziel `repackage` explizit unter `<executions>` des Plug-ins hinzu. Führen Sie `mvn -B verify` im Projektstamm aus. Maven führt die konfigurierten Prüfungen und die Paketierung durch und erzeugt das ausführbare `target/app.jar`. [Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

Das Minimalbeispiel passt in `src/main/java/example/deploy/DeployDemoApplication.java`. Bei Ihrer vorhandenen Anwendung verwenden Sie deren Einstiegspunkt und eine typische Route. Im Beispiel gibt `GET /` den Text `spring-deploy-demo` zurück. Die Standardkonfiguration von Actuator stellt `/actuator/health` bereit. [Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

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

## Build und Laufzeit im Dockerfile trennen

Legen Sie diese `.dockerignore` im Projektstamm ab, damit Build-Artefakte und Git-Metadaten aus dem Build-Kontext ausgeschlossen bleiben.

```text
target/
.git/
build-metadata.json
release-*.env
```

Legen Sie das `Dockerfile` im selben Verzeichnis ab. Die erste Stufe baut das JAR mit Maven. Die Laufzeitstufe übernimmt nur das JAR. Die Anwendung läuft mit der UID und GID `10001`. Falls sie im Betrieb Dateien schreibt, richten Sie für diese UID und GID die nötigen Schreibrechte an den betreffenden Verzeichnissen oder Volumes ein. [Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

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

## Das Image in die Registry pushen und den Digest speichern

Führen Sie die Befehle in der CI oder auf einem Build-Host mit Buildx und `jq` aus. Ersetzen Sie `ghcr.io/example/spring-app` durch Ihren Registry-Pfad und verwenden Sie Zugangsdaten mit Schreibrechten. Der Linux-Zielhost im Beispiel nutzt x86-64, also wird für `linux/amd64` gebaut. Für einen ARM64-Host verwenden Sie `linux/arm64`. Schlägt der Push oder das Auslesen des Digests fehl, bricht der Befehlsblock ab. [Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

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

Der Tag `1.0.0` hilft beim Auffinden der Version. Zur Bereitstellung dient die Referenz `APP_IMAGE=registry-path@sha256:…` aus `release-1.0.0.env`. Bewahren Sie die letzte funktionsfähige Release-Datei auf und behalten Sie das zugehörige Image in der Registry, damit der Host es weiterhin abrufen kann. [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Auf dem Linux-Host bereitstellen und Antworten prüfen

Legen Sie `compose.yaml` und die Release-Dateien im selben Bereitstellungsverzeichnis auf dem Server ab. Verwenden Sie für ein privates Image auf dem Server Registry-Zugangsdaten mit reinen Leserechten. Die Schreibzugangsdaten bleiben auf der Build-Seite. Anwendungsgeheimnisse stellen Sie über die Geheimnisverwaltung des Servers bereit.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

Führen Sie die Befehle im selben Verzeichnis und Compose-Projekt aus. Mit `unset APP_IMAGE` verhindern Sie, dass eine Shell-Variable den Wert der Release-Datei überschreibt. Stellen Sie sicher, dass `config --images` den vorgesehenen Digest ausgibt. Rufen Sie dann das Image mit derselben Release-Datei ab und ersetzen Sie den Dienst. Bei einzelnen Aufrufen halten Sie bei jedem Fehler an. [Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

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

Wiederholen Sie die Health-Anfrage, während die Anwendung startet. Die Antworten sollen der Reihe nach `{"status":"UP"}` und `spring-deploy-demo` lauten. Treten beim Start oder bei den Antworten Abweichungen auf, prüfen Sie die Startprotokolle mit `docker compose --env-file release-1.0.0.env logs --tail=100 app`.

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

Der Port wird auf `127.0.0.1:8080` des Hosts veröffentlicht. Bei Docker Engine vor Version 28.0.0 können auch Hosts im selben Layer-2-Netz auf Ports zugreifen, die auf localhost veröffentlicht wurden. Bei einem öffentlichen Dienst prüfen Sie außerdem eine typische externe URL über den Reverse-Proxy. [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## Den letzten funktionsfähigen Digest wieder anwenden

Wenn `release-0.9.0.env` die letzte funktionsfähige Version enthält, führen Sie die folgenden Befehle im selben Verzeichnis und Projekt aus. Prüfen Sie nach dem Start erneut beide Antworten und bei öffentlichen Diensten auch die Route über den Proxy. Beim Austausch eines Containers auf einem einzelnen Host kann es zu einer kurzen Unterbrechung kommen.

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

Beim Image-Rollback bleiben Datenbankschema und Daten im aktuellen Zustand. Prüfen Sie vor der Bereitstellung, ob die vorherige Anwendung auf der migrierten Datenbank lesen und schreiben kann. Falls Daten wiederhergestellt werden müssen, nutzen Sie die gesonderte Wiederherstellung der Datenbank. [Rollback-Übung mit Spring Boot und PostgreSQL](/de/posts/2026-11-29-spring-postgres-rollback/)

## Was ausgeführt wurde

Am 1. Dezember (KST) lief `mvn -q -B verify` auf macOS ARM64 mit Zulu Java 21.0.1, Maven 3.9.5 und Spring Boot 3.5.16 erfolgreich durch. Das Beispiel enthielt keine Anwendungstests. Das ausführbare `target/app.jar` lief in einer lokalen JVM und lieferte `{"status":"UP"}` am Health-Endpunkt sowie `spring-deploy-demo` für `GET /`. `config` in Compose 2.20.2-desktop.1 löste den Beispiel-Digest und die Portzuordnung auf. Docker CLI 24.0.5 konnte keine Verbindung zur Engine herstellen. Image-Build und -Ausführung, Push in die Registry sowie Bereitstellung und Rollback auf einem entfernten Server sind hier als Ablauf dokumentiert.
