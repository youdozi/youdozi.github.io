---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-legacy-order-modernization-part-2",
  "routeSlug": "2026-11-29-legacy-order-modernization-part-2",
  "kind": "post",
  "title": "Legacy-Modernisierung, Teil 2: Eine Outbox in die Bestelltransaktion aufnehmen",
  "description": "Bestelländerungen und Ereignisse gemeinsam speichern und Zustellung, Wiederholungen, Reihenfolge und Rückkehr zum alten Pfad vor der Freigabe prüfen.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-modernization-part-2.md",
  "sourceSha256": "15b60de13eabe91c38dd43438155282757997e57f910c00c974619821541b4a7",
  "draftSha256": "e79beb67057b855b491acfdf0021767223bfe7bd6e619236b312fef17ab2d7b4",
  "manifestPath": ".pipeline/technical-translations/batch-213/manifest.json",
  "manifestSha256": "d22743aaafdc316b7b0a2866607492e4508d81d813cd79402c32f76e15f5ee38",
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

Die Bestellung ist gespeichert, doch der Benachrichtigungsworker erfährt nichts davon. Auch der umgekehrte Fall ist möglich: Der Kunde erhält eine Eingangsbestätigung, obwohl das Speichern fehlgeschlagen ist. Wenn Datenbankzugriff und Nachrichtenversand getrennt laufen, kann ein Ausfall zwischen beiden Schritten dazu führen.

