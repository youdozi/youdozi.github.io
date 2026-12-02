---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "es",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Ensayar un despliegue en Linux con Docker — del reemplazo de una imagen Spring Boot a la reversión",
  "description": "Practica cómo sustituir y revertir una imagen Spring Boot por digest en Docker Desktop y comprueba el arranque con systemd en una VM Linux aparte.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "deployment",
    "rollback",
    "systemd"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Se comprobó la configuración de Compose y el error por variable ausente en macOS ARM64. Los pasos de Docker Engine y systemd se presentan para el ensayo.",
  "reviewSources": [
    "https://docs.docker.com/desktop/features/networking/",
    "https://docs.docker.com/build/building/multi-platform/",
    "https://docs.docker.com/engine/network/port-publishing/",
    "https://distribution.github.io/distribution/about/deploying/",
    "https://docs.docker.com/reference/cli/docker/image/pull/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Ensaya en la VM Linux de Docker Desktop la sustitución y la reversión de una imagen de Spring Boot en el mismo proyecto de Compose con los digests de dos imágenes subidas a un registro local. El ensayo pasa si Actuator informa de `UP` y la aplicación devuelve la versión exacta en cada paso de `0.9.0 → 1.0.0 → 0.9.0`. La comprobación realizada cubrió la configuración de Compose en macOS ARM64. Comprueba el arranque tras reiniciar en una VM Linux aparte, y el TLS real y los servicios externos en preproducción. Prepara Java 21, Maven, Actuator y el Dockerfile multietapa con el [ejemplo anterior de despliegue de Spring Boot](/es/posts/2026-12-01-spring-boot-docker-deploy/).

![Construir las imágenes de dos versiones y subirlas al registro local. Guardar los digests de la subida, ejecutar Compose pull y up y comprobar el estado y la versión. Tras el reemplazo, repetir con el digest anterior.](/assets/img/architecture/spring-docker-rehearsal-es.svg)

Los tres primeros pasos del diagrama se aplican a cada versión. Si el reemplazo falla, repite las comprobaciones con el último digest que funcionaba. Si sale bien, vuelve igualmente a la versión anterior al final para ensayar la recuperación.

## Qué comprobar en cada entorno

| Entorno | Qué comprobar |
| --- | --- |
| VM Linux de Docker Desktop | Construcción de imágenes Linux, publicación de puertos, subida y descarga con el registro local, reemplazo y reversión con Compose |
| VM Linux aparte | Arquitectura de CPU de producción, arranque con systemd, propietarios y permisos de archivos, cortafuegos, proxy |
| Preproducción | TLS y dominio reales, permisos del registro privado, conexión a servicios externos, base de datos gestionada |

Docker Desktop ejecuta el motor en una VM Linux y reenvía a esa VM el tráfico recibido en los puertos publicados del host. Si producción usa x86-64, comprueba la imagen `linux/amd64` y su arranque en esa arquitectura aunque la compilación funcione en un Mac ARM64. [Red de Docker Desktop](https://docs.docker.com/desktop/features/networking/) · [Construcción multiplataforma](https://docs.docker.com/build/building/multi-platform/)

## Devolver la versión en la respuesta de la aplicación

Sustituye `home()` en `DeployDemoApplication` del artículo anterior. Conserva la importación de `GetMapping` y la configuración de Actuator.

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Añade estas líneas a la etapa de ejecución del Dockerfile, después del último `FROM`. El valor pasado durante la construcción se convierte en una variable de entorno del contenedor.

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## Subir dos versiones a un registro local

Necesitas Bash, la CLI de Docker y Compose, `curl` y `jq`. Ejecuta los bloques en orden desde la raíz del proyecto. Comprueba que el contexto actual apunta al Docker Desktop de este equipo, que el motor responde y que están libres los puertos `5500` y `18080` y los nombres del registro y del proyecto Compose. Usa este registro HTTP solo para imágenes de pruebas personales.

```bash
(
  set -e
  docker context show
  docker info --format '{{.OSType}}/{{.Architecture}}'
  docker run -d --name spring-rehearsal-registry \
    -p 127.0.0.1:5500:5000 registry:3
  curl -fsS --retry 10 --retry-delay 1 --retry-connrefused \
    --retry-max-time 15 --max-time 2 http://127.0.0.1:5500/v2/
)
```

En Docker Engine anterior a 28.0.0, otros hosts de la misma red de capa 2 pueden acceder a puertos publicados en localhost. Con esas versiones realiza el ensayo en una red aislada de confianza. Un registro real necesita TLS y control de acceso. [Publicación de puertos de Docker](https://docs.docker.com/engine/network/port-publishing/) · [Desplegar un registro de CNCF Distribution](https://distribution.github.io/distribution/about/deploying/)

Extrae el digest de la etiqueta de la salida de la subida y comprueba que tras `sha256:` aparecen exactamente 64 caracteres hexadecimales en minúscula. El bloque se detiene si falla la construcción, la subida o la validación del digest. Cada archivo de versión registra `APP_IMAGE` con la forma `repo@sha256:…`. [Descargar una imagen por digest](https://docs.docker.com/reference/cli/docker/image/pull/)

```bash
(
  set -euo pipefail
  repo=127.0.0.1:5500/spring-app

  for release in 0.9.0 1.0.0; do
    tag="$repo:$release"
    docker build --build-arg "APP_RELEASE=$release" -t "$tag" .
    push_output=$(docker push "$tag")
    printf '%s\n' "$push_output"

    digest=$(printf '%s\n' "$push_output" |
      awk -v tag="$release:" '$1 == tag && $2 == "digest:" {print $3}')
    if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
      printf 'Missing or invalid push digest for %s\n' "$tag" >&2
      exit 1
    fi
    printf 'APP_IMAGE=%s@%s\n' "$repo" "$digest" > "release-$release.env"
  done
)
```

## Reemplazar y revertir en el mismo proyecto Compose

Guarda `compose.yaml` en la raíz del proyecto. `APP_IMAGE` es obligatorio y el puerto de la aplicación se publica en `127.0.0.1:18080` en el host.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

Ejecuta este bloque Bash en el mismo directorio. Elimina el valor heredado de `APP_IMAGE` para tomar el de cada `--env-file` y muestra la referencia con `config --images` en cada paso. Ejecuta `up` después de un `pull app` correcto. Si un bloque falla, investiga el motivo antes de pasar al siguiente. [Prioridad de variables de Compose](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

Tras el arranque, el bloque puede iniciar comprobaciones durante 30 segundos, con un máximo de dos segundos por solicitud HTTP. Para superarlas, el `status` de `/actuator/health` debe ser `UP` y el cuerpo de `/` debe coincidir exactamente con la cadena de versión. Si `up` o la comprobación de respuestas falla, el bloque muestra los registros de la aplicación. Si la versión nueva falla, intenta restaurar la anterior y termina con un estado de error.

```bash
(
  set -euo pipefail
  unset APP_IMAGE
  base=http://127.0.0.1:18080

  deploy() {
    local release=$1
    local -a compose=(docker compose -p spring-rehearsal
      --env-file "release-$release.env")
    local deadline

    "${compose[@]}" config --images || return 1
    "${compose[@]}" pull app || return 1
    if ! "${compose[@]}" up -d --no-build --pull never app; then
      "${compose[@]}" logs --tail=100 app
      return 1
    fi

    deadline=$((SECONDS + 30))
    while (( SECONDS < deadline )); do
      if curl -fs --max-time 2 "$base/actuator/health" |
          jq -e '.status == "UP"' >/dev/null &&
         curl -fs --max-time 2 "$base/" |
          jq -eRs --arg release "$release" '. == $release' >/dev/null; then
        printf '%s\n' "$release"
        return 0
      fi
      sleep 1
    done
    printf 'Health or release check failed for %s\n' "$release" >&2
    "${compose[@]}" logs --tail=100 app
    return 1
  }

  deploy 0.9.0
  if ! deploy 1.0.0; then
    deploy 0.9.0
    exit 1
  fi
  deploy 0.9.0
)
```

Si las tres comprobaciones pasan, este es el orden esperado de las versiones devueltas.

```text
0.9.0
1.0.0
0.9.0
```

El reemplazo de un solo contenedor puede interrumpir brevemente el servicio. Revertir la imagen mantiene el esquema y los datos actuales de la base de datos. Comprueba por separado si la aplicación anterior puede leer y escribir con el esquema migrado. [Ensayo de reversión con Spring Boot y PostgreSQL](/es/posts/2026-11-29-spring-postgres-rollback/)

Al terminar, elimina el proyecto Compose creado, el contenedor del registro y sus volúmenes anónimos. Los archivos de versión y las imágenes en caché quedan disponibles para consultarlos.

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## Verificar el arranque con systemctl en una VM Linux aparte

Usa una VM de pruebas independiente con systemd, el servicio `docker.service` de Docker Engine en modo rootful y el complemento Compose. Pon el mismo `compose.yaml` y un `release-current.env` con la última referencia de imagen verificada en `/opt/spring-rehearsal`. `127.0.0.1` apunta a la propia VM. El host, el puerto y el repositorio de la referencia deben coincidir con un registro accesible desde la VM. Usa un digest verificado que sirva ese registro y una imagen compatible con la arquitectura de la VM. En el caso de una imagen privada, concede permiso de lectura a la cuenta administradora que ejecutará la descarga.

Comprueba la ruta absoluta de Docker. Si no es `/usr/bin/docker`, ajusta los comandos siguientes y ambas rutas de ejecución de la unidad. Revisa el digest guardado y descarga la imagen de antemano en el motor rootful.

```bash
(
  set -e
  command -v docker
  cd /opt/spring-rehearsal
  sudo /usr/bin/docker compose version
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env config --images
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env pull app
)
```

Guarda este contenido en `/etc/systemd/system/spring-rehearsal.service`. La unidad inicia la imagen almacenada localmente después de que arranque el servicio Docker. El arranque omite la descarga para evitar esperas de conexión al registro, autenticación y descarga. La imagen del digest especificado debe estar ya en el motor. [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

```ini
[Unit]
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/spring-rehearsal
ExecStart=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env up -d --no-build --pull never app
ExecStop=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env stop app

[Install]
WantedBy=multi-user.target
```

Verifica y registra la unidad. Ejecuta las comprobaciones de estado y de respuestas HTTP que aparecen a continuación antes de reiniciar la VM de pruebas y repítelas después del arranque.

```bash
(
  set -e
  sudo systemd-analyze verify /etc/systemd/system/spring-rehearsal.service
  sudo systemctl daemon-reload
  sudo systemctl enable --now spring-rehearsal.service
)
```

```bash
sudo systemctl reboot
```

Vuelve a conectarte, consulta el estado y el diario del arranque actual y ejecuta las comprobaciones HTTP. El ejemplo supone que `release-current.env` apunta a la imagen verificada de `0.9.0`. `active (exited)` indica que el comando de inicio terminó correctamente. La supervisión continua y las comprobaciones de salud de la aplicación se realizan por separado.

```bash
sudo systemctl status spring-rehearsal.service --no-pager
sudo journalctl -b -u spring-rehearsal.service --no-pager

(
  set -euo pipefail
  expected=0.9.0
  base=http://127.0.0.1:18080
  deadline=$((SECONDS + 30))
  while (( SECONDS < deadline )); do
    if curl -fs --max-time 2 "$base/actuator/health" |
        jq -e '.status == "UP"' >/dev/null &&
       curl -fs --max-time 2 "$base/" |
        jq -eRs --arg release "$expected" '. == $release' >/dev/null; then
      printf '%s\n' "$expected"
      exit 0
    fi
    sleep 1
  done
  exit 1
)
```

## Qué se comprobó

En macOS ARM64, la CLI de Docker 24.0.5 no pudo conectarse al motor `desktop-linux`. Compose v2.20.2-desktop.1 resolvió dos digests ficticios y el mapeo de puertos `18080:8080` y rechazó la configuración sin el valor obligatorio `APP_IMAGE`. No se ejecutaron la construcción de imágenes, la subida al registro, el reemplazo y la reversión del contenedor, el registro de la unidad systemd ni el reinicio de la VM.
