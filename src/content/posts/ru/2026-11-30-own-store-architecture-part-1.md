---
{
  "title": "Архитектура своего интернет-магазина, часть 1. Прототип на одном приложении и PostgreSQL",
  "description": "Разделяем товар и продаваемые SKU, перепроверяем цену корзины и сохраняем снимок заказа.",
  "language": "ru",
  "translationKey": "2026-11-30-own-store-architecture-part-1",
  "routeSlug": "2026-11-30-own-store-architecture-part-1",
  "kind": "post",
  "publishedAt": "2026-11-30T13:10:57+09:00",
  "categories": [
    "architecture"
  ],
  "tags": [
    "architecture",
    "postgresql"
  ],
  "reviewSources": [
    "https://www.postgresql.org/docs/17/ddl-constraints.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Сверена документация PostgreSQL 17 по ограничениям. Начальные данные и сохранение снимка заказа проверены в изолированной базе, включая ошибки."
}
---

Прототип должен показать, **может ли покупатель оформить и просмотреть заказ, а сотрудник — найти и обработать тот же заказ**. В вымышленном магазине один продавец торгует физическими товарами, используя один склад и одну валюту. Одно приложение обслуживает витрину и административный интерфейс. Данные хранит управляемый PostgreSQL. Тестовая база отделена от рабочей, а симулятор в приложении воспроизводит одобрение, отказ и тайм-аут оплаты.

## Данные и порядок реализации

Товар 10, **Canvas Tote**, продаётся в двух вариантах: SKU 101 `TOTE-NVY` и SKU 102 `TOTE-NAT`. Каждый стоит 18 000 KRW, на складе по одной единице. В корзине 301 одна единица SKU 101. Суммы хранятся как целое число вон, минимальных единиц KRW. На один SKU можно заказать от 1 до 99 единиц. Цена единицы составляет от 0 до 100000000 вон. Итог — сумма произведений зафиксированной цены на количество по строкам. Доставка, налоги и скидки в примере опущены.

| Шаг | Реализация и проверка |
|---|---|
| Каталог → корзина | Сотрудник добавляет товар, цены и остатки по SKU. Покупатель выбирает вариант и количество. Неизвестные SKU и количество вне диапазона отклоняются. |
| Проверка цены → заказ | Сервер перечитывает доступность для продажи, цену и остаток и копирует код SKU, цену и количество в заказ. При изменении цены покупатель видит новую сумму и подтверждает её. |
| Имитация оплаты → поиск | Проверить одобрение, отказ и тайм-аут. Покупатель видит результат, сотрудник находит заказ 9001 и проверяет согласованную сумму. |

Запустите оба SQL-блока по порядку в пустой тестовой базе PostgreSQL 17. Первичные ключи идентифицируют строки. Внешние ключи связывают существующие товары, SKU, корзины и заказы. Составные первичные ключи исключают дубли строк SKU. Из одной корзины можно создать один заказ. После создания приложение закрывает корзину.

```sql
CREATE TABLE product (
  id bigint PRIMARY KEY,
  title text NOT NULL
);
CREATE TABLE sku (
  id bigint PRIMARY KEY,
  product_id bigint NOT NULL REFERENCES product(id),
  code text NOT NULL UNIQUE,
  price_minor bigint NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  listed boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL
);
CREATE TABLE inventory (
  sku_id bigint PRIMARY KEY REFERENCES sku(id),
  on_hand integer NOT NULL CHECK (on_hand >= 0)
);
CREATE TABLE cart (
  id bigint PRIMARY KEY
);
CREATE TABLE cart_item (
  cart_id bigint REFERENCES cart(id),
  sku_id bigint REFERENCES sku(id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (cart_id, sku_id)
);
CREATE TABLE shop_order (
  id bigint PRIMARY KEY,
  cart_id bigint NOT NULL UNIQUE REFERENCES cart(id),
  currency text NOT NULL CHECK (currency = 'KRW'),
  status text NOT NULL CHECK (status IN ('pending', 'reserved', 'confirmed', 'cancelled'))
);
CREATE TABLE order_item (
  order_id bigint REFERENCES shop_order(id),
  sku_id bigint REFERENCES sku(id),
  sku_code text NOT NULL,
  unit_minor bigint NOT NULL CHECK (unit_minor BETWEEN 0 AND 100000000),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (order_id, sku_id)
);

INSERT INTO product VALUES (10, 'Canvas Tote');
INSERT INTO sku VALUES
  (101, 10, 'TOTE-NVY', 18000, true, '2026-11-01 00:00:00+00'),
  (102, 10, 'TOTE-NAT', 18000, true, '2026-11-01 00:00:00+00');
INSERT INTO inventory VALUES (101, 1), (102, 1);
INSERT INTO cart VALUES (301);
INSERT INTO cart_item VALUES (301, 101, 1);
```

### Сохранение корзины в заказе

![Корзина 301 · SKU 101 × 1 → Проверить продажу, цену и остаток → Сохранить заказ 9001 / Обновить цену](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-ru.svg)

На схеме один SKU из корзины 301. Числа `301`, `101`, `9001` и `18000` — входы примера. Приложение проверяет владельца корзины и выдаёт ID заказа на сервере. Подтверждённую покупателем цену используют для сравнения, а в заказ переносят цену из заблокированной строки SKU. Состояние `pending` означает ожидание оплаты. Остаток пока не резервируется и не списывается.

```sql
BEGIN;
DO $$
DECLARE
  line record;
  expected_price constant bigint := 18000;
BEGIN
  SELECT s.id, s.code, s.price_minor, c.quantity, i.on_hand
    INTO line
    FROM cart_item c
    JOIN sku s ON s.id = c.sku_id
    JOIN inventory i ON i.sku_id = s.id
   WHERE c.cart_id = 301 AND s.id = 101 AND s.listed
     FOR UPDATE OF c, s, i;

  IF NOT FOUND OR line.price_minor <> expected_price
               OR line.on_hand < line.quantity THEN
    RAISE EXCEPTION 'refresh_quote';
  END IF;

  INSERT INTO shop_order VALUES (9001, 301, 'KRW', 'pending');
  INSERT INTO order_item VALUES
    (9001, line.id, line.code, line.price_minor, line.quantity);
END $$;
COMMIT;

SELECT o.id, o.currency, sum(i.unit_minor * i.quantity) AS total_minor
FROM shop_order o JOIN order_item i ON i.order_id = o.id
WHERE o.id = 9001
GROUP BY o.id, o.currency;
```

Ожидаемый результат — `9001 | KRW | 18000`. Если SKU снят с продажи, цена изменилась или товара мало, ошибка `refresh_quote` откатывает заказ и его строку. Ограничение уникальности исключает повторное использование корзины. В локальном PostgreSQL 17.12 проверены нормальный результат, изменение цены, нехватка запаса, повтор корзины, ограничения ссылок, уникальности, диапазона и валюты, а также сохранение снимка после изменения цены.

## Когда переходить к первой эксплуатации

Покупатель и сотрудник должны различать одобрение, отказ и обработку и находить один и тот же заказ. Тестовые заказы, клиенты, платёжные ключи и URL вебхуков остаются в отдельной среде и не попадают в рабочий импорт. До приёма денег проверьте борьбу за остаток, повторы, сверку платежей, права сотрудников и восстановление резервной копии. В следующей части для того же тестового заказа 9001 резервируется товар.

## Статьи по теме

- [Проектирование базы данных интернет-магазина](../2026-11-22-commerce-database-design/)
- [Интерфейс покупателя](../2026-11-23-commerce-storefront-design/)

## Официальная документация

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

Следующая статья — [Архитектура своего интернет-магазина, часть 2. Резервирование и оплата при первом запуске](../2026-11-30-own-store-architecture-part-2/)
