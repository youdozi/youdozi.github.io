---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "de",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Linux-Deployment mit Docker proben — vom Austausch des Spring-Boot-Images bis zum Rollback",
  "description": "In Docker Desktop ein Spring-Boot-Image per Digest austauschen und zurücksetzen. Anschließend den Start per systemd auf einer separaten Linux-VM prüfen.",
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
  "reviewScope": "Compose-Konfiguration und Fehler bei fehlender Pflichtvariable unter macOS ARM64 geprüft. Die Schritte mit Docker Engine und systemd sind Anleitungen für die Probe.",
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

Proben Sie in der Linux-VM von Docker Desktop den Austausch und Rollback eines Spring-Boot-Images im selben Compose-Projekt. Verwenden Sie die Digests zweier Images aus einer lokalen Registry. Die Probe gelingt, wenn Actuator in jedem Schritt von `0.9.0 → 1.0.0 → 0.9.0` den Status `UP` meldet und die App exakt die jeweilige Version zurückgibt. Auf macOS ARM64 wurde die Compose-Konfiguration geprüft. Der Start nach einem Neustart ist auf einer separaten Linux-VM zu prüfen, echtes TLS und externe Dienste in der Staging-Umgebung. Java 21, Maven, Actuator und das mehrstufige Dockerfile stammen aus diesem Beispiel: [vorigen Spring-Boot-Deployment-Beispiel](/de/posts/2026-12-01-spring-boot-docker-deploy/).

![Zwei Release-Images bauen und in die lokale Registry pushen. Die ausgegebenen Digests speichern, Compose pull und up ausführen und Health und Version prüfen. Nach dem Austausch mit dem vorherigen Digest wiederholen.](/assets/img/architecture/spring-docker-rehearsal-de.svg)

Die ersten drei Schritte im Diagramm gelten für jedes Release. Schlägt der Austausch fehl, folgen dieselben Prüfungen mit dem letzten funktionsfähigen Digest. Auch nach einem erfolgreichen Austausch wird zur Übung auf die alte Version zurückgewechselt.

## Was in welcher Umgebung geprüft werden kann

| Umgebung | Prüfpunkte |
| --- | --- |
| Linux-VM in Docker Desktop | Linux-Image bauen, Ports veröffentlichen, Push und Pull über die lokale Registry, Austausch und Rollback per Compose |
| Separate Linux-VM | CPU-Architektur der Produktion, Start per systemd, Dateieigentümer und Zugriffsrechte, Firewall, Proxy |
| Staging | Tatsächliche TLS-Konfiguration und Domain, Zugriff auf die private Registry, Verbindungen zu externen Diensten, verwaltete Datenbank |

