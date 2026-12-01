---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-11-28-cloudflare-workers-neon-notes",
  "routeSlug": "2026-11-28-cloudflare-workers-neon-notes",
  "kind": "post",
  "title": "Развёртывание приложения для заметок на Cloudflare Workers и Neon",
  "description": "Разместим страницу и API на одном домене Cloudflare Pages и проверим, может ли API после повторного развёртывания прочитать сохранённую в Neon заметку.",
  "categories": [
    "tips"
  ],
  "tags": [
    "cloudflare",
    "neon",
    "postgresql"
  ],
  "sourcePath": "src/content/posts/en/2026-11-28-cloudflare-workers-neon-notes.md",
  "sourceSha256": "d4ce28c1a40d10c7b23196fe7b1f3784c4878af756dc8001347d9e01a85f4c94",
  "draftSha256": "ce1d01269ae2410df2145972ad9c731f0ae811e49b920eefd9c04acbbb0fbe89",
  "manifestPath": ".pipeline/technical-translations/batch-166/manifest.json",
  "manifestSha256": "e98b334dda0f091ddc089baf213db6f5f3382ff87010eab2e323a5a4e1bf5e89",
  "publishedAt": "2026-11-28T14:03:21.816Z",
  "updatedAt": "2026-11-28T14:03:21.816Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 231,
    "approvedAt": "2026-11-28T14:03:21.816Z",
    "basis": "User directly requested publication of the approved Cloudflare Workers and Neon notes app manuscript in nine languages (item 166). Original publication approval is recorded in PR #231. The owner-requested editorial revision and updated hashes are submitted for review in PR #250."
  }
}
---

Разверните учебное приложение для заметок. Cloudflare Pages отдаёт статическую страницу, Pages Function на Workers обрабатывает `/api/notes`, а Neon PostgreSQL хранит данные. Страница и API находятся на одном источнике, поэтому браузер читает список без дополнительных настроек CORS. [Pages Functions](https://developers.cloudflare.com/pages/functions/get-started/)

Сохраните заметку, разверните API заново с той же базой и попробуйте её прочитать. Список доступен всем, для записи нужен токен. Используйте учебные данные. Ниже приведены ожидаемые ответы для описанной конфигурации в облаке.

## Создание таблицы заметок и API

Создайте таблицу в SQL Editor учебной базы Neon.

```sql
CREATE TABLE notes (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 200)
);
```

Установите Node.js и npm и выполните команды в корне проекта.

```bash
npm init -y
npm install @neondatabase/serverless
npm install --save-dev wrangler
mkdir -p functions/api public
```

Сохраните обработчик в файле `functions/api/notes.js` относительно корня проекта. Тегированный шаблон драйвера Neon передаёт текст заметки как параметр SQL. [Pages Functions](https://developers.cloudflare.com/pages/functions/routing/) · [Neon](https://neon.com/docs/serverless/serverless-driver)

```js
import { neon } from "@neondatabase/serverless";

export async function onRequest({ request, env }) {
  const reply = (data, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "no-store" },
    });

  if (request.method === "POST") {
    if (
      !env.DEMO_WRITE_TOKEN ||
      request.headers.get("Authorization") !== `Bearer ${env.DEMO_WRITE_TOKEN}`
    ) {
      return reply({ error: "Unauthorized" }, 401);
    }

    const input = await request.json().catch(() => null);
    const body = typeof input?.body === "string" ? input.body.trim() : "";

    if (!body || Array.from(body).length > 200) {
      return reply({ error: "Enter a note of 1 to 200 characters" }, 400);
    }

    const sql = neon(env.DATABASE_URL);
    const [note] = await sql`
      INSERT INTO notes (body) VALUES (${body}) RETURNING id, body
    `;
    return reply(note, 201);
  }

  if (request.method === "GET") {
    const sql = neon(env.DATABASE_URL);
    const notes = await sql`
      SELECT id, body FROM notes ORDER BY id DESC LIMIT 20
    `;
    return reply(notes);
  }

  return new Response(null, {
    status: 405,
    headers: { Allow: "GET, POST" },
  });
}
```

В `public/index.html` загрузите список и выведите текст каждой заметки через `textContent`.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Notes</title>
<h1>Notes</h1>
<pre id="notes">Loading…</pre>
<script type="module">
  const output = document.querySelector("#notes");
  try {
    const response = await fetch("/api/notes");
    if (!response.ok) throw new Error();
    const notes = await response.json();
    output.textContent = notes.map((note) => note.body).join("\n") || "No notes";
  } catch {
    output.textContent = "Could not load notes.";
  }
</script>
</html>
```

## Чтение той же заметки после повторного развёртывания

![Проверка токена и текста → Сохранение заметки → Развёртывание с той же БД → Чтение последних заметок](/assets/diagrams/technical/ru-2026-11-28-cloudflare-workers-neon-notes.svg)

Войдите в учётную запись через Wrangler и создайте проект Pages в режиме Direct Upload. Замените имя проекта в примере своим. В качестве рабочей ветки для среды Production здесь указана `main`.

```bash
PROJECT_NAME="my-neon-notes"
npx wrangler login
npx wrangler pages project create "$PROJECT_NAME" --production-branch main
```

В среде Production проекта Pages сохраните строку подключения к Neon в секрете `DATABASE_URL`, а длинный случайно сгенерированный токен — в `DEMO_WRITE_TOKEN`. Запустите развёртывание из корня проекта, чтобы Wrangler собрал функции вместе со статической страницей. Для других веток используются секреты среды Preview. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) · [Pages Secrets](https://developers.cloudflare.com/pages/functions/bindings/#secrets)

```bash
npx wrangler pages deploy public --project-name "$PROJECT_NAME" --branch main
```

В оболочке задайте для `BASE_URL` рабочий URL проекта, а для `DEMO_WRITE_TOKEN` — тот же токен записи. Отправьте запросы ниже.

```bash
curl -i "$BASE_URL/api/notes" \
  -H "Authorization: Bearer $DEMO_WRITE_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"body":"Keep this note after redeployment"}'

curl -i "$BASE_URL/api/notes"
```

При записи проверьте код 201 и идентификатор заметки. Повторно разверните тот же проект в рабочей ветке с той же базой и ещё раз отправьте запрос на чтение. Ответ 200 с прежними идентификатором и текстом означает, что новая версия API читает сохранённую заметку. Проверьте, что она отображается в браузере, а запрос на запись без токена возвращает 401.

## По теме

- [Сравнить варианты бесплатного хостинга](../2026-11-28-free-deployment-guide/)
- [Подготовиться к лимитам и резервному копированию](../2026-12-01-free-hosting-zero-cost/)
- [Приложение для заметок на своём сервере](../2026-11-28-self-hosting-ai-notes/)
