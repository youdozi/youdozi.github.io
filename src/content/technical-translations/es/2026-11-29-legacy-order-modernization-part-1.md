---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-legacy-order-modernization-part-1",
  "routeSlug": "2026-11-29-legacy-order-modernization-part-1",
  "kind": "post",
  "title": "Modernizar un monolito heredado, parte 1: empieza por la lista de pedidos",
  "description": "Cambia la consulta de la lista de pedidos en la misma aplicación, compara los resultados y despliega por grupos de cuentas con un plan de reversión.",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-legacy-order-modernization-part-1.md",
  "sourceSha256": "fdaa94528f65a44bfd31c6f8511b77da020df8798fcb3d94d2c8400f421bfd53",
  "draftSha256": "270d1f12e1aa0387b3ae3ad89879a7391306b54ea46fc3a668c16a3ba3a7c857",
  "manifestPath": ".pipeline/technical-translations/batch-213/manifest.json",
  "manifestSha256": "7ff71ea56340c55f252b8fe51e2fa616cf30ad6cec73001aa8989c87b76e93dd",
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

Si añadir un estado de envío a la lista de pedidos obliga a volver a probar los pagos y el inventario, la consulta de esa lista es un buen primer paso. Crea el módulo de lectura dentro de la misma aplicación y conserva la URL y el formato de respuesta de la pantalla actual. Compara los resultados de ambos módulos y cambia primero a un grupo de usuarios. Si surge un problema, puedes devolver sus consultas al módulo anterior.

