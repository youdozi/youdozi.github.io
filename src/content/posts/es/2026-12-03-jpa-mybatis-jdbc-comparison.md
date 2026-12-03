---
{
  "title": "Spring Data JPA, MyBatis y Spring Data JDBC — ¿Qué cambia al actualizar el estado de un pedido?",
  "description": "Compara el alcance de las escrituras, las opciones de consulta y qué conviene comprobar al cancelar un pedido y mostrarlo en el panel de administración.",
  "language": "es",
  "translationKey": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "routeSlug": "2026-12-03-jpa-mybatis-jdbc-comparison",
  "kind": "post",
  "publishedAt": "2026-12-03T10:28:51+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "spring-data-jpa",
    "mybatis",
    "spring-data-jdbc"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "El comportamiento de las escrituras y las lecturas se contrastó con la documentación oficial. El caso del pedido es ilustrativo. El ejemplo no se ejecutó ni se midieron el SQL real y el rendimiento.",
  "reviewSources": [
    "https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html",
    "https://mybatis.org/mybatis-3/sqlmap-xml.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html",
    "https://mybatis.org/spring/transactions.html",
    "https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html",
    "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html"
  ]
}
---

Al cancelar un pedido puede cambiar un solo valor, `orders.status`. El SQL que llega a la base de datos depende de cómo se guarda el pedido. Spring Data JPA aplica los cambios de las entidades que gestiona el contexto de persistencia. MyBatis ejecuta el `UPDATE` que escribes. El `save()` predeterminado de Spring Data JDBC guarda el pedido y sus líneas como una unidad.

## Un mismo modelo de pedido para comparar

Supongamos que `orders` guarda el estado y el ID del cliente, y que `order_items` conserva el SKU, el precio unitario y la cantidad de cada línea en el momento de la compra. El pedido y sus líneas se gestionan juntos. Los clientes y productos se pueden compartir entre pedidos y se gestionan por separado. Con este modelo podemos comparar la cancelación y la búsqueda de pedidos desde el panel de administración. [Diseño de una base de datos para comercio electrónico](/es/posts/2026-11-22-commerce-database-design/)

| Criterio | Spring Data JPA | MyBatis | Spring Data JDBC |
| --- | --- | --- | --- |
| Uso predeterminado | Se mapean entidades y relaciones. El proveedor JPA genera el SQL. | Se escribe el SQL y se define cómo mapear los resultados. | El repositorio genera SQL básico de CRUD para el agregado. |
| Cambiar el estado de un pedido existente | Los cambios de una entidad gestionada se aplican en el flush de la transacción. | Se ejecuta un `UPDATE` del estado y se obtiene el número de filas afectadas. | El `save()` predeterminado elimina las líneas, actualiza el pedido y vuelve a insertar las líneas. |
| Buscar pedidos para el panel de administración | Se pueden usar consultas derivadas, consultas JPQL que devuelven DTO o SQL nativo. | Se escriben joins, agregaciones y condiciones dinámicas en SQL y se mapea el resultado a un DTO. | Las consultas sencillas se quedan en el repositorio. Para vistas complejas se puede usar SQL específico y un DTO. |

