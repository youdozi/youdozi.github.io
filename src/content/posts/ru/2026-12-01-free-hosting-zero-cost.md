---
{
  "title": "Как запустить сайт с нулевой платой в месяц — GitHub Pages, Cloudflare и бесплатная база данных",
  "description": "Выберите статический хостинг для блога или Workers с D1 либо Neon для приложения, которое сохраняет данные. Проверьте бесплатные лимиты и запланируйте резервное копирование.",
  "language": "ru",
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
  "reviewScope": "Бесплатные лимиты сверены с официальной документацией и тарифами. Пример обработки ответа при сохранении запущен локально.",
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

Для личного блога, сайта документации или портфолио достаточно **GitHub Pages или Cloudflare Pages**. Если нужно сохранять заметки или закладки, рассмотрите **Cloudflare Pages + Workers Free + D1 Free**. Если приложение уже использует PostgreSQL, подойдёт **Cloudflare Pages + Workers Free + Neon Free**.

Адрес от хостинга позволяет сэкономить на покупке домена. Если закончится бесплатная квота сборок, следующий выпуск может задержаться. При достижении лимита API или базы данных сохранение может перестать работать даже в уже опубликованном приложении.

| Вариант | Что проверить в первую очередь |
| --- | --- |
| GitHub Pages или Cloudflare Pages | Количество сборок и условия использования |
| Cloudflare Pages + Workers Free + D1 Free | Запросы к API и число прочитанных и записанных строк за день |
| Cloudflare Pages + Workers Free + Neon Free | Запросы к API за день, вычисления и передача данных базы за месяц |

**Тарифы проверены 1 декабря 2026 года.** Цифры ниже приведены для примера расчёта. Новых развёртываний в облаке и нагрузочных тестов не проводилось.

## 1. Статический хостинг для блога и документации

Опубликуйте HTML, CSS и JavaScript, которые собрал Astro или Hugo. Для новой статьи достаточно сделать коммит в Git и заново развернуть сайт. База данных для такой схемы не нужна. Хостинг предоставляет адреса вроде `username.github.io` и `project.pages.dev`. Сервис сборки Cloudflare Pages Free позволяет запускать до 500 сборок в месяц. [О GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Лимиты Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) · [Развёртывание через интеграцию с Git](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages запрещает использовать хостинг для ведения онлайн-бизнеса или размещения интернет-магазина. Ограничение распространяется и на сайты, основное назначение которых состоит в содействии коммерческим сделкам или предоставлении коммерческого SaaS. [Ограничения использования GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. Сохранение заметок с Workers и D1

Pages отдаёт статический интерфейс. Worker обрабатывает `GET /api/notes` для чтения списка и `POST /api/notes` для сохранения заметок в D1 на базе SQLite. Интерфейс должен открываться даже при сбое API. Показывайте разные сообщения, когда не удалось загрузить список и когда не удалось подтвердить сохранение. [О D1](https://developers.cloudflare.com/d1/)

Workers Free позволяет выполнять 100 000 запросов в сутки на аккаунт. Запросы Pages Functions входят в ту же квоту. Она обновляется в полночь по UTC (в 9 утра по корейскому времени). При превышении лимита Worker возвращает ошибку `1027`. [Лимиты Workers](https://developers.cloudflare.com/workers/platform/limits/) · [Тарифы Pages Functions](https://developers.cloudflare.com/pages/functions/pricing/)

В D1 Free на аккаунт в сутки можно прочитать 5 миллионов строк и записать 100 000 строк. Лимит хранения составляет 500 МБ на базу и 5 ГБ на аккаунт. При достижении любого из суточных лимитов запросы к D1 возвращают ошибку. Когда хранилище заполнится, освободите место перед вставкой новых данных. [Тарифы D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Лимиты D1](https://developers.cloudflare.com/d1/platform/limits/)

Если список запрашивают 1 000 раз в день, а запрос в среднем читает 5 000 строк, за день набирается 5 миллионов прочитанных строк. Запрос может вернуть всего 20 строк и при этом просмотреть гораздо больше. Сравните `meta.rows_read` для одного и того же запроса до и после создания индекса по столбцу фильтра. Дополнительные записи для поддержки индекса проверьте по `meta.rows_written`. [Метрики использования D1](https://developers.cloudflare.com/d1/platform/pricing/)

![Ответ HTTP 201 подтверждает сохранение заметки. При другом ответе или сетевой ошибке сохранение остаётся неподтверждённым.](/assets/img/architecture/free-hosting-zero-cost-ru.svg)

Пример показывает обработку ответа в интерфейсе. Предполагается, что API возвращает HTTP 201 только после фиксации записи в базе. Сохраните код в `save-note.mjs` и выполните `node save-note.mjs` в Node.js 24. Вместо обращения к API пример подставляет ответы HTTP 201, 503 и сетевую ошибку.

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

При локальном запуске получены, по порядку, `saved`, `unconfirmed`, `unconfirmed`.

## 3. Workers и Neon для приложений на PostgreSQL

Чтобы сохранить существующие миграции, запросы и возможности PostgreSQL, разместите базу в Neon и подключитесь из Workers. Храните строку подключения в секрете Worker. [Секреты Workers](https://developers.cloudflare.com/workers/configuration/secrets/)

В Neon Free на проект выделено 100 CU-часов вычислений в месяц, 1 ГБ хранилища PostgreSQL и 5 ГБ исходящего трафика через публичную сеть в месяц. Суммарное хранилище PostgreSQL ограничено 20 ГБ на аккаунт. Postgres, Object Storage и Neon Functions используют общую квоту трафика внутри проекта. Работа с 0,25 CU в течение 4 часов расходует 1 CU-час. Через 5 минут простоя вычислительный инстанс приостанавливается. Проверьте время ответа на первый запрос после его пробуждения. Если инстанс приостановлен из-за лимита вычислений или трафика, подключение через `pg_dump` тоже может завершиться ошибкой. [Тарифы и лимиты Neon](https://neon.com/docs/introduction/plans) · [Цены Neon](https://neon.com/pricing)

## Что проверить перед развёртыванием

- Проверьте предоставляемый адрес и условия выбранного бесплатного тарифа. Уточните цены на домены, почту и хранилище, которые подключаете отдельно.
- Измеряйте число запросов к Workers и число строк, прочитанных и записанных в D1, либо расход вычислений и трафика в Neon. Сообщайте об успехе только после подтверждения сохранения.
- До достижения лимита экспортируйте D1 через `wrangler d1 export` или PostgreSQL через `pg_dump`. Восстановите копию в отдельной среде и проверьте таблицы и типичные запросы. Выберите момент миграции или перехода на платный тариф с учётом реального расхода и допустимого простоя. [Экспорт и импорт D1](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Условия экспорта Neon](https://neon.com/docs/introduction/plans)

Начните со статического хостинга. Добавьте API и базу данных, когда посетителям понадобится сохранять данные.

## По теме

- [Сравнение бесплатных платформ для развёртывания](/ru/posts/2026-11-28-free-deployment-guide/)
- [Приложение для заметок с Cloudflare Workers и Neon](/ru/posts/2026-11-28-cloudflare-workers-neon-notes/)
