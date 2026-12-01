---
{
  "title": "Как пользоваться Trivy — проверка Dockerfile, сканирование образов и создание SBOM",
  "description": "Проверяйте исходный код и конфигурацию в pull request, а перед развёртыванием сканируйте итоговый образ и создавайте его SBOM.",
  "language": "ru",
  "translationKey": "2026-12-01-trivy-security-guide",
  "routeSlug": "2026-12-01-trivy-security-guide",
  "kind": "post",
  "publishedAt": "2026-12-01T17:42:50+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "ci-cd"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Сверены официальные документы. Проверка учебного Dockerfile, сканирование публичного образа Alpine и создание SBOM выполнены на macOS ARM64. Для примера CI проверен синтаксис команд оболочки.",
  "reviewSources": [
    "https://trivy.dev/docs/latest/getting-started/installation/",
    "https://trivy.dev/docs/latest/guide/target/filesystem/",
    "https://trivy.dev/docs/latest/guide/target/container_image/",
    "https://trivy.dev/docs/latest/guide/configuration/others/",
    "https://trivy.dev/docs/latest/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/",
    "https://trivy.dev/docs/latest/guide/scanner/vulnerability/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2"
  ]
}
---

В pull request (PR) проверяйте исходный код и конфигурацию, а перед развёртыванием сканируйте образ, который действительно будете развёртывать. После исправления Dockerfile пакеты в собранном образе всё равно нужно проверить по самому образу. Из этого же образа можно сформировать перечень программных компонентов (SBOM).

![Сохраняйте результаты проверки кода и конфигурации PR в отчёт JSON. Отдельно фиксируйте уязвимости и SBOM итогового образа. В примере CI находки HIGH и CRITICAL определяют, можно ли продолжить развёртывание.](/assets/img/architecture/trivy-security-guide-ru.svg)

## Как выбрать сканеры для цели проверки

| `--scanners` | Что проверяет | Что делать с результатом |
| --- | --- | --- |
| `vuln` | Известные уязвимости в зависимостях ОС и приложения | Проверьте установленную и исправленную версии и выясните, как была подключена зависимость. |
| `misconfig` | Конфигурация Dockerfile, Kubernetes и Terraform | Исправьте декларативный файл, в котором обнаружена проблема. |
| `secret` | Возможные ключи или токены | Если учётные данные настоящие, отзовите и перевыпустите их и определите масштаб утечки. |
| `license` | Лицензии пакетов и файлов | Сверьте их с политикой лицензирования команды. |

Сканеры по умолчанию зависят от цели проверки. Например, в стандартном формате вывода `fs` и `image` включают `vuln` и `secret`. Чтобы явно задать охват проверки, укажите `--scanners`. При сканировании файловой системы Trivy определяет зависимости, в частности, по поддерживаемым lock-файлам. [Сканирование файловой системы](https://trivy.dev/docs/latest/guide/target/filesystem/) · [Выбор сканеров](https://trivy.dev/docs/latest/guide/configuration/others/) · [Проверка уязвимостей](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Проверка конфигурации Dockerfile

Установите Trivy и начните работу в пустом учебном каталоге. Команды статически проверяют учебный Dockerfile и не требуют движка Docker. 2026-12-01 контрольная сумма SHA-256 файла из официального релиза совпала с опубликованной, а Trivy 0.76.2 был запущен на macOS ARM64. [Руководство по установке](https://trivy.dev/docs/latest/getting-started/installation/) · [Релиз Trivy 0.76.2](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

Для `USER root` Trivy выдал `DS-0002` (`HIGH`), а для отсутствующего `HEALTHCHECK` — `DS-0026` (`LOW`). Ограничьте результаты уровнями `HIGH,CRITICAL` и настройте код завершения `1` при обнаружении проблем этих уровней.

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

Первый вызов `echo $?` вывел `1`, после замены на `USER 65532:65532` — `0`. В последнем отчёте без фильтра осталась находка уровня `LOW`. Для реального приложения проверьте, что этот пользователь имеет доступ к нужным файлам и приложение запускается.

## 2. Сканирование итогового образа и создание SBOM

Получите из реестра публичный образ `alpine:3.22` и просканируйте вариант `linux/arm64`. Первая команда сохраняет отчёт об уязвимостях, вторая — SBOM в формате CycloneDX.

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

При запуске 2026-12-01 получены Alpine 3.22.8, 15 записей в отчёте об уязвимостях и 17 компонентов CycloneDX. Число 15 относится к записям отчёта. Уникальные CVE подсчитываются отдельно. Зафиксированный дайджест образа — `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`. При изменении тега или базы уязвимостей результат может измениться.

По умолчанию вывод CycloneDX содержит список компонентов. Чтобы добавить уязвимости, явно укажите `--scanners vuln`. Перед развёртыванием используйте дайджест образа, который будет развёрнут. Для мультиархитектурного образа проверяйте вариант целевой архитектуры. [Контейнерные образы](https://trivy.dev/docs/latest/guide/target/container_image/) · [SBOM в формате CycloneDX](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [Параметры команды image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. Отчёты и порог критичности в CI

В примере для CI запустите проверку PR из каталога с кодом, полученным из репозитория, чтобы создать отчёт JSON. Перед развёртыванием задайте в `IMAGE` URL или ссылку по дайджесту на нужный образ. Команды для Dockerfile, образа и SBOM выше выполнялись напрямую. Этот пример не настраивался и не запускался в CI.

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

Ограничьте доступ к отчёту JSON. В журналах CI различайте ошибки загрузки базы или доступа к реестру и результаты сканирования. Записывайте версию Trivy, время сканирования, дайджест образа и параметры.

`--ignore-unfixed` исключает из отображаемых результатов уязвимости без исправленной версии. При использовании этого параметра храните отдельно полный отчёт без фильтра. Для оставшихся записей назначьте ответственного и срок повторной проверки. [Настройка кода завершения](https://trivy.dev/docs/latest/guide/configuration/others/) · [Параметры команды image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)
