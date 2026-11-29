---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-30-legacy-order-modernization-part-3",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-3",
  "kind": "post",
  "title": "Legacy-Monolith modernisieren, Teil 3: Bestellbenachrichtigungen ohne doppelten Versand umstellen",
  "description": "Bestellbestätigungen migrieren, indem Warteschlangen abgeglichen, Annahme und Zustellung getrennt protokolliert und die Rückkehr zum alten Versandweg vorbereitet werden.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-30-legacy-order-modernization-part-3.md",
  "sourceSha256": "f79a8d5d6a3e0f4229e85d606996ef8ddab9cc7e7d7233fd982b6a97af7ae45c",
  "draftSha256": "1c87adfa735ddb6651be1a3c39cc8ea4e3067ac56e5c8a336013c84926791661",
  "manifestPath": ".pipeline/technical-translations/batch-218/manifest.json",
  "manifestSha256": "8555d96e8dda20b6b0bf79a93647906a0a29d11d26f3802badf0297afa0951fe",
  "publishedAt": "2026-11-29T15:30:10.086Z",
  "updatedAt": "2026-11-29T15:30:10.086Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 241,
    "approvedAt": "2026-11-29T15:30:10.086Z",
    "basis": "Orca 항목 218 작업 지시에 전달된 소유자의 명시적 게시 승인. 주문 알림 이전 3편의 9개 언어판에 한함."
  }
}
---

Bei der Umstellung von Bestellbestätigungen auf einen neuen Worker liegen in der alten Warteschlange noch E-Mails zum Versand. Einige Aufträge wurden noch nicht begonnen. Bei anderen hat der Worker den E-Mail-Anbieter bereits aufgerufen, aber keine Antwort erhalten. Werden beide Gruppen als unversendet übergeben, kann ein Kunde dieselbe Bestätigung zweimal erhalten.

In diesem fiktiven Shop beginnt die Umstellung mit **einem Benachrichtigungstyp, der Bestellbestätigung per E-Mail, und internen Testkonten**. Aus den in Teil 2 geprüften Bestellereignissen entstehen neue Versandaufträge. Nach dem Abgleich der alten Warteschlange werden nur nachweislich unversendete Aufträge übergeben. SMS und Stornierungsbenachrichtigungen folgen nach demselben Verfahren, sobald sich der Versandstatus je Kanal prüfen lässt.

## 1. Den Versandvorgang mit einem fachlichen Schlüssel kennzeichnen

Der alte Batchprozess und der neue Event-Consumer können für dieselbe Bestellung unterschiedliche Nachrichten-IDs erzeugen. Ein reiner ID-Abgleich lässt beide Aufträge neu erscheinen. Beide Wege brauchen einen gemeinsamen **fachlichen Schlüssel**. Bei einer Bestätigungsmail pro Bestellung genügt `orderId + ORDER_CONFIRMATION + EMAIL`. Soll jede Teilstornierung eine Nachricht auslösen, kommt zur Bestell-ID die ID der Stornierung hinzu.

