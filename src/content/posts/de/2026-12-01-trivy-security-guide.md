---
{
  "title": "Trivy in der Praxis — Dockerfiles prüfen, Container-Images scannen und eine SBOM erstellen",
  "description": "Quellcode und Konfiguration im Pull Request prüfen und vor der Bereitstellung das endgültige Image scannen und seine SBOM erstellen.",
  "language": "de",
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
  "reviewScope": "Die offizielle Dokumentation wurde abgeglichen. Die Prüfung des Beispiel-Dockerfiles, der Scan des öffentlichen Alpine-Images und die SBOM-Erzeugung liefen unter macOS ARM64. Für das CI-Beispiel wurde die Shell-Syntax geprüft.",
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

Prüfen Sie Quellcode und Konfiguration im Pull Request und scannen Sie vor der Bereitstellung das tatsächlich verwendete Image. Auch nach einer Korrektur am Dockerfile prüfen Sie die enthaltenen Pakete am fertigen Image. Aus demselben Image können Sie eine Software-Stückliste (SBOM) erstellen.

![Speichern Sie die Prüfung von Quellcode und Konfiguration des Pull Requests als JSON-Bericht. Erfassen Sie Schwachstellen und SBOM des endgültigen Images separat. Im CI-Beispiel bestimmen Funde mit HIGH oder CRITICAL, ob die Bereitstellung fortgesetzt wird.](/assets/img/architecture/trivy-security-guide-de.svg)

## Scanner passend zum Ziel wählen

| `--scanners` | Prüfgegenstand | Umgang mit dem Ergebnis |
| --- | --- | --- |
| `vuln` | Bekannte Schwachstellen in OS- und Anwendungsabhängigkeiten | Installierte und korrigierte Version sowie den Pfad prüfen, über den die Abhängigkeit eingebunden wurde. |
| `misconfig` | Dockerfile-, Kubernetes- und Terraform-Konfiguration | Die betroffene Deklaration korrigieren. |
| `secret` | Mögliche Schlüssel oder Tokens | Echte Zugangsdaten widerrufen und neu ausstellen. Prüfen, wo sie offengelegt wurden. |
| `license` | Lizenzen von Paketen und Dateien | Mit der Lizenzrichtlinie des Teams abgleichen. |

Die voreingestellten Scanner hängen vom Ziel ab. Im Standardausgabeformat aktivieren `fs` und `image` beispielsweise `vuln` und `secret`. Legen Sie den Prüfumfang ausdrücklich mit `--scanners` fest. Beim Dateisystemscan erkennt Trivy Abhängigkeiten unter anderem anhand unterstützter Lockdateien. [Dateisystemscan](https://trivy.dev/docs/latest/guide/target/filesystem/) · [Scannerauswahl](https://trivy.dev/docs/latest/guide/configuration/others/) · [Schwachstellenscan](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Die Dockerfile-Konfiguration prüfen

Installieren Sie Trivy und beginnen Sie in einem leeren Übungsverzeichnis. Die Befehle prüfen ein eigens erstelltes Dockerfile statisch und benötigen keine Docker-Engine. Am 2026-12-01 stimmte der SHA-256-Wert des offiziellen Downloads mit der veröffentlichten Prüfsumme überein. Trivy 0.76.2 lief unter macOS ARM64. [Installationsanleitung](https://trivy.dev/docs/latest/getting-started/installation/) · [Trivy 0.76.2](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

Für `USER root` meldete Trivy `DS-0002` (`HIGH`) und für den fehlenden `HEALTHCHECK` `DS-0026` (`LOW`). Filtern Sie nach `HIGH,CRITICAL` und setzen Sie den Exitcode bei einem Fund dieser Schweregrade auf `1`.

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

Das erste `echo $?` gab `1` aus, nach dem Wechsel zu `USER 65532:65532` war es `0`. Der abschließende ungefilterte Bericht enthielt weiterhin den `LOW`-Fund. Prüfen Sie bei einer echten Anwendung, ob dieser Benutzer auf die nötigen Dateien zugreifen kann und die Anwendung startet.

## 2. Das fertige Image scannen und seine SBOM erstellen

Rufen Sie das öffentliche Image `alpine:3.22` aus der Registry ab und scannen Sie `linux/arm64`. Der erste Befehl speichert einen Schwachstellenbericht, der zweite eine CycloneDX-SBOM.

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

Beim Lauf am 2026-12-01 wurden Alpine 3.22.8, 15 Einträge im Schwachstellenbericht und 17 CycloneDX-Komponenten erfasst. Die 15 bezeichnen Berichtseinträge. Die Anzahl eindeutiger CVEs ist separat zu ermitteln. Der beobachtete Image-Digest lautete `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`. Ändern sich Tag oder Schwachstellendatenbank, kann sich auch das Ergebnis ändern.

Die standardmäßige CycloneDX-Ausgabe enthält eine Komponentenliste. Geben Sie `--scanners vuln` ausdrücklich an, um auch Schwachstellen aufzunehmen. Verwenden Sie vor der Bereitstellung den Digest des tatsächlich vorgesehenen Images. Scannen Sie ein Image für mehrere Architekturen für die Architektur des Zielsystems. [Container-Images](https://trivy.dev/docs/latest/guide/target/container_image/) · [CycloneDX-SBOM](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [Optionen des Image-Befehls](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. Berichte und eine Schweregradgrenze in CI verwenden

Führen Sie im CI-Beispiel den PR-Scan im Checkout-Verzeichnis aus, um den JSON-Bericht zu erstellen. Setzen Sie vor der Bereitstellung `IMAGE` auf die URL oder Digest-Referenz des vorgesehenen Images. Die vorstehenden Befehle für Dockerfile, Image und SBOM wurden direkt ausgeführt. Dieses CI-Beispiel wurde weder eingerichtet noch in CI ausgeführt.

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

Beschränken Sie den Zugriff auf den JSON-Bericht. Unterscheiden Sie in den CI-Logs Fehler beim Datenbankdownload oder Registry-Zugriff von Scannerfunden. Halten Sie Trivy-Version, Scanzeitpunkt, Image-Digest und Optionen fest.

`--ignore-unfixed` blendet Schwachstellen ohne korrigierte Version aus. Bewahren Sie bei Verwendung dieser Option einen separaten ungefilterten Bericht auf. Legen Sie fest, wer die verbliebenen Einträge bearbeitet und wann sie erneut geprüft werden. [Exitcode konfigurieren](https://trivy.dev/docs/latest/guide/configuration/others/) · [Optionen des Image-Befehls](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)