El ejemplo es una tienda en línea pequeña que recibe pedidos, gestiona pagos e inventario y atiende consultas en una aplicación. El cambio afecta a la lista de pedidos del panel de administración. La creación y modificación de pedidos siguen los circuitos actuales. Empieza dirigiendo las solicitudes dentro de la aplicación. Si el módulo de lectura necesita un despliegue independiente más adelante, una fachada podrá enviar las solicitudes de esa función al nuevo sistema. [Patrón Strangler Fig del Centro de arquitectura de Microsoft Azure](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

Migrar la lista primero permite comprobar el recorrido nuevo y revertirlo mientras las escrituras siguen en su sitio. La serie sigue seis pasos: lecturas → eventos de pedidos → notificaciones → estadísticas → creación y cancelación de pedidos → retirada del sistema heredado. La próxima parte incorpora un registro para publicar en la transacción actual y comprueba que todos los registros llegan antes de conectar las notificaciones y las estadísticas.

## 1. Documenta el comportamiento del que depende el equipo de operaciones

Ver cómo el equipo encuentra un pedido da más pistas que leer los nombres de las funciones antiguas. Abre la lista con dos cuentas de administración, prueba los filtros habituales y cambia de página. Anota los resultados como contrato que debe cumplir el nuevo módulo.

| Comportamiento que se comprueba | Caso de prueba que se conserva |
|---|---|
| ¿Quién puede ver cada pedido? | Una cuenta de la tienda A que busca un pedido de la tienda B no lo encuentra en los resultados. |
| ¿Qué significan los filtros de fecha y estado? | Los pedidos en los límites de fecha y los cancelados total o parcialmente se incluyen o excluyen según las reglas de negocio vigentes. |
| ¿Cómo se ordena la lista? | Dos pedidos con la misma marca de tiempo mantienen su orden relativo al actualizar o cambiar de página. |
| ¿Qué devuelve una búsqueda vacía o no válida? | La pantalla recibe la respuesta que espera tanto para una primera página vacía como para criterios de búsqueda no válidos. |

Si el comportamiento actual parece extraño, pregunta primero a la persona responsable quién lo usa. Separa en distintas PR la sustitución del módulo y el cambio de reglas de negocio. Así puedes acotar la causa de cualquier diferencia.

## 2. Crea el recorrido de lectura nuevo dentro del mismo despliegue

Añade el módulo detrás del punto de entrada actual de la pantalla. Con el indicador de activación apagado, todos reciben los resultados del módulo anterior. El nuevo aplica las mismas reglas de autorización y al principio lee la base de pedidos existente. Comprueba en el código y los registros de ejecución que este recorrido no cambia estados, crea tareas de exportación ni envía notificaciones. Al mover solo las consultas, puedes posponer la copia de datos y el traspaso de las escrituras.

Empieza con datos de prueba aprobados y envía las mismas entradas a ambos módulos. Compara los ID y el orden de los pedidos, los estados, los totales y las respuestas de error. Al duplicar solicitudes de producción para compararlas, limita la muestra y la simultaneidad. Leer dos veces puede aumentar la carga de la base de datos. Si un pedido cambia entre las lecturas, una actualización normal puede parecer una discrepancia. Usa los datos del mismo instante en lo posible y registra los casos que debas volver a revisar si los instantes no coinciden.

![Comprueba el permiso y elige el módulo según el indicador y el grupo. Ambos leen la base actual y mantienen el formato de respuesta.](/assets/diagrams/technical/es-2026-11-29-legacy-order-modernization-part-1.svg)

Comprueba el permiso y elige el módulo según el indicador y el grupo. Ambos leen la base actual y mantienen el formato de respuesta.

El pseudocódigo muestra cómo se dirige una solicitud de lista. Omite las solicitudes duplicadas de comparación.

```text
authorize(request.account)
if rollout.enabled and rollout.includes(request.account):
    module = newOrderReadModule
else:
    module = legacyOrderReadModule
return module.list(request, existingOrderDB).asExistingResponse()
```

## 3. Cambia grupos estables de cuentas

Envía primero las cuentas internas de operaciones por el recorrido nuevo. Asigna un recorrido fijo a cada cuenta para que no cambie al actualizar la pantalla. Así no se mezclan versiones al paginar y es posible rastrear las solicitudes de una cuenta afectada.

Compara **la tasa de errores, el tiempo de respuesta y la carga de la base de datos** durante el mismo intervalo. Comprueba también los problemas de los usuarios, como pedidos cancelados que faltan o pedidos visibles de otra tienda. Acuerda con el equipo los umbrales y el periodo de observación antes de ampliar. Incluye en la muestra los picos habituales de pedidos y las operaciones frecuentes. Probar en un grupo pequeño antes de decidir si se amplía recibe el nombre de despliegue canario. [Canarying Releases en el Google SRE Workbook](https://sre.google/workbook/canarying-releases/)

## Guía operativa para el día del cambio

| Paso | Responsable | Acción y comprobación |
|---|---|---|
| Preparar | Responsable del despliegue | Registra la versión, las cuentas objetivo, la ubicación del indicador y los enlaces a paneles. Comprueba en preproducción que, al apagar el indicador, las solicitudes nuevas vuelven al módulo anterior. |
| Iniciar | Persona de guardia | Cambia las cuentas internas y apunta la hora. Comprueba las consultas normales, la denegación de acceso, los límites de fecha y la paginación. |
| Ampliar | Guardia y responsable de negocio | Pasa al grupo siguiente si la tasa de errores, el tiempo de respuesta, la carga y la comparación cumplen los criterios durante el periodo acordado. Mantén el alcance cuando falten muestras o no se entienda la diferencia. |
| Detener | Persona de guardia | Frena la ampliación si se exponen pedidos de otra tienda, faltan pedidos necesarios o se superan los límites de error, latencia o carga. |
| Revertir | Responsable del despliegue | Apaga el indicador y comprueba que las cuentas cambiadas vuelven al recorrido anterior al actualizar y paginar. Si el problema es la carga, desactiva también las lecturas de comparación. |
| Confirmar la recuperación | Guardia y responsable de negocio | Comprueba que ya no llegan solicitudes al recorrido nuevo y que las consultas principales y las métricas se han recuperado. Si hubo exposición, inicia la respuesta al incidente para averiguar el alcance. |

Volver al recorrido anterior basta para recuperar las consultas porque **las escrituras de pedidos y el esquema de la base se mantienen y la lectura nueva no desencadena trabajos externos**. Si un cambio posterior modifica esas condiciones, decide primero cómo conservar las escrituras ya aceptadas y conciliar los efectos que ya se enviaron al exterior.

Después del cambio y antes de eliminar el recorrido anterior, comprueba si los procesos por lotes, las exportaciones o los clientes antiguos llaman directamente a la misma consulta. Retira el recorrido y el indicador después de revisar las dependencias restantes y los materiales de recuperación. El nuevo módulo de lectura podrá servir de referencia para migrar la función siguiente.

Siguiente — [Modernización de un sistema heredado, parte 2: añade un outbox a la transacción del pedido](../2026-11-29-legacy-order-modernization-part-2/)
