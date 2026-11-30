---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-11-29-spring-postgres-rollback",
  "routeSlug": "2026-11-29-spring-postgres-rollback",
  "kind": "post",
  "title": "Можно ли откатить Spring Boot после изменения схемы PostgreSQL?",
  "description": "Отрепетируйте откат Spring Boot на базе PostgreSQL после миграции и проверьте, что старая версия читает и обновляет строку, записанную новой.",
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
  "draftSha256": "288c6b7efc83fae5589f306a89274d9eb54e32c1fe098f840f77abf4d42c447b",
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

После фиксации изменения схемы в PostgreSQL откат приложения Spring Boot оставляет схему базы в состоянии после миграции. Перед выпуском проверьте чтение и запись на базе после миграции, используя именно тот артефакт сборки, который пойдёт на откат. Запишите строку новой версией приложения и убедитесь, что старая версия может прочитать и обновить её. [PostgreSQL 17 COMMIT](https://www.postgresql.org/docs/17/sql-commit.html)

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

С добавленным вычисляемым столбцом операции чтения и записи старого приложения вернули HTTP 200. Обе версии записывали в `name`, а PostgreSQL вычисляла и сохраняла `display_name`. После того как новая версия записала строку, старая после перезапуска смогла её прочитать и обновить. [Вычисляемые столбцы в PostgreSQL 17](https://www.postgresql.org/docs/17/ddl-generated-columns.html)

![После прямого переименования GET и PUT старой версии возвращают HTTP 500. Если сохранить name и добавить вычисляемый столбец, старая версия сможет прочитать и обновить строку, записанную новой.](/assets/diagrams/technical/ru-2026-11-29-spring-postgres-rollback.svg)

Обе ветви начинаются с исходной схемы. Ветка с вычисляемым столбцом прослеживает одну и ту же строку от записи новой версией до чтения и обновления перезапущенной старой версией.

## Что проверить перед выпуском

1. Примените и зафиксируйте запланированную миграцию в тестовой базе. Проверьте, какие настройки инициализации схемы вступят в силу и какие инструменты миграции запустятся при старте артефакта для отката. [Инициализация базы в Spring Boot 3.5](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
2. Запишите строку новой версией приложения. Подключите к той же базе после миграции и запустите именно тот артефакт, который предназначен для отката.
3. Прочитайте и обновите строку через старый API. Сверьте ответы HTTP с ожидаемыми и прочитайте значение повторно, чтобы убедиться, что обновление сохранилось.

Эксперимент подтверждает совместимость этих операций в локальной среде. Влияние блокировок и перезаписи таблиц в промышленной среде, большие таблицы, восстановление из резервных копий и работа без простоя в тесты не входили.
