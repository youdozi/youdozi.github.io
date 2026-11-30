---
{
  "title": "Arquitectura de una tienda propia, parte 1. Prototipo con una aplicación y PostgreSQL",
  "description": "Modelar productos y SKU vendibles, verificar de nuevo el precio del carrito y guardar una instantánea del pedido.",
  "language": "es",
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
  "reviewScope": "Se consultaron las restricciones de PostgreSQL 17. Los datos iniciales y la instantánea del pedido se probaron de forma aislada, incluidos los errores."
}
---

El prototipo debe mostrar **si el comprador puede hacer y consultar un pedido, y si el equipo puede localizar y tramitar ese mismo pedido**. En la tienda ficticia, un solo vendedor vende bienes físicos desde un almacén y en una moneda. Una aplicación sirve la tienda y su administración y escribe en un PostgreSQL gestionado. La base de pruebas está aislada de producción. Un simulador en la aplicación reproduce la aprobación, el rechazo y el tiempo de espera agotado de un pago.

## Datos y orden de implementación

El producto 10, **Canvas Tote**, tiene dos variantes vendibles: SKU 101 `TOTE-NVY` y SKU 102 `TOTE-NAT`. Cada variante tiene una unidad en stock y cuesta 18 000 KRW. El carrito 301 contiene una unidad del SKU 101. Los importes se guardan como enteros en wones, la unidad mínima del KRW. Se permiten entre 1 y 99 unidades por SKU y un precio unitario de 0 a 100000000 wones. El total suma el precio unitario guardado × la cantidad de cada línea. El ejemplo omite el envío, los impuestos y los descuentos.

| Paso | Implementación y comprobación |
|---|---|
| Catálogo → carrito | El equipo da de alta el producto, el precio y el stock por SKU. El comprador elige variante y cantidad. Se rechazan SKU desconocidos y cantidades fuera de rango. |
| Precio ofertado → pedido | El servidor vuelve a leer la disponibilidad para la venta, el precio y el stock, y copia el código SKU, el precio unitario y la cantidad. Si cambia el precio, muestra el nuevo y pide confirmación. |
| Pago simulado → consulta | Probar aprobación, rechazo y tiempo de espera agotado. El comprador ve el resultado y el equipo encuentra el pedido 9001 y comprueba el importe acordado. |

Ejecuta los dos bloques SQL en orden en una base de pruebas de PostgreSQL 17 vacía. Las claves primarias identifican filas. Las foráneas enlazan productos, SKU, carritos y pedidos existentes. Las claves primarias compuestas evitan líneas repetidas de un SKU. Cada carrito admite un pedido. Después, la aplicación cierra el carrito.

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

### Guardar el carrito como pedido

![Carrito 301 · 1 × SKU 101 → Verificar venta, precio y stock → Guardar pedido 9001 / Actualizar precio](/assets/img/architecture/2026-11-30-own-store-architecture-part-1-es.svg)

El diagrama sigue el pedido de un solo SKU del carrito 301. Los valores `301`, `101`, `9001` y `18000` son entradas de ejemplo. La aplicación autentica al titular del carrito y genera el ID de pedido en el servidor. Compara el precio aceptado con el precio de la fila SKU bloqueada y guarda este último. Aquí `pending` significa pendiente de pago. El stock sigue sin reservarse ni descontarse.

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

La salida esperada es `9001 | KRW | 18000`. Un SKU retirado de la venta, un cambio de precio o falta de stock provocan `refresh_quote` y revierten el pedido y su línea. Una restricción de unicidad impide reutilizar un carrito. En PostgreSQL 17.12 local se comprobó la salida correcta, el cambio de precio, la falta de stock, el carrito repetido, las restricciones de referencia, unicidad, rango y moneda y la conservación de la instantánea tras cambiar el precio.

## Cuándo pasar a producción

Compradores y equipo deben distinguir un pago aprobado, uno rechazado y uno en trámite y encontrar el mismo pedido. Mantén los pedidos, clientes, claves de pago y URL de webhook de prueba en otro entorno y exclúyelos de la importación de producción. Antes de cobrar, verifica la contención de stock, los reintentos, la conciliación de pagos, los permisos y la restauración de una copia. La siguiente parte reserva stock para el mismo pedido de prueba 9001.

## Artículos relacionados

- [Diseño de la base de datos de comercio electrónico](../2026-11-22-commerce-database-design/)
- [Diseño de la interfaz de compra](../2026-11-23-commerce-storefront-design/)

## Documentación oficial

- [Ddl Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

Artículo siguiente — [Arquitectura de una tienda propia, parte 2. Reservar stock y cobrar en producción](../2026-11-30-own-store-architecture-part-2/)
