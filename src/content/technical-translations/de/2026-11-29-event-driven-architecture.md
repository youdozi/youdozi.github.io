---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-11-29-event-driven-architecture",
  "routeSlug": "2026-11-29-event-driven-architecture",
  "kind": "post",
  "title": "Ereignisgesteuerte Architektur: Wer übernimmt die Arbeit nach dem Bestelleingang?",
  "description": "Ein Onlineshop zeigt den Unterschied zwischen Bestelleingang und Bestätigung und erklärt die transaktionale Outbox sowie doppelte oder verspätete Ereignisse.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-event-driven-architecture.md",
  "sourceSha256": "b0e7e5683dbab19081a20a7670c2b7532378975383c031a0596365a0fd2a0b0a",
  "draftSha256": "f770ac4098ba56f3275dd9e2fb787aecfd5c086e73d5032745314dcad3e4e402",
  "manifestPath": ".pipeline/technical-translations/batch-169/manifest.json",
  "manifestSha256": "48012380bcea345baf0a839511bc6fb5cacf8eaf81806413211ab70284ef9c05",
  "publishedAt": "2026-11-29T05:27:03.064Z",
  "updatedAt": "2026-11-29T05:27:03.064Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 236,
    "approvedAt": "2026-11-29T05:27:03.064Z",
    "basis": "The owner explicitly requested publication of the approved event-driven architecture draft using the established nine-language workflow; PR #236 records the selected article and its seven pinned translations."
  }
}
---

Wenn ein Onlineshop eine Bestellung annimmt, muss er den Kunden benachrichtigen, die Bestellung im Betriebsdashboard anzeigen und sie in der Statistik erfassen. Ruft die Bestell-API alle diese Dienste direkt auf, kann ein langsamer Benachrichtigungsserver auch die Antwort auf die Bestellung verzögern. Der Shop dient hier als Beispiel.

In einer ereignisgesteuerten Architektur veröffentlicht der Bestelldienst **die Tatsache, dass eine Bestellung eingegangen ist**. Der Benachrichtigungsdienst und der Statistikdienst erhalten dasselbe Ereignis und erledigen jeweils ihre Aufgabe. Der Bestelldienst kann den Eingang quittieren, ohne auf die Benachrichtigung oder die Statistik zu warten. Zunächst muss klar sein, **welche Arbeiten abgeschlossen sind, wenn der Kunde „Bestellung eingegangen“ liest**. [Ereignisgesteuerte Architektur im Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)

## Bestelleingang und Bestellbestätigung unterscheiden

`PlaceOrder` ist ein **Befehl**, eine Bestellung anzunehmen. Der Bestelldienst kann eine ungültige Anfrage ablehnen. `OrderPlaced` ist das **Ereignis**, das der Dienst nach Eingang der Bestellung veröffentlicht. Der Benachrichtigungsdienst meldet den Eingang und der Statistikdienst zählt die Bestellung. Abonniert später auch ein Betriebsdashboard das Ereignis, braucht die Bestell-API keinen zusätzlichen Dashboard-Aufruf, sofern das Ereignis bereits alle nötigen Angaben enthält.

Müssen etwa noch Ware reserviert und die Zahlung autorisiert werden, sehen Kunden **Bestellung eingegangen · Bestätigung ausstehend**. Sind beide Bedingungen erfüllt, wird die Bestellung bestätigt und `OrderConfirmed` veröffentlicht. Lässt sich die Ware nicht reservieren, muss der Fehlerstatus erfasst und die nötige Folgearbeit erledigt werden. Wurde die Zahlung bereits autorisiert, muss die Autorisierung unter Umständen aufgehoben werden. Ereignisnamen, Bestellstatus und Kundenanzeige sollten dasselbe ausdrücken.

## Die Bestellung kann gespeichert sein und das Ereignis trotzdem fehlen

Angenommen, der Prozess endet direkt nach dem Commit der Bestellung, bevor er das Ereignis veröffentlicht. Die Bestellung bleibt in der Datenbank, aber der Benachrichtigungs- und der Statistikdienst erfahren nichts davon. Wird zuerst veröffentlicht und schlägt dann das Speichern fehl, können Consumer eine Bestellung bearbeiten, die gar nicht existiert.

