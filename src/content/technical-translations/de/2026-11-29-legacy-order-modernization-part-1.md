---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-legacy-order-modernization-part-1",
  "routeSlug": "2026-11-29-legacy-order-modernization-part-1",
  "kind": "post",
  "title": "Legacy-Monolith modernisieren, Teil 1: Zuerst die Bestellliste umstellen",
  "description": "Die Bestellliste im selben System umstellen, Ergebnisse vergleichen und den neuen Lesepfad mit einem Runbook schrittweise freigeben und zurückschalten.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-modernization-part-1.md",
  "sourceSha256": "fdaa94528f65a44bfd31c6f8511b77da020df8798fcb3d94d2c8400f421bfd53",
  "draftSha256": "851dc53346f84d6ada7f62a55e4d918829b7c2dee0c655281f0d734cf281121a",
  "manifestPath": ".pipeline/technical-translations/batch-213/manifest.json",
  "manifestSha256": "7ff71ea56340c55f252b8fe51e2fa616cf30ad6cec73001aa8989c87b76e93dd",
  "publishedAt": "2026-11-29T14:51:43.996Z",
  "updatedAt": "2026-11-29T14:51:43.996Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 240,
    "approvedAt": "2026-11-29T14:51:43.996Z",
    "basis": "항목 213 작업 지시에 전달된 소유자의 명시적 게시 승인. 이 시리즈 1·2편의 9개 언어판에 한함."
  }
}
---

Wenn schon ein zusätzlicher Versandstatus in der Bestellliste neue Tests für Zahlung und Lagerbestand erfordert, bietet sich die Listenabfrage als erster Migrationsschritt an. Das neue Lesemodul bleibt in derselben Anwendung. Adresse und Antwortformat der bestehenden Oberfläche bleiben erhalten. Nach einem Ergebnisvergleich wechselt zunächst ein Teil der Nutzer. Bei Problemen lässt sich deren Abfrage auf das bisherige Modul zurückschalten.