Um dieses Risiko bei laufender Bestellannahme zu senken, **Bestelländerung und zu veröffentlichendes Ereignis in derselben Datenbanktransaktion speichern**. Ein separater Worker liest und versendet bestätigte Einträge. Das ist eine **transaktionale Outbox**. Der fiktive Shop dient dazu, den Prüfablauf vor dem tatsächlichen Versand und der Aktualisierung von Produktionsstatistiken zu zeigen. [Transactional Outbox bei AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## 1. Alle Pfade ermitteln, die Bestellungen ändern

Eine Outbox allein in der Kunden-API erfasst keine Stornierungen im Adminbereich, Rückrufe von Zahlungsdienstleistern oder geplante Jobs. Wenn diese Pfade direkt in die Bestelltabelle schreiben, ändert sich der Status ohne Ereignis.

Zuerst ermitteln, wo Bestellannahme, Zahlungsbestätigung und abgeschlossene Stornierung festgehalten werden. Batchjobs, Datenbanktrigger und manuelle Wiederherstellungsskripte einbeziehen. **Alle Pfade im Pilotbetrieb sollen dieselbe Logik für Bestelländerungen durchlaufen.** Verbleibende direkte Schreibzugriffe klären, bevor für diese Pfade auf Ereignisse vertraut wird.

Der Ereignisname soll einen bereits eingetretenen Geschäftsvorfall beschreiben. `OrderCancellationRequested` und `OrderCancelled` stehen zum Beispiel für unterschiedliche Sachverhalte. Ist für den Abschluss einer Stornierung eine Rückerstattungsbestätigung nötig, kann ein `OrderCancelled` beim Eingang des Antrags zu früh eine Abschlussmeldung auslösen.

## 2. Bestelländerung und Ereignis gemeinsam speichern

Der Pseudocode zeigt die Reihenfolge der Schritte. Bei jeder Bestelländerung, die ein Ereignis auslöst, steigt die Veröffentlichungssequenz dieser Bestellung um eins. Bei Änderungen ohne Ereignis, etwa einer internen Notiz, bleibt sie gleich.

![Bestellung sperren oder Version prüfen, Übergang validieren und Bestellung mit Outbox speichern. Fehler rollen beide Änderungen zurück.](/assets/diagrams/technical/de-2026-11-29-legacy-order-modernization-part-2.svg)

Bestellung sperren oder Version prüfen, Übergang validieren und Bestellung mit Outbox speichern. Fehler rollen beide Änderungen zurück.

```text
beginTransaction()
    order = lockOrderOrCheckVersion(orderId)
    requireAllowedTransition(order.status, requestedStatus)
    order.status = requestedStatus
    order.publicationSequence += 1
    save(order)
    outbox.insert(eventFor(order, order.publicationSequence))
commitTransaction()
```

Die Outbox enthält `event_id`, `order_id`, Veröffentlichungssequenz pro Bestellung, Ereignistyp, Schemaversion und Zeitpunkt des Ereignisses. Für `event_id` und für das Paar (Bestell-ID, Veröffentlichungssequenz) jeweils eine Eindeutigkeitsbedingung setzen. Nur die zur Zustellung erforderlichen Geschäftsdaten aufnehmen. Keine vollständigen Lieferadressen oder Kontaktdaten aus der Bestellung kopieren.

Scheitert das Schreiben der Bestellung oder der Outbox, werden beide Änderungen zurückgerollt. Der Worker liest nur bestätigte Datensätze. Stürzt die Anwendung unmittelbar nach dem Commit ab, bleibt der Datensatz zur Veröffentlichung erhalten. Ob die Bestellung angenommen wurde, lässt sich unabhängig vom Zustand des Zustellworkers beurteilen.

## 3. Duplikate und abweichende Reihenfolge einplanen

Der Worker reserviert die zuzustellenden Datensätze und sendet die Nachrichten. Er markiert nur Ereignisse als veröffentlicht, deren Annahme der Broker bestätigt hat. Beim Versand im Stapel **das Ergebnis für jedes Ereignis prüfen**. Nach einem Neustart nicht abgeschlossene Datensätze mit derselben `event_id` erneut versuchen.

Fällt der Worker direkt nach Annahme durch den Broker aus, ist der Outbox-Datensatz noch nicht als abgeschlossen markiert. Beim erneuten Versuch kann dasselbe Ereignis nochmals ankommen. Der prüfende Consumer speichert den Verarbeitungsvermerk für `event_id` und die Wirkung in seiner eigenen Datenbank in derselben Transaktion. Erst nach dem Commit bestätigt er die Nachricht. So kann er bei erneuter Zustellung ein verarbeitetes Ereignis erkennen. Externe E-Mails oder SMS lassen sich nicht in diese Datenbanktransaktion aufnehmen. Der nächste Teil behandelt dafür ein eigenes Versandprotokoll und den Abgleich.

Consumer mit Reihenfolgeanforderungen prüfen die **Veröffentlichungssequenz je Bestellung**. War 4 die letzte übernommene Nummer und kommt 6 zuerst, wird 6 zurückgestellt und geprüft, ob 5 verspätet ist oder fehlt. Das gilt für den prüfenden Consumer, der alle Bestellereignisse erhält. Wer nur einzelne Ereignistypen abonniert, kann erwartbare Lücken haben und braucht eine eigene Reihenfolgevereinbarung.

## 4. Vor Benachrichtigungen und Statistiken abgleichen

Im ersten Release werden Outbox-Einträge geschrieben, aber **nur der prüfende Consumer** empfängt Ereignisse. Er erfasst den Empfang, ohne Kunden zu benachrichtigen oder Produktionskennzahlen zu aktualisieren. **Zur Veröffentlichung vorgesehene Zustandsübergänge** aus dem Bestellverlauf mit Outbox und Empfangsprotokoll abgleichen. Bei Gesamtzahlen kann ein fehlendes Ereignis für eine Bestellung durch ein Duplikat für eine andere verdeckt werden. Deshalb nach Bestellung und Übergang abgleichen.

| Nachzustellender Fall | Erwartetes Ergebnis |
|---|---|
| Schreiben in die Outbox schlägt fehl | Die Bestelländerung wird zurückgerollt. Es gibt kein zuzustellendes Ereignis. |
| Worker stoppt unmittelbar nach dem Bestell-Commit | Bestellung und Outbox-Eintrag bleiben erhalten. Nach Neustart wird das Ereignis zugestellt. |
| Worker stoppt direkt nach Annahme durch den Broker | Dieselbe ID kann erneut zugestellt werden. Das Prüfergebnis wird einmal übernommen. |
| Sequenz 6 kommt vor 5 | 6 zurückstellen, 5 prüfen und in Reihenfolge übernehmen. |
| Ein Batchjob ändert den Status außerhalb der Veröffentlichungslogik | Beim Abgleich von Bestellverlauf und Outbox fällt der fehlende Eintrag auf. |
| Broker ist vorübergehend nicht verfügbar | Unveröffentlichte Datensätze bleiben erhalten. Nach Wiederherstellung nimmt der Rückstand ab. |

## Runbook für den Betrieb

| Situation | Maßnahme | Prüfung vor Wiederaufnahme |
|---|---|---|
| **Unveröffentlichte Ereignisse stauen sich** | Der Bereitschaftsdienst prüft die Anzahl, die Wartezeit des ältesten Eintrags und aktuelle Sendefehler. Nach Wiederherstellung von Worker oder Broker zunächst eine begrenzte Menge mit den ursprünglichen IDs erneut senden. | Ältere Ereignisse werden zuerst verarbeitet, der Rückstand sinkt und die Datenbanklast bleibt im zulässigen Bereich. |
| **Ein Zustandsübergang hat kein Ereignis** | Die Ausweitung stoppen. Die Bestellverantwortlichen ermitteln den Schreibpfad. Fehlende Einträge nur korrigieren, wenn Aufzeichnungen den ursprünglichen Übergang belegen. | Umfang und Korrekturen sind nachvollziehbar. Der Reproduktionstest für den Schreibpfad besteht. |
| **Duplikate oder Sequenzlücken treten auf** | Die Anwendung der Ergebnisse dieses Consumers stoppen. Bestell-ID, Ereignis-ID und zuletzt angewandte Sequenz festhalten. Outbox und Empfangshistorie abgleichen, um die Wiederverarbeitung einzugrenzen. | Den Consumer wieder starten, sobald doppelte Wirkungen verhindert werden und die Lücken behoben sind. |
| **Die Outbox-Änderung beeinträchtigt Bestellschreibvorgänge** | Die Ausweitung stoppen. Zum bisherigen Bestellpfad zurückkehren und betroffene Bestellungen sowie den Zeitpunkt erfassen, ab dem Outbox-Einträge fehlen. Den prüfenden Consumer ebenfalls anhalten. | Bestellungen lassen sich wieder erstellen und stornieren. Die Aufzeichnungslücke abgleichen und ihre Auswirkungen auf nachgelagerte Consumer klären. |

Der Schritt ist abgeschlossen, wenn sich jeder veröffentlichungspflichtige Übergang im Bestellverlauf erklären lässt und eine Wiederholung nach einer Unterbrechung dieselbe Prüfwirkung nur einmal übernimmt. Mit diesem Nachweis kann der nächste Teil die bestehende Versandwarteschlange abgleichen und den Benachrichtigungsversand kanalweise an den neuen Worker übergeben.

Zurück — [Legacy-Monolith modernisieren, Teil 1: Zuerst die Bestellliste umstellen](../2026-11-29-legacy-order-modernization-part-1/)

Nächster Artikel — [Legacy-Monolith modernisieren, Teil 3: Bestellbenachrichtigungen ohne doppelten Versand umstellen](../2026-11-30-legacy-order-modernization-part-3/)
