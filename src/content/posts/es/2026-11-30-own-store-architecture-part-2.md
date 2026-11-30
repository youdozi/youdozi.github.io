---
{
  "title": "Arquitectura de una tienda propia, parte 2. Reservar stock y cobrar en producción",
  "description": "Gestionar por separado las reservas, los pagos externos, el envío y los reembolsos en un monolito modular.",
  "language": "es",
  "translationKey": "2026-11-30-own-store-architecture-part-2",
  "routeSlug": "2026-11-30-own-store-architecture-part-2",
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
    "https://www.postgresql.org/docs/17/explicit-locking.html",
    "https://docs.stripe.com/api/idempotent_requests",
    "https://docs.stripe.com/webhooks"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Se consultaron los bloqueos de filas de PostgreSQL y los contratos de idempotencia y webhooks de Stripe. Se probó en local la contención, el reintento y la reversión con varios SKU."
}
---

En la primera puesta en producción, los módulos de productos, pedidos, stock, pagos y envíos conviven en una aplicación, con PostgreSQL como origen. Los procesos en segundo plano llaman al proveedor de pagos, caducan reservas, concilian y envían avisos. El pedido ficticio 9001 contiene un `TOTE-NVY` por 18 000 KRW. La base decide el stock y el proveedor confirma el cobro.

## Ampliar primero el esquema

| Datos nuevos | Restricción y responsabilidad |
|---|---|
| Reservas de stock | `inventory.reserved` queda entre cero y `on_hand`. Este saldo de venta excluye las unidades ya comprometidas tras el cobro, aunque estén pendientes de envío. `stock_hold` guarda una fila por pedido y SKU, con cantidad y caducidad. |
| Solicitudes e intentos de pago | `checkout_request` tiene una clave única por cliente y clave de solicitud, y guarda el hash y el ID de pedido. `payment_attempt` tiene clave foránea al pedido, clave de operación única, importe, moneda y el par único cuenta del proveedor e ID de pago. |
| Webhooks, envíos y reembolsos | `webhook_inbox` tiene un par único de cuenta del proveedor e ID de evento. `shipment` tiene clave foránea al pedido y estado propio. `refund` tiene clave foránea al pago, importe positivo, clave de operación única y el par único cuenta del proveedor e ID de reembolso. |
| Outbox y auditoría | En el ejemplo, `outbox` permite una fila por pedido y tipo de evento. La auditoría registra quién hizo el cambio, sobre qué, cuándo y por qué. |

Los pedidos están pendientes, reservados, confirmados o cancelados. Los intentos de pago están solicitados, sin confirmar, completados o fallidos. Los envíos están en preparación o expedidos. Los reembolsos están aceptados, en trámite, sin confirmar, completados o fallidos. En producción, fija precios y líneas antes de confirmar juntos pedido y clave de solicitud. Devuelve el pedido anterior para el mismo cliente, clave y hash. Si el hash cambia, rechaza el conflicto. Las líneas enviadas a reserva son inmutables.

## Reservar en una transacción breve

![Pedido 9001 · pending → Bloquear → reservar por ID de SKU → Reserva + outbox / Reversión por error](/assets/img/architecture/2026-11-30-own-store-architecture-part-2-es.svg)

En la base de pruebas de PostgreSQL 17 de la primera parte, ejecuta el DDL de reserva y la llamada. La entrada es el ID de pedido `9001`. Bloquea primero el pedido y luego los SKU en orden ascendente de ID numérico inmutable. Sigue ese orden para caducidad, consumo y cancelación. El diagrama muestra la primera reserva de un pedido `pending`.

```sql
ALTER TABLE inventory ADD COLUMN reserved integer NOT NULL DEFAULT 0
  CHECK (reserved BETWEEN 0 AND on_hand);

CREATE TABLE stock_hold (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  sku_id bigint NOT NULL REFERENCES inventory(sku_id),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'consumed', 'released')),
  PRIMARY KEY (order_id, sku_id)
);
CREATE TABLE outbox (
  order_id bigint NOT NULL REFERENCES shop_order(id),
  event_type text NOT NULL,
  dispatched_at timestamptz,
  PRIMARY KEY (order_id, event_type)
);

CREATE FUNCTION reserve_order(p_order_id bigint) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  current_status text;
  item record;
  deadline timestamptz := statement_timestamp() + interval '15 minutes';
BEGIN
  SELECT status INTO current_status FROM shop_order
    WHERE id = p_order_id FOR UPDATE;
  IF current_status = 'reserved' THEN
    RETURN current_status;
  END IF;
  IF current_status IS DISTINCT FROM 'pending' OR NOT EXISTS (
    SELECT 1 FROM order_item WHERE order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'order_not_reservable';
  END IF;

  FOR item IN
    SELECT sku_id, quantity FROM order_item
      WHERE order_id = p_order_id ORDER BY sku_id
  LOOP
    UPDATE inventory SET reserved = reserved + item.quantity
      WHERE sku_id = item.sku_id AND on_hand - reserved >= item.quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'insufficient_stock for SKU %', item.sku_id;
    END IF;
    INSERT INTO stock_hold VALUES
      (p_order_id, item.sku_id, item.quantity, deadline, 'active');
  END LOOP;

  UPDATE shop_order SET status = 'reserved' WHERE id = p_order_id;
  INSERT INTO outbox (order_id, event_type) VALUES (p_order_id, 'stock_reserved');
  RETURN 'reserved';
END $$;

BEGIN;
SELECT reserve_order(9001);
COMMIT;
```