Mit demselben Schlüssel werden alte und neue Aufträge abgeglichen. Der neue Consumer registriert sie in einem Versandprotokoll mit einer Eindeutigkeitsbedingung auf diesem Schlüssel. Existiert der Schlüssel bereits, wird der vorhandene Eintrag geprüft. Löst jemand im Betrieb bewusst einen erneuten Versand aus, wird er als eigener Versand protokolliert und bleibt so von einem regulären Wiederholungsversuch unterscheidbar. Die Outbox-Ereignis-ID dient dazu, mehrfache Ereigniszustellungen nachzuverfolgen. Der fachliche Schlüssel verhindert, dass beide Wege dieselbe Kundenbenachrichtigung erzeugen. [Transactional-Outbox-Muster von AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## 2. Anfragen ohne Antwort zuerst abgleichen

Das Versandprotokoll enthält den fachlichen Schlüssel, den Zeitpunkt des Versuchs, den Versandweg, die Nachrichten-ID des Anbieters und den zuletzt bestätigten Status. Dabei sind drei Fälle zu unterscheiden.

| Eintrag im Versandprotokoll | Vorgehen |
|---|---|
| Anbieteraufruf noch nicht begonnen | Der neue Worker kann den Auftrag nach der Übergabe versenden. |
| Annahme durch den Anbieter bestätigt | Vom neuen Versand ausschließen. Die Zustellung anhand von Einträgen des Anbieters oder Callbacks verfolgen. |
| Antwort nach dem Aufruf ausgeblieben | Automatische Wiederholung ausschließen. Die Annahme anhand eines vom Anbieter unterstützten Anfrageschlüssels oder über die Nachrichtensuche abgleichen. Falls sie nicht feststellbar ist, den Auftrag bis zur Entscheidung des Betriebsteams zurückstellen. |

Unterstützt der Anbieter Idempotenzschlüssel, werden Gültigkeitsdauer und Geltungsbereich geprüft. Dieselbe Anfrage verwendet denselben Schlüssel. Fehlt diese Funktion oder ist die Anfrage beim Anbieter nicht auffindbar, lässt sich aus einer lokalen Eindeutigkeitsbedingung allein kein einmaliger externer Versand ableiten. **Die Annahme durch den Anbieter und die tatsächliche Zustellung an den Empfänger werden getrennt erfasst.** Twilio meldet beispielsweise Versand und Zustellung als separate Nachrichtenstatus. [Twilio-Dokumentation zu Status-Callbacks für ausgehende Nachrichten](https://www.twilio.com/docs/messaging/guides/outbound-message-status-in-status-callbacks)

![Der zuletzt bestätigte Status entscheidet über Übergabe, Zustellverfolgung oder Zurückstellung zum Abgleich.](/assets/diagrams/technical/de-2026-11-30-legacy-order-modernization-part-3.svg)

Dieser Pseudocode ordnet Versandeinträge ein. Anbieteraufrufe und die Prüfung der Versandberechtigung des neuen Workers sind ausgelassen.

```text
classify(lastConfirmedStatus):
    if lastConfirmedStatus == NOT_CALLED:
        return HANDOVER_CANDIDATE
    if lastConfirmedStatus == ACCEPTED:
        return TRACK_DELIVERY
    return HOLD_FOR_RECONCILIATION
```

## 3. Nur den Bereich übergeben, in dem der alte Worker gestoppt wurde

1. **Beide Wege parallel vergleichen, ohne über den neuen Weg zu versenden.** Der neue Consumer ermittelt Empfänger, Benachrichtigungstyp und Versandentscheidung und schreibt das Ergebnis nur ins Prüfprotokoll. Anschließend wird es mit dem alten Ergebnis abgeglichen. Dazu gehören Fälle, in denen sich die Versandentscheidung in letzter Minute ändern kann, etwa kurz vor einer Stornierung.
2. **Übergabebereich festlegen.** Konten, Benachrichtigungstyp und Kanal dokumentieren. In diesem Bereich verhindern, dass der alte Weg neue Aufträge übernimmt. Prüfen, ob noch Prozesse laufen, die bereits Aufträge übernommen haben, oder Aufrufe geplant sind. Neu eingehende Aufträge bleiben unterdessen in der Warteschlange.
3. **Verbleibende Einträge einordnen.** Die alte Warteschlange, laufende Aufträge und Annahmebestätigungen des Anbieters anhand des fachlichen Schlüssels abgleichen. Sicher unversendete Aufträge von solchen mit ausstehender Prüfung unterscheiden. Beim Verschieben wartender Aufträge bleibt der Schlüssel erhalten.
4. **Den neuen Weg aktivieren.** Zuerst bestätigen, dass der alte Worker den Anbieter im betroffenen Bereich nicht mehr aufrufen kann. Danach die Versandberechtigung an den neuen Worker übergeben. Annahme und Zustellung mit internen Testkonten prüfen und anschließend auf die nächste Kontengruppe ausweiten.

Ein Änderungsprotokoll für eine Einstellung belegt die Übergabe noch nicht. Aufträge, die der alte Worker vorher übernommen hat, können erst später ausgeführt werden. Bei der Übergabe prüfen, ob alle alten Ausführungen beendet sind, oder einen gemeinsamen Versandweg nutzen, der die aktuelle Berechtigung direkt vor dem Anbieteraufruf prüft. Bereits an den Anbieter gesendete Anfragen bleiben auch bei verspäteter Antwort Teil des Abgleichs.

## Runbook für den Umstellungstag

| Signal | Sofortmaßnahme | Bedingung für die Wiederaufnahme |
|---|---|---|
| **Dieselbe Bestätigungsmail wurde zweimal angenommen** | Neue Sendungen im betroffenen Bereich stoppen. Das Ausmaß anhand des fachlichen Schlüssels und der Nachrichten-ID des Anbieters ermitteln. | Der doppelte Versandweg ist gesperrt. Bereits angenommene Anfragen sind aus den Wiederholungsversuchen entfernt. |
| **Antworten oder Callbacks des Anbieters verspäten sich** | Unklare Annahmen von automatischen Wiederholungen ausschließen. Versandversuche mit verspäteten Callbacks abgleichen. | Angenommene, nicht angenommene und noch zu prüfende Anfragen sind getrennt. Verspätete Callbacks überschreiben einen feststehenden Status nicht irrtümlich. |
| **Der Rückstau nimmt nicht ab** | Die Ausweitung anhalten. Wartezeit des ältesten Auftrags, Anbieterfehler und Zahl der Wiederholungen prüfen. Nach Behebung der Ursache mit einer kleinen Menge fortfahren. | Die Wartezeit des ältesten Auftrags sinkt. Benachrichtigungen für neue Bestellungen werden in der vereinbarten Zeit bearbeitet. |
| **Rückkehr zum alten Versandweg erforderlich** | Neue Sendungen durch den neuen Worker stoppen und laufende Aufrufe prüfen. Über den neuen Weg angenommene und noch zu prüfende Aufträge von Wiederholungen im alten Weg ausschließen. Nur sicher unversendete Aufträge zurückgeben. | Im betroffenen Bereich versendet nur der alte Worker. Repräsentative Bestellungen werden ohne erneuten Versand verarbeitet. |

Vor der Umstellung den Fall nachstellen, dass **der Anbieter die Anfrage annimmt und der Worker vor Eingang der Antwort beendet wird**. Wird dieser Auftrag auch nach der Rückkehr zum alten Weg nicht automatisch wiederholt, ist geprüft, dass beide Worker ihre Entscheidung auf denselben Versandverlauf stützen.

Im nächsten Teil werden Statistiken aus denselben Bestellereignissen parallel gebildet. Vor dem Vergleich der Bestellzahlen wird geprüft, **ob alte und neue Berichte bei Teilerstattungen und am Monatswechsel dieselben Transaktionen demselben Zeitraum zuordnen**.

Vorheriger Artikel — [Legacy-Modernisierung, Teil 2: Eine Outbox in die Bestelltransaktion aufnehmen](../2026-11-29-legacy-order-modernization-part-2/)

Nächster Artikel — [Legacy-Modernisierung, Teil 4: Bestellstatistiken parallel berechnen und Berichte umstellen](../2026-11-30-legacy-order-modernization-part-4/)
