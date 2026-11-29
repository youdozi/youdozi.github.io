---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-legacy-order-event-driven-migration",
  "routeSlug": "2026-11-29-legacy-order-event-driven-migration",
  "kind": "post",
  "title": "Cómo migrar un sistema heredado de pedidos a una arquitectura dirigida por eventos",
  "description": "Un plan por fases para conservar el contrato de la API de pedidos e introducir una outbox transaccional, un modelo de lectura, el envío de avisos y la responsabilidad de escritura.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-event-driven-migration.md",
  "sourceSha256": "ed91e21207f7c23b3fc4a2f82cdbf39ced8319b31c3d29f8a5558a50466a19a3",
  "draftSha256": "71fc3c748858c2fa363e58da572cfcca46b85e9052062fbf600a7b6af6f90859",
  "manifestPath": ".pipeline/technical-translations/batch-170/manifest.json",
  "manifestSha256": "ee44bc1d1749d9e7e02986c050be0177835808ed24669365fdd4f54cad8688f6",
  "publishedAt": "2026-11-29T12:38:56.774Z",
  "updatedAt": "2026-11-29T12:38:56.774Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 237,
    "approvedAt": "2026-11-29T12:38:56.774Z",
    "basis": "The owner explicitly approved item 197 and requested publication of the article in nine languages. PR #237 records the selected article and its seven pinned translations."
  }
}
---

Si vas a introducir eventos en un sistema de pedidos en funcionamiento, **empieza por la lista de pedidos del panel de administración**. El sistema heredado sigue recibiendo y confirmando los pedidos y registra un evento cada vez que cambia uno. Un nuevo consumidor construye la lista a partir de esos eventos. Así puedes detectar omisiones, duplicados y demoras sin cambiar cómo se procesan los pedidos o los pagos.

