---
{
  "title": "Modernización de un sistema heredado, parte 4: calcular las estadísticas de pedidos en paralelo antes de cambiar de informe",
  "description": "Define cómo contabilizar pagos y reembolsos, alinea la instantánea y el flujo de cambios y concilia ambos informes.",
  "language": "es",
  "translationKey": "2026-11-30-legacy-order-modernization-part-4",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-4",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:14+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "event-driven-architecture",
    "postgresql",
    "idempotency"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/current/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS"
  ]
}
---

Un pedido de 50.000 wones surcoreanos (KRW) pagado el 30 de noviembre recibió un reembolso parcial de 10.000 KRW el 1 de diciembre. El informe por fecha de pago registra 50.000 KRW en pagos de noviembre. El informe por fecha de reembolso registra 10.000 KRW en reembolsos de diciembre. El importe neto acumulado del pedido es de 40.000 KRW. Las tres cifras proceden del mismo pedido y responden a preguntas distintas.

Antes de migrar el cálculo, **define qué se cuenta cada día y compara el mismo conjunto de transacciones en ambos informes**. En esta tienda ficticia, empieza por un solo informe operativo que sume los pagos y reembolsos confirmados.

## 1. Registra los criterios de cálculo en la documentación y las pruebas

Usa la hora de confirmación del pago para los pagos y la de confirmación del reembolso para los reembolsos. Define también el límite del día hábil y las reglas de cierre. En el ejemplo, el límite es la medianoche en hora de Corea. Para las transacciones que llegan después del cierre, vuelve a calcular el periodo afectado o registra un ajuste, según la política de la persona responsable.

Un pedido puede tener dos reembolsos parciales. Si eliminas duplicados por ID de pedido, perderás el segundo reembolso legítimo. Detecta entregas duplicadas mediante el ID del evento y calcula los totales con claves que identifiquen la transacción original, como el ID de la transacción de pago o del reembolso. Si llega un importe distinto para la misma clave, comprueba si es una corrección o un conflicto de datos antes de sobrescribirlo.

## 2. Alinea el límite entre los datos históricos y los nuevos cambios

Siguen entrando pedidos mientras se copian las transacciones históricas. Fija conjuntamente el estado hasta el que se leen los datos históricos y la posición inicial del flujo de cambios. La decodificación lógica de PostgreSQL permite leer el estado inicial a partir de la instantánea exportada al crear una ranura de replicación y recibir después los cambios posteriores. Si usas eventos de la aplicación, define cómo garantizar el mismo límite. Si solo usas `created_at` para decidir qué copiar, puedes omitir transacciones confirmadas tarde o actualizaciones de transacciones existentes. [Decodificación lógica e instantáneas exportadas de PostgreSQL](https://www.postgresql.org/docs/current/logicaldecoding-explanation.html#LOGICALDECODING-EXPLANATION-EXPORTED-SNAPSHOTS)

1. Carga una instantánea coherente en un almacén de informes separado y guarda la posición correspondiente del flujo de cambios.
2. Aplica los cambios a partir de esa posición. Siempre que sea posible, aplica la operación y guarda la posición de procesamiento en la misma transacción de base de datos. Si se vuelve a entregar un mensaje tras la confirmación, la operación no debe contabilizarse dos veces.
3. Alinea la hora de cierre y las transacciones incluidas en los dos informes. Compara cantidades de operaciones e importes por periodo, tipo de transacción y moneda. Si hay diferencias en un grupo, concilia los datos hasta el ID de cada transacción.

## Guía operativa para el cambio de informe

<div class="runbook-table">

| Situación | Acción y verificación |
|---|---|
| **Antes de publicar el informe nuevo** | La persona encargada de los informes verifica pagos, reembolsos parciales, límites de mes y llegadas tardías. El equipo de operaciones debe poder ver hasta qué punto se incorporaron los datos de origen. |
| **Coincide el número de operaciones, pero difieren los importes** | Aplaza la publicación. Contrasta las monedas, cada registro de reembolso y el importe de cada transacción. Aunque coincida el total mensual, comprueba si las diferencias de dos transacciones distintas se compensaron entre sí. |
| **Hay retrasos u omisiones después de publicar** | Devuelve las consultas al informe anterior si cumple los criterios de validación. Si no, muestra el último punto verificado. Recalcula el periodo afectado en un espacio separado, valida el resultado y sustitúyelo. |

</div>

La coincidencia de un total mensual es solo una comprobación del cambio. El equipo de operaciones debe poder **explicar qué transacciones componen una cifra y recalcular únicamente los periodos necesarios**. Una vez verificadas por separado las consultas, las notificaciones y las estadísticas, la siguiente parte aborda el traspaso de la responsabilidad de cambiar el estado de los pedidos.

Artículo anterior — [Modernización de un monolito heredado, parte 3: migrar las notificaciones de pedidos sin duplicar envíos](../2026-11-30-legacy-order-modernization-part-3/)

Artículo siguiente — [Modernización de un sistema heredado, parte 5: traspasar las escrituras de creación y cancelación de pedidos](../2026-11-30-legacy-order-modernization-part-5/)
