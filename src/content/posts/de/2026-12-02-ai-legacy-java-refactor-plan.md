---
{
  "title": "Refactoring von Legacy-Java mit KI planen — Clean Code und praktische Prompts",
  "description": "Das Verhalten einer Legacy-Methode festhalten, eine Änderung für den ersten PR auswählen und den Plan vor der Umsetzung mit zwei Prompts prüfen.",
  "language": "de",
  "translationKey": "2026-12-02-ai-legacy-java-refactor-plan",
  "routeSlug": "2026-12-02-ai-legacy-java-refactor-plan",
  "kind": "post",
  "publishedAt": "2026-12-02T17:43:11+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring",
    "testing",
    "code-review"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Fowlers Definition von Refactoring und die Katalogeinträge zu Methodenextraktion und Guard Clauses wurden geprüft. Bestellbeispiel und Prompts dienen der Veranschaulichung.",
  "reviewSources": [
    "https://refactoring.com/",
    "https://refactoring.com/catalog/extractFunction.html",
    "https://refactoring.com/catalog/replaceNestedConditionalWithGuardClauses.html"
  ]
}
---

Wenn Sie einer KI Legacy-Code zeigen, beginnen Sie mit der Frage **„Welches Verhalten muss erhalten bleiben, und welche kleine Änderung können wir zuerst vornehmen?“** Die Reihenfolge von Ausnahmen, der Datenbestand nach einem Fehler und Aufrufe externer Systeme können Teil des Vertrags sein. Aus Namen und Zeilenzahl lässt sich dieser Vertrag selten ablesen. Ein Refactoring-Plan hält ihn fest und beschreibt, wie sich dasselbe Verhalten nach jeder kleinen Änderung prüfen lässt. [Martin Fowlers Einführung in Refactoring](https://refactoring.com/)

## Clean-Code-Prinzipien als Prüfkriterien nutzen

Angenommen, `OrderService.cancelOrder()` lädt die Bestellung, prüft, ob sie storniert werden darf, speichert den neuen Status und veröffentlicht eine Benachrichtigung. Den Service allein wegen einer langen Methode aufzuteilen, würde die Änderung vergrößern. Gehen Sie von einem konkreten Problem aus. **Die Stornierungsregeln lassen sich schwer ändern.**

| Kriterium | Frage an die KI |
| --- | --- |
| Namen, die die Absicht zeigen | Welche Geschäftsregel prüft `check()`? Beschreibt `isCancellationAllowed()` die Aufgabe genauer? |
| Eine Verantwortung | Lassen sich allein die Stornierungsbedingungen in eine Methode auslagern, die weder Datenbank noch externe API aufruft? |
| Duplikate entfernen | Stimmen zwei Bedingungen derzeit zufällig überein, oder sollen sie sich gemeinsam ändern, weil sie dieselbe Regel ausdrücken? |
| Lesbare Verzweigungen | Bleibt mit Guard Clauses die Fehlerpriorität erhalten, wenn mehrere Bedingungen zugleich fehlschlagen? |

Wenn die API bei einer **bereits stornierten Bestellung mit abgelaufener Stornierungsfrist** `ALREADY_CANCELLED` zurückgibt, kann die vorgezogene Fristprüfung die Antwort ändern. Ergänzen Sie vor dem Umstellen einen Test für beide Bedingungen zusammen. [Verschachtelte Bedingungen durch Guard Clauses ersetzen](https://refactoring.com/catalog/replaceNestedConditionalWithGuardClauses.html) · [Java-Beispiel zu Early Return](/de/posts/2026-12-02-java-early-return/)

![Ist eine Bestellung bereits storniert und die Frist abgelaufen, liefert die Statusprüfung zuerst ALREADY_CANCELLED. Steht die Fristprüfung zuerst, ergibt sich im Beispiel DEADLINE_EXCEEDED.](/assets/img/architecture/ai-legacy-java-refactor-plan-de.svg)

Pseudocode zur Veranschaulichung. Gezeigt werden nur die zwei überlappenden Prüfungen. `DEADLINE_EXCEEDED` ist ein Beispielcode für diesen Fall.

```
Bisherige Prüfreihenfolge
if alreadyCancelled: return ALREADY_CANCELLED
if deadlinePassed:    return DEADLINE_EXCEEDED

Fristprüfung zuerst
if deadlinePassed:    return DEADLINE_EXCEEDED
if alreadyCancelled: return ALREADY_CANCELLED
```

## Kopiervorlage für den Refactoring-Plan

Stellen Sie die Zielmethode, ihre direkten Aufrufer und die zugehörigen Tests zusammen. Bei Schreibzugriffen oder externen Aufrufen gehört der Code dazu, der die Grenzen dieser Operationen zeigt. Entfernen Sie Geheimnisse und Kundendaten aus Testprotokollen und Störungsbeispielen.

```text
Erstelle für den folgenden Legacy-Java-Code einen Refactoring-Plan auf Deutsch.

Ziel
- [Beispiel: Die Regeln zur Bestellstornierung lesbarer und leichter änderbar machen.]
- Ziel: [Dateipfad und Methodenname].
- Lies die Eingaben und erstelle nur einen Plan. Ändere keine Dateien und erzeuge keinen Patch.

Eingaben
- Zielcode: [einfügen oder Repository-Pfad angeben]
- Direkte Aufrufer und relevante Tests: [Pfade oder Code]
- Bekannte Geschäftsregeln, Störungsfälle und Laufzeitumgebung: [bekannte Angaben]
- Testbefehl: [Beispiel: ./gradlew test --tests '*OrderServiceTest']

Analyse
1. Erfasse das für Aufrufer beobachtbare Verhalten.
   Berücksichtige Eingaben, Rückgabewerte, Ausnahmen und deren Priorität,
   Datenbankänderungen, Transaktionsgrenzen sowie Anzahl und Reihenfolge externer
   Aufrufe und Ereignisse. Nenne Dateien, Methoden oder Tests als Belege.
   Unterscheide im Code sichtbares Verhalten, durch ausgeführte Tests
   bestätigtes Verhalten und noch zu prüfende Annahmen.

2. Prüfe Namen, Verantwortlichkeiten, Duplikate und Verzweigungen.
   Erkläre, was jeder Vorschlag leichter lesbar oder änderbar macht.
   Können ähnliche Bedingungen unterschiedliche Regeln ausdrücken, formuliere
   die Fragen, die vor einer Zusammenlegung zu klären sind.

3. Wähle eine kleine Änderung für den ersten PR.
   Liste Tests auf, die das aktuelle Verhalten vor Änderungen festhalten.
   Gib die Erwartungen für Erfolg, Grenzwerte, überlappende Fehler und
   Speicherfehler an. Nenne Abhängigkeiten späterer Schritte und ordne sie so,
   dass jeder Schritt für sich geprüft und rückgängig gemacht werden kann.

Vorgaben
- Erhalte öffentliche Methodensignaturen, API-Antworten, Fehlerpriorität,
  Transaktionsgrenzen und die Reihenfolge von Speichervorgängen und Ereignissen.
- Behandle Fehlerbehebungen, Regeländerungen und den Austausch von Abhängigkeiten separat.
- Markiere nicht ausgeführte Tests. Fehlt ein erwartetes Ergebnis, nenne
  die dafür benötigten Belege.

Ausgabe
- Tabelle des zu erhaltenden Verhaltens
- Umfang und Testliste für den ersten PR
- Reihenfolge der Folgeschritte und Abschlusskriterien je Schritt
- Fragen, die vor der Freigabe des Plans zu klären sind
```

## Der erste PR am Beispiel der Bestellstornierung

Die Tabelle zeigt **einen beispielhaften Plan**. Der Bestellservice ist fiktiv. Für das Beispiel wurde kein Repository analysiert und der Prompt wurde in keinem KI-Werkzeug ausgeführt.

| Schritt | Aufgabe | Abschlusskriterien |
| --- | --- | --- |
| 1. Bestehendes Verhalten festhalten | Tests für erfolgreiche Stornierung, bereits stornierte Bestellung, die Fristgrenze und eine abgelaufene Frist, beide Fehler zusammen und einen Speicherfehler vorbereiten. | Mit dem bestehenden Code Antworten und Fehlerpriorität prüfen und feststellen, ob auf Fehlerpfaden gespeichert und benachrichtigt wird. |
| 2. Stornierungsbedingungen extrahieren | Nur die Prüfung der Stornierbarkeit in eine benannte Methode verschieben. | Bestehende Tests bestehen. Aufrufreihenfolge, Transaktionsverhalten und API-Antworten bleiben gleich. |
| 3. Verzweigungen bei Bedarf vereinfachen | Guard Clauses einsetzen, falls die Bedingungen weiterhin schwer zu lesen sind. | Beim Zusammentreffen beider Fehler wird derselbe Fehler zurückgegeben. |

Halten Sie die Tests aus Schritt 1 vor der Änderung fest. Der erste Refactoring-PR umfasst die Extraktion aus Schritt 2. Die optionale Vereinfachung der Verzweigungen folgt bei Bedarf.

Wenn der vorliegende Code die Transaktionsgrenzen oder den Zeitpunkt der Benachrichtigung offenlässt, halten Sie fest, was geprüft werden muss. Ein Mock zeigt, wann Speicher- und Veröffentlichungsaufrufe erfolgen. Um zu prüfen, ob nach einem Speicherfehler tatsächlich ein Ereignis zugestellt wird, kann zusätzlich ein Integrationstest an der tatsächlichen Transaktionsgrenze nötig sein. [Methode extrahieren](https://refactoring.com/catalog/extractFunction.html)

## Die erste Änderung vor der Umsetzung prüfen

In langen KI-Plänen kann der Umfang des ersten PR aus dem Blick geraten. Mit diesem Prompt prüfen Sie vor dem Programmieren, **wo sich das Verhalten ändern könnte**.

```text
Prüfe im folgenden Refactoring-Plan ausschließlich den ersten PR.

[Plan, Zielcode und relevante Tests einfügen.]

Beginne mit Eingaben, bei denen sich das Ergebnis ändern könnte.
Prüfe die Reihenfolge der Bedingungen und Aufrufe, besonders wenn zwei
Bedingungen gleichzeitig fehlschlagen oder das Speichern scheitert.
Nenne pro Risiko den Beleg im bestehenden Code, den erwarteten Unterschied
und einen Test, der ihn erkennt.
Fehlen Belege, gib an, welchen Code oder welches Ausführungsprotokoll du brauchst.
Nenne zum Schluss Änderungen, die außerhalb des ersten PR bleiben können.
```

Beginnen Sie mit der Umsetzung, sobald Tests beschreiben können, welches Verhalten der erste PR erhält. Bei Berechnungen wie Versandkosten zählen Grenzwerte und Eingabekombinationen. Bei Statusänderungen wie einer Stornierung prüfen Sie zusätzlich Speichervorgänge und Ereignisse. [Java-Übung zum Refactoring von Versandkosten](/de/posts/2026-12-02-java-shipping-refactoring/) · [Refactoring mit einem KI-Agenten ausführen und prüfen](/de/posts/2026-10-31-ai-agent-refactoring/)