Als Beispiel dient ein kleiner Onlineshop, der Bestellannahme, Zahlung, Lagerbestand und Abfragen in einer Anwendung bündelt. Die Änderung betrifft die Bestellliste im Administrationsbereich. Bestellungen werden weiterhin auf den bisherigen Wegen erstellt und geändert. Zunächst verteilt die Anwendung die Anfragen intern. Falls das Lesemodul später unabhängig bereitgestellt werden muss, kann eine vorgeschaltete Fassade Anfragen für diese Funktion an das neue System weiterleiten. [Strangler-Fig-Muster im Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

Wer mit der Bestellliste beginnt, kann den neuen Weg prüfen und zurückschalten, während Schreibvorgänge für Bestellungen auf dem bestehenden Weg bleiben. Die Reihe umfasst sechs Schritte: Abfragen → Bestellereignisse → Benachrichtigungen → Statistiken → Bestellungen erstellen und stornieren → Altsystem stilllegen. Der nächste Teil ergänzt die bestehende Bestelltransaktion um einen Datensatz für die Veröffentlichung und prüft vor der Anbindung von Benachrichtigungen und Statistiken, ob alle Datensätze zugestellt werden.

## 1. Festhalten, worauf der Betrieb angewiesen ist

Wie die zuständigen Personen eine Bestellung finden, ist aufschlussreicher als die Funktionsnamen im alten Code. Die Bestellliste mit zwei Administratorkonten öffnen, die häufigsten Filter ausprobieren und zwischen Seiten wechseln. Die Ergebnisse bilden einen Vertrag, den auch das neue Modul einhalten muss.

| Zu prüfendes Verhalten | Testfall |
|---|---|
| Wer darf welche Bestellungen sehen? | Sucht ein Konto von Filiale A nach einer Bestellung von Filiale B, erscheint diese nicht im Ergebnis. |
| Was bedeuten Datums- und Statusfilter? | Bestellungen an Datumsgrenzen sowie vollständig oder teilweise stornierte Bestellungen werden nach den bisherigen Geschäftsregeln ein- oder ausgeschlossen. |
| Wie ist die Liste sortiert? | Zwei Bestellungen mit demselben Zeitstempel behalten nach dem Neuladen oder Seitenwechsel ihre relative Reihenfolge. |
| Wie antwortet das System bei leeren oder ungültigen Abfragen? | Bei einer leeren ersten Seite und bei ungültigen Suchkriterien erhält die Oberfläche jeweils die erwartete Antwort. |

Auch bei ungewöhnlichem Verhalten zuerst mit den Verantwortlichen klären, wer darauf angewiesen ist. Lesemodul und Geschäftsregeln in getrennten PRs ändern. So lässt sich eine Abweichung leichter auf die auslösende Änderung zurückführen.

## 2. Den neuen Lesepfad im selben Release aufbauen

Das neue Lesemodul hinter dem bestehenden Einstiegspunkt der Oberfläche ergänzen. Solange der Umschalter deaktiviert ist, kommen alle Ergebnisse aus dem alten Modul. Das neue Modul nutzt dieselben Berechtigungsregeln und liest zunächst aus der vorhandenen Bestelldatenbank. Anhand von Code und Ausführungsprotokollen prüfen, dass der Pfad keinen Zustand ändert, keine Exportaufträge anlegt und keine Nachrichten verschickt. Wenn nur die Abfragen umziehen, können Datenkopie und Übergabe der Schreibvorgänge später folgen.

Zunächst mit freigegebenen Testdaten dieselben Eingaben an beide Module schicken. Bestell-IDs, Reihenfolge, Status, Summen und Fehlerantworten vergleichen. Beim Spiegeln von Produktionsanfragen Stichprobengröße und Parallelität begrenzen. Doppelte Abfragen können die Datenbank stärker belasten. Ändert sich eine Bestellung zwischen den Abfragen, kann eine gewöhnliche Aktualisierung wie eine Abweichung aussehen. Möglichst denselben Datenstand vergleichen und Fälle mit abweichendem Stand zur Nachprüfung festhalten.

![Berechtigung prüfen und anhand von Umschalter und Kontogruppe das Modul wählen. Beide Module lesen dieselbe Bestelldatenbank und antworten im bisherigen Format.](/assets/diagrams/technical/de-2026-11-29-legacy-order-modernization-part-1.svg)

Berechtigung prüfen und anhand von Umschalter und Kontogruppe das Modul wählen. Beide Module lesen dieselbe Bestelldatenbank und antworten im bisherigen Format.

Der Pseudocode zeigt den Weg einer Listenanfrage. Gespiegelte Vergleichsanfragen sind ausgelassen.

```text
authorize(request.account)
if rollout.enabled and rollout.includes(request.account):
    module = newOrderReadModule
else:
    module = legacyOrderReadModule
return module.list(request, existingOrderDB).asExistingResponse()
```

## 3. Feste Kontogruppen umstellen

Interne Betriebskonten zuerst auf den neuen Pfad leiten. Jedes Konto behält seinen Pfad auch nach dem Neuladen. Beim Blättern vermischen sich so keine Versionen, und Anfragen eines betroffenen Kontos lassen sich nachverfolgen.

Für denselben Zeitraum **Fehlerrate, Antwortzeit und Datenbanklast** beider Pfade vergleichen. Auch prüfen, ob im Arbeitsalltag stornierte Bestellungen fehlen oder Bestellungen fremder Filialen sichtbar werden. Vor der Ausweitung Grenzwerte und Beobachtungszeitraum vereinbaren. Die Stichprobe soll übliche Bestellspitzen und häufige Tätigkeiten abdecken. Das Vorgehen, zuerst eine kleine Gruppe auszuwerten und danach über die Ausweitung zu entscheiden, heißt Canary-Rollout. [Canarying Releases im Google SRE Workbook](https://sre.google/workbook/canarying-releases/)

## Runbook für die Umstellung

| Schritt | Zuständigkeit | Ausführung und Prüfung |
|---|---|---|
| Vorbereiten | Release-Verantwortliche | Version, Zielkonten, Ort des Umschalters und Dashboard-Links festhalten. In der Vorproduktionsumgebung prüfen, dass neue Anfragen bei deaktiviertem Umschalter das alte Modul erreichen. |
| Starten | Bereitschaftsdienst | Interne Konten umstellen und Startzeit notieren. Normale Abfragen, verweigerten Zugriff, Datumsgrenzen und Seitenwechsel prüfen. |
| Ausweiten | Bereitschaftsdienst und Fachverantwortliche | Die nächste Gruppe umstellen, wenn Fehlerrate, Antwortzeit, Datenbanklast und Ergebnisvergleich im vereinbarten Zeitraum die Kriterien erfüllen. Bei kleiner Stichprobe oder ungeklärter Abweichung beim aktuellen Umfang bleiben. |
| Anhalten | Bereitschaftsdienst | Die Ausweitung stoppen, wenn Bestellungen fremder Filialen sichtbar sind, benötigte Bestellungen fehlen oder Fehler, Latenz oder Last vereinbarte Grenzen überschreiten. |
| Zurückschalten | Release-Verantwortliche | Den Umschalter deaktivieren. Bei bereits umgestellten Konten prüfen, dass Neuladen und Seitenwechsel wieder den alten Pfad verwenden. Falls die Last das Problem war, auch Vergleichsabfragen abschalten. |
| Wiederherstellung prüfen | Bereitschaftsdienst und Fachverantwortliche | Prüfen, dass der neue Pfad keine Anfragen mehr erhält und wichtige Abfragen sowie Kennzahlen sich erholt haben. Bei unberechtigter Einsicht die Vorfallbearbeitung starten und den betroffenen Umfang ermitteln. |

Das Zurückschalten genügt hier, weil **die Schreibvorgänge und das Datenbankschema unverändert bleiben und die neue Abfrage keine externen Vorgänge auslöst**. Ändern sich diese Voraussetzungen bei einer späteren Umstellung, zuerst festlegen, wie bereits angenommene Schreibvorgänge erhalten und schon ausgelöste externe Wirkungen abgeglichen werden.

Vor dem Entfernen des alten Pfads prüfen, ob neben der Administrationsoberfläche auch Batchjobs, Exporte oder ältere Clients dieselbe Abfrage direkt aufrufen. Sobald die Verantwortlichen verbleibende Abhängigkeiten und Wiederherstellungsunterlagen geprüft haben, den alten Pfad und Umschalter entfernen. Das neue Lesemodul kann dann als Vorlage für die nächste Funktion dienen.

Weiter — [Legacy-Modernisierung, Teil 2: Eine Outbox in die Bestelltransaktion aufnehmen](../2026-11-29-legacy-order-modernization-part-2/)
