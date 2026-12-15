---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

## Qué modelo usar en cada flujo

Supongamos que una aplicación web en Python usa dos funciones auxiliares. Una escapa texto para mostrarlo en HTML. `barrierModel` describe el valor devuelto y su alcance en la consulta correspondiente. La otra comprueba una ruta de redirección frente a una lista de rutas permitidas. `barrierGuardModel` indica en qué rama se considera validado el argumento original.

| Ejemplo | Comportamiento esperado y alcance del modelo |
| --- | --- |
| Texto `A & B` | La función devuelve `A &amp; B` y la página muestra el texto original. La consulta de HTML correspondiente interrumpe el flujo del valor devuelto. El argumento sin escapar y los flujos de otras consultas se siguen analizando. |
| Ruta permitida `/help` | En la rama `true`, la aplicación puede usar la ruta original para redirigir. El argumento se considera validado para la consulta de redirecciones solo en esa rama. |
| Ruta no permitida `/other` | En la rama `false`, la aplicación debe rechazar la solicitud antes de redirigir. El argumento sigue siendo no confiable en el análisis de esa rama. |

El anuncio de GitHub del 21 de abril de 2026 indicaba como mínimo de entonces CodeQL 2.25.2, publicado el 15 de abril. Incluía C/C++, C#, Go, Java/Kotlin, JavaScript/TypeScript, Python, Ruby y Rust. Desde la versión 2.27.3, del 20 de octubre, las extensiones de datos aceptan JSON además de YAML. Consulta en la guía del lenguaje las posiciones del argumento y del valor devuelto y el tipo de consulta que corresponde al modelo. Comprueba en el registro del análisis qué versión de la CLI y qué paquete de modelos cargó el trabajo. Los flujos son los esperados según la documentación. Para este artículo no se ejecutaron la aplicación ni el análisis de CodeQL.

[Guía de modelos para Python](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/) · [Anuncio del 21 de abril](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [CodeQL 2.25.2](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [CodeQL 2.27.3](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[Resumen del 6 de mayo con la noticia de CodeQL en coreano](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
