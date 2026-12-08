---
{
  "title": "¿Cómo puede romperse una API por añadir un solo campo?",
  "description": "Una fecha de entrega, un estado nuevo y un null omitido muestran cómo cambian la lectura del JSON y la pantalla en clientes antiguos.",
  "language": "es",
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
  "reviewScope": "Se consultó la documentación oficial y se comprobaron las excepciones de campo y enum y los resultados del DTO y del árbol JSON con JDK 21 y Jackson Databind 2.20.0. La pantalla y la caché son ejemplos ilustrativos.",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

Añadimos la fecha estimada de entrega a la API de detalle de pedidos. Los campos existentes siguen igual y el servidor devuelve `200 OK`. Aun así, una versión antigua de la aplicación ya no puede abrir el detalle del pedido. Al leer el JSON, la aplicación lanza una excepción al encontrar un campo desconocido.

Para determinar si una API sigue siendo compatible, hay que ver **cómo leen y usan la respuesta nueva los clientes que ya están en uso**. Partimos de la misma respuesta del pedido y probamos un cambio cada vez: añadir un campo, enviar un estado nuevo y comparar `null` con una clave omitida.

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## Al añadir la fecha de entrega, el detalle del pedido deja de abrirse

El servidor nuevo envía `"estimatedDeliveryDate": "2026-12-12"`. El DTO del cliente Java antiguo solo tiene `orderId`, `status` y `trackingNumber`. Si está activada la opción `FAIL_ON_UNKNOWN_PROPERTIES` de Jackson, el nuevo campo provoca una `UnrecognizedPropertyException`. Con la opción desactivada, el cliente se salta ese campo y lee los tres existentes. [Opciones de deserialización de Jackson](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

Si los clientes ya desplegados rechazan los campos desconocidos, añadir incluso un campo opcional a la respuesta puede afectarles. En ese caso, puedes conservar la respuesta anterior y **enviar el campo solo cuando lo pida un cliente nuevo**, o desplegar primero clientes capaces de leer una respuesta ampliada.

## El mismo campo `status` recibe un valor nuevo

Esta vez se mantienen los mismos campos y se cambia `status` a `RETURN_REQUESTED`. El `enum` del cliente antiguo solo contiene `PAID` y `SHIPPED`. Aunque Jackson esté configurado para ignorar **campos** desconocidos, la deserialización predeterminada del enum lanza una `InvalidFormatException` al leer el nuevo **valor**. [Cómo trata Jackson los valores de enum desconocidos](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

Poder leer un nuevo estado y decidir qué acciones se permiten en ese estado son decisiones distintas. La aplicación puede seguir mostrando los detalles del pedido aunque reciba un estado desconocido. Si lo interpreta como `PAID` y habilita el botón de cancelar, cambia el comportamiento de negocio. Si vas a ampliar los estados posibles, define primero **cómo debe mostrar el cliente un estado desconocido y qué acciones debe restringir**. [Directrices de compatibilidad de Google AIP-180](https://google.aip.dev/180)

## Al omitir `null` se conserva el número de seguimiento anterior

En este ejemplo, tanto `"trackingNumber": null` como una respuesta sin `trackingNumber` producen `null` en un campo `String` de un DTO de Java corriente. Si se comprueba la presencia de la clave con `JsonNode` de Jackson, `has("trackingNumber")` devuelve `true` para un `null` explícito y `false` cuando se omite la clave. [Documentación de `JsonNode.has` de Jackson](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

La diferencia se aprecia si la pantalla guarda los datos del pedido en caché y **solo sobrescribe las claves presentes en la respuesta**. Un `null` borra el número de seguimiento guardado. Si falta la clave, la pantalla no modifica ese dato y conserva el número anterior. Con ese contrato, cambiar la serialización para omitir todos los valores `null` puede alterar la pantalla aunque pasen las pruebas individuales de los DTO. [Directrices de Google AIP-180 sobre compatibilidad de serialización](https://google.aip.dev/180)

## Ejecutar el ejemplo de compatibilidad con Jackson

El DTO antiguo lee el JSON del pedido con dos configuraciones de Jackson. El árbol JSON permite comprobar si aparece la clave del número de seguimiento.

![Cambios en la respuesta del pedido. Fecha añadida → estricto: error / tolerante: OK. RETURN_REQUESTED → enum por defecto: error. null / clave omitida → DTO: ambos null. has en el árbol JSON → true / false](/assets/img/architecture/api-response-compatibility-es.svg)

Usa JDK 21 y Jackson Databind 2.20.0. Añade `com.fasterxml.jackson.core:jackson-databind:2.20.0` como dependencia, guarda el código en `OrderCompatibility.java` y ejecútalo con las dependencias en el classpath.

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

Salida observada

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## Leer la respuesta con un cliente antiguo antes del despliegue

Cuando las pruebas del servidor confirmen que se devuelve el JSON esperado, lee la respuesta con **el DTO y la configuración del analizador del cliente que está en uso**. Si la lectura funciona, comprueba también cómo aparecen los botones con el nuevo estado y cómo se actualiza la caché cuando un valor está vacío. Pasar la respuesta nueva al cliente antiguo permite saber antes del despliegue si un cambio pequeño en el JSON de una PR acaba afectando a la pantalla.

*Alcance de la verificación · El detalle del pedido es un caso ficticio. Con JDK 21 y Jackson Databind 2.20.0 comprobé las excepciones que provocan el campo y el estado nuevos y los resultados del DTO y del árbol JSON ante `null` y ante la omisión de la clave. El comportamiento de la pantalla y la caché sirve para ilustrar esos resultados.*

## Lecturas relacionadas

- [¿Por qué Java no introduce toda la sintaxis nueva de golpe?](../2026-12-08-javaone-goetz-language-design/)
- [Introducción a GraphQL — Consulta solo los campos que necesita la pantalla de un pedido](../2026-12-03-graphql-order-detail/)
