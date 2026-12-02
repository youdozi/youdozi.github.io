---
{
  "title": "USB2Shell (CVE-2026-98232) — Eine Schwachstelle bei der USB-Erkennung vor der Anmeldung unter Linux",
  "description": "Erfahren Sie, wo das Risiko bei der USB-Erkennung liegt, welche Paketversionen Debian und Ubuntu als korrigiert führen und wie Sie den laufenden Linux-Kernel überprüfen.",
  "language": "de",
  "translationKey": "2026-12-02-usb2shell-linux-kernel-defense",
  "routeSlug": "2026-12-02-usb2shell-linux-kernel-defense",
  "kind": "post",
  "publishedAt": "2026-12-02T09:55:46+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "linux",
    "usb",
    "usb2shell",
    "security"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Abgleich mit dem offiziellen CVE-Eintrag, den Hinweisen der Distributionen und der Dokumentation zu USB-Geräterichtlinien.",
  "reviewSources": [
    "https://www.cve.org/CVERecord?id=CVE-2026-98232",
    "https://cveawg.mitre.org/api/cve/CVE-2026-98232",
    "https://security-tracker.debian.org/tracker/CVE-2026-98232",
    "https://ubuntu.com/security/CVE-2026-98232",
    "https://access.redhat.com/security/cve/cve-2026-98232",
    "https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening"
  ]
}
---

Ein ungepatchter Linux-Kernel kann beim Erkennen eines USB-Speichergeräts den Speicher beschädigen, weil er die Länge einer Geräteantwort nicht ausreichend prüft. Unter bestimmten Bedingungen kann dadurch Code mit Administratorrechten ausgeführt werden. Prüfen Sie zuerst Kiosksysteme, Gateways im Feldeinsatz und tragbare Geräte mit frei zugänglichen USB-Anschlüssen. [Offizieller CVE-Eintrag](https://www.cve.org/CVERecord?id=CVE-2026-98232)

## Der Kernel kann USB-Geräte bei gesperrtem Bildschirm erkennen

Die Bildschirmsperre schützt die Benutzersitzung. Die Einstellungen für das automatische Einhängen regeln, ob das Dateisystem eines bereits erkannten Geräts eingebunden wird. Der Kernel erkennt das Gerät schon vorher. Die Schwachstelle kann sich daher auch ohne Anmeldung oder Einhängen des Dateisystems auswirken.

Die Linux-CNA hat die CVE am **6. Oktober 2026** veröffentlicht. Wann ein Patch verfügbar ist, hängt von Distribution, Release und Paket ab. Der CVSS-3.1-Basiswert von **8,4** stammt von Red Hat. Ob ein betroffenes Paket läuft und ob das Gerät kompromittiert wurde, erfordert jeweils eigene Nachweise. [CVE-Veröffentlichungsdaten](https://cveawg.mitre.org/api/cve/CVE-2026-98232) · [Bewertung von Red Hat](https://access.redhat.com/security/cve/cve-2026-98232)

## Den laufenden Kernel mit dem Sicherheitshinweis abgleichen

![Prüfablauf. Angaben zur Distribution und zum laufenden Kernel auslesen und mit dem Sicherheitshinweis abgleichen. Bei Bedarf patchen und neu starten, dann Kernel und wesentliche Gerätefunktionen prüfen.](/assets/img/architecture/usb2shell-kernel-check-de.svg)

Führen Sie die folgenden Befehle in einer Shell auf dem zu prüfenden Linux-Host aus. Sie lesen nur Daten und benötigen keine Administratorrechte. Sie geben Informationen zur Distribution aus, meist mit `ID` und `VERSION_ID`, gefolgt von der Release-Kennung des laufenden Kernels.

```sh
cat /etc/os-release
uname -r
```

Ermitteln Sie das Anbieterpaket, aus dem der laufende Kernel stammt, und prüfen Sie den Hinweis für das jeweilige Release und den Paketzweig. Distributionen übernehmen Korrekturen auch in bestehende Kernelzweige. Aus der Kernelversionsnummer allein lässt sich daher keine Betroffenheit ableiten. Die Tabelle nennt die **Versionen, ab denen die Korrektur enthalten ist**. Für das Sicherheitsrepository von Debian 13 war bei der Prüfung bereits die neuere Version `6.12.118-1` angegeben. Die Korrektur ist ab `6.12.113-1` enthalten. [Debian Security Tracker](https://security-tracker.debian.org/tracker/CVE-2026-98232) · [Ubuntu-Sicherheitshinweis](https://ubuntu.com/security/CVE-2026-98232)

| Distribution | Quellpaket | Erste korrigierte Version oder Status |
| --- | --- | --- |
| Debian 12 | `linux` | Nicht betroffen. Das Standardpaket enthält den anfälligen Code nicht. |
| Debian 12 | `linux-6.12` | `6.12.113-1~deb12u1` |
| Debian 13 | `linux` | `6.12.113-1` |
| Ubuntu 22.04 LTS | `linux-hwe-6.8` | `6.8.0-149.149~22.04.1` |

## Das Gerät nach dem Patch prüfen

Spielen Sie auf betroffenen Geräten den vom Anbieter unterstützten Kernelpatch ein und starten Sie sie in einem Wartungsfenster neu. Führen Sie anschließend dieselben Befehle erneut aus und prüfen Sie, ob der laufende Kernel dem Build des korrigierten Pakets entspricht. Testen Sie danach die wesentlichen Gerätefunktionen und die benötigten Peripheriegeräte.

Wenn sich der Patch verzögert, beschränken Sie den physischen Zugang zu frei erreichbaren USB-Anschlüssen. Zusätzlich können Sie eine USB-Zulassungsrichtlinie anwenden, die Ihre Organisation mit den benötigten Geräten und Funktionen geprüft hat. Diese Maßnahmen verringern vorübergehend die Angriffsfläche. [Red-Hat-Leitfaden zum Schutz vor unerwünschten USB-Geräten](https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/html/security_hardening/protecting-systems-against-intrusive-usb-devices_security-hardening)
