---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "¿Se puede revertir Spring Boot después de cambiar el esquema de PostgreSQL?",
  "description": "Ensaya la vuelta a una versión anterior de Spring Boot en la base PostgreSQL migrada y comprueba que puede leer y actualizar una fila escrita por la versión nueva.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "07bbab3de5c44fd2f2c9f7d5b2fb37fd1f83b154306e2ebb1e465561721d93ea",
  "draftSha256": "833663c28ec365218e328e6ff762a0423ca6dab92a6c790fea634182b8811906",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "bd71f12d582f16b42590b0bdf8f11481a79d3f1edb4d4d28ae2ede42426f8c81",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-11-29T13:12:20.818Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic."
  }
}
---

Una vez que se confirma el cambio de esquema en PostgreSQL, volver a la versión anterior de la aplicación Spring Boot deja el esquema migrado intacto. Antes del despliegue, prueba la lectura y la escritura en la base de datos migrada con el mismo artefacto que usarías para revertir la aplicación. Haz que la versión nueva escriba una fila y comprueba que la versión anterior puede leerla y actualizarla. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## Dos migraciones, dos resultados

Dos pruebas de integración HTTP pasaron en un laboratorio local con datos sintéticos, en macOS arm64 con Java 21, Docker, Spring Boot 3.5.16 y PostgreSQL 17.12. Cada escenario partió de una copia nueva de la tabla `items` con una columna `name`. Se aplicó y se confirmó una de las siguientes migraciones.

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

El cambio de nombre conservó los valores almacenados. La aplicación anterior seguía usando `name` en las consultas SQL, por lo que tanto GET como PUT devolvieron HTTP 500. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

Con la columna generada, las lecturas y escrituras de la versión anterior devolvieron HTTP 200. Ambas versiones escribieron en `name` y PostgreSQL calculó y almacenó `display_name`. Después de que la aplicación nueva escribiera una fila, la anterior pudo leerla y actualizarla tras reiniciarse. [Columnas generadas en PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![Al cambiar directamente el nombre, las solicitudes GET y PUT de la versión anterior devuelven HTTP 500. Si se conserva name y se añade una columna generada, la aplicación anterior puede leer y actualizar una fila escrita por la nueva.](/assets/diagrams/technical/es-2026-11-29-spring-postgres-rollback.svg)

Las dos ramas parten del esquema original. La rama con la columna generada sigue la misma fila desde que la escribe la aplicación nueva hasta que la lee y actualiza la aplicación anterior tras reiniciarse.

## Qué verificar antes del despliegue

1. Aplica y confirma la migración prevista en una base de datos de pruebas. Comprueba qué ajustes de inicialización del esquema se aplicarán y qué herramientas de migración se ejecutarán al arrancar el artefacto de reversión. [Inicialización de la base de datos en Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Haz que la aplicación nueva escriba una fila. Arranca el artefacto exacto que usarías para la reversión contra la misma base de datos migrada.
3. Lee y actualiza esa fila mediante la API anterior. Comprueba que las respuestas HTTP son las esperadas y vuelve a leer el valor para confirmar que la actualización se guardó.

El laboratorio demuestra la compatibilidad local de estas operaciones. Las pruebas no cubrieron el impacto de los bloqueos y las reescrituras de tablas en producción, las tablas grandes, la restauración de copias de seguridad ni la ausencia de tiempo de inactividad.
