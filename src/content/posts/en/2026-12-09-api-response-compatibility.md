---
{
  "title": "How Can Adding One Field Break an API?",
  "description": "See how a delivery date, a new order status, and an omitted null affect JSON parsing and screen behavior in older clients.",
  "language": "en",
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
  "reviewScope": "Checked the official documentation and reproduced the field and enum exceptions and the DTO and JSON tree results with JDK 21 and Jackson Databind 2.20.0. The screen and cache are illustrative.",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

We added an estimated delivery date to the order detail API. The existing fields stayed the same, and the server returned `200 OK`. Yet an older version of the app could no longer open the order details. It threw an exception while reading a JSON field it had never seen before.

To judge API compatibility, look at **how the clients already in use read and act on the new server response**. Take the same order response and change one thing at a time: add a field, send a new status, then compare `null` with an omitted key.

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## Adding a delivery date stops the order screen from opening

The new server sends `"estimatedDeliveryDate": "2026-12-12"`. The old Java client's DTO has only `orderId`, `status`, and `trackingNumber`. With Jackson's `FAIL_ON_UNKNOWN_PROPERTIES` enabled, the new field triggers an `UnrecognizedPropertyException`. A client with that option disabled skips the new field and reads the three existing ones. [Jackson deserialization options](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

If clients already in use reject unknown fields, even adding an optional response field can affect them. Keep the old response and **send the field only when a new client asks for it**, or first roll out clients that can handle an extended response.

## The same `status` field gets a new value

Keep the same fields and change `status` to `RETURN_REQUESTED`. The old client's `enum` contains only `PAID` and `SHIPPED`. Even if Jackson is set to ignore unknown **fields**, default enum deserialization throws an `InvalidFormatException` when it reads the new **value**. [How Jackson handles unknown enum values](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

Reading the new status and deciding which actions to allow are separate decisions. The app can still show the order details when it receives a status it has never seen. If it treats that status as `PAID` and enables the cancel button, the business behavior changes. If you plan to extend the set of statuses, first define **how the client should display an unknown status and which actions it should restrict**. [Google AIP-180 compatibility guidance](https://google.aip.dev/180)

## Omitting `null` leaves the old tracking number in place

Read both `"trackingNumber": null` and a response without `trackingNumber` into an ordinary Java DTO's `String` field. In this example the field is `null` in both cases. Check for the key in Jackson's `JsonNode`, though, and `has("trackingNumber")` returns `true` for an explicit `null` and `false` when the key is omitted. [Jackson `JsonNode.has` documentation](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

The difference shows up when a screen keeps order data in a cache and **overwrites only the keys present in the response**. A `null` clears the stored tracking number. An omitted key leaves it untouched, so the old number remains. Under that contract, changing serialization to omit all `null` values can change what the screen does even if individual DTO tests pass. [Google AIP-180 guidance on serialization compatibility](https://google.aip.dev/180)

## Run the Jackson compatibility example

Read the order JSON with the old DTO and two Jackson configurations, then use the JSON tree to check whether the tracking key is present.

![Order response changes. Added date → strict: error / lenient: OK. RETURN_REQUESTED → default enum: error. null / omitted → DTO: both null. JSON tree has → true / false](/assets/img/architecture/api-response-compatibility-en.svg)

Use JDK 21 and Jackson Databind 2.20.0. Add `com.fasterxml.jackson.core:jackson-databind:2.20.0` to your dependencies, save the code as `OrderCompatibility.java`, and run it with the dependencies on the classpath.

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

Observed output

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## Read the response with the old client before deploying

Once server tests confirm that the server returns the intended JSON, read the response with **the DTO and parser settings of the client currently in use**. After it parses successfully, also check how the buttons appear for the new status and how the cache updates when a value is empty. Feeding the new response to the old client before deployment shows whether a small JSON change in a PR reaches all the way to the user interface.

*Verification scope · The order detail scenario is fictional. I used JDK 21 and Jackson Databind 2.20.0 to check the exceptions from adding a field and a status, and the DTO and JSON tree results for `null` versus an omitted key. The screen and cache illustrate those results.*

## Related reading

- [Why doesn’t Java add new syntax all at once?](../2026-12-08-javaone-goetz-language-design/)
- [GraphQL basics — Fetch only the fields an order screen needs](../2026-12-03-graphql-order-detail/)
