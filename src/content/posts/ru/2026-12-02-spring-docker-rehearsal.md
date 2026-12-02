---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "ru",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Репетиция деплоя на Linux с Docker — от замены образа Spring Boot до отката",
  "description": "Потренируйтесь заменять и откатывать образ Spring Boot по дайджесту в Docker Desktop, а затем проверьте запуск через systemd на отдельной Linux-ВМ.",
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
  "reviewScope": "На macOS ARM64 проверены конфигурация Compose и ошибка при отсутствии обязательной переменной. Шаги с Docker Engine и systemd приведены как инструкция.",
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

В Linux-VM Docker Desktop отрепетируйте замену и откат образа Spring Boot в одном проекте Compose, используя дайджесты двух образов из локального реестра. На каждом шаге `0.9.0 → 1.0.0 → 0.9.0` Actuator должен сообщить `UP`, а приложение — вернуть точную версию. На macOS ARM64 проверили конфигурацию Compose. Запуск после перезагрузки проверьте на отдельной Linux-VM, а реальный TLS и внешние сервисы — в среде staging. Подготовьте Java 21, Maven, Actuator и многоэтапный Dockerfile по [предыдущего примера деплоя Spring Boot](/ru/posts/2026-12-01-spring-boot-docker-deploy/).

![Собрать образы двух версий и отправить их в локальный реестр. Записать дайджесты, выполнить Compose pull и up, проверить состояние и версию. После замены повторить с прежним дайджестом.](/assets/img/architecture/spring-docker-rehearsal-ru.svg)

Первые три шага схемы выполняются для каждого релиза. Если замена не удалась, повторите проверку с последним рабочим дайджестом. После успешной замены тоже вернитесь к прежней версии, чтобы отрепетировать восстановление.

## Что проверять в каждой среде

| Среда | Что проверять |
| --- | --- |
| Linux-ВМ в Docker Desktop | Сборка Linux-образа, публикация портов, отправка и загрузка через локальный реестр, замена и откат в Compose |
| Отдельная Linux-ВМ | Архитектура процессора в рабочей среде, запуск через systemd, владельцы и права файлов, межсетевой экран, прокси |
| Предпродакшен | Реальные TLS и домен, права на закрытый реестр, доступ к внешним сервисам, управляемая база данных |

