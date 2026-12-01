---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "ru",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Развёртывание Spring Boot с Docker — от сборки JAR до отката образа",
  "description": "Соберите существующее приложение Spring Boot с Maven, разверните его на одном хосте Linux по дайджесту образа и при необходимости вернитесь к предыдущей версии.",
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
  "reviewScope": "Проверена официальная документация Spring Boot, Docker и GitHub. На macOS ARM64 проверены упаковка Maven, исполняемый JAR, оба HTTP-ответа и то, как Compose определяет образ и порт.",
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

Чтобы развернуть приложение Spring Boot с Docker, запишите дайджест образа, который сборочный хост отправил в реестр, и используйте этот дайджест на сервере. Если ответы не прошли проверку, примените последний рабочий дайджест в том же проекте Compose, чтобы вернуть прежний образ. Руководство рассчитано на существующее Maven-приложение на Java 21 и Spring Boot 3.5.16 и один Linux-хост с Docker Engine и Compose.

![Maven проверяет исходники и создаёт исполняемый JAR. Соберите и отправьте образ в реестр, запишите дайджест и разверните образ через Compose. Проверьте состояние приложения и его маршрут. При сбое примените последний рабочий дайджест и повторите проверки.](/assets/img/architecture/spring-boot-docker-deploy-ru.svg)

Для нового и предыдущего образов используются одни и те же команды Compose и проверки ответов.

## Соберите исполняемый JAR с Maven

Объявите `spring-boot-starter-web`, `spring-boot-starter-actuator` и `spring-boot-maven-plugin` в существующем `pom.xml`. Внутри `<build>` укажите `<finalName>app</finalName>`. В `spring-boot-starter-parent` выполнение `repackage` уже настроено. При использовании другого родительского POM явно добавьте цель `repackage` в раздел `<executions>` плагина. Команда `mvn -B verify` в корне проекта выполнит настроенные проверки и упаковку и создаст исполняемый `target/app.jar`. [Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

Минимальный пример можно положить в `src/main/java/example/deploy/DeployDemoApplication.java`. В существующем приложении используйте его точку входа и типичный рабочий маршрут. В примере `GET /` возвращает `spring-deploy-demo`, а настройки Actuator по умолчанию предоставляют `/actuator/health`. [Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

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

## Разделите сборку и запуск в Dockerfile

Поместите этот `.dockerignore` в корень проекта, чтобы исключить из контекста сборки её артефакты и метаданные Git.

```text
target/
.git/
build-metadata.json
release-*.env
```

В том же каталоге создайте `Dockerfile`. На первом этапе Maven собирает JAR. В среду выполнения копируется только этот JAR. Приложение запускается с UID и GID `10001`. Если рабочее приложение пишет файлы, выдайте этим идентификаторам права на запись в нужные каталоги или тома. [Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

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

## Отправьте образ в реестр и запишите дайджест

Запустите команды в CI или на сборочном хосте с Buildx и `jq`. Замените `ghcr.io/example/spring-app` своим путём в реестре и используйте учётные данные с правом записи. В примере целевой Linux-хост использует архитектуру x86-64, поэтому сборка выполняется для `linux/amd64`. Для ARM64 укажите `linux/arm64`. Если отправка образа или чтение дайджеста завершится ошибкой, выполнение блока остановится. [Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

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

Тег `1.0.0` помогает найти выпуск. При развёртывании используется ссылка `APP_IMAGE=registry-path@sha256:…` из файла `release-1.0.0.env`. Сохраните файл последнего рабочего выпуска и соответствующий образ в реестре, чтобы сервер мог по-прежнему его получить. [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Разверните приложение на Linux и проверьте ответы

Поместите `compose.yaml` и файлы выпусков в один каталог развёртывания на сервере. Для закрытого образа используйте на сервере учётные данные реестра с доступом только на чтение. Учётные данные для записи оставьте на стороне сборки, а секреты приложения передавайте через серверную систему управления секретами.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

Запускайте команды в одном каталоге и проекте Compose. Команда `unset APP_IMAGE` убирает переменную оболочки, которая иначе перекрыла бы значение из файла выпуска. Убедитесь, что `config --images` выводит нужный дайджест, затем получите образ с тем же файлом выпуска и замените сервис. Если запускаете команды по одной, остановитесь при первой ошибке. [Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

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

Повторяйте запрос состояния, пока приложение запускается. Проверьте, что ответы содержат соответственно `{"status":"UP"}` и `spring-deploy-demo`. Если запуск или ответы отличаются от ожидаемых, посмотрите журнал запуска командой `docker compose --env-file release-1.0.0.env logs --tail=100 app`.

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

Порт публикуется на адресе хоста `127.0.0.1:8080`. В Docker Engine до версии 28.0.0 к портам, опубликованным на localhost, могут подключаться и другие хосты в той же сети второго уровня. Если сервис общедоступный, проверьте ответ по типовому внешнему URL через обратный прокси. [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## Вернитесь к последнему рабочему дайджесту

Если последний рабочий выпуск указан в `release-0.9.0.env`, выполните следующие команды в том же каталоге и проекте. После запуска снова проверьте оба ответа, а для общедоступного сервиса повторите проверку через прокси. При замене контейнера на одном хосте возможен короткий перерыв.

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

После отката образа схема и данные БД остаются в текущем состоянии. Перед развёртыванием убедитесь, что предыдущая версия приложения может читать и писать в БД после миграции. Для восстановления данных используйте отдельную процедуру восстановления БД. [Практика отката Spring Boot с PostgreSQL](/ru/posts/2026-11-29-spring-postgres-rollback/)

## Что проверено запуском

1 декабря по корейскому времени команда `mvn -q -B verify` успешно отработала на macOS ARM64 с Zulu Java 21.0.1, Maven 3.9.5 и Spring Boot 3.5.16. Тестов приложения в примере не было. Исполняемый `target/app.jar` запустили в локальной JVM и получили `{"status":"UP"}` при проверке состояния и `spring-deploy-demo` для `GET /`. Команда `config` в Compose 2.20.2-desktop.1 разрешила дайджест и сопоставление портов из примера. Docker CLI 24.0.5 не смог подключиться к движку. Сборка и запуск образа, отправка в реестр, удалённое развёртывание и откат описаны как порядок действий.
