---
{
  "title": "Archify verwenden — Architekturdiagramme mit nachvollziehbaren Codebelegen erstellen",
  "description": "So entstehen mit Archify v3.3.5 Diagramme mit Codebelegen, mit einem Beispielprompt für die Bestell-API und Prüfpunkten für das Review.",
  "language": "de",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "Prüfumfang. Verglichen wurden die Dokumentation, die Beispiel-JSON und der Quelltext des generierten HTML für die am 6. Dezember 2026 veröffentlichte Version v3.3.5. Der Prompt oben ist ein Anwendungsbeispiel. Archify wurde nicht installiert, es wurde kein neues Diagramm erzeugt und die Interaktion im Browser wurde nicht getestet.",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

Wer den Aufbau einer Bestell-API für das Team skizziert, zieht vielleicht zuerst einen Pfeil zwischen Controller und Datenbank. Die entscheidenden Fragen kommen im Review. Wo genau wird die Bestellung gespeichert? Welchen Zweig nimmt der Code, wenn die Zahlung fehlschlägt? **Archify ist ein Open-Source-Skill, der aus dem Code und der Konfiguration, die ein KI-Coding-Agent liest, interaktives HTML zum Erkunden von Komponenten und ihren Verbindungen erstellt.** Bei einem Diagramm auf Codebasis lassen sich der zugrunde liegende Commit und die Belegdateien festhalten. [Archify-Repository](https://github.com/tt-a1i/archify) · [Leitfaden für Repository-Belege](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## Der Agent liest die Struktur, der Renderer zeichnet das Diagramm

Archify lässt sich mit Claude Code, Codex CLI, Cursor, OpenCode und weiteren Agenten nutzen. Der Agent liest die Anforderungen oder das Repository und beschreibt Komponenten und Verbindungen in einer **JSON-Zwischendarstellung (IR)**. Der Renderer erzeugt daraus HTML. Der Befehl `finalize` übergibt das Ergebnis nach Schemaüberprüfung, HTML-Erzeugung, Artefaktprüfung und Browserprüfung. [Definition des Archify-Skills](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [Vertrag für die Artefaktprüfung](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![Ablauf einer erfolgreichen Übergabe. Anforderungen oder Repository → Agent erstellt die JSON-IR → Schema validieren → HTML erzeugen → Artefakt prüfen → Im Browser prüfen → Interaktives HTML übergeben.](/assets/img/architecture/archify-guide-de.svg)

Zum offiziellen Beispiel gehören eine JSON-Datei, die Archify selbst beschreibt, und das daraus gerenderte HTML. In der Beispiel-JSON von `v3.3.5` stehen 11 Einträge unter `components` und 10 unter `connections`. Im zugehörigen HTML sind die Skripte eingebettet. Es gibt keine Skript-Tags mit externem `src`. Laut offizieller Dokumentation lässt sich das HTML ohne Archify-Installation im Browser öffnen. Links zu externer Dokumentation erfordern eine Netzwerkverbindung. [Beispiel-JSON](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [Zugehöriges HTML](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [Offizielle Demo](https://archify.si/)

## Zuerst die Frage festlegen, die das Diagramm beantworten soll

Archify unterstützt zehn Diagrammtypen. Selbst bei derselben Bestellfunktion hängt die Wahl davon ab, was die Leser wissen möchten. [Diagrammtypen und Schemas](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| Frage | Passender Typ | Inhalt des Diagramms |
|---|---|---|
| In welchem Dienst liegt die Bestellfunktion und wovon hängt sie ab? | Architekturdiagramm | Bestell-API, Dienst, Repository, externe Anbindungen und Grenzen |
| In welcher Reihenfolge erfolgen die Aufrufe, wenn eine Bestellung eingeht? | Sequenzdiagramm | Aufrufreihenfolge, Erfolgsantwort und Fehlerzweig |
| Unter welchen Bedingungen wechselt die Bestellung in den Status „storniert“? | Zustandsdiagramm | Übergangsbedingungen, Wiederholungsversuche und Endzustände |
| Wie hängen Bestellungen und Bestellpositionen zusammen? | ERD | Primär- und Fremdschlüssel sowie Kardinalitäten |

Für mehrere Fragen kann ein **Explainer** Schlussfolgerungen, Tabellen, Code und Diagramme in einer HTML-Datei bündeln. **Architecture Diagnosis** eignet sich für die Untersuchung zyklischer Abhängigkeiten oder enger Kopplung im Repository, ein **PR walkthrough** für die Erklärung geänderter Aufrufpfade im PR-Review. [Offizielle Archify-README](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## Übungsbeispiel · Einen Pfad durch die API zur Bestellerstellung zeichnen

Archify lässt sich anhand der offiziellen Installationsanleitung zum eigenen Agenten hinzufügen. Für einen ersten Versuch kann die Installation auf ein Projekt beschränkt werden. Nach der Installation empfiehlt sich ein einzelner überschaubarer Einstiegspunkt, etwa die Bestellerstellung, bevor das gesamte Repository als Diagramm erfasst wird. Der folgende Prompt ist ein Beispiel für ein Spring-Boot-Repository. [Offizielle Installationsanleitung](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
Erstelle mit Archify ein Sequenzdiagramm für die API zur Bestellerstellung in diesem Repository.

Verfolge beim aktuellen Commit den Endpunkt zur Bestellerstellung über die Stelle,
an der die Bestellung gespeichert wird, bis zur HTTP-Antwort. Zeige den
Erfolgsfall und einen im Code belegbaren Fehlerzweig.

Verlinke für jeden wichtigen Aufruf und jede wichtige Verzweigung die jeweilige
Belegdatei und den Zeilenbereich. Wenn es einen externen Zahlungsaufruf gibt,
prüfe den Code, der ihn tatsächlich auslöst. Wenn es nur Konfiguration gibt
oder die Implementierung nicht überprüfbar ist, kennzeichne das.

Lies den Anwendungscode, ohne ihn zu ändern. Gib das Diagramm als JSON und HTML aus.
```

Sobald das Diagramm vorliegt, **zuerst zwei Pfeile mit dem Quellcode abgleichen**. Der Pfeil zum Speichern der Bestellung sollte bis zur tatsächlichen Schreibmethode oder zum SQL führen. Danach prüfen, ob Bedingung und Rückgabe des Fehlerpfads dem Code entsprechen. Der Archify-Leitfaden verknüpft Belege mit einem bestimmten Commit. Geht es um nicht committete Änderungen, ist zusätzlich zu prüfen, welche Teile sich auf Code im aktuellen Arbeitsbaum beziehen. [Leitfaden für Repository-Belege](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## Was die Prüfungen abdecken und was im Review zu klären ist

Bestandene Prüfungen zeigen, dass das Artefakt die Schema- und Rendering-Anforderungen erfüllt. Damit das Team das Diagramm als Beleg für den Entwurf nutzen kann, muss es prüfen, ob der zitierte Code mit der tatsächlichen Konfiguration aufgerufen wird und die Speicher- und Fehlerzweige vollständig abgebildet sind. Ein Zahlungsclient kann beispielsweise in der Konfiguration registriert sein. Ob die Bestellerstellung ihn tatsächlich aufruft, zeigt erst die Aufrufstelle. [Vertrag für die Artefaktprüfung](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [Leitfaden für Belege zu Aufrufpfaden](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*Prüfumfang. Verglichen wurden die Dokumentation, die Beispiel-JSON und der Quelltext des generierten HTML für die am 6. Dezember 2026 veröffentlichte Version `v3.3.5`. Der Prompt oben ist ein Anwendungsbeispiel. Archify wurde nicht installiert, es wurde kein neues Diagramm erzeugt und die Interaktion im Browser wurde nicht getestet.* [Release v3.3.5](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