Docker Desktop запускает движок внутри Linux-ВМ и перенаправляет ей трафик с опубликованных портов хоста. Если в рабочей среде используется x86-64, проверьте образ `linux/amd64` и его запуск на этой архитектуре, даже если сборка на ARM64 Mac прошла успешно. [Сеть Docker Desktop](https://docs.docker.com/desktop/features/networking/) · [Мультиплатформенные сборки](https://docs.docker.com/build/building/multi-platform/)

## Вернуть версию релиза в ответе

Замените метод `home()` в `DeployDemoApplication` из предыдущей статьи. Оставьте существующий импорт `GetMapping` и настройки Actuator.

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Добавьте эти строки после последнего `FROM` в этап выполнения Dockerfile. Значение, заданное при сборке, станет переменной окружения контейнера.

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## Отправить две версии в локальный реестр

Понадобятся Bash, Docker CLI и Compose, `curl` и `jq`. Выполняйте блоки по порядку из корня проекта. Убедитесь, что текущий контекст указывает на Docker Desktop на этом компьютере, движок доступен, порты `5500` и `18080` свободны, а имена реестра и проекта Compose не заняты. Этот HTTP-реестр предназначен только для личных тестовых образов.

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

В версиях Docker Engine до 28.0.0 хосты в том же сегменте L2 могут обращаться к портам, опубликованным на localhost. Для репетиции на таких версиях используйте доверенную изолированную сеть. Рабочему реестру нужны TLS и контроль доступа. [Публикация портов Docker](https://docs.docker.com/engine/network/port-publishing/) · [Развёртывание реестра CNCF Distribution](https://distribution.github.io/distribution/about/deploying/)

Возьмите дайджест тега из вывода push и проверьте, что после `sha256:` ровно 64 шестнадцатеричных символа в нижнем регистре. Блок прервётся при ошибке сборки, отправки или проверки дайджеста. В каждом файле релиза `APP_IMAGE` имеет вид `repo@sha256:…`. [Загрузка образа по дайджесту](https://docs.docker.com/reference/cli/docker/image/pull/)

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

## Замена и откат в одном проекте Compose

Сохраните `compose.yaml` в корне проекта. Значение `APP_IMAGE` обязательно. Порт приложения публикуется на хосте по адресу `127.0.0.1:18080`.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

Выполните этот блок Bash в том же каталоге. Он сбрасывает унаследованную переменную `APP_IMAGE`, чтобы взять значение из соответствующего `--env-file`, и каждый раз выводит ссылку командой `config --images`. Команда `up` выполняется после успешного `pull app`. При ошибке в блоке выясните причину перед переходом к следующему. [Приоритет переменных в Compose](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

Начинать проверки можно в течение 30 секунд после запуска. Каждый HTTP-запрос ограничен двумя секундами. Для успеха `/actuator/health` должен вернуть `status` со значением `UP`, а тело ответа на `/` должно точно совпасть со строкой версии. При сбое `up` или проверки ответа блок выводит журнал приложения. При сбое новой версии он пытается восстановить прежнюю и завершает работу с ошибкой.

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

При трёх успешных проверках ожидается такой порядок ответов с версиями.

```text
0.9.0
1.0.0
0.9.0
```

Замена единственного контейнера может ненадолго прервать работу сервиса. Откат образа сохраняет текущую схему и данные базы. Отдельно проверьте, что прежнее приложение может читать и записывать данные после миграции схемы. [Репетиция отката Spring Boot и PostgreSQL](/ru/posts/2026-11-29-spring-postgres-rollback/)

После репетиции удалите созданный проект Compose, контейнер реестра и его анонимные тома. Файлы релизов и кешированные образы остаются для проверки.

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## Проверить запуск через systemctl на отдельной Linux-ВМ

На отдельной тестовой ВМ с systemd используйте `docker.service` rootful Docker Engine и плагин Compose. Поместите тот же `compose.yaml` и файл `release-current.env` с последней проверенной ссылкой на образ в `/opt/spring-rehearsal`. Адрес `127.0.0.1` внутри ВМ указывает на саму ВМ. Имя хоста, порт и репозиторий в ссылке должны соответствовать реестру, доступному из ВМ. Используйте проверенный дайджест из этого реестра и образ для архитектуры ВМ. Для закрытого образа дайте права на чтение администратору, запускающему pull.

Проверьте абсолютный путь к Docker. Если он отличается от `/usr/bin/docker`, измените команды ниже и оба пути к исполняемому файлу в юните. Сверьте дайджест в файле и заранее загрузите образ в rootful-движок.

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

Сохраните следующее содержимое в `/etc/systemd/system/spring-rehearsal.service`. Юнит запускает локально доступный образ после старта службы Docker. При загрузке pull пропускается, чтобы не ждать подключения к реестру, аутентификации и загрузки. Поэтому образ с указанным дайджестом должен уже находиться в движке. [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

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

Проверьте и зарегистрируйте юнит. Выполните приведённые ниже проверки состояния и HTTP до перезагрузки тестовой ВМ и повторите их после запуска.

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

После переподключения посмотрите состояние и журнал текущей загрузки, затем выполните HTTP-проверки. Пример предполагает, что `release-current.env` указывает на проверенный образ `0.9.0`. Состояние `active (exited)` означает, что команда запуска завершилась успешно. Постоянный мониторинг и проверка состояния приложения выполняются отдельно.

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

## Что удалось проверить

На macOS ARM64 Docker CLI 24.0.5 не подключился к движку `desktop-linux`. При проверке Compose v2.20.2-desktop.1 обработал два тестовых дайджеста и проброс порта `18080:8080`, а конфигурацию без обязательного значения `APP_IMAGE` отклонил. Сборка образов, отправка в реестр, замена и откат контейнера, регистрация юнита systemd и перезагрузка ВМ не выполнялись.
