---
{
  "title": "Cómo lanzar un sitio web por 0 € al mes con GitHub Pages, Cloudflare y una base de datos gratuita",
  "description": "Elige alojamiento estático para un blog o Workers con D1 o Neon si tu aplicación guarda datos. Revisa los límites gratuitos y cuándo hacer copias de seguridad.",
  "language": "es",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Se cotejaron los límites gratuitos con la documentación y los precios oficiales. El ejemplo de confirmación de guardado se ejecutó en local.",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

Para un blog personal, un sitio de documentación o un portafolio basta con **GitHub Pages o Cloudflare Pages**. Si quieres guardar notas o marcadores, puedes usar **Cloudflare Pages + Workers Free + D1 Free**. Si tu aplicación ya utiliza PostgreSQL, considera **Cloudflare Pages + Workers Free + Neon Free**.

Con la dirección que ofrece el proveedor te ahorras la compra de un dominio. Al agotar el cupo gratuito de compilaciones, el próximo despliegue puede retrasarse. Al alcanzar un límite de la API o de la base de datos, pueden fallar las operaciones de guardado de una aplicación que ya está en línea.

| Combinación | Qué revisar primero |
| --- | --- |
| GitHub Pages o Cloudflare Pages | Número de compilaciones y condiciones de uso |
| Cloudflare Pages + Workers Free + D1 Free | Solicitudes diarias a la API y filas leídas o escritas |
| Cloudflare Pages + Workers Free + Neon Free | Solicitudes diarias a la API y uso mensual de cómputo y transferencia de la base |

**Planes consultados el 1 de diciembre de 2026.** Las cifras de consumo que siguen son ejemplos de cálculo. No se realizó ningún despliegue nuevo en la nube ni ninguna prueba de carga.

## 1. Alojamiento estático para blogs y documentación

Publica los archivos HTML, CSS y JavaScript que genera Astro o Hugo. Para añadir una entrada, haz un commit en Git y vuelve a desplegar el sitio. Esta configuración no necesita una base de datos propia. Los proveedores ofrecen direcciones como `username.github.io` o `project.pages.dev`. El servicio de compilación de Cloudflare Pages Free permite 500 compilaciones al mes. [Acerca de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Límites de Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) · [Despliegue mediante la integración con Git](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages prohíbe usar el servicio para operar un negocio en línea o alojar una tienda electrónica. La restricción también abarca los sitios que se dedican principalmente a facilitar transacciones comerciales u ofrecer SaaS comercial. [Límites de uso de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. Guardar notas con Workers y D1

Pages sirve la interfaz estática. El Worker atiende `GET /api/notes` para leer la lista y `POST /api/notes` para guardar las notas en D1, que se basa en SQLite. Mantén accesible la interfaz si falla la API y muestra mensajes distintos cuando falle la lectura de la lista o no puedas confirmar el guardado. [Acerca de D1](https://developers.cloudflare.com/d1/)

Workers Free permite 100.000 solicitudes diarias por cuenta. Las solicitudes de Pages Functions cuentan para el mismo cupo, que se restablece a medianoche UTC (9 de la mañana en Corea). El Worker que supere el límite devuelve el error `1027`. [Límites de Workers](https://developers.cloudflare.com/workers/platform/limits/) · [Precios de Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free permite leer 5 millones de filas y escribir 100.000 filas por cuenta al día. El almacenamiento está limitado a 500 MB por base de datos y 5 GB por cuenta. Si se alcanza cualquiera de los límites diarios, las consultas de D1 devuelven errores. Si llegas al límite de almacenamiento, libera espacio antes de insertar datos. [Precios de D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Límites de D1](https://developers.cloudflare.com/d1/platform/limits/)

Si pides la lista 1.000 veces al día y cada consulta lee 5.000 filas de media, se leen 5 millones de filas diarias. Una consulta que devuelve solo 20 filas puede examinar muchas más. Compara `meta.rows_read` para la misma consulta antes y después de indexar la columna del filtro. Comprueba en `meta.rows_written` las escrituras adicionales que requiere mantener el índice. [Métricas de uso de D1](https://developers.cloudflare.com/d1/platform/pricing/)

![La interfaz confirma el guardado con HTTP 201 y lo deja sin confirmar ante otra respuesta o un error de red](/assets/img/architecture/free-hosting-zero-cost-es.svg)

El ejemplo muestra cómo la interfaz procesa la respuesta. Supone que la API devuelve HTTP 201 únicamente tras confirmar la escritura en la base de datos. Guarda el código en `save-note.mjs` y ejecuta `node save-note.mjs` con Node.js 24. El ejemplo simula las respuestas HTTP 201 y 503 y un error de red.

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

La salida observada en local fue, en orden, `saved`, `unconfirmed` y `unconfirmed`.

## 3. Mantener PostgreSQL con Workers y Neon

Si necesitas conservar las migraciones, las consultas y las funciones propias de PostgreSQL, aloja la base en Neon y conéctate desde Workers. Guarda la cadena de conexión en un secreto del Worker. [Secretos de Workers](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free incluye por proyecto 100 horas de CU de cómputo al mes, 1 GB de almacenamiento PostgreSQL y 5 GB de transferencia por la red pública al mes. El almacenamiento PostgreSQL tiene, además, un límite de 20 GB por cuenta. Postgres, Object Storage y Neon Functions comparten el cupo de transferencia del proyecto. Ejecutar una instancia a 0,25 CU durante 4 horas consume 1 hora de CU. Tras 5 minutos de inactividad se suspende, así que comprueba cuánto tarda en responder la primera solicitud al reactivarse. Si se suspende por agotar el cómputo o la transferencia, también puede fallar la conexión de `pg_dump`. [Planes y límites de Neon](https://neon.com/docs/introduction/plans) · [Precios de Neon](https://neon.com/pricing)

## Antes del despliegue

- Comprueba la dirección que ofrece el proveedor y el plan gratuito elegido. Revisa los precios de cualquier dominio, correo o almacenamiento que uses por separado.
- Mide las solicitudes a Workers y las filas leídas y escritas en D1, o el cómputo y la transferencia en Neon. Muestra el éxito solo cuando hayas confirmado el guardado.
- Antes de llegar a un límite, exporta D1 con `wrangler d1 export` o PostgreSQL con `pg_dump`. Restaura en un entorno aparte y revisa las tablas y consultas representativas. Usa el consumo real y el tiempo de interrupción aceptable para decidir cuándo migrar o pasar a un plan de pago. [Exportar e importar D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Condiciones de exportación de Neon](https://neon.com/docs/introduction/plans)

Empieza con alojamiento estático y añade una API y una base de datos cuando los visitantes necesiten guardar información.

## Artículos relacionados

- [Comparativa de plataformas de despliegue gratuitas](/es/posts/2026-11-28-free-deployment-guide/)
- [Crea una aplicación de notas con Cloudflare Workers y Neon](/es/posts/2026-11-28-cloudflare-workers-neon-notes/)
