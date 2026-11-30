---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-event-driven-architecture",
  "routeSlug": "2026-11-29-event-driven-architecture",
  "kind": "post",
  "title": "Arquitectura orientada a eventos: ¿quién trabaja después de recibir un pedido?",
  "description": "Una tienda en línea ayuda a distinguir la recepción de la confirmación y a entender el buzón transaccional y los eventos duplicados o fuera de orden.",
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
  "draftSha256": "8bf3b60a4e4a9eb31d98208861a594e351c1ad0520dc661c5e6524f9fa69302b",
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

Cuando una tienda en línea recibe un pedido, debe avisar al cliente, mostrar el pedido en el panel de operaciones y contabilizarlo. Si la API de pedidos llama directamente a todos esos servicios, un servidor de notificaciones lento también puede retrasar la respuesta al pedido. La tienda sirve aquí como ejemplo.

En una arquitectura orientada a eventos, el servicio de pedidos publica **el hecho de que ha recibido un pedido**. El servicio de notificaciones y el de estadísticas reciben el mismo evento y hacen cada uno su trabajo. El servicio de pedidos puede acusar recibo sin esperar a que se envíe la notificación o se actualicen las estadísticas. Primero hay que decidir **qué debe estar terminado cuando el cliente lee «pedido recibido»**. [Arquitectura orientada a eventos en el Microsoft Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)

## Distinguir la recepción del pedido de su confirmación

`PlaceOrder` es un **comando** que solicita al servicio que acepte un pedido. El servicio puede rechazar una solicitud no válida. `OrderPlaced` es el **evento** que publica después de recibir el pedido. El servicio de notificaciones envía un aviso de recepción y el de estadísticas cuenta el pedido. Si más adelante un panel de operaciones se suscribe al mismo evento, no hace falta añadir una llamada al panel en la API de pedidos, siempre que el evento ya incluya la información necesaria.

Por ejemplo, si todavía quedan por reservar existencias y autorizar el pago, muestra al cliente **Pedido recibido · Pendiente de confirmación**. Cuando se cumplan ambas condiciones, confirma el pedido y publica `OrderConfirmed`. Si no se pueden reservar las existencias, registra el estado de error y realiza las acciones posteriores necesarias. Si el pago ya se había autorizado, puede ser necesario anular la autorización. Los nombres de los eventos, los estados del pedido y los mensajes al cliente deben expresar lo mismo.

## El pedido puede quedar guardado y el evento perderse

Supongamos que el proceso termina justo después de confirmar la transacción del pedido en la base de datos, antes de publicar el evento. El pedido del cliente queda guardado, pero los servicios de notificaciones y estadísticas no se enteran. Si se publica primero y falla la escritura en la base de datos, los consumidores pueden procesar un pedido inexistente.

Una opción es el **buzón de salida transaccional**. Guarda la fila del pedido y la del evento que se va a publicar en la misma transacción de base de datos. Un proceso de reenvío independiente lee los eventos confirmados y los envía al intermediario de mensajes. Si el proceso se detiene después de confirmar la transacción del pedido, al reiniciarse aún encontrará en la base de datos el registro que debe publicar. [Patrón de buzón de salida transaccional de AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![Las filas del pedido y del buzón se guardan en la misma transacción. El acuse de recibo y la publicación al intermediario avanzan de forma independiente. Los suscriptores se ocupan por separado del aviso, el recuento y la actualización del panel.](/assets/diagrams/technical/es-2026-11-29-event-driven-architecture.svg)

Una vez confirmada la transacción, el acuse de recibo y la publicación mediante el proceso de reenvío pueden avanzar de forma independiente. La notificación, el recuento y la actualización del panel son resultados separados del trabajo de los suscriptores. El diagrama muestra el recorrido exitoso.

Ejecuta el siguiente ejemplo con un solo pedido en Python 3. Una lista hace de intermediario y las líneas de salida representan los resultados de los suscriptores. Para facilitar la lectura, la demostración llama a las distintas partes en un orden fijo. En la arquitectura, el proceso de reenvío puede trabajar con las filas confirmadas independientemente de la respuesta. El ejemplo solo muestra el recorrido exitoso y omite los reintentos y la gestión de duplicados.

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

Esta es la salida esperada de una ejecución.

```text
Order received: order-1
Notification: order-1
Order count: +1
Dashboard: order-1
```

## Aplicar el efecto de negocio una sola vez aunque vuelva a llegar el evento

El intermediario puede recibir el evento y el proceso de reenvío puede detenerse antes de registrar en el buzón que terminó la publicación. Al reiniciarse, puede volver a publicar el mismo `eventId`. Si el consumidor de estadísticas incrementa el contador cada vez, un pedido se contará dos veces.

El consumidor puede imponer una restricción de unicidad a `eventId` y **guardar el registro de procesamiento y actualizar el contador en la misma transacción de base de datos**. Si el identificador ya se procesó, omite la actualización. Una acción como enviar un correo a través de un servicio externo no puede compartir esa transacción y requiere un mecanismo distinto, por ejemplo una clave de idempotencia admitida por el servicio de envío. [Consideraciones de AWS sobre mensajes duplicados](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html#transactional-outbox-issues)

El orden también importa para algunas tareas. Si el panel recibe primero `OrderCancelled` y luego un `OrderPlaced` retrasado para el mismo pedido, aplicar solo el evento de recepción podría reactivar el pedido cancelado. Para esta proyección del estado actual, incluye la versión del pedido en cada evento. Aunque el pedido aún no exista en la proyección, registra el estado de cancelación y su versión. El evento retrasado no podrá sobrescribir ese estado si tiene una versión anterior. Los consumidores que acumulan cambios pueden seguir necesitando esos eventos anteriores.

## Decidir qué debe terminar antes de responder

Al introducir eventos, empieza por anotar **qué debe cumplirse** cuando la API de pedidos devuelve una respuesta satisfactoria. En este ejemplo, la recepción del pedido y el registro del buzón ya deben estar guardados. La notificación y las estadísticas pueden llegar más tarde sin cambiar el significado de la recepción, por lo que conviene separarlas mediante eventos.

Como primer paso, basta con separar la notificación. Detén el proceso de reenvío justo después de recibir un pedido, reinícialo y comprueba si se entrega el evento. Comprueba también que enviar dos veces el mismo evento no duplica el efecto de negocio y que puedes localizar el registro de publicación y los fallos de procesamiento mediante el identificador del pedido. Tras esas tres comprobaciones, puedes separar otras tareas posteriores con los mismos criterios.

La guía práctica explica cómo distintos consumidores de Kafka leen y vuelven a procesar los mismos registros. [Flujos de eventos en Kafka con particiones, grupos de consumidores, offsets y reprocesamiento](../2026-10-31-kafka-event-streaming/)
