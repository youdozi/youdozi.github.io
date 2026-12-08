---
{
  "title": "Как одно новое поле может сломать API?",
  "description": "Дата доставки, новый статус заказа и пропуск null показывают, как меняются разбор JSON и поведение экрана в старых клиентах.",
  "language": "ru",
  "translationKey": "2026-12-09-api-response-compatibility",
  "routeSlug": "2026-12-09-api-response-compatibility",
  "kind": "post",
  "publishedAt": "2026-12-09T06:37:09+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "api",
    "jackson",
    "compatibility"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Сверено с официальной документацией. На JDK 21 и Jackson Databind 2.20.0 проверены исключения для поля и enum, а также результаты для DTO и дерева JSON. Экран и кеш приведены для иллюстрации.",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

В API для просмотра деталей заказа добавили ожидаемую дату доставки. Прежние поля остались без изменений, сервер возвращает `200 OK`. Однако в старой версии приложения экран с деталями заказа больше не открывается. При чтении незнакомого поля в JSON приложение выбрасывает исключение.

Чтобы оценить совместимость API, проверьте, **как уже развёрнутые клиенты читают и используют ответ нового сервера**. Возьмём один ответ о заказе и будем менять по одному условию: добавим поле, передадим новый статус и сравним `null` с отсутствующим ключом.

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## После добавления даты доставки детали заказа перестали открываться

Новый сервер отправляет `"estimatedDeliveryDate": "2026-12-12"`. В DTO старого Java-клиента есть только `orderId`, `status` и `trackingNumber`. Если в Jackson включена настройка `FAIL_ON_UNKNOWN_PROPERTIES`, новое поле вызывает `UnrecognizedPropertyException`. При отключённой настройке клиент пропускает новое поле и читает три исходных. [Настройки десериализации Jackson](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

Если уже развёрнутые клиенты отвергают неизвестные поля, на них может повлиять даже добавление необязательного поля ответа. Можно сохранить прежний ответ и **отправлять поле только по запросу нового клиента** либо сначала выпустить клиентов, которые умеют работать с расширенным ответом.

## В том же поле `status` появляется новое значение

Теперь набор полей тот же, но `status` получает значение `RETURN_REQUESTED`. В `enum` старого клиента есть только `PAID` и `SHIPPED`. Даже если Jackson игнорирует неизвестные **поля**, стандартная десериализация enum выбрасывает `InvalidFormatException` при чтении нового **значения**. [Обработка неизвестных значений enum в Jackson](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

Прочитать новый статус и решить, какие действия в нём разрешены, — разные задачи. Приложение может показать детали заказа даже с неизвестным статусом. Если оно трактует его как `PAID` и активирует кнопку отмены, бизнес-логика меняется. Прежде чем добавлять статусы, определите, **как клиент показывает неизвестный статус и какие действия ограничивает**. [Рекомендации Google AIP-180 по совместимости](https://google.aip.dev/180)

## После пропуска `null` остаётся старый номер отслеживания

В этом примере и `"trackingNumber": null`, и ответ без `trackingNumber` дают `null` в поле `String` обычного Java DTO. Если проверить наличие ключа через `JsonNode` в Jackson, то для явного `null` вызов `has("trackingNumber")` вернёт `true`, а при отсутствии ключа — `false`. [Документация Jackson для `JsonNode.has`](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

Разница заметна, если экран хранит данные заказа в кеше и **обновляет только ключи, которые пришли в ответе**. Значение `null` стирает сохранённый номер отслеживания. При отсутствии ключа это поле не меняется, и старый номер остаётся. При таком контракте настройка сериализации, исключающая все `null`, может изменить поведение экрана даже при успешных тестах отдельных DTO. [Рекомендации Google AIP-180 по совместимости сериализации](https://google.aip.dev/180)

## Запуск примера совместимости с Jackson

Старый DTO читает JSON заказа с двумя конфигурациями Jackson. По дереву JSON также можно проверить, есть ли ключ с номером отслеживания.

![Изменения в ответе о заказе. Новая дата → строго: ошибка / мягко: успех. RETURN_REQUESTED → стандартный enum: ошибка. null / ключ пропущен → DTO: оба null. has в дереве JSON → true / false](/assets/img/architecture/api-response-compatibility-ru.svg)

Понадобятся JDK 21 и Jackson Databind 2.20.0. Добавьте зависимость `com.fasterxml.jackson.core:jackson-databind:2.20.0`, сохраните код в `OrderCompatibility.java` и запустите его, включив зависимости в classpath.

```java
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;

public class OrderCompatibility {
    public enum Status { PAID, SHIPPED }
    public record Order(String orderId, Status status, String trackingNumber) {}

    public static void main(String[] args) throws Exception {
        String original = """
            {
              "orderId": "O-42",
              "status": "PAID",
              "trackingNumber": null
            }
            """;
        String withDate = original.replace("null",
                "null, \"estimatedDeliveryDate\": \"2026-12-12\"");
        String newStatus = original.replace("PAID", "RETURN_REQUESTED");
        String withoutTracking = original.replace(",\n  \"trackingNumber\": null", "");

        var strict = new ObjectMapper()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        var lenient = strict.copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

        try {
            strict.readValue(withDate, Order.class);
            throw new AssertionError("Expected an unknown-field exception");
        } catch (UnrecognizedPropertyException e) {
            System.out.println(e.getClass().getSimpleName());
        }
        System.out.println(lenient.readValue(withDate, Order.class));

        try {
            lenient.readValue(newStatus, Order.class);
            throw new AssertionError("Expected an unknown-enum exception");
        } catch (InvalidFormatException e) {
            System.out.println(e.getClass().getSimpleName());
        }

        for (String response : new String[]{original, withoutTracking}) {
            Order order = strict.readValue(response, Order.class);
            boolean hasTracking = strict.readTree(response).has("trackingNumber");
            System.out.printf("DTO trackingNumber=%s, tree has=%s%n",
                    order.trackingNumber(), hasTracking);
        }
    }
}
```

Фактический вывод

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## Перед выпуском прочитайте ответ старым клиентом

Когда тесты сервера подтвердят, что он возвращает ожидаемый JSON, прочитайте этот ответ с помощью **DTO и настроек парсера используемого сейчас клиента**. Если чтение прошло успешно, проверьте, какие кнопки отображаются при новом статусе и как обновляется кеш при пустом значении. Если перед выпуском подать новый ответ на вход старому клиенту, можно узнать, затронет ли небольшое изменение JSON в PR пользовательский интерфейс.

*Область проверки · Детали заказа — вымышленный пример. На JDK 21 и Jackson Databind 2.20.0 я проверил исключения при добавлении поля и нового значения статуса, а также результаты для DTO и дерева JSON при `null` и пропуске ключа. Поведение экрана и кеша иллюстрирует эти результаты.*

## По теме

- [Почему в Java не добавляют весь новый синтаксис сразу?](../2026-12-08-javaone-goetz-language-design/)
- [Введение в GraphQL — Как получить только нужные поля для экрана заказа](../2026-12-03-graphql-order-detail/)
