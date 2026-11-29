---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-legacy-order-modernization-part-2",
  "routeSlug": "2026-11-29-legacy-order-modernization-part-2",
  "kind": "post",
  "title": "Modernización de un sistema heredado, parte 2: añade un outbox a la transacción del pedido",
  "description": "Guarda los cambios de pedidos con sus eventos y verifica la entrega, los reintentos, el orden y la reversión antes de activar las notificaciones y las estadísticas.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-modernization-part-2.md",
  "sourceSha256": "15b60de13eabe91c38dd43438155282757997e57f910c00c974619821541b4a7",
  "draftSha256": "1c6c974378fe4a391424dffe1e63dba915326e4e20037053d6487891d3b2cb39",
  "manifestPath": ".pipeline/technical-translations/batch-213/manifest.json",
  "manifestSha256": "d22743aaafdc316b7b0a2866607492e4508d81d813cd79402c32f76e15f5ee38",
  "publishedAt": "2026-11-29T14:51:43.996Z",
  "updatedAt": "2026-11-29T14:51:43.996Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 240,
    "approvedAt": "2026-11-29T14:51:43.996Z",
    "basis": "항목 213 작업 지시에 전달된 소유자의 명시적 게시 승인. 이 시리즈 1·2편의 9개 언어판에 한함."
  }
}
---

El pedido se guarda, pero el proceso de notificaciones no se entera. También puede ocurrir al revés: el cliente recibe el aviso de recepción aunque el pedido no se haya guardado. Si la escritura y el envío se hacen por separado, un fallo entre ambos puede provocar cualquiera de estos resultados.

