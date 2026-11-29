---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-legacy-order-event-driven-migration",
  "routeSlug": "2026-11-29-legacy-order-event-driven-migration",
  "kind": "post",
  "title": "Ein Altsystem für Bestellungen schrittweise auf Ereignisse umstellen",
  "description": "Ein Migrationsplan mit gleichbleibendem Bestell-API-Vertrag, transaktionaler Outbox, Lesemodell, Benachrichtigungen und eindeutiger Schreibzuständigkeit.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-event-driven-migration.md",
  "sourceSha256": "ed91e21207f7c23b3fc4a2f82cdbf39ced8319b31c3d29f8a5558a50466a19a3",
  "draftSha256": "b88bf9628f279833a05577d2a2b8d6e0a5ba58ea6b3339cae4e32104c8667d15",
  "manifestPath": ".pipeline/technical-translations/batch-170/manifest.json",
  "manifestSha256": "ee44bc1d1749d9e7e02986c050be0177835808ed24669365fdd4f54cad8688f6",
  "publishedAt": "2026-11-29T12:38:56.774Z",
  "updatedAt": "2026-11-29T12:38:56.774Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 237,
    "approvedAt": "2026-11-29T12:38:56.774Z",
    "basis": "The owner explicitly approved item 197 and requested publication of the article in nine languages. PR #237 records the selected article and its seven pinned translations."
  }
}
---

Wer ein laufendes Bestellsystem um Ereignisse ergänzt, **beginnt am besten mit der Bestellliste im Adminbereich**. Das Altsystem nimmt Bestellungen weiterhin an und bestätigt sie. Bei jeder Änderung zeichnet es ein Ereignis auf. Ein neuer Consumer baut die Liste aus diesen Ereignissen auf. So lassen sich Lücken, Duplikate und Verzögerungen erkennen, ohne die Verarbeitung von Bestellungen oder Zahlungen zu ändern.

