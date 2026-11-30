---
{
  "title": "Legacy-Modernisierung, Teil 5: Schreibverantwortung für Bestellerstellung und Stornierung übertragen",
  "description": "Wiederholungsrouten festlegen, Schreibvorgänge für Bestellungen und Stornierungen übergeben und Bedingungen für die Rückkehr klären.",
  "language": "de",
  "translationKey": "2026-11-30-legacy-order-modernization-part-5",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-5",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:15+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "event-driven-architecture",
    "idempotency"
  ],
  "reviewSources": [
    "https://docs.stripe.com/api/idempotent_requests"
  ]
}
---

In diesem fiktiven Shop klickt ein Kunde auf die Bestellschaltfläche. Der Server speichert die Bestellung, doch die Antwort geht verloren. Wechselt die Route vor dem nächsten Versuch, kann das neue System dieselbe Anfrage annehmen und eine zweite Bestellung anlegen. Für die Umstellung ist zuerst festzulegen, **welches System dieselbe Erstellungsanfrage und Schreibvorgänge zur selben Bestell-ID bis zum Abschluss bearbeitet**.

## 1. Die Route für Wiederholungsversuche vor der Bestellerstellung festlegen

Die Bestell-ID steht erst nach der Erstellung fest. Bis dahin bestimmen Kunde und Anfrageschlüssel, welcher Pfad die erste Anfrage annimmt. In einem für beide Pfade zugänglichen Eintrag **Anfrageschlüssel, Verarbeitungspfad, Verarbeitungsstatus und Bestell-ID** verknüpfen. Kommt derselbe Schlüssel mit einem anderen Warenkorb oder Betrag erneut an, liegt ein Eingabekonflikt vor.

Die Bestellung kann erfolgreich festgeschrieben sein, obwohl die Verbindung vor der Antwort über die Annahme abbricht. Deshalb den Anfrageschlüssel auch in der Transaktion zur Bestellerstellung speichern, damit ein Wiederholungsversuch die bestehende Bestellung findet. Bei einer Ausweitung auf weitere Konten bleiben bereits angenommene Anfragen auf ihrem zugewiesenen Pfad.

## 2. Stornierungen und administrative Änderungen an das zuständige System leiten

Sobald das neue Modul einen Teil der neuen Bestellungen annimmt, spätere Stornierungen, Zahlungs-Callbacks und Änderungen durch die Administration an das jeweils zuständige System leiten. Für bestehende Bestellungen vor der Übergabe einen Umfang festlegen und laufende Schreibvorgänge und asynchrone Aufgaben prüfen. Vor der Übergabe alte Worker anhalten und nachsehen, ob begonnene Schreibvorgänge abgeschlossen sind. Die aktuelle Zuständigkeit beim Schreiben prüfen, damit auch ein verspätet wieder aktiver Worker keine Änderungen vornehmen kann.

Treffen Versandbestätigung und Stornierungsanfrage gleichzeitig ein, entscheidet der Status derselben Bestellung darüber, welcher Übergang gelingt. Beim Aktualisieren eine Sperre oder eine Versionsprüfung verwenden. Solange Erstattungen oder Bestandsfreigaben ausstehen, die Bestellung als `Stornierung in Bearbeitung` erfassen. Erst nach Verbuchung der erforderlichen Ergebnisse gilt die Stornierung als abgeschlossen. Jede externe Operation erhält eine eigene Vorgangs-ID. Geht die Antwort des Zahlungsdienstleisters verloren, die ursprüngliche Anfrage oder den Erstattungsvorgang abgleichen. Vor der Wiederverwendung eines Idempotenzschlüssels des Anbieters dessen Geltungsbereich und Gültigkeitsdauer prüfen. [Beispiel für idempotente Anfragen bei Stripe](https://docs.stripe.com/api/idempotent_requests)

## Ablaufplan für die Umstellung der Schreibvorgänge

<div class="runbook-table">

| Zeitpunkt oder Signal | Maßnahme |
|---|---|
| **Vor der Umstellung** | Die für Bestellungen zuständige Person probt Wiederholungen nach verlorenen Antworten, den Wettlauf zwischen Versand und Stornierung, Teilerstattungen und späte Zahlungs-Callbacks. Die für das Deployment zuständige Person prüft, dass alte Worker nicht mehr schreiben können und verspätete Anfragen das aktuell zuständige System erreichen. |
| **Beide Pfade schreiben auf dieselbe Bestellung** | Ausweitung und neue Schreibvorgänge im betroffenen Bereich anhalten. Laufende Vorgänge ermitteln, Änderungshistorie und externe Auswirkungen abgleichen und ein einziges schreibberechtigtes System festlegen. |
| **Ausfall vor dem Commit auf dem neuen Pfad** | Prüfen, dass der neue Pfad keine Schreibvorgänge festgeschrieben und keine externen Anfragen gestartet hat. Sind beide Bedingungen erfüllt, zum alten Pfad zurückkehren. |
| **Ausfall nach dem Commit auf dem neuen Pfad** | Die Annahme vorübergehend begrenzen und neu festgeschriebene Bestellungen und Stornierungen sowie externe Vorgänge sichern. Die Schreibverantwortung nur dann zurückgeben, wenn die Kompatibilität mit der alten Version und die Rückübertragung der Änderungen nachgewiesen sind. Sonst den Fehler im neuen führenden System beheben und dort fortfahren. |

</div>

Die Umstellung endet erst nach dem erfolgreichen Eingang neuer Bestellungen. Auch Stornierungen von Bestellungen aus der Zeit vor der Umstellung und späte Zahlungs-Callbacks bearbeiten. Anschließend prüfen, ob Vorgänge übrig sind, die allein der alte Pfad bearbeiten kann.

Vorheriger Artikel — [Legacy-Modernisierung, Teil 4: Bestellstatistiken parallel berechnen und Berichte umstellen](../2026-11-30-legacy-order-modernization-part-4/)

Nächster Artikel — [Legacy-Modernisierung, Teil 6: Das alte Bestellsystem sicher außer Betrieb nehmen](../2026-11-30-legacy-order-modernization-part-6/)
