---
{
  "title": "GraphQL-Einstieg — Nur die Felder für die Bestellansicht abrufen",
  "description": "Eine Bestellabfrage zeigt die Feldauswahl, null und Teilfehler in GraphQL sowie die Zuordnung und Bündelung von Feldabrufen in Spring Boot.",
  "language": "de",
  "translationKey": "2026-12-03-graphql-order-detail",
  "routeSlug": "2026-12-03-graphql-order-detail",
  "kind": "post",
  "publishedAt": "2026-12-03T21:28:04+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "graphql",
    "spring-boot",
    "api"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "Die GraphQL-Spezifikation und die offiziellen Dokumentationen zu GraphQL und Spring wurden geprüft. Schema, Abfrage, Variablen und Antwort wurden abgeglichen. Das Beispiel wurde weder auf einem Spring-Boot-Server noch mit einer Datenbank ausgeführt.",
  "reviewSources": [
    "https://graphql.org/learn/schema/",
    "https://graphql.org/learn/queries/",
    "https://spec.graphql.org/September2025/#sec-Type-System",
    "https://graphql.org/learn/mutations/",
    "https://graphql.org/learn/subscriptions/",
    "https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors",
    "https://docs.spring.io/spring-boot/reference/web/spring-graphql.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping",
    "https://graphql.org/learn/performance/",
    "https://graphql.org/learn/authorization/",
    "https://graphql.org/learn/pagination/",
    "https://graphql.org/learn/security/"
  ]
}
---

