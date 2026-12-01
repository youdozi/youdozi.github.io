---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "es",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Desplegar Spring Boot con Docker — de la compilación del JAR a la reversión de la imagen",
  "description": "Compila una aplicación Spring Boot existente con Maven, despliégala por digest de imagen en un host Linux y vuelve a la versión anterior si hace falta.",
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
  "reviewScope": "Se contrastó la documentación oficial de Spring Boot, Docker y GitHub. En macOS ARM64 se comprobaron el empaquetado con Maven, el JAR ejecutable, las dos respuestas HTTP y la resolución de la imagen y el puerto en Compose.",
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

Para desplegar una aplicación Spring Boot con Docker, registra el digest de la imagen que publicó la máquina de compilación y úsalo en el servidor. Si las comprobaciones de las respuestas fallan, vuelve a aplicar el último digest que funcionaba en el mismo proyecto Compose para recuperar la imagen anterior. Esta guía parte de una aplicación Maven existente con Java 21 y Spring Boot 3.5.16, y de un único host Linux con Docker Engine y Compose.

![Maven verifica el código y crea un JAR ejecutable. Compila y publica la imagen, registra su digest y despliégala con Compose. Comprueba el estado y la ruta de la aplicación. Si algo falla, recupera el último digest que funcionaba y repite las comprobaciones.](/assets/img/architecture/spring-boot-docker-deploy-es.svg)

La imagen nueva y la anterior pasan por las mismas operaciones de Compose y comprobaciones de respuesta.

## Compila el JAR ejecutable con Maven

Declara `spring-boot-starter-web`, `spring-boot-starter-actuator` y `spring-boot-maven-plugin` en el `pom.xml` existente. Añade `<finalName>app</finalName>` dentro de `<build>`. El POM padre `spring-boot-starter-parent` ya configura la ejecución de `repackage`. Con otro POM padre, añade explícitamente el objetivo `repackage` en `<executions>` del complemento. Ejecuta `mvn -B verify` en la raíz del proyecto para realizar las comprobaciones configuradas, empaquetar la aplicación y generar el archivo ejecutable `target/app.jar`. [Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

Puedes poner este ejemplo mínimo en `src/main/java/example/deploy/DeployDemoApplication.java`. Para la aplicación existente, usa su punto de entrada y una ruta representativa. En el ejemplo, `GET /` devuelve `spring-deploy-demo` y la configuración predeterminada de Actuator proporciona `/actuator/health`. [Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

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

## Separa la compilación y la ejecución en el Dockerfile

Pon este archivo `.dockerignore` en la raíz del proyecto para excluir del contexto de compilación los artefactos generados y los metadatos de Git.

```text
target/
.git/
build-metadata.json
release-*.env
```

Coloca el `Dockerfile` en el mismo directorio. La primera etapa genera el JAR con Maven. La etapa de ejecución copia solo ese JAR. La aplicación se ejecuta con el UID y el GID `10001`. Si la aplicación de producción escribe archivos, concede a ese UID y GID acceso de escritura en los directorios o volúmenes correspondientes. [Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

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

## Publica la imagen en el registro y guarda su digest

Ejecuta estos comandos en CI o en una máquina de compilación con Buildx y `jq`. Sustituye `ghcr.io/example/spring-app` por la ruta de tu registro y usa credenciales con permisos de escritura para publicar la imagen. El host Linux de destino del ejemplo usa x86-64, por lo que se compila para `linux/amd64`. Para un host ARM64, especifica `linux/arm64`. El bloque se detiene si falla la publicación o la lectura del digest. [Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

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

La etiqueta `1.0.0` permite localizar la versión. Para desplegarla, usa la referencia `APP_IMAGE=registry-path@sha256:…` que se guarda en `release-1.0.0.env`. Conserva el archivo de la última versión que funcionaba y su imagen en el registro para que el host pueda seguir descargándola. [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Despliega en el host Linux y comprueba las respuestas

Pon `compose.yaml` y los archivos de versión en el mismo directorio de despliegue del servidor. Si la imagen es privada, usa en el servidor credenciales de solo lectura para el registro. Mantén las credenciales de escritura en la máquina de compilación e inyecta los secretos de la aplicación mediante el sistema de gestión de secretos del servidor.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

Ejecuta los comandos en el mismo directorio y proyecto Compose. `unset APP_IMAGE` evita que una variable del shell prevalezca sobre el archivo de versión. Comprueba que `config --images` muestra el digest previsto y usa después el mismo archivo para descargar la imagen y sustituir el servicio. Si ejecutas cada comando por separado, detente cuando falle un paso. [Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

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

Reintenta la solicitud de estado mientras arranca la aplicación. Comprueba que las dos respuestas sean `{"status":"UP"}` y `spring-deploy-demo`, respectivamente. Si falla el arranque o alguna respuesta difiere de la esperada, consulta los registros de inicio con `docker compose --env-file release-1.0.0.env logs --tail=100 app`.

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

El puerto se publica en `127.0.0.1:8080` del host. En versiones de Docker Engine anteriores a la 28.0.0, otros hosts de la misma red de capa 2 también pueden acceder a los puertos publicados en localhost. Si el servicio es público, comprueba también la respuesta de una URL externa representativa a través del proxy inverso. [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## Recupera el último digest que funcionaba

Si `release-0.9.0.env` corresponde a la última versión que funcionaba, ejecuta los siguientes comandos en el mismo directorio y proyecto. Tras el arranque, comprueba otra vez las dos respuestas. Si el servicio es público, repite la comprobación a través del proxy. Sustituir un contenedor en un solo host puede provocar una breve interrupción.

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

Al revertir la imagen, el esquema y los datos de la base conservan su estado actual. Antes del despliegue, comprueba que la aplicación anterior pueda leer y escribir en la base de datos migrada. Si necesitas restaurar datos, utiliza el procedimiento de recuperación específico de la base de datos. [Ejercicio de reversión con Spring Boot y PostgreSQL](/es/posts/2026-11-29-spring-postgres-rollback/)

## Qué se comprobó mediante ejecución

El 1 de diciembre, hora de Corea, `mvn -q -B verify` se completó correctamente en macOS ARM64 con Zulu Java 21.0.1, Maven 3.9.5 y Spring Boot 3.5.16. El ejemplo no contenía pruebas de aplicación. Se ejecutó `target/app.jar` en una JVM local y se obtuvieron `{"status":"UP"}` en la comprobación de estado y `spring-deploy-demo` en `GET /`. `config` de Compose 2.20.2-desktop.1 resolvió el digest y el mapeo de puertos de ejemplo. Docker CLI 24.0.5 no pudo conectarse al motor. La compilación y ejecución de la imagen, su publicación en el registro y el despliegue y la reversión remotos se presentan como procedimientos.