Docker Desktop betreibt die Engine in einer Linux-VM und leitet Anfragen an veröffentlichte Host-Ports zur VM weiter. Läuft die Produktion auf x86-64, sollten das `linux/amd64`-Image und sein Start auf dieser Architektur eigens geprüft werden, auch wenn der Build auf einem ARM64-Mac klappt. [Netzwerk in Docker Desktop](https://docs.docker.com/desktop/features/networking/) · [Builds für mehrere Plattformen](https://docs.docker.com/build/building/multi-platform/)

## Die Release-Version als Antwort ausgeben

Die Methode `home()` in `DeployDemoApplication` aus dem vorigen Artikel ersetzen. Der vorhandene `GetMapping`-Import und die Actuator-Konfiguration bleiben bestehen.

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Diese beiden Zeilen nach dem letzten `FROM` in die Laufzeitstufe des Dockerfiles einfügen. Der beim Build übergebene Wert wird zur Umgebungsvariable des Containers.

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## Zwei Versionen in eine lokale Registry pushen

Vorausgesetzt werden Bash, Docker-CLI und Compose, `curl` und `jq`. Die Blöcke nacheinander im Projektverzeichnis ausführen. Prüfen, ob der aktuelle Context auf Docker Desktop dieses Rechners zeigt, die Engine erreichbar ist und die Ports `5500` und `18080` sowie die Namen von Registry und Compose-Projekt frei sind. Die HTTP-Registry ist für eigene Test-Images gedacht.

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

Bei Docker Engine vor 28.0.0 können Hosts im selben L2-Netz auf Ports zugreifen, die an localhost veröffentlicht wurden. Die Probe mit diesen Versionen in einem vertrauenswürdigen, isolierten Netz durchführen. Eine echte Registry braucht TLS und eine Zugriffskontrolle. [Ports mit Docker veröffentlichen](https://docs.docker.com/engine/network/port-publishing/) · [CNCF-Distribution-Registry bereitstellen](https://distribution.github.io/distribution/about/deploying/)

Aus der Push-Ausgabe wird der Digest zum Tag ausgelesen. Nach `sha256:` müssen genau 64 hexadezimale Kleinbuchstaben oder Ziffern folgen. Schlägt Build, Push oder Digest-Prüfung fehl, bricht der Block ab. Die Release-Datei speichert `APP_IMAGE` in der Form `repo@sha256:…`. [Image per Digest abrufen](https://docs.docker.com/reference/cli/docker/image/pull/)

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

## Austausch und Rollback im selben Compose-Projekt

`compose.yaml` im Projektverzeichnis speichern. `APP_IMAGE` ist ein Pflichtwert. Der App-Port wird auf dem Host unter `127.0.0.1:18080` veröffentlicht.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

Diesen Bash-Block im selben Verzeichnis ausführen. Er entfernt ein geerbtes `APP_IMAGE`, damit die jeweilige `--env-file` den Wert liefert, und zeigt die Referenz mit `config --images` an. `up` läuft erst nach erfolgreichem `pull app`. Bei einem Fehler zunächst die Ursache prüfen und anschließend mit dem nächsten Block fortfahren. [Rangfolge der Compose-Variablen](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

Nach dem Start können 30 Sekunden lang neue Prüfungen beginnen. Pro HTTP-Anfrage stehen bis zu zwei Sekunden zur Verfügung. Die Prüfung ist erfolgreich, wenn `/actuator/health` den `status` `UP` meldet und der Body von `/` exakt der Versionszeichenfolge entspricht. Schlägt `up` oder die Antwortprüfung fehl, gibt der Block die App-Logs aus. Bei einem Fehler mit der neuen Version versucht er, die alte wiederherzustellen, und endet mit einem Fehlerstatus.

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

Bei drei erfolgreichen Prüfungen ist diese Reihenfolge der Versionsantworten zu erwarten.

```text
0.9.0
1.0.0
0.9.0
```

Der Austausch eines einzelnen Containers kann den Dienst kurz unterbrechen. Ein Image-Rollback lässt Schema und Daten der Datenbank im aktuellen Zustand. Gesondert prüfen, ob die alte App mit dem migrierten Schema lesen und schreiben kann. [Rollback-Probe mit Spring Boot und PostgreSQL](/de/posts/2026-11-29-spring-postgres-rollback/)

Nach der Probe das angelegte Compose-Projekt, den Registry-Container und seine anonymen Volumes aufräumen. Release-Dateien und zwischengespeicherte Images bleiben für die Prüfung vorhanden.

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## Den Start auf einer separaten Linux-VM mit systemctl prüfen

Die separate systemd-Test-VM verwendet `docker.service` einer rootful Docker Engine und das Compose-Plugin. Dieselbe `compose.yaml` und eine `release-current.env` mit der zuletzt geprüften Image-Referenz unter `/opt/spring-rehearsal` ablegen. `127.0.0.1` verweist dort auf die VM selbst. Hostname, Port und Repository der Referenz müssen zu einer aus der VM erreichbaren Registry passen. Den von dieser Registry bereitgestellten geprüften Digest und ein Image für die VM-Architektur verwenden. Bei privaten Images braucht das Administratorkonto für den Pull Leserechte.

Den absoluten Docker-Pfad prüfen. Weicht er von `/usr/bin/docker` ab, müssen die folgenden Befehle und beide Programmpfade in der Unit angepasst werden. Den gespeicherten Digest prüfen und das Image vorab in die rootful Engine laden.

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

Die folgende Datei unter `/etc/systemd/system/spring-rehearsal.service` speichern. Nach dem Docker-Dienst startet die Unit mit dem lokal vorhandenen Image. Der Bootvorgang verzichtet auf den Pull, damit er nicht auf Registry-Verbindung, Authentifizierung und Download warten muss. Das Image zum angegebenen Digest muss bereits in der Engine liegen. [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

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

Die Unit prüfen und registrieren. Die folgenden Status- und HTTP-Prüfungen vor dem Neustart der Test-VM ausführen und nach dem Boot wiederholen.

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

Nach der erneuten Verbindung Status und Journal des aktuellen Bootvorgangs lesen und die HTTP-Antworten prüfen. Im Beispiel verweist `release-current.env` auf das verifizierte Image `0.9.0`. `active (exited)` zeigt an, dass der Startbefehl erfolgreich war. Die laufende Überwachung und die Health-Prüfung der App erfolgen separat.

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

## Was tatsächlich geprüft wurde

Unter macOS ARM64 konnte die Docker-CLI 24.0.5 keine Verbindung zur Engine `desktop-linux` herstellen. Compose v2.20.2-desktop.1 löste zwei Platzhalter-Digests und die Portzuordnung `18080:8080` auf und wies eine Konfiguration ohne den Pflichtwert `APP_IMAGE` zurück. Image-Build, Registry-Push, Container-Austausch und Rollback, Registrierung der systemd-Unit und Neustart der VM wurden nicht ausgeführt.
