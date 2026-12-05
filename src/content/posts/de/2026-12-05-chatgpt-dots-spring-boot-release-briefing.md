---
{
  "title": "Was ist ChatGPT Dots? Ein Briefing zu Spring-Boot-Releases einrichten",
  "description": "Plane mit ChatGPT Dots regelmäßige Prüfungen der offiziellen Spring-Boot-Releases und kontrolliere die Vergleichsbasis und die Belege der Briefings.",
  "language": "de",
  "translationKey": "2026-12-05-chatgpt-dots-spring-boot-release-briefing",
  "routeSlug": "2026-12-05-chatgpt-dots-spring-boot-release-briefing",
  "kind": "post",
  "publishedAt": "2026-12-05T14:43:21+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-boot"
  ],
  "reviewedAt": "2026-12-05",
  "reviewStatus": "source-audited",
  "reviewScope": "Die offiziellen Ankündigungen, der Hilfeartikel und die Spring-Boot-Releaseliste wurden am 5. Dezember 2026 abgeglichen. Die geplante Ausführung des Beispielprompts wurde nicht in einem Dots-Konto überprüft.",
  "reviewSources": [
    "https://help.openai.com/en/articles/20001530-getting-started-with-your-dot",
    "https://openai.com/index/introducing-dots/",
    "https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/",
    "https://chatgpt.com/dots",
    "https://github.com/spring-projects/spring-boot/releases"
  ]
}
---

