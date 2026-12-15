---
{"updatedAt": "2026-12-15T05:43:00Z"}
---

## Recuperar el catálogo antes de aceptar pedidos

En un simulacro, el catálogo admite 30 segundos de desfase. Los pedidos toleran una pérdida de datos de 5 segundos y deben recuperarse en 60 segundos. A los 20 segundos, la réplica lleva 12 segundos de retraso. Se puede abrir el catálogo y mantener en pausa los pedidos.

A los 75 segundos, la réplica lleva 3 segundos de retraso y la base anterior ya no admite escrituras. Se cumplen las condiciones del simulacro para reabrir los pedidos. Registra también los 15 segundos que se excedió el objetivo.

Comprueba primero la antigüedad de los datos de lectura. Para reabrir las escrituras, la diferencia con el último cambio confirmado debe ser de cinco segundos como máximo y la base primaria anterior debe tener las escrituras bloqueadas. A los 40 segundos, la diferencia es de tres segundos, pero la base anterior aún admite escrituras. Mantén cerrado el acceso de escritura. [Documentación de AWS sobre RPO, RTO y bloqueo de escrituras](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html)

<figure style="margin-inline:0">
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="184" viewBox="0 0 300 184" style="max-width:100%;height:auto" role="img" aria-label="Registro de recuperación → Comprobar la edad de los datos → Comprobar escritura y tiempo → Decidir la reapertura">
<title>Registro de recuperación → Comprobar la edad de los datos → Comprobar escritura y tiempo → Decidir la reapertura</title>
<rect x="2" y="2" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="24" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Registro de recuperación</text>
<path d="M150 38v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="50" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Comprobar la edad de los datos</text>
<path d="M150 86v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="98" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="120" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Comprobar escritura y tiempo</text>
<path d="M150 134v9m-4-4 4 4 4-4" fill="none" stroke="#637995" stroke-width="1.5" />
<rect x="2" y="146" width="296" height="34" rx="6" fill="#eef5ff" stroke="#426995" />
<text x="150" y="168" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" fill="#172b46">Decidir la reapertura</text>
</svg>
<figcaption>Lee los pasos de decisión de arriba abajo.</figcaption>
</figure>

Guarda el código en `recovery.py` y ejecuta `python3 recovery.py`. La salida indica los segundos transcurridos, si se pueden reabrir las lecturas y escrituras y el estado del objetivo de tiempo. Las entradas son hipotéticas. La ejecución local no mide una conmutación de base de datos.

~~~python
states = [
    (20, 12, 12, True),
    (40, 3, 3, False),
    (75, 3, 3, True),
]

for elapsed, read_age, write_gap, old_writer_fenced in states:
    reads = read_age <= 30
    writes = write_gap <= 5 and old_writer_fenced
    print(elapsed, reads, writes, "RTO missed" if elapsed > 60 else "within window")
~~~

~~~text
20 True False within window
40 True False within window
75 True True RTO missed
~~~

[Artículo en coreano · 2026-07-12](/ko/digest/2026-07-12/#3-article-trade-offs-in-multi-region-architectures-latency-vs-cost)
