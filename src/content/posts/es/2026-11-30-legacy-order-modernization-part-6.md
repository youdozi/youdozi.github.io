---
{
  "title": "Modernización de un sistema heredado, parte 6: retirar el sistema antiguo de pedidos de forma segura",
  "description": "Ensaya las operaciones poco frecuentes y la restauración de copias, y retira por etapas el sistema antiguo de pedidos.",
  "language": "es",
  "translationKey": "2026-11-30-legacy-order-modernization-part-6",
  "routeSlug": "2026-11-30-legacy-order-modernization-part-6",
  "kind": "post",
  "publishedAt": "2026-11-30T01:17:16+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture"
  ],
  "reviewSources": [
    "https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig"
  ]
}
---

En esta tienda ficticia, incluso el día en que todos los pedidos nuevos entran en el sistema nuevo, la función administrativa que reembolsa pedidos del mes pasado o el proceso por lotes de fin de mes podrían seguir usando el servidor antiguo. Para retirar el sistema heredado, **revisa el volumen reciente de solicitudes y comprueba que la ruta nueva también permite completar las operaciones poco frecuentes**.

## 1. Identifica las llamadas y los permisos que quedan en el sistema anterior

Además de las solicitudes visibles en los registros del enrutador, revisa las cuentas de base de datos, las tareas programadas, las direcciones de recepción de webhooks, las colas de reintentos y los scripts de operaciones. Ensaya con datos representativos el cierre de mes y los reembolsos de pedidos antiguos, casos difíciles de observar en el funcionamiento habitual.

Para cada dependencia pendiente, anota quién llama al sistema antiguo, la ruta sustituta, el resultado de la última ejecución o del ensayo y la persona responsable de la retirada. Si los clientes externos necesitan seguir usando la URL anterior, asigna una persona responsable a la ruta de compatibilidad que reenvía las peticiones al sistema nuevo. La dirección pública puede seguir disponible tras apagar el servidor interno. [Patrón Strangler Fig y adaptador de compatibilidad de Microsoft](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

## 2. Abre los materiales necesarios para la recuperación

Reúne los historiales de pedidos, los informes de cierre, las posiciones de eventos y tareas, el último artefacto desplegado y las instrucciones de restauración de acuerdo con el alcance de conservación. Registra los permisos de acceso y los criterios de eliminación. La persona encargada restaura una copia en un entorno aislado y consulta el historial de cancelación de un pedido antiguo concreto y los datos que respaldan el cálculo de fin de mes. Registra el tiempo de restauración y qué datos pudieron consultarse para determinar si pueden recuperarse dentro del plazo que necesita el negocio.

Los datos restaurados en el ensayo sirven para investigar y recuperar. Si los usas para sobrescribir los datos actuales de producción, puedes perder las transacciones confirmadas después del cambio. Si hace falta una recuperación real, concilia por separado los pedidos aceptados y las operaciones externas iniciadas después del punto de restauración.

## Guía operativa para la retirada

<div class="runbook-table">

| Etapa | Ejecución y criterios para avanzar |
|---|---|
| **Detener las escrituras** | Operaciones desactiva las escrituras, los envíos y los lotes antiguos y concilia las tareas en curso. La ruta nueva debe permitir crear, consultar y cancelar pedidos, enviar notificaciones y calcular estadísticas. |
| **Operar con acceso limitado** | Atiende las consultas restantes sobre pedidos antiguos a través de rutas de lectura autorizadas o registros archivados. La persona responsable revisa las solicitudes al sistema anterior y los errores de permisos. |
| **Bloquear el acceso** | Revoca gradualmente las cuentas de conexión antiguas y bloquea las rutas internas. Si aparece un consumidor que aún no ha migrado, aplaza la eliminación y verifica la ruta sustituta. Conecta las rutas de compatibilidad necesarias al sistema nuevo. |
| **Retirada definitiva** | La persona responsable del negocio confirma que ninguna operación ni conexión externa queda pendiente de migración. Operaciones verifica el ensayo de restauración y los criterios de conservación. Una vez acordada la retirada, elimina el servicio antiguo y los recursos sin uso. |

</div>

La comprobación final es sencilla. Si un cliente pregunta por un pedido antiguo, quien atiende la consulta debe poder **encontrar el pedido, explicar su historial de cancelaciones, reembolsos y notificaciones, y consultar el informe que incluye la transacción** por la ruta nueva. Así podrá mantener la gestión de pedidos tras apagar el sistema anterior.

Artículo anterior — [Modernización de un sistema heredado, parte 5: traspasar las escrituras de creación y cancelación de pedidos](../2026-11-30-legacy-order-modernization-part-5/)
