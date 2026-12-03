---
{
  "title": "Introducción a GraphQL — Consulta solo los campos que necesita la pantalla de un pedido",
  "description": "Un ejemplo de detalle de pedido explica la selección de campos, los valores null y los errores parciales, y muestra cómo asignar y agrupar consultas en Spring Boot.",
  "language": "es",
  "translationKey": "2026-12-03-graphql-order-detail",
  "routeSlug": "2026-12-03-graphql-order-detail",
  "kind": "post",
  "publishedAt": "2026-12-03T21:28:04+09:00",
  "categories": [
    "springboot"
  ],
  "tags": [
    "graphql",
    "spring-boot",
    "api"
  ],
  "reviewedAt": "2026-12-03",
  "reviewStatus": "source-audited",
  "reviewScope": "Se consultaron la especificación de GraphQL y la documentación oficial de GraphQL y Spring. Se comprobó la coherencia del esquema, la consulta, las variables y la respuesta. El ejemplo no se ejecutó en un servidor Spring Boot ni en una base de datos.",
  "reviewSources": [
    "https://graphql.org/learn/schema/",
    "https://graphql.org/learn/queries/",
    "https://spec.graphql.org/September2025/#sec-Type-System",
    "https://graphql.org/learn/mutations/",
    "https://graphql.org/learn/subscriptions/",
    "https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors",
    "https://docs.spring.io/spring-boot/reference/web/spring-graphql.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html",
    "https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping",
    "https://graphql.org/learn/performance/",
    "https://graphql.org/learn/authorization/",
    "https://graphql.org/learn/pagination/",
    "https://graphql.org/learn/security/"
  ]
}
---

