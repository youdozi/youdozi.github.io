---
{
  "title": "Введение в GraphQL — Как получить только нужные поля для экрана заказа",
  "description": "На примере заказа разберём выбор полей, значения null и частичные ошибки в GraphQL, а также привязку полей и пакетную загрузку в Spring Boot.",
  "language": "ru",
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
  "reviewScope": "Сверены спецификация GraphQL и официальная документация GraphQL и Spring. Проверена согласованность схемы, запроса, переменных и ответа. Пример не запускался на сервере Spring Boot или с базой данных.",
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

Карточке заказа в мобильном приложении нужны только номер и статус. На экране деталей также нужны товары, их количество и статус отправки. В GraphQL оба экрана могут использовать одно и то же поле `order` и выбирать нужные поля ответа. Сервер определяет доступные поля и типы в схеме, а значения получает через резолверы. [Схемы GraphQL](https://graphql.org/learn/schema/) · [Запросы GraphQL](https://graphql.org/learn/queries/)

## Определить контракт API в схеме

В этой схеме идентификатор заказа обязателен, а `order` может вернуть `null`. Даже если заказ найден, до отправки `shipment` может быть равен `null`. Запись `items: [OrderItem!]!` не допускает `null` ни для самого списка, ни для его элементов. При этом можно вернуть пустой список. [Система типов в спецификации GraphQL](https://spec.graphql.org/September2025/#sec-Type-System)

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

Пример определяет только `Query` для чтения. Изменение состояния, например отмену заказа, можно определить в `Mutation`. Получение событий об изменении статуса отправки можно определить в `Subscription`. [Мутации GraphQL](https://graphql.org/learn/mutations/) · [Подписки GraphQL](https://graphql.org/learn/subscriptions/)

## Выбрать нужные экрану поля

Экран деталей отправляет запрос ниже и передаёт `{"id":"9001"}` в качестве переменных. Для небольшой карточки в списке заказов можно использовать то же поле `order(id: $id)` и выбрать только `id` и `status`. [Запросы и переменные GraphQL](https://graphql.org/learn/queries/)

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

![Экран деталей отправляет OrderDetail с идентификатором заказа 9001. Сервер разрешает Query.order по схеме и возвращает выбранные поля со статусом PAID и значением null в shipment.](/assets/img/architecture/graphql-order-detail-ru.svg)

На схеме показан путь от запроса экрана деталей до ответа по заказу, который ещё не отправлен.

Ниже приведён пример ответа для оплаченного, но ещё не отправленного заказа. Поле `shipment` выбрано в запросе, поэтому при отсутствии значения оно входит в ответ как `null`. Если убрать `shipment` из запроса, этого поля не будет и в ответе.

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

Клиенту следует проверять и `data`, и `errors`. Например, если вызов службы доставки завершится ошибкой, сервер может вернуть данные заказа, оставить `shipment` равным `null` и описать сбой в `errors`. Так на экране можно различить заказ, который ещё не отправлен, и ошибку получения данных об отправке. Ошибка в поле с `!` может распространиться до вышестоящего поля, допускающего `null`. [Обработка ошибок выполнения в GraphQL](https://spec.graphql.org/September2025/#sec-Handling-Execution-Errors)

## Привязать поля в Spring Boot

В Spring Boot файл схемы размещают в `src/main/resources/graphql/`. Аннотации Spring for GraphQL позволяют связать поля с методами Java. [Настройка GraphQL в Spring Boot](https://docs.spring.io/spring-boot/reference/web/spring-graphql.html) · [Контроллеры Spring for GraphQL](https://docs.spring.io/spring-graphql/reference/controllers.html)

| Поле схемы | Привязка в Spring |
| --- | --- |
| `Query.order` | Метод с `@QueryMapping` принимает идентификатор и возвращает заказ, который текущий пользователь вправе просматривать. |
| `Order.id`, `Order.status` | Spring читает соответствующие свойства возвращённого объекта заказа. |
| `Order.shipment` | Если данные об отправке находятся в отдельном сервисе, `@SchemaMapping` позволяет получать их при запросе поля. |
| `Order.shipment` в списке заказов | Если статусы отправки нескольких заказов можно получить за один раз, загрузку объединяют с помощью `@BatchMapping`. |

Число полей в ответе и число запросов к базе данных проверяйте отдельно. Если код получения заказа уже читает его позиции, исключение `items` из ответа не уменьшит объём работы базы. Если для списка запрошен статус отправки и каждый заказ требует отдельного обращения, может возникнуть проблема N+1. К исходному запросу списка добавляется по одному обращению на каждый заказ. После перехода на пакетную загрузку проверьте, снизилось ли число выполненных SQL-запросов и внешних вызовов. [Пакетная загрузка в Spring](https://docs.spring.io/spring-graphql/reference/controllers.html#controllers.batch-mapping) · [Производительность GraphQL](https://graphql.org/learn/performance/)

## Когда стоит рассмотреть GraphQL

GraphQL стоит рассмотреть, если мобильному приложению, сайту и панели администратора часто нужны разные сочетания одних и тех же данных заказа. Когда экранов немного и формат ответа стабилен, простой контракт можно сохранить и с REST API вроде `GET /orders/{id}`.

Начните со сравнения запросов деталей и списка заказов. Убедитесь, что пользователь не может просматривать заказы других клиентов. Измерьте, сколько обращений к базе и внешним API добавляет новое поле, и проверьте, что экран по-прежнему показывает заказ при сбое только в получении данных об отправке. Ограничьте размер страницы списка. Для API с глубоко вложенными запросами рассмотрите лимиты глубины или стоимости запроса. [Авторизация в GraphQL](https://graphql.org/learn/authorization/) · [Пагинация в GraphQL](https://graphql.org/learn/pagination/) · [Безопасность GraphQL](https://graphql.org/learn/security/)

Схема и ответ поясняют поведение. Пример не запускался на сервере Spring Boot или с базой данных.
