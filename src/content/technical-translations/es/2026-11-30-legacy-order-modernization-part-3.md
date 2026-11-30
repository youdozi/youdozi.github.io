---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-30-legacy-order-modernization-part-3",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-3",
  "kind": "post",
  "title": "Modernización de un monolito heredado, parte 3: migrar las notificaciones de pedidos sin duplicar envíos",
  "description": "Migra los correos de confirmación de pedidos conciliando las colas, registrando por separado la aceptación y la entrega, y preparando la vuelta al circuito anterior.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "transactional-outbox",
    "idempotency"
  ],
  "sourcePath": "src/content/posts/en/2026-11-30-legacy-order-modernization-part-3.md",
  "sourceSha256": "f79a8d5d6a3e0f4229e85d606996ef8ddab9cc7e7d7233fd982b6a97af7ae45c",
  "draftSha256": "9f88657c78e2aa639a0da6f3241681822f42630ef504d2c449ae5a1e944dd2d3",
  "manifestPath": ".pipeline/technical-translations/batch-218/manifest.json",
  "manifestSha256": "8555d96e8dda20b6b0bf79a93647906a0a29d11d26f3802badf0297afa0951fe",
  "publishedAt": "2026-11-29T15:30:10.086Z",
  "updatedAt": "2026-11-29T15:30:10.086Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 241,
    "approvedAt": "2026-11-29T15:30:10.086Z",
    "basis": "Orca 항목 218 작업 지시에 전달된 소유자의 명시적 게시 승인. 주문 알림 이전 3편의 9개 언어판에 한함."
  }
}
---

Al trasladar los correos de confirmación de pedidos a un nuevo proceso de envío, todavía quedan correos pendientes en la cola anterior. Algunas tareas aún no han empezado. En otras, el proceso ya hizo la solicitud al proveedor de correo, pero no recibió respuesta. Si se pasan ambos grupos al nuevo proceso como pendientes de envío, el cliente puede recibir la misma confirmación dos veces.

En esta tienda ficticia, empieza con **un solo tipo de notificación, el correo de confirmación del pedido, y cuentas internas de prueba**. Crea las nuevas tareas a partir de los eventos de pedido verificados en la parte 2. Concilia la cola anterior y transfiere solo las tareas que con certeza no se han enviado. Migra los SMS y los avisos de cancelación con el mismo método cuando puedas comprobar el estado de envío de cada canal.

## 1. Identifica el envío con una clave de negocio

El proceso por lotes anterior y el nuevo consumidor de eventos pueden generar identificadores de mensaje distintos para el mismo pedido. Si solo comparas los identificadores, ambas tareas parecerán nuevas. Define una **clave de negocio** común a ambos circuitos. Para un correo de confirmación por pedido, basta con `orderId + ORDER_CONFIRMATION + EMAIL`. Si cada cancelación parcial genera un aviso, incluye el identificador de la cancelación además del del pedido.

Usa la misma clave para conciliar las tareas anteriores y las nuevas. El nuevo consumidor registra las tareas en un registro de envíos con una restricción de unicidad sobre la clave. Si ya existe, consulta la entrada correspondiente. Si un operador reenvía un mensaje deliberadamente, regístralo como un envío independiente para distinguirlo de un reintento normal. El identificador de evento del outbox permite rastrear entregas duplicadas del evento. La clave de negocio impide que ambos circuitos creen dos veces la misma notificación para el cliente. [Patrón Transactional Outbox de AWS](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)

## 2. Concilia primero las solicitudes sin respuesta

Anota la clave de negocio, la hora del intento, el circuito de envío, el identificador del mensaje asignado por el proveedor y el último estado confirmado. Distingue estos tres casos.

| Registro del envío | Acción |
|---|---|
| No se inició la llamada al proveedor | El nuevo proceso puede enviar tras el traspaso. |
| Aceptación del proveedor confirmada | Excluye la tarea de los nuevos envíos. Sigue la entrega en los registros del proveedor o mediante sus callbacks. |
| Se perdió la respuesta después de la llamada | Excluye la tarea de los reintentos automáticos. Comprueba si se aceptó mediante una clave de solicitud o una consulta de mensajes que admita el proveedor. Si no puedes confirmarlo, deja la tarea en espera hasta que decida un operador. |

