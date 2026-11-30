---
{
  "title": "Architektur für den eigenen Onlineshop, Teil 2: Bestand und Zahlung in der ersten Produktion",
  "description": "Reservierungen, externe Zahlungsversuche, Versand und Erstattungen im modularen Monolithen getrennt verwalten.",
  "language": "de",
  "translationKey": "2026-11-30-own-store-architecture-part-2",
  "routeSlug": "2026-11-30-own-store-architecture-part-2",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/explicit-locking.html",
    "https://docs.stripe.com/api/idempotent_requests",
    "https://docs.stripe.com/webhooks"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Zeilensperren in PostgreSQL und die Stripe-Verträge für Idempotenz und Webhooks wurden geprüft. Konkurrenz, Wiederholung und Rollback mehrerer SKUs wurden lokal getestet."
}
---

Für die erste Produktion bleiben Produkt-, Bestell-, Bestands-, Zahlungs- und Versandmodule in einer Anwendung. PostgreSQL hält die maßgeblichen Daten. Hintergrundprozesse rufen den Zahlungsdienst auf, bearbeiten abgelaufene Reservierungen, gleichen Zahlungen ab und verschicken Benachrichtigungen. Die fiktive Bestellung 9001 enthält ein Stück `TOTE-NVY` zu 18.000 KRW. Die Datenbank führt den Bestand, der Zahlungsdienst bestätigt den Zahlungseingang.

## Zuerst das Schema erweitern

| Neue Daten | Bedingung und Aufgabe |
|---|---|
| Reservierter Bestand | `inventory.reserved` liegt zwischen 0 und `on_hand`. Dieser Verkaufsbestand lässt bezahlte Stücke auch dann außen vor, wenn sie noch auf den Versand warten. `stock_hold` enthält eine Zeile je Bestellung und SKU, mit Menge und Ablaufzeit. |
| Bestellanfragen und Zahlungsversuche | `checkout_request` speichert Anfrage-Hash und Bestell-ID mit eindeutigem Paar aus Kunde und Anfrageschlüssel. `payment_attempt` enthält Bestell-FK, eindeutigen Vorgangsschlüssel, Betrag und Währung. Dienstkonto und Zahlungs-ID bilden ein eindeutiges Paar. |
| Webhooks, Versand und Erstattung | `webhook_inbox` hat einen eindeutigen Schlüssel aus Dienstkonto und Ereignis-ID. `shipment` hat einen Bestell-FK und einen eigenen Status. `refund` hat einen Zahlungs-FK, einen positiven Betrag, einen eindeutigen Vorgangsschlüssel und ein eindeutiges Paar aus Dienstkonto und Erstattungs-ID. |
| Outbox und Audit | `outbox` erlaubt hier eine Zeile pro Bestellung und Ereignistyp. Das Audit erfasst Akteur, Ziel, Zeitpunkt und Grund. |

Bestellungen sind ausstehend, reserviert, bestätigt oder storniert. Zahlungsversuche sind angefragt, ungeklärt, erfolgreich oder fehlgeschlagen. Versand ist in Vorbereitung oder versandt. Erstattungen sind angenommen, in Bearbeitung, ungeklärt, abgeschlossen oder fehlgeschlagen. Preise und Positionen werden vor dem gemeinsamen Commit von Bestellung und Anfrageschlüssel festgelegt. Bei gleichem Kunden, Schlüssel und Hash liefert der Server die vorhandene Bestellung. Ein anderer Hash ist ein Konflikt. Zur Reservierung eingereichte Positionen bleiben unveränderlich.

## Bestand in einer kurzen Transaktion reservieren

![Bestellung 9001 · pending → Bestellung sperren → SKU-Reihenfolge → Reservierung + Outbox / Rollback bei Fehler](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-de.svg)

Das Reservierungs-DDL und den Aufruf in der PostgreSQL-17-Testdatenbank aus Teil 1 ausführen. Der Eingabewert ist Bestell-ID `9001`. Erst die Bestellung sperren, dann die SKUs nach aufsteigender unveränderlicher numerischer ID. Dieselbe Reihenfolge gilt beim Ablauf, Verbrauch oder Storno. Die Grafik zeigt die erste Reservierung einer Bestellung mit `pending`.

```sql
ALTER TABLE inventory ADD COLUMN reserved integer NOT NULL DEFAULT 0
  CHECK (reserved BETWEEN 0 AND on_hand);

CREATE TABLE stock_hold (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  sku_id bigint NOT NULL REFERENCES inventory(sku_id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'consumed', 'released')),
  PRIMARY KEY (order_id, sku_id)
);
CREATE TABLE outbox (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  event_type text NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (order_id, event_type)
);

CREATE FUNCTION reserve_order(p_order_id bigint) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  current_status text;
  item record;
  deadline timestamptz := statement_timestamp() + interval '15 minutes';
BEGIN
  SELECT status INTO current_status FROM shop_order
    WHERE id = p_order_id FOR UPDATE;
  IF current_status = 'reserved' THEN
    RETURN current_status;
  END IF;
  IF current_status IS DISTINCT FROM 'pending' OR NOT EXISTS (
    SELECT 1 FROM order_item WHERE order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'order_not_reservable';
  END IF;

  FOR item IN
    SELECT sku_id, quantity FROM order_item
      WHERE order_id = p_order_id ORDER BY sku_id
  LOOP
    UPDATE inventory SET reserved = reserved + item.quantity
      WHERE sku_id = item.sku_id AND on_hand - reserved >= item.quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'insufficient_stock for SKU %', item.sku_id;
    END IF;
    INSERT INTO stock_hold VALUES
      (p_order_id, item.sku_id, item.quantity, deadline, 'active');
  END LOOP;

  UPDATE shop_order SET status = 'reserved' WHERE id = p_order_id;
  INSERT INTO outbox (order_id, event_type) VALUES (p_order_id, 'stock_reserved');
  RETURN 'reserved';
END $$;

BEGIN;
SELECT reserve_order(9001);
COMMIT;
```

