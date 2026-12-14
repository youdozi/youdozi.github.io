---
{"updatedAt": "2026-12-14T00:33:35Z"}
---

## Recuperar el catálogo antes de aceptar pedidos

En un simulacro, el catálogo admite 30 segundos de desfase. Los pedidos toleran una pérdida de datos de 5 segundos y deben recuperarse en 60 segundos. A los 20 segundos, la réplica lleva 12 segundos de retraso. Se puede abrir el catálogo y mantener en pausa los pedidos.

A los 75 segundos, la réplica lleva 3 segundos de retraso y la base anterior ya no admite escrituras. Se cumplen las condiciones del simulacro para reabrir los pedidos. Registra también los 15 segundos que se excedió el objetivo.

[Artículo en coreano · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
