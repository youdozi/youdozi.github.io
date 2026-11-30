---
{
  "title": "Architektur für den eigenen Onlineshop, Teil 1: Prototyp mit einer Anwendung und PostgreSQL",
  "description": "Produkte und verkaufbare SKUs modellieren, den Preis erneut prüfen und einen Bestellsnapshot speichern.",
  "language": "de",
  "translationKey": "2026-11-30-own-store-architecture-part-1",
  "routeSlug": "2026-11-30-own-store-architecture-part-1",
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
    "https://www.postgresql.org/docs/17/ddl-constraints.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Die PostgreSQL-17-Dokumentation zu Constraints wurde geprüft. Testdaten und Bestellsnapshot wurden einschließlich Fehlerfällen isoliert ausgeführt."
}
---

Der Prototyp soll zeigen, **ob Kunden eine Bestellung aufgeben und einsehen können und das Betriebsteam denselben Vorgang bearbeiten kann**. Im fiktiven Shop verkauft ein einzelner Händler physische Waren aus einem Lager in einer Währung. Eine Anwendung bedient Shop und Verwaltung und schreibt in eine verwaltete PostgreSQL-Instanz. Die Testdatenbank ist von der Produktion getrennt. Ein Simulator in der Anwendung liefert Zahlungsfreigabe, Ablehnung oder Zeitüberschreitung.

## Daten und Reihenfolge der Umsetzung

Produkt 10, **Canvas Tote**, hat zwei Varianten: SKU 101 `TOTE-NVY` und SKU 102 `TOTE-NAT`. Beide kosten je 18.000 KRW, mit je einem Stück Bestand. Warenkorb 301 enthält ein Stück von SKU 101. Beträge werden in Won, der kleinsten Einheit von KRW, als Ganzzahlen gespeichert. Pro SKU sind 1–99 Stück erlaubt, bei Stückpreisen von 0 bis 100000000 Won. Die Summe ergibt sich aus gespeichertem Stückpreis × Menge je Position. Versandkosten, Steuern und Rabatte bleiben im Beispiel außen vor.

| Schritt | Umsetzung und Kontrolle |
|---|---|
| Katalog → Warenkorb | Das Betriebsteam erfasst Produkt, Preise und Bestände je SKU. Kunden wählen Variante und Menge. Unbekannte SKUs und unzulässige Mengen werden abgewiesen. |
| Angebot → Bestellung | Der Server prüft Verkaufsstatus, Preis und Bestand erneut und kopiert SKU-Code, Stückpreis und Menge in die Bestellung. Bei geändertem Preis zeigt er das neue Angebot zur Bestätigung. |
| Simulierte Zahlung → Abfrage | Freigabe, Ablehnung und Zeitüberschreitung ausprobieren. Kunden sehen das Ergebnis. Das Betriebsteam findet Bestellung 9001 und prüft den vereinbarten Betrag. |

Beide SQL-Blöcke der Reihe nach in einer leeren PostgreSQL-17-Testdatenbank ausführen. Primärschlüssel identifizieren Zeilen. Fremdschlüssel verknüpfen vorhandene Produkte, SKUs, Warenkörbe und Bestellungen. Zusammengesetzte Primärschlüssel verhindern doppelte SKU-Positionen. Pro Warenkorb ist eine Bestellung zulässig. Danach schließt die Anwendung den Warenkorb.

```sql
CREATE TABLE product (
  id bigint PRIMARY KEY,
  title text NOT NULL
);
CREATE TABLE sku (
  id bigint PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES product(id),
  code text NOT NULL UNIQUE,
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  listed boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL
);
CREATE TABLE inventory (
  sku_id bigint PRIMARY KEY REFERENCES sku(id),
  on_hand integer NOT NULL CHECK (on_hand >= 0)
);
CREATE TABLE cart (
  id bigint PRIMARY KEY
);
CREATE TABLE cart_item (
  cart_id bigint REFERENCES cart(id),
  sku_id bigint REFERENCES sku(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku_id)
);
CREATE TABLE shop_order (
  id bigint PRIMARY KEY,
  cart_id bigint NOT NULL UNIQUE REFERENCES cart(id),
  currency text NOT NULL CHECK (currency = 'KRW'),
  status text NOT NULL CHECK (status IN ('pending', 'reserved', 'confirmed', 'cancelled'))
);
CREATE TABLE order_item (
  order_id bigint REFERENCES shop_order(id),
  sku_id bigint REFERENCES sku(id),
  sku_code text NOT NULL,
  unit_minor bigint NOT NULL CHECK (unit_minor BETWEEN 0 AND 100000000),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (order_id, sku_id)
);

INSERT INTO product VALUES (10, 'Canvas Tote');
INSERT INTO sku VALUES
  (101, 10, 'TOTE-NVY', 18000, true, '2026-11-01 00:00:00+00'),
  (102, 10, 'TOTE-NAT', 18000, true, '2026-11-01 00:00:00+00');
INSERT INTO inventory VALUES (101, 1), (102, 1);
INSERT INTO cart VALUES (301);
INSERT INTO cart_item VALUES (301, 101, 1);
```

