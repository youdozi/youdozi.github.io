---
{
  "title": "Planificar con IA la refactorización de Java heredado — Código limpio y prompts prácticos",
  "description": "Identifica qué debe seguir haciendo un método heredado, elige un cambio para el primer PR y revisa el plan antes de implementarlo con dos prompts reutilizables.",
  "language": "es",
  "translationKey": "2026-12-02-ai-legacy-java-refactor-plan",
  "routeSlug": "2026-12-02-ai-legacy-java-refactor-plan",
  "kind": "post",
  "publishedAt": "2026-12-02T17:43:11+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring",
    "testing",
    "code-review"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Se revisaron la definición de refactorización de Fowler y las entradas de su catálogo sobre extracción de métodos y cláusulas de guarda. El pedido y los prompts son ilustrativos.",
  "reviewSources": [
    "https://refactoring.com/",
    "https://refactoring.com/catalog/extractFunction.html",
    "https://refactoring.com/catalog/replaceNestedConditionalWithGuardClauses.html"
  ]
}
---

Cuando muestres código heredado a una herramienta de IA, empieza por preguntar **«¿Qué comportamiento debemos conservar y qué pequeño cambio podemos hacer primero?»** El orden de las excepciones, los datos que quedan tras un fallo y las llamadas a otros sistemas forman parte del contrato. Los nombres y el número de líneas rara vez bastan para conocerlo. El plan debe documentarlo e indicar cómo comprobar que el comportamiento se conserva tras cada cambio pequeño. [Introducción a la refactorización de Martin Fowler](https://refactoring.com/)

## Usar los principios de código limpio como criterios de revisión

Supón que `OrderService.cancelOrder()` busca el pedido, comprueba si se puede cancelar, guarda el nuevo estado y publica una notificación. Dividir el servicio solo porque el método es largo ampliaría el cambio. Parte de un problema concreto. **Las reglas de cancelación son difíciles de modificar.**

| Criterio | Qué preguntar a la IA |
| --- | --- |
| Nombres que expresan la intención | ¿Qué regla de negocio comprueba `check()`? ¿`isCancellationAllowed()` describe mejor su función? |
| Una responsabilidad | ¿Se pueden extraer solo las comprobaciones de cancelación, sin llamadas a la base de datos ni a APIs externas? |
| Eliminar duplicación | ¿Las condiciones coinciden hoy por casualidad o deben evolucionar juntas porque expresan la misma regla? |
| Ramas fáciles de leer | ¿Las cláusulas de guarda conservan la prioridad de los errores cuando fallan varias condiciones a la vez? |

Si la API devuelve `ALREADY_CANCELLED` cuando **el pedido ya está cancelado y el plazo de cancelación ha vencido**, adelantar la comprobación del plazo puede cambiar la respuesta. Añade una prueba con ambas condiciones antes de reordenarlas. [Sustituir condicionales anidados por cláusulas de guarda](https://refactoring.com/catalog/replaceNestedConditionalWithGuardClauses.html) · [Ejemplo de retorno temprano en Java](/es/posts/2026-12-02-java-early-return/)

![Si el pedido ya está cancelado y el plazo ha vencido, comprobar primero el estado devuelve ALREADY_CANCELLED. Si se comprueba primero el plazo, el ejemplo devuelve DEADLINE_EXCEEDED.](/assets/img/architecture/ai-legacy-java-refactor-plan-es.svg)

Pseudocódigo ilustrativo. Solo muestra las dos comprobaciones que se solapan. `DEADLINE_EXCEEDED` es un código de ejemplo para este caso.

```
Orden de comprobación actual
if alreadyCancelled: return ALREADY_CANCELLED
if deadlinePassed:    return DEADLINE_EXCEEDED

Primero el plazo
if deadlinePassed:    return DEADLINE_EXCEEDED
if alreadyCancelled: return ALREADY_CANCELLED
```

## Prompt para planificar la refactorización

Reúne un método, el código que lo llama directamente y las pruebas pertinentes. Si escribe datos o llama a otro sistema, incluye el código que delimita esas operaciones. Elimina los secretos y los datos de clientes de los registros de pruebas o ejemplos de incidentes.

```text
Redacta en español un plan de refactorización para este código Java heredado.

Objetivo
- [Ejemplo: Facilitar la lectura y modificación de las reglas de cancelación.]
- Objetivo concreto: [ruta del archivo y nombre del método].
- Lee las entradas y entrega solo un plan. No edites archivos ni generes parches.

Entradas
- Código del método: [pégalo o indica la ruta en el repositorio]
- Llamadores directos y pruebas pertinentes: [rutas o código]
- Reglas de negocio, incidentes y entorno de ejecución: [datos conocidos]
- Comando de pruebas: [ejemplo: ./gradlew test --tests '*OrderServiceTest']

Análisis
1. Enumera el comportamiento que observan hoy los llamadores.
   Incluye entradas, valores devueltos, excepciones y prioridad de errores,
   cambios en la base de datos, límites de transacción y número y orden de
   llamadas externas y eventos. Cita archivos, métodos o pruebas como evidencia.
   Distingue lo que se ve en el código, lo confirmado al ejecutar pruebas
   y las hipótesis pendientes de comprobar.

2. Revisa nombres, responsabilidades, duplicación y ramas.
   Explica qué resulta más fácil de leer o modificar con cada propuesta.
   Si hay condiciones parecidas que podrían expresar reglas distintas, indica
   qué preguntas hay que resolver antes de unirlas.

3. Elige un cambio pequeño para el primer PR.
   Enumera las pruebas que fijarán el comportamiento antes de editar, con los
   resultados esperados para éxito, límites, fallos simultáneos y fallos al guardar.
   Identifica las dependencias de los pasos siguientes y ordénalos de modo que
   cada uno pueda comprobarse y revertirse de forma independiente.

Restricciones
- Conserva las firmas públicas, las respuestas de la API, la prioridad de los
  errores, los límites de transacción y el orden de guardado y eventos.
- Separa las correcciones de errores, los cambios de reglas y la sustitución de dependencias.
- Indica qué pruebas no se ejecutaron. Si se desconoce un resultado esperado,
  señala qué evidencia falta.

Entrega
- Tabla del comportamiento que se debe conservar
- Alcance y lista de pruebas del primer PR
- Pasos posteriores en orden y criterios para completar cada uno
- Preguntas por resolver antes de cerrar el plan
```

## El primer PR en el ejemplo de cancelación

La tabla muestra **un ejemplo del plan esperado**. El servicio de pedidos es ficticio. Este ejemplo se redactó sin analizar un repositorio ni ejecutar el prompt en una herramienta de IA.

| Paso | Trabajo | Criterios de finalización |
| --- | --- | --- |
| 1. Registrar el comportamiento actual | Prepara pruebas de cancelación exitosa, pedido ya cancelado, límite y vencimiento del plazo, ambos fallos a la vez y fallo al guardar. | Ejecuta las pruebas en el código actual y comprueba las respuestas, la prioridad de los errores y si en los fallos se guarda o se notifica. |
| 2. Extraer las comprobaciones de cancelación | Mueve solo las condiciones que determinan si el pedido se puede cancelar a un método con nombre. | Pasan las pruebas existentes. Se conservan el orden de llamadas, el comportamiento de la transacción y las respuestas de la API. |
| 3. Simplificar las ramas si hace falta | Aplica cláusulas de guarda si las condiciones siguen siendo difíciles de leer. | Cuando coinciden los fallos, se devuelve el mismo error. |

Fija las pruebas del paso 1 antes de editar el método. El primer PR de refactorización incluye la extracción del paso 2. Deja la simplificación de las ramas para más adelante si hace falta.

Si el código no aclara los límites de la transacción o cuándo se envía la notificación, anota qué hay que investigar. Un mock puede mostrar el orden de las llamadas de guardado y publicación. Para saber si el evento llega tras un fallo al guardar, puede hacer falta una prueba de integración que observe el límite real de la transacción. [Extraer un método](https://refactoring.com/catalog/extractFunction.html)

## Revisar el primer cambio antes de implementarlo

En un plan largo generado con IA es fácil perder de vista el alcance del primer PR. Usa este prompt para localizar **dónde podría cambiar el comportamiento** antes de editar el código.

```text
Revisa únicamente el primer PR de este plan de refactorización.

[Pega el plan, el código del método y las pruebas pertinentes.]

Empieza por las entradas cuyo resultado podría cambiar.
Revisa el orden de comprobaciones y llamadas, sobre todo si fallan
dos condiciones a la vez o falla el guardado.
Para cada riesgo, indica la evidencia en el código actual, la diferencia
esperada y una prueba que la detectaría.
Si falta evidencia, indica qué código o registro de ejecución necesitas.
Termina indicando qué cambios pueden quedar fuera del primer PR.
```

Empieza a implementar cuando puedas expresar en pruebas el comportamiento que debe conservar el primer PR. En cálculos como los gastos de envío, comprueba valores límite y combinaciones de entradas. En cambios de estado como una cancelación, comprueba también el guardado y los eventos. [Ejercicio de refactorización de gastos de envío en Java](/es/posts/2026-12-02-java-shipping-refactoring/) · [Ejecutar y verificar una refactorización con un agente de IA](/es/posts/2026-10-31-ai-agent-refactoring/)
