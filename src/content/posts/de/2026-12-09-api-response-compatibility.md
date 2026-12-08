---
{
  "title": "Warum kann ein einziges neues Feld eine API brechen?",
  "description": "Ein voraussichtliches Lieferdatum, ein neuer Bestellstatus und ein weggelassenes null zeigen, wie ältere Clients JSON lesen und ihre Oberfläche aktualisieren.",
  "language": "de",
  "translationKey": "2026-12-09-api-response-compatibility",
  "routeSlug": "2026-12-09-api-response-compatibility",
  "kind": "post",
  "publishedAt": "2026-12-09T06:37:09+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "api",
    "jackson",
    "compatibility"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Die offizielle Dokumentation und die Exceptions für Feld und Enum sowie die Ergebnisse für DTO und JSON-Baum wurden mit JDK 21 und Jackson Databind 2.20.0 geprüft. Ansicht und Cache dienen der Veranschaulichung.",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

Die API für Bestelldetails liefert jetzt ein voraussichtliches Lieferdatum. Die vorhandenen Felder bleiben gleich und der Server antwortet mit `200 OK`. Trotzdem lässt sich die Detailansicht in einer älteren Version der App nicht mehr öffnen. Beim Lesen des unbekannten JSON-Felds hat die App eine Exception ausgelöst.

Ob eine API-Änderung kompatibel ist, hängt davon ab, **wie bereits eingesetzte Clients die Antwort des neuen Servers lesen und verwenden**. Dazu ändern wir dieselbe Bestellantwort jeweils an einer Stelle: Wir ergänzen ein Feld, senden einen neuen Statuswert und vergleichen schließlich `null` mit einem fehlenden Schlüssel.

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## Nach der Ergänzung des Lieferdatums öffnet sich die Bestellansicht nicht mehr

Der neue Server sendet `"estimatedDeliveryDate": "2026-12-12"`. Das DTO des alten Java-Clients enthält nur `orderId`, `status` und `trackingNumber`. Ist in Jackson `FAIL_ON_UNKNOWN_PROPERTIES` aktiviert, löst das neue Feld eine `UnrecognizedPropertyException` aus. Bei deaktivierter Option überspringt der Client das neue Feld und liest die drei vorhandenen Felder. [Jackson-Optionen zur Deserialisierung](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

Wenn bereits eingesetzte Clients unbekannte Felder ablehnen, kann selbst ein zusätzliches optionales Antwortfeld Auswirkungen haben. In diesem Fall lässt sich die bisherige Antwort beibehalten und **das Feld nur dann senden, wenn ein neuer Client es anfordert**. Alternativ können zuerst Clients ausgerollt werden, die mit der erweiterten Antwort umgehen können.

## Das Feld `status` erhält einen neuen Wert

Diesmal bleiben die Felder gleich, aber `status` erhält den Wert `RETURN_REQUESTED`. Das `enum` des alten Clients enthält nur `PAID` und `SHIPPED`. Selbst wenn Jackson unbekannte **Felder** ignoriert, löst die Standard-Deserialisierung des Enums beim Lesen des neuen **Werts** eine `InvalidFormatException` aus. [Umgang von Jackson mit unbekannten Enum-Werten](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

Einen neuen Status einzulesen und zu entscheiden, welche Aktionen dabei erlaubt sind, sind zwei verschiedene Dinge. Die App kann die Bestelldetails auch bei einem unbekannten Status anzeigen. Wenn sie ihn als `PAID` deutet und dadurch die Schaltfläche zum Stornieren freigibt, ändert sich das fachliche Verhalten. Wer die Statuswerte erweitern will, sollte zuerst festlegen, **wie der Client unbekannte Statuswerte anzeigt und welche Aktionen er dabei einschränkt**. [Kompatibilitätsrichtlinien in Google AIP-180](https://google.aip.dev/180)

## Ohne `null` bleibt die alte Sendungsnummer stehen

Ob die Antwort `"trackingNumber": null` enthält oder `trackingNumber` ganz fehlt, landet in diesem Beispiel im `String`-Feld eines gewöhnlichen Java-DTOs jeweils `null`. Wer mit Jacksons `JsonNode` nach dem Schlüssel sucht, erhält für `has("trackingNumber")` bei einem expliziten `null` den Wert `true` und bei einem fehlenden Schlüssel `false`. [Jackson-Dokumentation zu `JsonNode.has`](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

Der Unterschied zeigt sich, wenn die Ansicht Bestelldaten im Cache hält und **nur die in der Antwort vorhandenen Schlüssel überschreibt**. Ein `null` löscht die gespeicherte Sendungsnummer. Fehlt der Schlüssel, bleibt der Eintrag und damit auch die alte Nummer erhalten. Werden unter diesem Vertrag über die Serialisierungseinstellungen alle `null`-Werte weggelassen, kann sich die Ansicht selbst bei erfolgreichen DTO-Tests anders verhalten. [Google AIP-180 zur Serialisierungskompatibilität](https://google.aip.dev/180)

## Das Jackson-Beispiel ausführen

Die alte DTO-Klasse liest das Bestell-JSON mit zwei Jackson-Konfigurationen. Der JSON-Baum zeigt, ob der Schlüssel für die Sendungsnummer vorhanden ist.

![Änderungen an der Bestellantwort. Lieferdatum ergänzt → strikt: Fehler / tolerant: OK. RETURN_REQUESTED → Standard-Enum: Fehler. null / Schlüssel fehlt → DTO: beide null. has im JSON-Baum → true / false](/assets/img/architecture/api-response-compatibility-de.svg)

Benötigt werden JDK 21 und Jackson Databind 2.20.0. `com.fasterxml.jackson.core:jackson-databind:2.20.0` als Abhängigkeit hinzufügen, den folgenden Code als `OrderCompatibility.java` speichern und mit den Abhängigkeiten im Klassenpfad ausführen.

```java
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;

public class OrderCompatibility {
    public enum Status { PAID, SHIPPED }
    public record Order(String orderId, Status status, String trackingNumber) {}

    public static void main(String[] args) throws Exception {
        String original = """
            {
              "orderId": "O-42",
              "status": "PAID",
              "trackingNumber": null
            }
            """;
        String withDate = original.replace("null",
                "null, \"estimatedDeliveryDate\": \"2026-12-12\"");
        String newStatus = original.replace("PAID", "RETURN_REQUESTED");
        String withoutTracking = original.replace(",\n  \"trackingNumber\": null", "");

        var strict = new ObjectMapper()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        var lenient = strict.copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

        try {
            strict.readValue(withDate, Order.class);
            throw new AssertionError("Expected an unknown-field exception");
        } catch (UnrecognizedPropertyException e) {
            System.out.println(e.getClass().getSimpleName());
        }
        System.out.println(lenient.readValue(withDate, Order.class));

        try {
            lenient.readValue(newStatus, Order.class);
            throw new AssertionError("Expected an unknown-enum exception");
        } catch (InvalidFormatException e) {
            System.out.println(e.getClass().getSimpleName());
        }

        for (String response : new String[]{original, withoutTracking}) {
            Order order = strict.readValue(response, Order.class);
            boolean hasTracking = strict.readTree(response).has("trackingNumber");
            System.out.printf("DTO trackingNumber=%s, tree has=%s%n",
                    order.trackingNumber(), hasTracking);
        }
    }
}
```

Tatsächliche Ausgabe

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## Vor dem Rollout die Antwort mit dem alten Client lesen

Sobald die Servertests bestätigen, dass der Server das erwartete JSON zurückgibt, sollte die Antwort mit **dem DTO und den Parser-Einstellungen des aktuell eingesetzten Clients** gelesen werden. Nach erfolgreichem Einlesen lohnt sich die Prüfung, wie die Schaltflächen beim neuen Status erscheinen und wie der Cache bei einem leeren Wert aktualisiert wird. Mit diesem Test lässt sich vor dem Rollout erkennen, ob eine kleine JSON-Änderung im PR bis zur Benutzeroberfläche reicht.

*Prüfumfang · Die Bestelldetails sind ein fiktives Beispiel. Mit JDK 21 und Jackson Databind 2.20.0 habe ich die Exceptions beim neuen Feld und beim neuen Statuswert sowie die Ergebnisse für DTO und JSON-Baum bei `null` und bei fehlendem Schlüssel geprüft. Das Verhalten von Ansicht und Cache dient zur Veranschaulichung.*

## Weiterführende Artikel

- [Warum führt Java neue Syntax nicht auf einmal ein?](../2026-12-08-javaone-goetz-language-design/)
- [GraphQL-Einstieg — Nur die Felder für die Bestellansicht abrufen](../2026-12-03-graphql-order-detail/)