Wenn eine neue Spring-Boot-Version erscheint, liest jemand die Release Notes und prüft, welche Änderungen die im eigenen Dienst genutzten Funktionen betreffen. Fällt diese Aufgabe regelmäßig an, kannst du Quelle und Kriterien für den Bericht vorab festlegen, ohne jedes Mal einen Link in ChatGPT einzufügen. **ChatGPT Dots ist ein KI-Assistent, der wiederkehrende Aufgaben im Hintergrund übernimmt und Ergebnisse und offene Entscheidungen ins Gespräch bringt.** [Dots-Anleitung von OpenAI](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

OpenAI stellte Dots am 29. September 2026 vor und weitete die Verfügbarkeit am 2. Dezember weltweit auf ChatGPT Plus aus. Die Ankündigung nennt Plus, Pro, Business Standard und Business Premium. In Enterprise ist Dots standardmäßig aktiviert. Der tatsächliche Zugriff hängt von der unterstützten Region und der Berechtigung des Kontos ab. Bei beruflich genutzten Konten gelten auch die Einstellungen des Arbeitsbereichs. [Erste Ankündigung](https://openai.com/index/introducing-dots/) · [Ausweitung auf Plus](https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/) · [Voraussetzungen für den Zugriff](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

## Welche Aufgaben kannst du an Dots delegieren?

Ein Dot nutzt einen eigenen Cloud-Computer samt Browser und kann auf verbundene Apps zugreifen. Er kann zwischen Gesprächen weiterarbeiten oder Prüfungen nach einem Zeitplan wiederholen. In **Activity** siehst du den Fortschritt einzelner Aufgaben und offene Entscheidungen. Dort kannst du geplante Aufgaben auch pausieren oder fortsetzen. Der Zugriff auf den lokalen Computer ist standardmäßig deaktiviert. [Dots-Anleitung von OpenAI](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

Ein guter Einstieg für ein Entwicklungsteam ist, **eine festgelegte öffentliche Quelle zu lesen und Änderungen mit Belegen zu melden**. Für ein Release-Briefing musst du weder das Repository noch die Produktionsumgebung verbinden und kannst den Bericht direkt mit den Release Notes vergleichen.

## Beispiel · Spring-Boot-Releases werktags morgens prüfen

Öffne Dots in einem Desktop-Browser, richte es ein und gib den folgenden Prompt ein. Im Beispiel verwendet das Projekt bereits `4.1.3`. Setze die Version deines Projekts ein und passe die Liste der relevanten Funktionen an. [Dots öffnen](https://chatgpt.com/dots) · [Offizielle Spring-Boot-Releases](https://github.com/spring-projects/spring-boot/releases)

![An Wochentagen um 9 Uhr (Asia/Seoul) die offiziellen GitHub-Releases prüfen. Bei einem Fehler den fehlgeschlagenen Zugriff melden. Bei der ersten erfolgreichen Prüfung den Vergleichsstand speichern und die aktuelle stabile Version nennen. Später neue stabile Releases mit Belegen oder keine neuen Releases melden.](/assets/img/architecture/chatgpt-dots-release-briefing-de.svg)

Der Prompt fordert einen Vergleichsstand bei der ersten erfolgreichen Prüfung. Danach sucht der Dot nach stabilen Releases, die seit der letzten erfolgreichen Prüfung erschienen sind.

```text
Prüfe montags bis freitags um 9 Uhr (Asia/Seoul) die offiziellen
GitHub-Releases von Spring Boot. Verwende ausschließlich diese Quelle:
https://github.com/spring-projects/spring-boot/releases

Unser Projekt nutzt Spring Boot 4.1.3.
Unterscheide neue Patches der 4.1-Reihe von neuen stabilen Releases
höherer Reihen. Schließe Milestones, Release Candidates (RC) und Snapshots aus.

Nenne für jede seit der letzten erfolgreichen Prüfung veröffentlichte Version
die Versionsnummer, das Veröffentlichungsdatum und den offiziellen Release-Link.
Fasse Änderungen an Spring MVC, Actuator oder der PostgreSQL-Verbindungskonfiguration
kurz zusammen und belege sie mit den Release Notes. Reichen die Belege für eine
Einschätzung des Projekts nicht aus, vermerke „Auswirkung unbestätigt“.

Speichere beim ersten Lauf den Vergleichsstand und nenne nur die aktuelle stabile
Version. Unterscheide danach zwischen „Keine neuen Releases“ und „Quellenprüfung
fehlgeschlagen“. Halte die Ergebnisse nur in diesem Gespräch fest. Ändere weder
Code noch Abhängigkeiten, Issues oder Pull Requests.
```

Prüfe beim ersten Bericht **die in Activity hinterlegten Tage und die Zeitzone**. Meldet der Dot eine neue Version, kontrolliere über den Link das Tag, das Veröffentlichungsdatum und die Belege für die Zusammenfassung. Bei einer MVC-Korrektur musst du beispielsweise separat prüfen, ob dein Dienst die betroffene Einstellung nutzt. Wenn du eine Änderung näher untersucht hast, entscheide anhand der Abhängigkeiten und Testergebnisse deines Projekts, ob du aktualisierst. [Geplante Aufgaben verwalten](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) · [Offizielle Spring-Boot-Releases](https://github.com/spring-projects/spring-boot/releases)

## Berechtigungen an den Umfang des Prompts anpassen

Verbindest du eine App, kann dein Dot deren Informationen ohne gesonderte Aufforderung ansehen und für spätere Aufgaben nutzen. Laut OpenAI verwendet er schreibgeschützte Werkzeuge für die *proactive research*, bei der er im Hintergrund nach Möglichkeiten sucht, dich zu unterstützen. Prüfe bei eigens erteilten Aufträgen die Berechtigungen der verbundenen Apps und die Regeln für einzelne Aktionen. OpenAI stellte diese als **Custom Rules** vor. Die aktuelle Hilfe erklärt unter **Custom Instructions**, wie du festlegst, was dein Dot selbstständig tun darf und wann er eine Freigabe braucht. Lege bei Aufgaben mit externem Versand oder Datenänderungen fest, welche Aktionen erlaubt sind und welche eine Freigabe benötigen. Ein Briefing zu öffentlichen Releases kannst du ohne verbundene Apps und ohne Zugriff auf deinen lokalen Computer einrichten. [Zugriffs- und Freigaberegeln für Dots](https://openai.com/index/introducing-dots/) · [Verbundene Apps und Freigaben verwalten](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot)

*Die offiziellen Ankündigungen und die Hilfe von OpenAI wurden mit Stand vom 5. Dezember 2026 abgeglichen. Der Prompt dient als Beispiel. Seine geplante Ausführung wurde nicht in einem Dots-Konto überprüft.*

Weiterlesen · [Sicherheitsupdates für Spring Boot prüfen](/de/posts/2026-12-03-spring-boot-cve-guide/)
