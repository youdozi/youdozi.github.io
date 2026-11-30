---
{
  "title": "Arquitectura de una tienda propia, parte 3. Medir los cuellos de botella y escalar con el tráfico",
  "description": "Optimizar el catálogo con un cursor y migrar lecturas de forma gradual con un único responsable de escritura.",
  "language": "es",
  "translationKey": "2026-11-30-own-store-architecture-part-3",
  "routeSlug": "2026-11-30-own-store-architecture-part-3",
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
    "https://www.postgresql.org/docs/17/indexes-ordering.html",
    "https://www.postgresql.org/docs/17/sql-explain.html",
    "https://www.postgresql.org/docs/17/warm-standby.html"
  ],
  "reviewedAt": "2026-11-30",
  "reviewStatus": "source-audited",
  "reviewScope": "Se consultó la documentación de PostgreSQL sobre índices ordenados, EXPLAIN y replicación. Se ejecutó la consulta de catálogo en local."
}
---

Cuando crece el tráfico, vincula **la operación que se ralentiza con el recurso que espera**. Si se acumulan las consultas de catálogo y de pedidos, reduce primero la carga de lectura. El PostgreSQL primario sigue resolviendo la disputa por el último `TOTE-NVY`. El pedido 9001 sigue conteniendo una unidad del SKU 101 por 18 000 KRW.

## Elegir según el cuello de botella

En la misma ventana, mide por operación el número de muestras, el porcentaje de errores visibles y el p95 de solicitudes correctas. Compáralos con las esperas de bloqueo, la espera y saturación del pool de conexiones y la antigüedad del trabajo más antiguo en cola. La tabla ofrece ejemplos de diagnóstico.

| Operación y señal | Opción | Límite que sigue vigente |
|---|---|---|
| Suben el p95 del catálogo y la E/S de lectura | Revisar columnas, índices y cursores. Aplicar CDN y caché a imágenes y respuestas públicas. | Precio y disponibilidad pueden ir con retraso. El pedido se comprueba en el origen. |
| Suben los errores al comprar y las esperas de bloqueo de SKU y del pool | Acortar transacciones y revisar el presupuesto del pool y el límite de admisión simultánea. | Un solo escritor serializa la disputa por la última unidad. |
| Aumenta la antigüedad de las colas de conciliación y avisos | Separar procesos de outbox y ajustar la concurrencia y los reintentos. | Siguen vigentes los límites del proveedor y la gestión de duplicados. Una cola mayor puede prolongar las esperas. |

## Optimizar primero la consulta de catálogo

![Primera consulta al catálogo → SKU activos por fecha e ID → Guardar la última fecha e ID → Filas menores que el cursor](/assets/img/architecture/2026-11-30-own-store-architecture-part-3-es.svg)

Usa los dos SKU de la primera parte en PostgreSQL 17. La lista pública filtra por `listed` y ordena por `published_at DESC, id DESC`. La primera consulta va sin cursor. Las siguientes reciben los dos valores de la última fila. El tamaño de página del ejemplo es 1.

```sql
CREATE INDEX sku_list_cursor ON sku (published_at DESC, id DESC)
WHERE listed;

SELECT id, code, price_minor, published_at
FROM sku WHERE listed
ORDER BY published_at DESC, id DESC LIMIT 1;

PREPARE list_after(timestamptz, bigint) AS
SELECT id, code, price_minor, published_at
FROM sku
WHERE listed AND (published_at, id) < ($1, $2)
ORDER BY published_at DESC, id DESC LIMIT 1;

EXECUTE list_after('2026-11-01 00:00:00+00', 102);
EXPLAIN (COSTS OFF) EXECUTE list_after('2026-11-01 00:00:00+00', 102);
```

La primera página contiene el SKU 102 `TOTE-NAT`. La siguiente contiene el SKU 101 `TOTE-NVY`, con la misma fecha. Después del último cursor no quedan filas. El ID resuelve los empates sin saltarse filas en el límite de página. Usa los mismos filtros y orden para un cursor. Si hace falta una vista fija pese a cambios de fecha de publicación o catálogo, define un contrato de instantánea.

En 17.12 local se comprobaron el DDL del índice, la primera página, la siguiente, la vacía y `EXPLAIN`. Dos filas no demuestran rendimiento. Revisa primero el plan estimado. `EXPLAIN (ANALYZE, BUFFERS)` ejecuta la consulta: compara lecturas con tiempo límite y datos representativos en aislamiento. Ten en cuenta la creación del índice y el coste añadido de escritura.

## Migrar primero las lecturas

Sirve imágenes y listas públicas desde el CDN y verifica precio y stock en el primario al comprar. Si la presión de lectura persiste, envía a una réplica las consultas con una tolerancia convenida al retraso. Lee del primario justo después de comprar para que el retraso de replicación no oculte el pedido. Añade un buscador o modelo de lectura cuando la necesidad o la carga lo justifiquen. Se puede extraer primero el módulo de lectura si requiere despliegue independiente o aislamiento de recursos.

| Etapa | Criterio de finalización |
|---|---|
| Ampliar → rellenar | Conserva la ruta antigua y añade la estructura de lectura y la captura de cambios. Guarda puntos de control por lotes de claves primarias ordenadas y usa upsert condicionado a la versión para repetirlos. Las versiones y marcas de borrado protegen los cambios recientes frente a un escaneo anterior. Guarda el punto de control después de aplicar el lote. Simula un fallo entre ambos pasos, repite el lote y verifica que el resultado sea idéntico. |
| Conciliar → cambiar una pequeña parte | Alcanza el mismo punto de cambios y concilia claves, importes, cantidades y borrados. Empieza con poco tráfico y compara errores, p95, esperas de bloqueo y del pool, antigüedad de cola y retraso de réplica con la referencia de esa operación. |
| Detener o ampliar → retirar | Detén ante divergencias, duplicados o sobreventa. Si el retraso o los errores superan el presupuesto, devuelve las lecturas al primario y verifica su capacidad. Amplía tras mantener los umbrales y ensayar la recuperación. Retira campos y rutas antiguos cuando desaparezcan las dependencias. |

Durante el cambio de lectura, conserva un solo escritor para pedidos y stock. Para migrar escrituras, dirige reintentos, webhooks y procesos al responsable actual, bloquea las escrituras antiguas y termina el trabajo en curso. Tras una escritura confirmada o una operación externa del nuevo responsable, revertir solo el enrutamiento puede perder o duplicar la operación. Limita la admisión y concilia los cambios y efectos externos. Devuelve las escrituras únicamente con migración inversa y compatibilidad demostradas. En otro caso, recupera desde el nuevo origen.

## Artículos relacionados

- [Transferencia de las escrituras al modernizar un sistema](../2026-11-30-legacy-order-modernization-part-5/)

## Documentación oficial

- [Indexes Ordering](https://www.postgresql.org/docs/17/indexes-ordering.html)
- [Sql Explain](https://www.postgresql.org/docs/17/sql-explain.html)
- [Warm Standby](https://www.postgresql.org/docs/17/warm-standby.html)

Artículo anterior — [Arquitectura de una tienda propia, parte 2. Reservar stock y cobrar en producción](../2026-11-30-own-store-architecture-part-2/)