Una tarjeta de pedido en el móvil solo necesita el número de pedido y su estado. La pantalla de detalle también necesita los productos, las cantidades y el estado del envío. Con GraphQL, ambas pantallas pueden usar el mismo campo `order` y seleccionar los campos que necesitan en la respuesta. El servidor define los campos y tipos disponibles en un esquema y obtiene sus valores mediante resolutores. [Esquemas de GraphQL](https://graphql.org/learn/schema/) · [Consultas de GraphQL](https://graphql.org/learn/queries/)

## Definir el contrato de la API en el esquema

En este esquema, el ID del pedido es obligatorio y `order` puede devolver `null`. Aunque exista el pedido, `shipment` puede ser `null` si aún no se ha enviado. Con `items: [OrderItem!]!`, ni la lista ni sus elementos admiten `null`. Se permite devolver una lista vacía. [Sistema de tipos de la especificación de GraphQL](https://spec.graphql.org/September2025/#sec-Type-System)

```graphql
type Query {
  order(id: ID!): Order
}

type Order {
  id: ID!
  status: OrderStatus!
  items: [OrderItem!]!
  shipment: Shipment
}

enum OrderStatus {
  PAID
  SHIPPED
  CANCELLED
}

type OrderItem {
  sku: String!
  quantity: Int!
}

type Shipment {
  status: String!
}
```

El ejemplo solo define una operación de lectura, `Query`. Un cambio de estado, como la cancelación de un pedido, puede definirse en `Mutation`. Para recibir los cambios en el estado del envío como eventos, se puede usar `Subscription`. [Mutaciones en GraphQL](https://graphql.org/learn/mutations/) · [Suscripciones en GraphQL](https://graphql.org/learn/subscriptions/)

## Seleccionar los campos que necesita la pantalla

La pantalla de detalle envía la siguiente consulta con `{"id":"9001"}` como variables. Una tarjeta sencilla en la lista de pedidos puede usar el mismo campo `order(id: $id)` y seleccionar solo `id` y `status`. [Consultas y variables de GraphQL](https://graphql.org/learn/queries/)

```graphql
query OrderDetail($id: ID!) {
  order(id: $id) {
    id
    status
    items {
      sku
      quantity
    }
    shipment {
      status
    }
  }
}
```

![La pantalla de detalle envía OrderDetail con el ID de pedido 9001. El servidor resuelve Query.order según el esquema y devuelve los campos seleccionados, con el estado PAID y shipment en null.](/assets/img/architecture/graphql-order-detail-es.svg)

El diagrama sigue la solicitud de la pantalla de detalle hasta la respuesta de un pedido pendiente de envío.

Este es un ejemplo de respuesta para un pedido pagado que aún no se ha enviado. Como se ha seleccionado `shipment` y no hay valor para ese campo, aparece como `null`. Si se omite `shipment` en la solicitud, también se omite en la respuesta.

```json
{
  "data": {
    "order": {
      "id": "9001",
      "status": "PAID",
      "items": [
        {"sku": "TOTE-NVY", "quantity": 1}
      ],
      "shipment": null
    }
  }
}
```

El cliente debe comprobar tanto `data` como `errors`. Si falla la llamada al servicio de envíos, por ejemplo, el servidor puede devolver los datos del pedido, dejar `shipment` en `null` e incluir el fallo en `errors`. Así, la pantalla puede distinguir un pedido pendiente de envío de un fallo al consultar el envío. Un error en un campo marcado con `!` puede propagarse hasta un campo superior que admita `null`. [Tratamiento de errores de ejecución en GraphQL](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Asociar los campos en Spring Boot

En Spring Boot, el archivo del esquema se guarda en `src/main/resources/graphql/`. Las anotaciones de Spring for GraphQL permiten asociar métodos de Java a los campos. [Configuración de GraphQL en Spring Boot](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Controladores de Spring for GraphQL](https://docs.spring.io/spring-graphql/reference/controllers.html)

| Campo del esquema | Cómo se asocia en Spring |
| --- | --- |
| `Query.order` | Un método con `@QueryMapping` recibe el ID y devuelve un pedido que el usuario actual tiene permiso para consultar. |
| `Order.id`, `Order.status` | Spring lee las propiedades correspondientes del objeto de pedido devuelto. |
| `Order.shipment` | Si los datos de envío están en otro servicio, se puede usar `@SchemaMapping` para consultarlos cuando se solicita el campo. |
| `Order.shipment` en una lista de pedidos | Si es posible consultar a la vez el estado de envío de varios pedidos, se pueden agrupar las consultas con `@BatchMapping`. |

El número de campos de la respuesta y el número de consultas a la base de datos se comprueban por separado. Omitir `items` no reduce el trabajo de la base de datos si la búsqueda del pedido ya lee sus artículos. Si se pide el estado de envío de una lista y se hace una consulta por pedido, puede aparecer un problema N+1. A la consulta inicial de la lista se añade una por cada pedido. Tras agrupar las consultas, comprueba si disminuye el número de sentencias SQL ejecutadas y de llamadas externas. [Consultas agrupadas en Spring](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [Rendimiento de GraphQL](https://graphql.org/learn/performance/)

## Cuándo conviene considerar GraphQL

GraphQL es una opción si la aplicación móvil, el sitio web y la administración consultan a menudo combinaciones distintas de los mismos datos de pedidos. Con pocas pantallas y un formato de respuesta estable, una API REST como `GET /orders/{id}` también permite mantener un contrato sencillo.

Empieza por comparar el detalle y la lista de pedidos. Comprueba que los usuarios no puedan consultar pedidos de otros clientes, mide cuántas consultas a la base de datos y llamadas a API externas añade un campo y verifica que la pantalla siga mostrando el pedido cuando solo falle la consulta del envío. Fija un máximo para el tamaño de página de las listas y considera límites de profundidad o coste para las APIs con muchas consultas anidadas. [Autorización en GraphQL](https://graphql.org/learn/authorization/) · [Paginación en GraphQL](https://graphql.org/learn/pagination/) · [Seguridad en GraphQL](https://graphql.org/learn/security/)

El esquema y la respuesta ilustran el comportamiento. El ejemplo no se ejecutó en un servidor Spring Boot ni en una base de datos.