Para reducir ese riesgo mientras sigues aceptando pedidos, **guarda la modificación del pedido y el evento que se va a publicar en la misma transacción de base de datos**. Un proceso independiente lee y entrega los eventos confirmados. Es el patrón de **outbox transaccional**. El ejemplo de una tienda ficticia muestra cómo verificar el recorrido antes de enviar avisos reales y actualizar las estadísticas de producción. [Patrón Transactional Outbox de AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## 1. Localiza los recorridos que cambian los pedidos

Un outbox solo en la API de pedidos para clientes deja fuera las cancelaciones administrativas, las llamadas de retorno del proveedor de pagos y las tareas programadas. Si esos recorridos escriben directamente en la tabla de pedidos, el estado cambia sin producir un evento.

Averigua dónde se registran la aceptación del pedido, la confirmación del pago y la finalización de la cancelación. Revisa también las tareas por lotes, los disparadores de la base y los scripts de recuperación manual. **Haz que todos los recorridos del piloto utilicen la lógica común de modificación de pedidos.** Resuelve las escrituras directas restantes antes de depender de los eventos de esos recorridos.

Los nombres de eventos describen hechos que ya ocurrieron. Por ejemplo, `OrderCancellationRequested` y `OrderCancelled` representan hechos distintos. Si para completar una cancelación se exige confirmar el reembolso, registrar `OrderCancelled` al recibir la solicitud puede enviar el aviso de fin demasiado pronto.

## 2. Guarda juntos el cambio del pedido y el evento

El pseudocódigo muestra el orden de implementación. Cada cambio que emite un evento incrementa en uno la secuencia de publicación de ese pedido. Un cambio sin evento, como una nota interna, deja la secuencia intacta.

![Bloquea el pedido o verifica su versión, valida la transición y escribe pedido y outbox juntos. Un fallo revierte ambas escrituras.](/assets/diagrams/technical/es-2026-11-29-legacy-order-modernization-part-2.svg)

Bloquea el pedido o verifica su versión, valida la transición y escribe pedido y outbox juntos. Un fallo revierte ambas escrituras.

```text
beginTransaction()
    order = lockOrderOrCheckVersion(orderId)
    requireAllowedTransition(order.status, requestedStatus)
    order.status = requestedStatus
    order.publicationSequence += 1
    save(order)
    outbox.insert(eventFor(order, order.publicationSequence))
commitTransaction()
```

Guarda en el outbox `event_id`, `order_id`, la secuencia de publicación del pedido, el tipo de evento, la versión del esquema y la hora del hecho. Establece una restricción de unicidad para `event_id` y otra para el par (ID del pedido, secuencia de publicación). Incluye solo los datos de negocio necesarios para enviar el evento. Evita copiar toda la dirección de envío o los datos de contacto.

Si falla la escritura del pedido o del outbox, se revierten ambas. El proceso lee solo registros confirmados. Si la aplicación se detiene justo después de confirmar, el registro para publicar permanece disponible. El estado del proceso de entrega no determina si se aceptó el pedido.

## 3. Prevé las duplicaciones y las entregas fuera de orden

El proceso reserva los registros que va a entregar y envía los mensajes. Marca como publicados solo los eventos que confirma el intermediario de mensajes. En envíos por lotes, **comprueba el resultado de cada evento**. Después de un reinicio, reintenta los registros pendientes con su `event_id` original.

Si el proceso se detiene justo después de que el intermediario acepte un evento, el outbox aún no indica que ha terminado. Un reintento puede entregar el mismo evento. El consumidor de verificación registra el procesamiento de `event_id` y su efecto en la misma transacción de su propia base. Confirma la recepción después de confirmar la transacción para reconocer los eventos ya procesados si vuelven a enviarse. El envío externo de correos o SMS no cabe en esa transacción. La próxima parte tratará el registro de envíos y su conciliación.

Los consumidores que necesitan orden comprueban **la secuencia de publicación por pedido**. Si el último número aplicado es 4 y llega antes el 6, retén el 6 y comprueba si el 5 viene con retraso o falta. Esta verificación supone que el consumidor de prueba recibe todos los eventos de pedidos. Si un consumidor solo se suscribe a ciertos tipos, los saltos pueden ser normales y hacen falta reglas de orden independientes.

## 4. Concilia los registros antes de activar las notificaciones y las estadísticas

En el primer despliegue, registra eventos en el outbox y deja que **solo el consumidor de verificación** los reciba. Este registra la recepción sin contactar a los clientes ni actualizar las métricas de producción. Compara las **transiciones de estado que debían publicarse** en el historial con el outbox y los registros de recepción. Un recuento global puede ocultar que un pedido perdió un evento y otro tiene un duplicado. Concilia por pedido y transición.

| Situación que se reproduce | Resultado esperado |
|---|---|
| Falla la escritura en el outbox | El cambio del pedido también se revierte y no hay evento pendiente de entrega. |
| El proceso se detiene justo después de confirmar el pedido | El pedido y el registro del outbox permanecen. El evento se entrega al reanudarse el proceso. |
| El proceso se detiene justo después de la aceptación del intermediario | El mismo ID puede volver a entregarse y el efecto de verificación se aplica una vez. |
| Llega el 6 antes que el 5 | Retener el 6, comprobar el 5 y aplicar en orden. |
| Una tarea por lotes cambia el estado sin pasar por la lógica de publicación | La conciliación del historial y el outbox detecta el evento que falta. |
| El intermediario no está disponible temporalmente | Se conservan los registros sin publicar y la cola disminuye después de la recuperación. |

## Guía operativa

| Situación | Acción | Comprobación antes de reanudar |
|---|---|---|
| **Se acumulan eventos sin publicar** | La persona de guardia comprueba el número de registros, la espera del más antiguo y los errores de envío recientes. Tras recuperar el proceso o el intermediario, reenvía primero un lote limitado con los ID originales. | Se procesan primero los eventos antiguos, disminuye la cola y la carga de la base es aceptable. |
| **Hay una transición en el historial, pero no un evento** | Detén la ampliación. El responsable de pedidos identifica el recorrido de escritura. Corrige la omisión solo si hay registros que acrediten la transición original. | Es posible explicar el alcance y las correcciones. La prueba de reproducción pasa para ese recorrido. |
| **Aparecen efectos duplicados o huecos de secuencia** | Suspende la aplicación de resultados por el consumidor y registra el ID del pedido, el ID del evento y la última secuencia aplicada. Compara el outbox y el historial de recepción para acotar el reprocesamiento. | Reanuda el consumo después de comprobar que se impiden duplicados y que se resolvieron los huecos. |
| **El cambio del outbox afecta a la escritura de pedidos** | Detén la ampliación del despliegue. Vuelve al recorrido anterior y registra el momento y el alcance en que el outbox deja de recibir registros. Detén también al consumidor de verificación. | Se recuperan la creación y la cancelación. Concilia el intervalo sin registros y comprueba el efecto en los consumidores posteriores. |

Este paso termina cuando se puede explicar cada transición publicable del historial y confirmar que el reenvío tras una interrupción aplica el efecto de verificación una sola vez. Con esa evidencia, la próxima parte podrá conciliar la cola de envíos actual y ceder al nuevo proceso el envío de notificaciones canal por canal.

Anterior — [Modernizar un monolito heredado, parte 1: empieza por la lista de pedidos](../2026-11-29-legacy-order-modernization-part-1/)

Artículo siguiente — [Modernización de un monolito heredado, parte 3: migrar las notificaciones de pedidos sin duplicar envíos](../2026-11-30-legacy-order-modernization-part-3/)
