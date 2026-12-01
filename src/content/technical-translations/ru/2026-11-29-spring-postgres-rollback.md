---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Как проверить откат Spring Boot после изменения схемы PostgreSQL",
  "description": "Проверьте сборку для отката на мигрированной базе PostgreSQL. Убедитесь, что старая версия читает и обновляет строку от новой, и проверьте вычисляемое значение.",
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
  "draftSha256": "0505e01bfdcebf48e2f84e52e6d2f67a8e3a9e65a870b7b5d22a550064e3e62d",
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

Проверьте совместимость старой сборки с мигрированной базой данных. PostgreSQL сохраняет зафиксированную схему после возврата к старой сборке Spring Boot. Перед выпуском запишите строку новым приложением, а затем прочитайте и обновите ту же строку именно той сборкой, которую будете использовать при откате. После обновления проверьте сохранённое и вычисляемое значения. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

## Две миграции, два результата

Два интеграционных HTTP-теста прошли в локальной тестовой среде с синтетическими данными, на macOS arm64 с Java 21, Docker, Spring Boot 3.5.16 и PostgreSQL 17.12. В каждом сценарии использовалась отдельная свежая копия таблицы `items` со столбцом `name`. Одну из следующих миграций применили и зафиксировали.

```sql
-- Scenario 1
ALTER TABLE items RENAME COLUMN name TO display_name;

-- Scenario 2 (fresh copy of the starting schema)
ALTER TABLE items
  ADD COLUMN display_name text GENERATED ALWAYS AS (name) STORED;
```

Переименование сохранило записанные значения. Старое приложение по-прежнему обращалось к `name` в SQL-запросах, поэтому и GET, и PUT вернули HTTP 500. [PostgreSQL 17 ALTER TABLE](https://www.postgresql.org/docs/17/sql-altertable.html)

С добавленным вычисляемым столбцом операции чтения и записи старого приложения вернули HTTP 200. Обе версии записывали в `name`, а PostgreSQL вычисляла и сохраняла `display_name`. После того как новая версия записала строку, старая после перезапуска смогла её прочитать и обновить. В примере с генерируемым столбцом обе версии приложения должны продолжать писать в `name`, пока возможен откат. PostgreSQL вычисляет `display_name` и отклоняет значение, явно заданное для этого столбца. Если новой версии нужно напрямую записывать в `display_name`, такая миграция не подходит. [Вычисляемые столбцы в PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![После прямого переименования GET и PUT старой версии возвращают HTTP 500. Если сохранить name и добавить вычисляемый столбец, старая версия сможет прочитать и обновить строку, записанную новой.](/assets/diagrams/technical/ru-2026-11-29-spring-postgres-rollback.svg)

Обе ветви начинаются с исходной схемы. Ветка с вычисляемым столбцом прослеживает одну и ту же строку от записи новой версией до чтения и обновления перезапущенной старой версией.

## Что проверить перед выпуском

1. Примените и зафиксируйте запланированную миграцию в тестовой базе. Проверьте, какие настройки инициализации схемы вступят в силу и какие инструменты миграции запустятся при старте артефакта для отката. [Инициализация базы в Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Запишите строку новой версией приложения. Подключите к той же базе после миграции и запустите именно тот артефакт, который предназначен для отката.
3. Прочитайте и обновите строку через старый API. Проверьте ответы HTTP, затем снова прочитайте строку и сверьте сохранённое и вычисляемое значения.

Чтобы проверить вариант с генерируемым столбцом, выполните SQL ниже в пустой тестовой базе. Ожидаемая строка после обновления — `42 | after | after`. SQL отдельно проверяет поведение PostgreSQL. Приведённые выше результаты HTTP получены в опыте со Spring Boot. Проверка SQL вернула эту строку в PostgreSQL 17.5 в PGlite.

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

Эксперимент подтверждает совместимость этих операций в локальной среде. Влияние блокировок и перезаписи таблиц в промышленной среде, большие таблицы, восстановление из резервных копий и работа без простоя в тесты не входили.