Eine Bestellkarte in der mobilen App braucht nur die Bestellnummer und den Status. Die Detailansicht benötigt zusätzlich Artikel, Mengen und den Versandstatus. Mit GraphQL verwenden beide Ansichten dasselbe Feld `order` und wählen jeweils die benötigten Antwortfelder. Der Server legt die verfügbaren Felder und Typen im Schema fest und ermittelt die Feldwerte mit Resolvern. [GraphQL-Schemas](https://graphql.org/learn/schema/) · [GraphQL-Abfragen](https://graphql.org/learn/queries/)

## Den API-Vertrag im Schema festlegen

Die Bestell-ID ist in diesem Schema Pflicht, und `order` kann `null` zurückgeben. Auch bei einer vorhandenen Bestellung kann `shipment` vor dem Versand `null` sein. Bei `items: [OrderItem!]!` dürfen weder die Liste noch ihre Elemente `null` sein. Eine leere Liste ist zulässig. [Typsystem der GraphQL-Spezifikation](https://spec.graphql.org/September2025/#sec-Type-System)

```graphql
type Query {
  order(id: ID!): Order
}

type Order {
  id: ID!
  status: OrderStatus!
  items: [OrderItem!]!
  shipment: Shipment
}

enum OrderStatus {
  PAID
  SHIPPED
  CANCELLED
}

type OrderItem {
  sku: String!
  quantity: Int!
}

type Shipment {
  status: String!
}
```

Das Beispiel definiert nur eine lesende `Query`. Eine Zustandsänderung wie die Stornierung einer Bestellung lässt sich in `Mutation` definieren. Änderungen des Versandstatus lassen sich über `Subscription` als Ereignisse empfangen. [GraphQL-Mutationen](https://graphql.org/learn/mutations/) · [GraphQL-Subscriptions](https://graphql.org/learn/subscriptions/)

## Die Felder für die jeweilige Ansicht wählen

Die Detailansicht sendet die folgende Abfrage mit `{"id":"9001"}` als Variablen. Für eine kompakte Karte in der Bestellliste genügt es, unter demselben Feld `order(id: $id)` nur `id` und `status` auszuwählen. [GraphQL-Abfragen und Variablen](https://graphql.org/learn/queries/)

```graphql
query OrderDetail($id: ID!) {
  order(id: $id) {
    id
    status
    items {
      sku
      quantity
    }
    shipment {
      status
    }
  }
}
```

![Die Detailansicht sendet OrderDetail für die Bestell-ID 9001. Der Server löst Query.order aus dem Schema auf und liefert die gewählten Felder mit dem Status PAID und shipment als null.](/assets/img/architecture/graphql-order-detail-de.svg)

Die Grafik zeigt den Weg von der Anfrage der Detailansicht bis zur Antwort für eine noch nicht versandte Bestellung.

So kann die Antwort für eine bezahlte, noch nicht versandte Bestellung aussehen. Das ausgewählte Feld `shipment` ist ohne Wert und steht daher als `null` in der Antwort. Fehlt `shipment` in der Anfrage, fehlt das Feld auch in der Antwort.

```json
{
  "data": {
    "order": {
      "id": "9001",
      "status": "PAID",
      "items": [
        {"sku": "TOTE-NVY", "quantity": 1}
      ],
      "shipment": null
    }
  }
}
```

Der Client sollte sowohl `data` als auch `errors` prüfen. Schlägt etwa der Aufruf des Versanddienstes fehl, kann der Server die Bestelldaten zurückgeben, `shipment` auf `null` setzen und den Fehler in `errors` melden. So kann die Ansicht zwischen einer noch nicht versandten Bestellung und einem fehlgeschlagenen Abruf unterscheiden. Ein Fehler in einem mit `!` markierten Feld kann sich bis zu einem übergeordneten Feld ausbreiten, das `null` zulässt. [Ausführungsfehler in der GraphQL-Spezifikation](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Felder in Spring Boot zuordnen

In Spring Boot liegt die Schemadatei unter `src/main/resources/graphql/`. Annotationen von Spring for GraphQL ordnen Java-Methoden den Feldern zu. [GraphQL-Konfiguration in Spring Boot](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Controller in Spring for GraphQL](https://docs.spring.io/spring-graphql/reference/controllers.html)

| Feld im Schema | Zuordnung in Spring |
| --- | --- |
| `Query.order` | Eine Methode mit `@QueryMapping` nimmt die Bestell-ID entgegen und liefert eine Bestellung, die der aktuelle Nutzer einsehen darf. |
| `Order.id`, `Order.status` | Spring liest die entsprechenden Eigenschaften des zurückgegebenen Bestellobjekts. |
| `Order.shipment` | Liegen Versanddaten in einem separaten Dienst, kann `@SchemaMapping` sie beim Anfragen des Felds abrufen. |
| `Order.shipment` in einer Bestellliste | Lassen sich Versanddaten für mehrere Bestellungen gemeinsam abrufen, bündelt `@BatchMapping` die Abrufe. |

Die Anzahl der Antwortfelder und die Anzahl der Datenbankabfragen sind getrennt zu prüfen. Wenn der Bestellabruf die Positionen bereits liest, ändert das Weglassen von `items` den Datenbankaufwand nicht. Wird der Versandstatus in der Bestellliste pro Bestellung einzeln abgefragt, kann ein N+1-Problem entstehen. Je Bestellung kommt dann ein Abruf zur ursprünglichen Listenabfrage hinzu. Prüfe nach dem Bündeln, ob die Zahl der ausgeführten SQL-Anweisungen und externen Aufrufe tatsächlich sinkt. [Batch-Mapping in Spring](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [GraphQL-Performance](https://graphql.org/learn/performance/)

## Wann sich GraphQL anbietet

GraphQL kommt infrage, wenn App, Website und Verwaltungsansicht häufig unterschiedliche Kombinationen derselben Bestelldaten benötigen. Bei wenigen Ansichten und einem stabilen Antwortformat hält auch eine REST-API wie `GET /orders/{id}` den Vertrag einfach.

Vergleiche zunächst die Bestelldetails und die Bestellliste. Prüfe, ob Nutzer fremde Bestellungen einsehen können, wie viele Datenbank- und externe API-Aufrufe ein zusätzliches Feld verursacht und ob die Ansicht bei einem Fehler allein im Versandabruf noch die Bestelldaten zeigt. Begrenze bei Listen die Seitengröße. Bei APIs mit stark verschachtelten Abfragen kommen auch Tiefen- oder Kostenlimits infrage. [GraphQL-Autorisierung](https://graphql.org/learn/authorization/) · [GraphQL-Paginierung](https://graphql.org/learn/pagination/) · [GraphQL-Sicherheit](https://graphql.org/learn/security/)

Schema und Antwort veranschaulichen das Verhalten. Das Beispiel wurde weder auf einem Spring-Boot-Server noch mit einer Datenbank ausgeführt.