### Den Warenkorb als Bestellung speichern

![Warenkorb 301 · 1 × SKU 101 → Angebot, Preis und Bestand prüfen → Bestellung 9001 speichern / Angebot aktualisieren](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-de.svg)

Die Grafik verfolgt den Kauf einer einzelnen SKU aus Warenkorb 301. `301`, `101`, `9001` und `18000` sind Beispielparameter. Die Anwendung authentifiziert den Eigentümer des Warenkorbs und vergibt die Bestell-ID auf dem Server. Der bestätigte Preis dient zum Vergleich, gespeichert wird der Preis aus der gesperrten SKU-Zeile. `pending` bedeutet hier, dass die Zahlung aussteht. Bestand wird dabei weder reserviert noch abgebucht.

```sql
BEGIN;
DO $$
DECLARE
  line record;
  expected_price constant bigint := 18000;
BEGIN
  SELECT s.id, s.code, s.price_minor, c.quantity, i.on_hand
    INTO line
    FROM cart_item c
    JOIN sku s ON s.id = c.sku_id
    JOIN inventory i ON i.sku_id = s.id
   WHERE c.cart_id = 301 AND s.id = 101 AND s.listed
     FOR UPDATE OF c, s, i;

  IF NOT FOUND OR line.price_minor <> expected_price
               OR line.on_hand < line.quantity THEN
    RAISE EXCEPTION 'refresh_quote';
  END IF;

  INSERT INTO shop_order VALUES (9001, 301, 'KRW', 'pending');
  INSERT INTO order_item VALUES
    (9001, line.id, line.code, line.price_minor, line.quantity);
END $$;
COMMIT;

SELECT o.id, o.currency, sum(i.unit_minor * i.quantity) AS total_minor
FROM shop_order o JOIN order_item i ON i.order_id = o.id
WHERE o.id = 9001
GROUP BY o.id, o.currency;
```

Erwartet wird `9001 | KRW | 18000`. Bei deaktiviertem Verkauf, Preisänderung oder Fehlbestand löst `refresh_quote` das Rollback von Bestellung und Position aus. Eine Eindeutigkeitsbedingung verhindert eine zweite Bestellung für denselben Warenkorb. Lokal wurden mit PostgreSQL 17.12 die erfolgreiche Ausgabe, Preisänderung, Fehlbestand und Mehrfachverwendung des Warenkorbs geprüft. Die Tests umfassten auch Fremdschlüssel, Eindeutigkeit, Wertebereiche, Währung und einen unveränderten Snapshot nach einer Preisänderung.

## Voraussetzungen für die erste Produktion

Kunden und Betriebsteam können Freigabe, Ablehnung und laufende Bearbeitung unterscheiden und dieselbe Bestellung finden. Testbestellungen, Testkunden, Zahlungsschlüssel und Webhook-Adressen bleiben in einer separaten Umgebung und werden vom Produktionsimport ausgeschlossen. Vor echten Zahlungen sind Bestandskonkurrenz, Wiederholungen, Zahlungsabgleich, Berechtigungen und Wiederherstellung zu prüfen. Der nächste Teil reserviert den Bestand für dieselbe Testbestellung 9001.

## Verwandte Artikel

- [Datenbankentwurf für den Onlinehandel](../2026-11-22-commerce-database-design/)
- [Entwurf der Shopoberfläche](../2026-11-23-commerce-storefront-design/)

## Offizielle Dokumentation

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

Weiter — [Architektur für den eigenen Onlineshop, Teil 2: Bestand und Zahlung in der ersten Produktion](../2026-11-30-own-store-architecture-part-2/)