La tabla describe el uso predeterminado de cada herramienta. [Documentación de persistencia de JPA](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html) · [Documentación de mappers de MyBatis](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [Documentación de persistencia de JDBC](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Qué revela la cancelación sobre las escrituras

Con Spring Data JPA puedes cargar el pedido dentro de una transacción e invocar `order.cancel()`. Si el contexto de persistencia gestiona la entidad, detecta los cambios en sus campos y los aplica en la base de datos durante el flush. A esto se le llama detección de cambios o dirty checking. El método de la entidad puede definir qué estados permiten la cancelación. El bloqueo optimista con `@Version` puede evitar que las solicitudes concurrentes sobrescriban cambios. Las columnas del `UPDATE` real y el número de lecturas dependen del mapeo y de la configuración del proveedor JPA. [Documentación de transacciones de JPA](https://docs.spring.io/spring-data/jpa/reference/jpa/transactions.html)

En MyBatis puedes incluir la condición de transición en el SQL. Este fragmento XML del mapper cancela pedidos pendientes de pago. Colócalo en el espacio de nombres de un mapper registrado en MyBatis y vincúlalo a un método `int cancelPending(...)` que recibe el ID del pedido con `@Param("orderId")`. El ejemplo supone que `orders.id` es la clave primaria y que `PENDING` significa pendiente de pago. [Documentación de mappers de MyBatis](https://mybatis.org/mybatis-3/sqlmap-xml.html)

El diagrama muestra cómo interpretar el número de filas afectadas por una actualización condicional.

![Solo se actualiza el pedido con el ID indicado si está en PENDING. Una fila indica que se canceló. Cero indica que no existe o tiene otro estado.](/assets/img/architecture/jpa-mybatis-jdbc-cancellation-es.svg)

```xml
<update id="cancelPending">
  UPDATE orders
  SET status = 'CANCELLED'
  WHERE id = #{orderId}
    AND status = 'PENDING'
</update>
```

Una fila afectada indica que se aplicó la cancelación. Cero indica que el pedido no existe o que su estado actual no permite cancelarlo. Si la API necesita distinguir ambos casos, requiere una consulta independiente y una regla para determinar la respuesta. Si también guardas un historial de cancelaciones, MyBatis-Spring permite realizar la actualización y el registro del historial en la misma transacción de servicio. [Documentación de transacciones de MyBatis-Spring](https://mybatis.org/spring/transactions.html)

Spring Data JDBC guarda un agregado con el pedido como raíz y las líneas como entidades hijas. Los datos compartidos entre pedidos, como los del cliente, se pueden referenciar por ID o con `AggregateReference`. Aunque solo cambie el estado, el `save()` predeterminado elimina las líneas, actualiza el pedido y vuelve a insertarlas. Si hay muchas líneas y cambios de estado frecuentes, comprueba el coste de escritura y considera un `UPDATE` específico. Al añadir SQL propio, diseña conjuntamente la condición de estado y la comprobación de versión. [Documentación de mapeo de JDBC](https://docs.spring.io/spring-data/relational/reference/jdbc/mapping.html) · [Documentación de persistencia de JDBC](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Qué revela la búsqueda del panel sobre las lecturas

Supongamos que el panel muestra el número de pedido, su estado, el nombre del cliente y el número de líneas de los 50 pedidos más recientes. Si después de cargar los pedidos en JPA un bucle accede a clientes y líneas con carga diferida, pueden ejecutarse consultas adicionales tras la lectura inicial. Es el problema N+1. Consulta solo los valores necesarios para el DTO o, si la vista necesita entidades, usa por ejemplo `@EntityGraph` para definir el alcance de la carga y revisa el SQL real. MyBatis permite definir los joins y las agregaciones en el mapper y devolver el mismo DTO. Spring Data JDBC también puede usar SQL específico para evitar cargar todo el agregado del pedido. [Documentación de consultas de JPA](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html) · [Documentación de mappers de MyBatis](https://mybatis.org/mybatis-3/sqlmap-xml.html) · [Documentación de persistencia de JDBC](https://docs.spring.io/spring-data/relational/reference/jdbc/entity-persistence.html)

## Cómo elegir para un proyecto

- **Spring Data JPA** encaja si los objetos de dominio cambian de estado con frecuencia y quieres usar el mapeo de entidades y la detección de cambios. Revisa el alcance de la carga y el SQL ejecutado en las pantallas principales.
- **MyBatis** encaja si hay búsquedas o agregaciones complejas, o si necesitas conservar SQL heredado ya probado. Comprueba las condiciones de transición y el mapeo de resultados en la revisión de código.
- **Spring Data JDBC** encaja si las entidades padre e hijas comparten su ciclo de vida y se leen y guardan agregados pequeños como unidades. Comprueba el coste de escritura de los cambios parciales cuando hay muchas entidades hijas.

Antes de elegir, compara un cambio de estado y una página del listado con los mismos datos. Comprueba si se registra un solo éxito cuando las solicitudes de cancelación compiten, qué escrituras provoca el cambio de estado en las líneas y cuántas sentencias SQL ejecuta el listado.

El comportamiento de las escrituras y las lecturas se contrastó con la documentación oficial. El caso del pedido es ilustrativo. El ejemplo no se ejecutó ni se midieron el SQL real y el rendimiento.
