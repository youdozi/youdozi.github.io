---
{
  "title": "Modernización de un sistema heredado, parte 5: traspasar las escrituras de creación y cancelación de pedidos",
  "description": "Fija la ruta de reintento, traspasa las escrituras de creación y cancelación de pedidos y define cuándo se puede volver atrás.",
  "language": "es",
  "translationKey": "2026-11-30-legacy-order-modernization-part-5",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-5",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:15+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "event-driven-architecture",
    "idempotency"
  ],
  "reviewSources": [
    "https://docs.stripe.com/api/idempotent_requests"
  ]
}
---

En esta tienda ficticia, un cliente pulsa el botón de pedido. El servidor guarda el pedido, pero se pierde la respuesta. Si cambia el enrutamiento antes de que el cliente reintente, el sistema nuevo podría aceptar la misma solicitud y crear otro pedido. Lo primero es determinar **qué sistema procesa hasta el final la misma solicitud de creación y las escrituras para el mismo ID de pedido**.

## 1. Fija la ruta de reintento antes de crear el pedido

El ID solo se conoce una vez creado el pedido. Antes de eso, usa el cliente y la clave de solicitud para decidir qué ruta recibe la primera solicitud. En un registro accesible desde ambas rutas, vincula **la clave de solicitud, la ruta de procesamiento, el estado y el ID de pedido**. Si reaparece la misma clave con otro carrito o importe, trátalo como un conflicto en los datos de entrada.

La creación puede confirmarse aunque se corte la conexión antes de responder que se aceptó la solicitud. Guarda la clave también en la transacción de creación para que un reintento encuentre el pedido existente. Al ampliar el grupo de cuentas que usa la nueva ruta, las solicitudes ya aceptadas siguen en la ruta que se les asignó.

## 2. Envía las cancelaciones y los cambios administrativos al sistema responsable del pedido

Cuando el módulo nuevo empiece a recibir parte de los pedidos nuevos, envía las cancelaciones posteriores, las notificaciones de retorno de pagos y las modificaciones administrativas al sistema responsable de cada pedido. Para los pedidos existentes, delimita el alcance y revisa las escrituras y tareas asíncronas en curso antes del traspaso. Detén los procesos antiguos y comprueba que terminaron las escrituras ya iniciadas. Comprueba la titularidad en el punto de escritura para que tampoco pueda modificar datos un proceso que se reactive tarde.

Si la confirmación del envío coincide con una solicitud de cancelación, decide qué transición prospera según el estado del pedido. Actualiza el estado con un bloqueo o una comprobación de versión. Registra como `cancelación en curso` los pedidos con reembolsos o liberaciones de inventario pendientes. Marca la cancelación como completada cuando se reflejen los resultados de las operaciones requeridas. Asigna un ID distinto a cada operación externa. Si se pierde la respuesta de la pasarela de pago, concilia la solicitud original o la transacción de reembolso. Antes de reutilizar una clave de idempotencia del proveedor, comprueba su alcance y su vigencia. [Ejemplo del contrato de solicitudes idempotentes de Stripe](https://docs.stripe.com/api/idempotent_requests)

## Guía operativa para el cambio de escrituras

<div class="runbook-table">

| Momento o señal | Acción |
|---|---|
| **Antes del cambio** | La persona responsable de pedidos ensaya el reintento tras perder la respuesta, la carrera entre envío y cancelación, los reembolsos parciales y las notificaciones tardías de pagos. La persona responsable del despliegue verifica que los procesos antiguos no puedan escribir y que las solicitudes tardías lleguen al sistema responsable actual. |
| **Ambas rutas escriben en el mismo pedido** | Detén la ampliación y pausa las nuevas escrituras dentro del alcance afectado. Identifica el trabajo en curso, concilia el historial de cambios y los efectos externos, y asigna la escritura a un solo sistema. |
| **Fallo antes de que la ruta nueva confirme las escrituras** | Comprueba que la ruta nueva no haya confirmado escrituras ni iniciado solicitudes externas. Si se cumplen ambas condiciones, vuelve a la ruta anterior. |
| **Fallo después de que la ruta nueva confirme las escrituras** | Limita temporalmente la admisión de solicitudes y conserva los pedidos y cancelaciones recién confirmados y las operaciones externas. Devuelve la responsabilidad de escritura solo si puedes demostrar la compatibilidad con la versión anterior y que los cambios pueden aplicarse de vuelta. En caso contrario, corrige el problema en la nueva fuente de verdad y reanuda el procesamiento desde allí. |

</div>

El cambio termina después de que empiecen a entrar pedidos nuevos correctamente. Procesa también las cancelaciones de pedidos creados antes del cambio y las notificaciones tardías de pagos, y comprueba si queda alguna operación que solo pueda resolverse por la ruta antigua.

Artículo anterior — [Modernización de un sistema heredado, parte 4: calcular las estadísticas de pedidos en paralelo antes de cambiar de informe](../2026-11-30-legacy-order-modernization-part-4/)

Artículo siguiente — [Modernización de un sistema heredado, parte 6: retirar el sistema antiguo de pedidos de forma segura](../2026-11-30-legacy-order-modernization-part-6/)
