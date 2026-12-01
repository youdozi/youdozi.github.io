---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Cómo verificar la reversión de Spring Boot tras cambiar el esquema de PostgreSQL",
  "description": "Prueba la compilación exacta que usarás para revertir contra PostgreSQL ya migrado. Comprueba que la versión anterior lee y actualiza una fila de la nueva y verifica su valor derivado.",
  "categories": [
    "springboot"
  ],
  "tags": [
    "postgresql",
    "database-migrations",
    "rollback"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-spring-postgres-rollback.md",
  "sourceSha256": "5e16592d3c6056486db8a4d9e5ff551d8c42926db1f5371bd2653de10f085801",
  "draftSha256": "ade9bc0ce2868998b0caa09fa69ee48198414b391ec7b6a132c8b456a0baba0a",
  "manifestPath": ".pipeline/technical-translations/batch-171/manifest.json",
  "manifestSha256": "2cf1ff1827caecf1db111635b7a9571743442fd6b86c437f096d11bcc2e625a3",
  "publishedAt": "2026-11-29T13:12:20.818Z",
  "updatedAt": "2026-12-01T01:10:36.493Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 238,
    "approvedAt": "2026-11-29T13:12:20.818Z",
    "basis": "The owner explicitly requested publication of seven missing translations of this existing article. Approval covers the translations and the localized diagrams for this topic. The original publication approval remains on record. The owner-requested editorial revision and its revised hashes are subject to a separate PR review."
  }
}
---

Trata la reversión como una prueba de compatibilidad con la base de datos migrada. PostgreSQL conserva el esquema confirmado cuando vuelves a la compilación anterior de Spring Boot. Antes de publicar, escribe una fila con la aplicación nueva, y lee y actualiza esa misma fila con la compilación exacta prevista para la reversión. Comprueba el valor guardado y el derivado después de actualizar. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

Con la columna generada, las lecturas y escrituras de la versión anterior devolvieron HTTP 200. Ambas versiones escribieron en `name` y PostgreSQL calculó y almacenó `display_name`. Después de que la aplicación nueva escribiera una fila, la anterior pudo leerla y actualizarla tras reiniciarse. En el ejemplo con una columna generada, ambas versiones deben seguir escribiendo en `name` mientras sea posible revertir. PostgreSQL calcula `display_name` y rechaza un valor indicado directamente para esa columna. Si la aplicación nueva necesita escribir directamente en `display_name`, esta migración no permite hacerlo. [Columnas generadas en PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![Al cambiar directamente el nombre, las solicitudes GET y PUT de la versión anterior devuelven HTTP 500. Si se conserva name y se añade una columna generada, la aplicación anterior puede leer y actualizar una fila escrita por la nueva.](/assets/diagrams/technical/es-2026-11-29-spring-postgres-rollback.svg)

Las dos ramas parten del esquema original. La rama con la columna generada sigue la misma fila desde que la escribe la aplicación nueva hasta que la lee y actualiza la aplicación anterior tras reiniciarse.

## Qué verificar antes del despliegue

1. Aplica y confirma la migración prevista en una base de datos de pruebas. Comprueba qué ajustes de inicialización del esquema se aplicarán y qué herramientas de migración se ejecutarán al arrancar el artefacto de reversión. [Inicialización de la base de datos en Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Haz que la aplicación nueva escriba una fila. Arranca el artefacto exacto que usarías para la reversión contra la misma base de datos migrada.
3. Lee y actualiza esa fila mediante la API anterior. Comprueba las respuestas HTTP y vuelve a leer la fila para verificar el valor guardado y el derivado.

Para comprobar la rama de la columna generada, ejecuta el SQL siguiente en una base de datos de prueba vacía. La fila esperada tras la actualización es `42 | after | after`. El SQL comprueba el comportamiento de PostgreSQL por separado. Los resultados HTTP anteriores proceden de la práctica con Spring Boot. La comprobación SQL devolvió esa fila en PostgreSQL 17.5 mediante PGlite.

```sql
BEGIN;
CREATE TEMP TABLE items (id integer PRIMARY KEY, name text NOT NULL);
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
INSERT INTO items (id, name) VALUES (42, 'before');
UPDATE items SET name = 'after' WHERE id = 42;
SELECT id, name, display_name FROM items WHERE id = 42;
ROLLBACK;
```

El laboratorio demuestra la compatibilidad local de estas operaciones. Las pruebas no cubrieron el impacto de los bloqueos y las reescrituras de tablas en producción, las tablas grandes, la restauración de copias de seguridad ni la ausencia de tiempo de inactividad.