Erwartet wird `reserved` und ein reserviertes Stück von SKU 101. Reservierung und Outbox-Ereignis werden zusammen gespeichert. Ein erneuter Aufruf für eine reservierte Bestellung liefert den vorhandenen Status. Für fehlende oder nicht reservierbare Bestellungen tritt `order_not_reservable` auf. Bei `insufficient_stock` werden auch Änderungen an zuvor bearbeiteten SKUs zurückgerollt. Die Beispielfrist beträgt 15 Minuten. In Produktion sind kurze Sperr- und Anweisungszeitlimits und eine erneute Fristprüfung im Hintergrundprozess vorgesehen. Lokal unter 17.12 wurden Erfolg, Wiederholung, Konkurrenz zweier Sitzungen um das letzte Stück und vollständiges Rollback bei Fehlbestand der zweiten SKU geprüft.

## Zahlung und Versand anbinden

Der Hintergrundprozess liest die Outbox nach dem Commit. Er sperrt die Bestellung und prüft Frist und Zahlungsstatus. Er überspringt bereits erfolgreiche Zahlungen. Laufende oder ungeklärte Versuche setzt er fort oder gleicht sie ab. Entscheidung und Speichern eines neuen Versuchs erfolgen in derselben Transaktion unter der Bestellsperre. Der Betrag ergibt sich aus dem Bestellsnapshot. Er speichert Zahlungsversuch und stabilen Idempotenzschlüssel in einer kurzen Transaktion, ruft den Dienst **außerhalb der DB-Transaktion** auf und speichert die Antwort separat. Nach einem Absturz lässt sich derselbe Vorgang mit derselben ID fortsetzen. Empfänger prüfen Schlüssel und Status, damit doppelte Ereignisse keine Wirkung wiederholen. Eine Zeitüberschreitung bleibt ungeklärt, bis der ursprüngliche Vorgang abgeglichen ist. Nach Ablauf des Dienstschlüssels kann ein blind wiederholter Aufruf erneut abbuchen.

Beim Webhook werden unveränderter Anfrageinhalt, Signatur, Konto und Umgebung geprüft. Die Ereignis-ID wird vor der Antwort dauerhaft gespeichert. Bei der Verarbeitung werden Bestellung, Zahlungs-ID, Betrag und Währung abgeglichen. Bei doppelter oder vertauschter Zustellung helfen der gespeicherte Status und eine Abfrage beim Dienst. Die Erfolgsseite im Browser zeigt ein Ergebnis an. Stripe liefert ein Beispiel für dienstspezifische Schlüssel und Signaturen.

Ablauf und Zahlungsbestätigung sperren dieselbe Bestellung. Geht das Geld bei gültiger Reservierung ein, werden `reserved` und `on_hand` um die Menge gesenkt, und die Reservierung wird verbraucht. Diese Änderungen zusammen mit der Bestellbestätigung speichern und danach den Versand freigeben. Beim Ablauf sinkt nur die Reservierung. Bei Zahlungsbestätigung nach Freigabe den Versand stoppen und den Status abgleichen. Mit stabiler Vorgangs-ID eine offene Autorisierung stornieren oder einen eingezogenen Betrag erstatten. Für Teilbeträge wird die Zahlungszeile gesperrt. **Abgeschlossene, laufende und ungeklärte Erstattungen plus neuer Betrag ≤ eingezogener Betrag** muss vor dem Speichern gelten. Geht die Antwort verloren, wird der alte Vorgang vor einer neuen Erstattung beim Dienst abgefragt.

## Reihenfolge der Produktionsumstellung

Zuerst Tabellen und Constraints bereitstellen. Dann Hintergrundprozesse und Webhook-Empfang mit Signaturprüfung in der Testumgebung anschließen. Preis- und Bestandsänderungen, Versand und Freigabe von Erstattungen erhalten getrennte Rollen. Der Server prüft den Zugriff auf Bestellungen. Auditspuren für Bestellungen und Erstattungen sichern. Backups isoliert wiederherstellen und Wiederherstellungspunkt und Dauer festhalten. Vor wenigen echten Bestellungen das letzte Stück, doppelte und vertauschte Ereignisse, verspätete Zahlungen und konkurrierende Erstattungen proben. Ausgeführt wurde das Reservierungs-SQL. Zahlung, Webhooks, Versand und Wiederherstellung sind Entwurfs- und Prüfpunkte vor dem Start.

## Verwandte Artikel

- [Der letzte Artikel auf Lager](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [Entwurf der Verwaltungsoberfläche](../2026-11-23-commerce-admin-screen/)

## Offizielle Dokumentation

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

Zurück — [Architektur für den eigenen Onlineshop, Teil 1: Prototyp mit einer Anwendung und PostgreSQL](../2026-11-30-own-store-architecture-part-1/)

Weiter — [Architektur für den eigenen Onlineshop, Teil 3: Engpässe messen und mit dem Traffic skalieren](../2026-11-30-own-store-architecture-part-3/)