El artículo anterior distinguía la recepción del pedido de su confirmación y explicaba qué debe completarse antes de que la API responda. Aquí mantenemos el contrato vigente y vemos en qué orden trasladar las lecturas, los avisos y las escrituras. El sistema de pedidos es ficticio y los criterios siguientes sirven para planificar la migración. [Arquitectura dirigida por eventos y procesamiento tras recibir un pedido](https://youdozi.github.io/en/posts/2026-11-29-event-driven-architecture/)

## 1. Documenta el contrato actual de los pedidos

¿Qué espera el cliente cuando `POST /orders` devuelve una respuesta de éxito? Si la API actual devuelve **un pedido con existencias reservadas y el pago autorizado**, esa respuesta debe conservar su significado después de introducir los eventos. Si quieres recibir primero el pedido y procesar el pago más tarde, define de antemano en la interfaz del cliente y en el contrato de la API qué significa `PENDING` y qué ocurre si hay un fallo.

El ejemplo usa estos criterios de migración.

| Operación | Comportamiento que se debe conservar durante la migración |
| --- | --- |
| Confirmación del pedido | La API existente responde tras comprobar el resultado de la reserva y del pago. |
| Lista de pedidos del panel de administración | Se admite un retraso breve. Si supera el plazo permitido, se puede volver a la consulta anterior. |
| Avisos de pedido | Cada aviso se envía una sola vez por pedido. La regla se mantiene en los reintentos y en los traspasos. |

Con estos límites definidos, se puede añadir el registro y el consumo de eventos a la misma aplicación y trasladar cada función una vez verificada. [Patrón Strangler Fig de Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. Añade una outbox a la transacción de pedidos existente

Cuando el código anterior actualiza `orders`, escribe un evento en `outbox` **en la misma transacción de base de datos**. Por ejemplo, al confirmar en la base de datos un pedido en estado `CONFIRMED`, deja `OrderConfirmed` pendiente de publicación. Si la transacción se revierte, ni el cambio del pedido ni la fila de la outbox surten efecto. Un publicador independiente lee las filas confirmadas y las envía al bróker. [Patrón de outbox transaccional de AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

El evento contiene `eventId`, `orderId`, `orderVersion`, `eventType` y `schemaVersion`. Usa `eventId` para identificar una entrega repetida y `orderVersion` para saber hasta dónde ha incorporado los cambios el modelo de lectura. Revisa el código que actualiza los pedidos y los procesos por lotes para comprobar que toda operación que cambie el estado del pedido también escribe en la outbox.

Si el publicador se detiene justo después del envío al bróker, puede volver a enviar el mensaje porque la fila sigue sin marcarse como publicada. Los consumidores deben contemplar los duplicados. El consumidor de lectura del ejemplo **confirma el registro del `eventId` procesado y la actualización de la tabla de lectura en la misma transacción**, y después acusa recibo al bróker. Si se detiene antes de confirmar la transacción, vuelve a procesar el mensaje. Si el mensaje llega otra vez tras la confirmación, el registro permite omitirlo. [Consideraciones de AWS sobre duplicados y orden en la outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

![El consumidor recibe un evento de pedido y omite los duplicados. Si el evento es nuevo, registra su ID y comprueba la versión antes de confirmar la transacción y acusar recibo.](/assets/diagrams/technical/es-2026-11-29-legacy-order-event-driven-migration.svg)

El esquema y el pseudocódigo muestran el flujo del consumidor de lectura. El evento de entrada contiene todo el estado del pedido que necesita la lista. Una restricción de unicidad sobre el ID del evento protege el registro de procesamiento. La tabla de lectura compara y actualiza la versión de cada pedido de forma atómica. Si la transacción falla, se revierte sin enviar un acuse de recibo.

```text
consume(event):
    transaction:
        if insert_processed_if_absent(event.eventId):
            upsert_admin_order_if_newer(
                event.orderId, event.orderVersion, event.adminState
            )
    acknowledge(event)
```

## 3. Compara los resultados antes de cambiar las lecturas

El panel de administración sigue leyendo la base de datos anterior. Mientras tanto, una instantánea del origen de pedidos llena una tabla de lectura aparte y el consumidor aplica los cambios posteriores. **Establece juntos el punto de referencia de la instantánea y la posición desde la que leer los cambios** para cubrir los pedidos que lleguen durante la carga inicial.

En el ejemplo, cada evento lleva todo el estado del pedido que necesita la lista. El consumidor solo aplica un `orderVersion` mayor. Cuando ya se ha aplicado la versión 4 «entregado», la llegada tardía de la versión 3 «enviado» deja intacto el estado mostrado. Si los eventos incluyen solo diferencias, comprueba si hacen falta las versiones omitidas y define por separado cómo recuperar los cambios o volver a reproducirlos.

Antes del cambio, compara el estado y el importe del mismo pedido en la misma versión. Si el modelo de lectura va por detrás, registra un **retraso de proyección** e investiga los casos que persistan después del plazo permitido. Da primero acceso a la lista nueva al personal interno y compara los filtros, la ordenación y la paginación. Si hay problemas, desactiva el indicador de lectura y vuelve a la lista anterior. La responsabilidad de escritura sigue en el mismo sitio y los pedidos recién guardados pueden quedarse allí.

## 4. Traspasa el envío de avisos por etapas

Una vez que los resultados de lectura coincidan de forma constante, pasa a los avisos. Al principio, el consumidor nuevo **solo calcula y registra qué avisos enviaría**. El código anterior se encarga del envío real. Contrasta las intenciones de envío con el historial para encontrar avisos omitidos o duplicados.

Al cambiar el envío, asigna una ruta fija a cada pedido. Por ejemplo, el consumidor nuevo se ocupa solo de los pedidos recibidos tras activar el indicador y la ruta anterior termina los que llegaron antes. Si las dos rutas pueden enviar el mismo aviso, usa una **clave de negocio común**, como `orderId + notificationType`, para controlar los duplicados. El `eventId` del mensaje por sí solo no identifica un aviso ya enviado por la ruta anterior.

Si vence el plazo de una solicitud de correo, el proveedor puede haberla aceptado aunque la aplicación detecte un fallo. Si admite idempotencia, reintenta con la misma clave. Si puedes consultar el resultado del envío, revísalo antes de decidir si reintentas. Si las dos opciones faltan, detén los reenvíos automáticos y deja el caso para conciliación manual. Al volver atrás, **devuelve los nuevos pedidos a la ruta anterior de envío**. Los avisos que ya están en cola se completan en su ruta asignada o se traspasan después de conciliar el estado del envío.

## 5. Comprueba qué se puede revertir antes de traspasar las escrituras

Si separar la lista del panel de administración y los avisos resuelve el problema operativo, las escrituras pueden quedarse en el sistema heredado. Si también hay que trasladar las escrituras de reservas o pagos, elige un ámbito del que **pueda encargarse un solo lado**, como una función o un inquilino. Traza el límite en las existencias o el estado del pago que se modifican realmente. Si dos inquilinos actualizan las mismas existencias, el enrutamiento por inquilino mantiene compartida la responsabilidad de escritura.

Puedes volver al enrutamiento anterior mientras el código antiguo pueda leer el nuevo estado y sea posible resolver quién se hace cargo de las escrituras en curso. Si el nuevo sistema escribe un estado que el código antiguo no interpreta o autoriza un pago externo, revertir la ruta por sí solo no restablece el sistema. Resuelve el trabajo en curso, concílialo con la fuente de referencia y aplica, si hace falta, una compensación de negocio como liberar una reserva de existencias o cancelar un pago. [Patrón de sustitución gradual de Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

### Fallos que debes reproducir antes del cambio

| Cómo provocar el fallo | Criterio de aprobación |
| --- | --- |
| Revertir la transacción del pedido | Ni el cambio del pedido ni el evento pendiente de publicar surten efecto. |
| Detener el publicador justo después del envío al bróker | El envío se reanuda desde las filas que aún no se marcaron como publicadas. Las entregas repetidas no duplican el cambio en el modelo de lectura. |
| Enviar una versión antigua después de la más reciente | La vista conserva el estado más reciente. |
| Hacer que la solicitud de correo exceda su plazo | Solo se reintenta automáticamente si la misma clave de idempotencia o una consulta del envío puede evitar un duplicado. |
| Detener el consumidor nuevo justo después del cambio | Los pedidos nuevos pueden volver a la ruta anterior de forma segura, y todavía se pueden rastrear los pedidos y avisos en curso. |

Mantén pequeño el primer despliegue. **Añade la outbox a la transacción de pedidos existente y construye un modelo de lectura interno del panel para comparar las listas.** Comprueba que se actualiza sin omisiones, que evita duplicados y que puedes restablecer la lectura anterior antes de elegir la siguiente función que trasladar.