Der vorige Artikel trennte Annahme und Bestätigung und erläuterte, was vor der API-Antwort abgeschlossen sein muss. Hier bleibt der bestehende Vertrag der Bestell-API erhalten. Es geht um die Reihenfolge, in der Lesezugriffe, Benachrichtigungen und Schreibvorgänge umziehen. Das Bestellsystem ist fiktiv. Die folgenden Kriterien dienen der Planung der Migration. [Ereignisgesteuerte Architektur und die Verarbeitung nach dem Bestelleingang](https://youdozi.github.io/en/posts/2026-11-29-event-driven-architecture/)

## 1. Den aktuellen Bestellvertrag festhalten

Was erwartet der Kunde, wenn `POST /orders` Erfolg meldet? Liefert die bestehende API **eine Bestellung mit reserviertem Bestand und autorisierter Zahlung**, muss dieselbe Erfolgsantwort nach Einführung der Ereignisse dieselbe Bedeutung haben. Wer die Bestellung zuerst annehmen und die Zahlung später abwickeln möchte, muss vorab in Kundenoberfläche und API-Vertrag festlegen, was `PENDING` bedeutet und was bei einem Fehler geschieht.

Im Beispiel gelten folgende Migrationskriterien.

| Vorgang | Verhalten, das bei der Migration erhalten bleibt |
| --- | --- |
| Bestätigung der Bestellung | Die bestehende Bestell-API antwortet erst, nachdem sie das Ergebnis der Bestandsreservierung und der Zahlungsautorisierung geprüft hat. |
| Bestellliste im Adminbereich | Eine kurze Verzögerung ist zulässig. Wird die Frist überschritten, kann die Abfrage auf den alten Pfad zurückwechseln. |
| Bestellbenachrichtigungen | Pro Bestellung wird dieselbe Benachrichtigung nur einmal versendet. Das gilt auch bei Wiederholungen und bei der Übergabe. |

Mit diesen Grenzen lassen sich Aufzeichnung und Verarbeitung der Ereignisse in dieselbe Anwendung integrieren. Anschließend kann jede überprüfte Funktion einzeln umziehen. [Das Strangler-Fig-Muster von Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. Die bestehende Bestelltransaktion um eine Outbox ergänzen

Wenn der bisherige Bestellcode `orders` aktualisiert, schreibt er **in derselben Datenbanktransaktion** ein Ereignis in `outbox`. Wird beispielsweise eine Bestellung als `CONFIRMED` gespeichert, liegt `OrderConfirmed` zur Veröffentlichung bereit. Beim Rollback werden weder die Bestelländerung noch der Outbox-Eintrag wirksam. Ein separater Publisher liest bestätigte Einträge und sendet sie an den Broker. [Das transaktionale Outbox-Muster von AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

Das Ereignis enthält `eventId`, `orderId`, `orderVersion`, `eventType` und `schemaVersion`. `eventId` erkennt eine erneute Zustellung. `orderVersion` zeigt, bis zu welchem Stand das Lesemodell diese Bestellung übernommen hat. Dazu werden sämtliche Schreibpfade und Batch-Jobs daraufhin geprüft, ob jede Änderung des Bestellstatus auch in der Outbox landet.

Stoppt der Publisher direkt nach dem Senden, kann er dieselbe Nachricht erneut senden, weil die Markierung für die Veröffentlichung fehlt. Consumer müssen mit Duplikaten rechnen. Der Consumer für das Lesemodell **schreibt die verarbeitete `eventId` und die Änderung der Lesetabelle in derselben Transaktion fest**, bevor er die Nachricht beim Broker bestätigt. Stoppt er vor dem Commit, wird die Nachricht erneut verarbeitet. Bei einer erneuten Zustellung nach dem Commit erkennt er das Duplikat am Verarbeitungseintrag. [AWS zur Behandlung von Duplikaten und Reihenfolge bei der Outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![Der Consumer empfängt ein Bestellereignis und überspringt Duplikate. Bei einem neuen Ereignis speichert er die ID, prüft die Version, führt den Commit aus und bestätigt die Nachricht.](/assets/diagrams/technical/de-2026-11-29-legacy-order-event-driven-migration.svg)

Das Diagramm und der Pseudocode zeigen den Ablauf im Consumer für das Lesemodell. Das Ereignis enthält den vollständigen Bestellzustand, den die Bestellliste benötigt. Eine Eindeutigkeitsbedingung auf der Ereignis-ID schützt den Verarbeitungseintrag. Die Lesetabelle vergleicht und aktualisiert die Version je Bestellung atomar. Bei einem Fehler wird die Transaktion zurückgerollt, ohne die Nachricht zu bestätigen.

```text
consume(event):
    transaction:
        if insert_processed_if_absent(event.eventId):
            upsert_admin_order_if_newer(
                event.orderId, event.orderVersion, event.adminState
            )
    acknowledge(event)
```

## 3. Ergebnisse vergleichen und dann Lesezugriffe umschalten

Die Adminoberfläche liest weiter aus der alten Datenbank. Unterdessen befüllt ein Snapshot der Bestellungen eine separate Lesetabelle, und der Consumer übernimmt spätere Änderungen. **Snapshot-Zeitpunkt und Startposition im Änderungsstrom müssen zusammenpassen**, damit während der Erstbefüllung eingehende Bestellungen erfasst werden.

Das Ereignis enthält im Beispiel den gesamten Zustand, den die Bestellliste braucht. Der Consumer übernimmt nur eine höhere `orderVersion`. Nach Version 4 mit dem Status „zugestellt“ ändert eine verspätete Version 3 mit „versandt“ die Anzeige nicht mehr. Enthalten Ereignisse nur Änderungen, ist zu klären, welche übersprungenen Versionen benötigt werden und wie sich Lücken schließen oder Ereignisse erneut abspielen lassen.

Vor dem Umschalten werden Status und Betrag für dieselbe Bestellung und Version verglichen. Liegt das Lesemodell zurück, wird das zunächst als **Verzögerung der Projektion** erfasst. Fälle, die nach Ablauf der Frist noch zurückliegen, werden untersucht. Zuerst nutzen interne Mitarbeitende die neue Liste. Dabei werden auch Filter, Sortierung und Seitennavigation verglichen. Bei Problemen lässt sich der Lese-Flag ausschalten und die alte Liste wieder nutzen. Die Schreibzuständigkeit bleibt hier gleich, sodass neu gespeicherte Bestellungen an ihrem Ort bleiben können.

## 4. Den Versand von Benachrichtigungen schrittweise übergeben

Wenn die Leseergebnisse zuverlässig übereinstimmen, folgen die Bestellbenachrichtigungen. Zuerst **ermittelt und protokolliert der neue Consumer nur, was er senden würde**. Der alte Code sendet weiterhin. Ein Abgleich mit dem Sendeverlauf zeigt fehlende oder doppelte Versandabsichten.

Bei der Umschaltung bekommt jede Bestellung einen festen Versandpfad. Der neue Consumer übernimmt beispielsweise nur Bestellungen, die nach Aktivierung des Flags angenommen wurden. Der bisherige Pfad schließt ältere Bestellungen ab. Können beide Pfade dieselbe Benachrichtigung senden, schützt ein **gemeinsamer fachlicher Schlüssel** wie `orderId + notificationType` vor doppeltem Versand. An der `eventId` allein lässt sich nicht erkennen, ob der bisherige Pfad die Benachrichtigung bereits gesendet hat.

Bei einem Timeout des Mail-Aufrufs kann der Anbieter die Anfrage bereits angenommen haben. Unterstützt er einen Idempotenzschlüssel, lässt sich der Aufruf mit demselben Schlüssel wiederholen. Alternativ entscheidet das abgefragte Versandergebnis über einen erneuten Versuch. Ist beides nicht möglich, bleibt der automatische Neuversand aus und der Fall wird manuell abgeglichen. Bei der Rückkehr **gehen neue Bestellungen zurück an den bisherigen Versandpfad**. Bereits eingereihte Benachrichtigungen werden auf ihrem zugewiesenen Pfad abgeschlossen oder nach Abgleich des Versandstatus übergeben.

## 5. Schreibzuständigkeit übertragen, soweit eine Rückkehr möglich ist

Wenn die getrennte Bestellliste und die Benachrichtigungen das Betriebsproblem beheben, können Schreibvorgänge im Altsystem bleiben. Sollen auch Bestandsreservierungen oder Zahlungsvorgänge umziehen, beginnt die Migration in einem Bereich, in dem **genau ein System für Schreibvorgänge zuständig sein kann**, etwa bei einer Funktion oder einem Mandanten. Ausschlaggebend sind der tatsächlich veränderte Bestand und Zahlungszustand. Ändern zwei Mandanten denselben Bestand, bleibt die Schreibzuständigkeit bei mandantenbasiertem Routing geteilt.

Solange der alte Code den neuen Zustand lesen kann und laufende Schreibvorgänge eindeutig zugeordnet werden können, lässt sich das Routing zurückstellen. Hat das neue System einen Zustand geschrieben, den der alte Code nicht versteht, oder eine externe Zahlung autorisiert, reicht die Rückkehr beim Routing allein nicht aus. Laufende Arbeit wird abgeschlossen oder bereinigt und mit der maßgeblichen Datenquelle abgeglichen. Falls nötig, folgt eine fachliche Kompensation wie das Freigeben einer Bestandsreservierung oder das Stornieren einer Zahlung. [Das Muster zum schrittweisen Austausch von Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

### Fehlerfälle vor der Umschaltung nachstellen

| Fehler auslösen | Erfolgskriterium |
| --- | --- |
| Bestelltransaktion zurückrollen | Weder die Bestelländerung noch das Ereignis zur Veröffentlichung wird wirksam. |
| Publisher direkt nach dem Senden an den Broker stoppen | Der Versand setzt bei Einträgen ohne Veröffentlichungsmarkierung wieder ein. Eine erneute Zustellung ändert das Lesemodell nicht doppelt. |
| Nach der neuesten Version eine ältere senden | Die Ansicht behält den neueren Zustand. |
| Beim Mail-Aufruf einen Timeout auslösen | Ein automatischer Neuversuch erfolgt nur, wenn derselbe Idempotenzschlüssel oder eine Statusabfrage ein Duplikat verhindern kann. |
| Neuen Consumer direkt nach dem Umschalten stoppen | Neue Bestellungen können sicher auf den bisherigen Pfad zurück. Laufende Bestellungen und Benachrichtigungen bleiben nachvollziehbar. |

Die erste Auslieferung bleibt klein. **Eine Outbox kommt zur bestehenden Bestelltransaktion hinzu, und ein internes Lesemodell für den Adminbereich dient zum Vergleich.** Wenn Änderungen lückenlos ankommen, Duplikate abgefangen werden und der Lesezugriff zurückgestellt werden kann, lässt sich die nächste Funktion auswählen.