Eine Möglichkeit ist die **transaktionale Outbox**. Die Bestellzeile und die zu veröffentlichende Ereigniszeile werden in derselben Datenbanktransaktion gespeichert. Ein separater Relay-Prozess liest die bestätigten Ereignisse und sendet sie an den Broker. Hält das Relay nach dem Commit an, findet es den zu veröffentlichenden Datensatz nach dem Neustart weiterhin in der Datenbank. [Das Transactional-Outbox-Muster von AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![Bestellzeile und Outbox-Zeile werden gemeinsam bestätigt. Eingangsantwort und Veröffentlichung an den Broker laufen unabhängig. Abonnenten verarbeiten das Ereignis getrennt für Benachrichtigung, Zählung und Dashboard.](/assets/diagrams/technical/de-2026-11-29-event-driven-architecture.svg)

Nach dem Commit können die Eingangsantwort und die Veröffentlichung durch das Relay unabhängig ablaufen. Benachrichtigung, Zählung und Dashboard-Aktualisierung sind einzelne Ergebnisse auf der Abonnentenseite. Die Grafik zeigt den Erfolgsfall.

Führen Sie das folgende Beispiel mit einer Bestellung in Python 3 aus. Eine Liste vertritt den Broker, und die Ausgabezeilen stehen für die Ergebnisse der Abonnenten. Zur besseren Lesbarkeit ruft das Beispiel die Teile in fester Reihenfolge auf. In der Architektur kann das Relay unabhängig von der Antwort auf bereits bestätigten Zeilen arbeiten. Das Beispiel zeigt nur den Erfolgsfall und lässt Wiederholungen und Dublettenbehandlung weg.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL);
    CREATE TABLE outbox (order_id TEXT NOT NULL, event_type TEXT NOT NULL);
""")
broker = []

def place_order(order_id):
    with db:
        db.execute("INSERT INTO orders VALUES (?, ?)", (order_id, "received"))
        db.execute("INSERT INTO outbox VALUES (?, ?)", (order_id, "OrderPlaced"))
    return f"Order received: {order_id}"

def relay():
    for event in db.execute("SELECT order_id, event_type FROM outbox"):
        broker.append(event)

def subscribers(event):
    order_id, event_type = event
    if event_type == "OrderPlaced":
        return [f"Notification: {order_id}", "Order count: +1", f"Dashboard: {order_id}"]

print(place_order("order-1"))
relay()
print(*subscribers(broker[0]), sep="\n")
```

Für diesen einzelnen Lauf ist folgende Ausgabe zu erwarten.

```text
Order received: order-1
Notification: order-1
Order count: +1
Dashboard: order-1
```

## Auch bei erneuter Zustellung die fachliche Wirkung nur einmal anwenden

Der Broker kann ein Ereignis bereits angenommen haben, wenn das Relay anhält, noch bevor es die Verarbeitung in der Outbox als abgeschlossen markiert. Beim Neustart kann es dieselbe `eventId` erneut veröffentlichen. Erhöht der Statistik-Consumer den Zähler jedes Mal, wird dieselbe Bestellung doppelt gezählt.

Der Statistik-Consumer kann eine Eindeutigkeitsbedingung für `eventId` verwenden und **Verarbeitungsnachweis und Aktualisierung des Zählers in derselben Datenbanktransaktion** zusammenfassen. Hat er die ID schon verarbeitet, überspringt er die Aktualisierung. Für Aktionen wie den E-Mail-Versand über einen externen Dienst, die nicht an derselben Transaktion teilnehmen können, braucht es einen eigenen Mechanismus, etwa einen vom Versanddienst unterstützten Idempotenzschlüssel. [AWS-Hinweise zu doppelten Nachrichten](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues)

Manchmal kommt es auch auf die Reihenfolge an. Empfängt das Dashboard zunächst `OrderCancelled` und erst später `OrderPlaced` für dieselbe Bestellung, könnte das verspätete Eingangsereignis die stornierte Bestellung wieder aufleben lassen. Für diese Projektion des aktuellen Zustands trägt jedes Ereignis eine Bestellversion. Auch wenn die Bestellung in der Projektion fehlt, wird der stornierte Zustand samt Version gespeichert. Das verspätete Ereignis kann diesen Zustand bei einer älteren Version nicht überschreiben. Consumer, die Änderungen kumulieren, können auf die früheren Ereignisse weiterhin angewiesen sein.

## Festlegen, was vor der Antwort fertig sein muss

Wer Ereignisse einführt, hält zunächst fest, **was beim erfolgreichen Rückgabewert der Bestell-API gelten muss**. Hier müssen Bestelleingang und Outbox-Eintrag bereits gespeichert sein. Benachrichtigung und Statistik dürfen später folgen, ohne die Bedeutung des Eingangs zu verändern. Deshalb lassen sie sich gut über Ereignisse abwickeln.

Für den Einstieg genügt es, nur die Benachrichtigung auszulagern. Halten Sie das Relay direkt nach Bestelleingang an und starten Sie es neu, um zu sehen, ob das Ereignis zugestellt wird. Prüfen Sie, ob dasselbe Ereignis bei doppelter Zustellung fachlich nur einmal wirkt und ob sich Veröffentlichungsnachweis und Verarbeitungsfehler anhand der Bestell-ID finden lassen. Wenn diese drei Prüfungen erfolgreich sind, können weitere Folgeaufgaben nach denselben Kriterien ausgelagert werden.

Wie verschiedene Kafka-Consumer dieselben Datensätze lesen und erneut verarbeiten, zeigt der bestehende Praxisartikel. [Kafka Event Streaming mit Partitionen, Consumer-Gruppen, Offsets und Replay](../2026-10-31-kafka-event-streaming/)