Si el proveedor admite claves de idempotencia, comprueba su periodo de validez y su alcance. Reutiliza la misma clave para la misma solicitud. Si el proveedor no admite claves o la solicitud no aparece en sus registros, una restricción de unicidad en la base local no basta para demostrar que el envío externo ocurrió una sola vez. **Registra por separado la aceptación del proveedor y la entrega efectiva al destinatario.** Twilio, por ejemplo, informa del envío y la entrega como estados distintos. [Documentación de Twilio sobre callbacks del estado de mensajes salientes](https://www.twilio.com/docs/messaging/guides/outbound-message-status-in-status-callbacks)

![El último estado confirmado indica si se puede transferir la tarea, si hay que seguir la entrega o si queda pendiente de conciliar.](/assets/diagrams/technical/es-2026-11-30-legacy-order-modernization-part-3.svg)

Este pseudocódigo clasifica los registros de envío. Omite las llamadas al proveedor y la comprobación de que el nuevo proceso tiene permiso para enviar.

```text
classify(lastConfirmedStatus):
    if lastConfirmedStatus == NOT_CALLED:
        return HANDOVER_CANDIDATE
    if lastConfirmedStatus == ACCEPTED:
        return TRACK_DELIVERY
    return HOLD_FOR_RECONCILIATION
```

## 3. Transfiere solo el ámbito donde el proceso anterior se ha detenido

1. **Compara en paralelo sin enviar desde el circuito nuevo.** El nuevo consumidor calcula el destinatario, el tipo de notificación y si procede el envío. Guarda el resultado solo en el registro de verificación. Compáralo con el resultado anterior. Incluye casos en los que la decisión puede cambiar en el último momento, como justo antes de la cancelación de un pedido.
2. **Fija el ámbito del traspaso.** Registra las cuentas, el tipo de notificación y el canal. Impide que el circuito anterior tome nuevas tareas de envío en ese ámbito y comprueba si quedan ejecuciones que ya tomaron tareas o llamadas programadas. Conserva en cola las nuevas tareas que entren durante ese tiempo.
3. **Clasifica los registros restantes.** Concilia la cola anterior, las tareas en curso y los registros de aceptación del proveedor por clave de negocio. Distingue las tareas confirmadas como no enviadas de las pendientes de verificación. Mantén la misma clave al mover tareas de la cola.
4. **Activa el circuito nuevo.** Confirma que el proceso anterior ya no puede llamar al proveedor en ese ámbito y transfiere la autorización de envío al nuevo. Comprueba la aceptación y la entrega con cuentas internas de prueba antes de ampliar al siguiente grupo de cuentas.

Un cambio de configuración registrado no basta para dar por concluido el traspaso. El proceso anterior puede ejecutar más tarde las tareas que tomó antes del cambio. Al traspasar el envío, comprueba que todas las ejecuciones anteriores han terminado o usa un circuito común que compruebe la autorización vigente justo antes de llamar al proveedor. Sigue conciliando las solicitudes ya enviadas al proveedor aunque la respuesta se demore.

## Guía operativa para el día del cambio

| Señal | Acción inmediata | Condición para reanudar |
|---|---|---|
| **Se ha aceptado dos veces el mismo correo de confirmación** | Detén los nuevos envíos en el ámbito afectado. Determina el impacto con la clave de negocio y el identificador del mensaje del proveedor. | El circuito que causó el duplicado está bloqueado y las solicitudes aceptadas quedan fuera de los reintentos. |
| **Se retrasan las respuestas o los callbacks del proveedor** | Excluye de los reintentos automáticos las tareas de aceptación desconocida. Concilia los intentos de envío con los callbacks tardíos. | Las tareas aceptadas, no aceptadas y pendientes están diferenciadas. Un callback tardío no sobrescribe por error un estado confirmado. |
| **La cola no se reduce** | Detén la ampliación. Comprueba el tiempo de espera de la tarea más antigua, los errores del proveedor y el volumen de reintentos. Resuelve la causa y reanuda con un lote pequeño. | Baja el tiempo de espera de la tarea más antigua y las notificaciones de pedidos nuevos se procesan dentro del plazo acordado. |
| **Hay que volver al circuito anterior** | Detén los nuevos envíos del proceso nuevo y comprueba las llamadas en curso. Excluye de los reintentos del circuito anterior tanto las tareas aceptadas por el nuevo como las pendientes de verificación. Devuelve solo las que con certeza no se enviaron. | Solo envía el proceso anterior dentro del ámbito y los pedidos representativos se procesan sin envíos repetidos. |

Antes del cambio, simula que **el proveedor acepta la solicitud y el proceso se detiene antes de recibir la respuesta**. Si la tarea sigue excluida del reenvío automático tras volver al circuito anterior, habrás comprobado que ambos procesos deciden a partir del mismo historial de envíos.

La próxima parte usará los mismos eventos de pedido para agregar estadísticas en paralelo. Antes de comparar el número de pedidos, comprueba **si el informe anterior y el nuevo contabilizan las mismas transacciones en el mismo periodo cuando hay reembolsos parciales o cambios de mes**.

Artículo anterior — [Modernización de un sistema heredado, parte 2: añade un outbox a la transacción del pedido](../2026-11-29-legacy-order-modernization-part-2/)

Artículo siguiente — [Modernización de un sistema heredado, parte 4: calcular las estadísticas de pedidos en paralelo antes de cambiar de informe](../2026-11-30-legacy-order-modernization-part-4/)