Se espera `reserved` y una unidad reservada del SKU 101. La reserva y el evento de outbox se confirman juntos. Una llamada repetida para un pedido reservado devuelve su estado. Un pedido ausente o no apto genera `order_not_reservable`. La falta de stock genera `insufficient_stock` y revierte incluso los cambios de los SKU anteriores. La reserva del ejemplo dura 15 minutos. En producción, limita los tiempos de bloqueo y de sentencia y haz que el proceso vuelva a comprobar la caducidad. En local, 17.12 confirmó el éxito, la repetición, dos sesiones compitiendo por la última unidad y la reversión íntegra al faltar stock del segundo SKU.

## Conectar el pago y el envío

El proceso lee el outbox después de la confirmación. Bloquea el pedido para comprobar la validez de la reserva y el estado del pago. Omite los pagos ya completados. Retoma o concilia los intentos en curso o sin confirmar. Decide y guarda cualquier intento nuevo en la misma transacción que bloquea el pedido. El importe se obtiene de la instantánea del pedido. Guarda en una transacción breve el intento y una clave estable de idempotencia del proveedor. Llama al proveedor **fuera de la transacción de base de datos** y guarda el resultado por separado. Si falla después del envío, retoma con el mismo ID. Los consumidores comprueban estado y claves para evitar repetir el efecto de eventos duplicados. Si vence el plazo, el resultado queda sin confirmar hasta conciliar la operación original. Reintentar a ciegas tras caducar la clave puede cobrar otra vez.

En un webhook, autentica el cuerpo sin modificar, la firma, la cuenta y el entorno permitidos. Persiste el ID del evento antes de responder. Concilia pedido, ID de pago, importe y moneda. Si la entrega es duplicada o desordenada, consulta el estado guardado o consulta al proveedor. La página de éxito del navegador sirve para mostrar el resultado. Stripe ilustra los contratos de claves y firmas específicos del proveedor.

La caducidad y el cobro bloquean el mismo pedido. Si el cobro se confirma con reserva válida, reduce `reserved` y `on_hand` por esa cantidad, consume la reserva y guarda los cambios al confirmar el pedido. Después habilita el envío. Al caducar, libera solo la reserva. Si la confirmación llega tras la liberación, bloquea el envío y concilia. Con un ID de operación estable, anula la autorización sin capturar o reembolsa el cobro capturado. En un reembolso parcial, bloquea la fila del pago y exige **reembolsos completados, en trámite y sin confirmar más el nuevo importe ≤ importe cobrado** antes de guardar. Si se pierde la respuesta, busca el reembolso anterior antes de crear otro.

## Orden de la puesta en producción

Despliega tablas y restricciones primero. Conecta después los procesos y el receptor con verificación de firmas en pruebas. Asigna roles distintos para precios y stock, envíos y aprobación de reembolsos, y comprueba el acceso a pedidos en el servidor. Conserva el registro de auditoría de pedidos y reembolsos. Restaura una copia en aislamiento y registra el punto y el tiempo de recuperación. Antes de aceptar unos pocos pedidos reales, ensaya la disputa por la última unidad, eventos repetidos o desordenados, cobros tardíos y reembolsos concurrentes. Aquí se ejecutó el SQL de reserva. Pagos, webhooks, envíos y recuperación forman parte del diseño y las comprobaciones previas al lanzamiento.

## Artículos relacionados

- [La última unidad en stock](../2026-11-22-commerce-system-design-last-unit-of-stock/)
- [Diseño de la interfaz de administración](../2026-11-23-commerce-admin-screen/)

## Documentación oficial

- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)
- [Stripe · Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
- [Stripe · Webhooks](https://docs.stripe.com/webhooks)

Artículo anterior — [Arquitectura de una tienda propia, parte 1. Prototipo con una aplicación y PostgreSQL](../2026-11-30-own-store-architecture-part-1/)

Artículo siguiente — [Arquitectura de una tienda propia, parte 3. Medir los cuellos de botella y escalar con el tráfico](../2026-11-30-own-store-architecture-part-3/)
