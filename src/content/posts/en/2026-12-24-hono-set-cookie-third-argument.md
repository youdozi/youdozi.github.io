---
{
  "language": "en",
  "translationKey": "2026-12-24-hono-set-cookie-third-argument",
  "routeSlug": "2026-12-24-hono-set-cookie-third-argument",
  "title": "Hono: Adding One More Set-Cookie Can Drop Your Login Cookie",
  "description": "In Hono, passing Set-Cookie as the third argument of c.json() silently drops cookies added with setCookie(). See real HTTP responses on 5.0.5 and 4.13.28, the simplest fix, and a regression test.",
  "categories": [
    "tips"
  ],
  "tags": [
    "hono",
    "typescript",
    "nodejs",
    "http",
    "cookies"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T12:24:09+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "Ran Hono 5.0.5 and 4.13.28 on macOS 27.2.1 with Node.js 24.13.0, @hono/node-server 2.1.13 and curl. Bun, Deno, Cloudflare Workers and real browsers were not tested.",
  "reviewSources": [
    "https://github.com/honojs/hono/issues/5691",
    "https://github.com/honojs/hono/issues/4992",
    "https://github.com/honojs/hono/blob/v5.0.5/src/context.ts",
    "https://github.com/honojs/hono/blob/v4.13.28/src/context.ts",
    "https://hono.dev/docs/helpers/cookie",
    "https://hono.dev/docs/api/context",
    "https://www.rfc-editor.org/rfc/rfc9110.html#section-5.3",
    "https://www.rfc-editor.org/rfc/rfc6265#section-4.1.1"
  ]
}
---

In Hono, if you set a session cookie with `setCookie()` and then pass one more `Set-Cookie` through the **third argument** of `c.json()`, the session cookie disappears from the response. There is no error or warning, and the status is still 200. Pass it through the second argument and both cookies are sent, but with middleware such as `cors()` in front, it is the new cookie that disappears. The results were the same on 5.0.5, the latest stable release as of December 24, 2026, and on 4.13.28, the latest 4.x release.

```ts
// theme is a cookie string such as 'theme=dark; Path=/'
setCookie(c, 'session', id)
return c.json({ ok: true }, 200, { 'Set-Cookie': theme }) // the session cookie is dropped
```

**The fix is to use `setCookie()` for the extra cookie too.**

```ts
setCookie(c, 'session', id)
setCookie(c, 'theme', 'dark')
return c.json({ ok: true })
```

This affects only code that uses `setCookie()` and also passes `Set-Cookie` in the headers of the response it returns. If you use nothing but `setCookie()`, there is nothing to change.

The difference between the two arguments is reported in [Hono issue #5691](https://github.com/honojs/hono/issues/5691), which is still open. I found no maintainer reply saying whether it is intended. So this article does not call it a bug. It covers how the results differ and how to write the code safely.

## Replacing a header versus adding to it

[Hono](https://hono.dev/) is a TypeScript web framework for Node.js, Bun, Cloudflare Workers and other runtimes. A handler uses `c`, the Context created for each request, to prepare headers and build the response.

Most response headers have one value per name, but `Set-Cookie` is sent as one line per cookie. The [HTTP standard](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.3) also notes that it cannot be combined into a single value. To add a cookie, you therefore have to add a line rather than replace the existing ones. If you know Java servlets, it is the difference between `setHeader()` and `addHeader()`.

![How two cookies are handled in a login request. setCookie() adds session to the prepared headers. What happens next depends on how theme is added. Through the third argument, it replaces every existing Set-Cookie, so only theme is left and the response has no session. Through another setCookie() call or c.header() with the append option, it is added as a new line, so the response sends both session and theme.](/assets/img/architecture/2026-12-24-hono-set-cookie-third-argument-en.svg)

The diagram assumes no middleware such as `cors()`. The second argument is left out because its result depends on the middleware. It is covered below.

In the [Hono 5.0.5 source](https://github.com/honojs/hono/blob/v5.0.5/src/context.ts), headers in the second argument get a special case: `set-cookie` is added with `append`. The third argument treats every name alike. A string goes through `set`, and an array goes through `delete` followed by `append`. The results below match this.

## Set up the lab

You need Node.js 24, Bash and curl. Node.js 24 runs `.ts` files directly, so there is no build step. I ran everything on macOS 27.2.1 with Node.js 24.13.0 and `@hono/node-server` 2.1.13.

```sh
mkdir cookie-lab && cd cookie-lab
npm init -y
npm pkg set type=module
npm install --save-exact hono@5.0.5 @hono/node-server@2.1.13
```

`app.ts` has four login routes that try to send two cookies, plus one that sends none. `/me` returns 401 when there is no session cookie.

```ts
import { Hono, type Context } from 'hono'
import { generateCookie, getCookie, setCookie } from 'hono/cookie'

export const app = new Hono()
const theme = generateCookie('theme', 'dark')

// Fake session value for the lab. A real app must issue random IDs and set secure: true.
const signIn = (c: Context) =>
  setCookie(c, 'session', 'new-login', { httpOnly: true, sameSite: 'Lax' })

app.post('/login/third-arg', (c) => {
  signIn(c)
  return c.json({ ok: true }, 200, { 'Set-Cookie': theme })
})

app.post('/login/second-arg', (c) => {
  signIn(c)
  return c.json({ ok: true }, { status: 200, headers: { 'Set-Cookie': theme } })
})

app.post('/login/append', (c) => {
  signIn(c)
  c.header('Set-Cookie', theme, { append: true })
  return c.json({ ok: true })
})

app.post('/login/set-cookie', (c) => {
  signIn(c)
  setCookie(c, 'theme', 'dark')
  return c.json({ ok: true })
})

app.post('/login/no-cookie', (c) => c.json({ ok: true }))

app.get('/me', (c) => {
  const session = getCookie(c, 'session')
  return session ? c.json({ session }) : c.json({ error: 'login required' }, 401)
})
```

`server.ts`

```ts
import { serve } from '@hono/node-server'
import { app } from './app.ts'

const port = Number(process.env.PORT ?? 3210)
serve({ fetch: app.fetch, hostname: '127.0.0.1', port }, () => console.log(`ready ${port}`))
```

`try-login.sh` stores the cookies from the login response in a curl cookie jar, then calls `/me` with that jar.

```bash
#!/usr/bin/env bash
# Usage: ./try-login.sh <login path> [existing session value]
set -euo pipefail
base=http://127.0.0.1:${PORT:-3210}
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT

echo "== $1 ${2:+(already has session=$2)}"
if [ -n "${2:-}" ]; then
  printf '127.0.0.1\tFALSE\t/\tFALSE\t0\tsession\t%s\n' "$2" >"$jar"
fi
curl -sS -i -X POST -b "$jar" -c "$jar" "$base$1" | tr -d '\r' | grep -iE '^(HTTP|set-cookie)'
curl -sS -b "$jar" -w ' <- GET /me %{http_code}\n' "$base/me"
```

## The real HTTP response and the next request

Start the server in one terminal.

```sh
node server.ts
```

Compare two routes in another terminal.

```sh
chmod +x try-login.sh
./try-login.sh /login/third-arg
./try-login.sh /login/set-cookie
```

```text
== /login/third-arg 
HTTP/1.1 200 OK
set-cookie: theme=dark; Path=/
{"error":"login required"} <- GET /me 401
== /login/set-cookie 
HTTP/1.1 200 OK
set-cookie: session=new-login; Path=/; HttpOnly; SameSite=Lax
set-cookie: theme=dark; Path=/
{"session":"new-login"} <- GET /me 200
```

Both logins returned 200, but the first response had no `session` line, so the next request got a 401. `/login/second-arg` and `/login/append` gave the same result as `/login/set-cookie`.

The user does not always end up logged out. If the client already has an older session cookie, that value stays in place.

```sh
./try-login.sh /login/third-arg old-login
```

```text
== /login/third-arg (already has session=old-login)
HTTP/1.1 200 OK
set-cookie: theme=dark; Path=/
{"session":"old-login"} <- GET /me 200
```

`/me` returns 200, but the session was never replaced with the new one. A test that only checks whether the user is logged in misses this case. When you are done, stop the server with `Ctrl+C`.

## Compare argument positions and value shapes

`matrix.ts` passes the header in eight ways to four response methods. A combined string is not a reliable way to count cookies, so it checks the array returned by `headers.getSetCookie()`.

```ts
import { readFileSync } from 'node:fs'
import { Hono, type Context } from 'hono'
import { setCookie } from 'hono/cookie'

const { version } = JSON.parse(readFileSync('node_modules/hono/package.json', 'utf8'))

// "any" lets the lab pass shapes that the Hono types reject.
const methods = {
  json: (c: Context, arg: any, headers?: any) => c.json({ ok: true }, arg, headers),
  text: (c: Context, arg: any, headers?: any) => c.text('ok', arg, headers),
  body: (c: Context, arg: any, headers?: any) => c.body('ok', arg, headers),
  html: (c: Context, arg: any, headers?: any) => c.html('<p>ok</p>', arg, headers),
}

// [label, second argument, third argument]
const calls: [string, unknown, unknown?][] = [
  ['2nd string', { status: 200, headers: { 'Set-Cookie': 'theme=dark' } }],
  ['2nd lowercase', { status: 200, headers: { 'set-cookie': 'theme=dark' } }],
  ['2nd pairs', { status: 200, headers: [['Set-Cookie', 'theme=dark'], ['Set-Cookie', 'lang=ko']] }],
  ['2nd array', { status: 200, headers: { 'Set-Cookie': ['theme=dark', 'lang=ko'] } }],
  ['3rd string', 200, { 'Set-Cookie': 'theme=dark' }],
  ['3rd lowercase', 200, { 'set-cookie': 'theme=dark' }],
  ['3rd array', 200, { 'Set-Cookie': ['theme=dark', 'lang=ko'] }],
  ['3rd empty array', 200, { 'Set-Cookie': [] }],
]

console.log(`hono ${version}`)
for (const [label, arg, headers] of calls) {
  const results = new Map<string, string[]>()
  for (const [name, send] of Object.entries(methods)) {
    const app = new Hono()
    app.get('/', (c) => {
      setCookie(c, 'session', 'abc')
      return send(c, arg, headers) as Response
    })
    const cookies = JSON.stringify((await app.request('/')).headers.getSetCookie())
    results.set(cookies, [...(results.get(cookies) ?? []), name])
  }
  // Methods with the same result share one line.
  for (const [cookies, names] of results) {
    console.log(`${label.padEnd(16)}${names.join(',').padEnd(21)}${cookies}`)
  }
}
```

```sh
node matrix.ts
```

```text
hono 5.0.5
2nd string      json,text,body,html  ["session=abc; Path=/","theme=dark"]
2nd lowercase   json,text,body,html  ["session=abc; Path=/","theme=dark"]
2nd pairs       json,text,body,html  ["session=abc; Path=/","theme=dark","lang=ko"]
2nd array       json,text,body,html  ["session=abc; Path=/","theme=dark,lang=ko"]
3rd string      json,text,body,html  ["theme=dark"]
3rd lowercase   json,text,body,html  ["theme=dark"]
3rd array       json,text,body,html  ["theme=dark","lang=ko"]
3rd empty array json,text,body,html  []
```

The method and the letter case made no difference. Whether the earlier `session` cookie survived depended on the argument position. An empty array in the third argument leaves no cookies at all.

The second argument treats arrays differently. With an array, as in `{ 'Set-Cookie': [...] }`, the two cookies are merged into one line. When I received it with curl, it was stored as a single `theme` cookie with the value `dark,lang=ko`. TypeScript 5.9.3 rejects this code in `strict` mode, but it runs if you use `any` or write plain JavaScript. To pass several cookies through the second argument, use an array of `[name, value]` pairs, as in `2nd pairs`.

You can check 4.x with the same file.

```sh
npm install --save-exact hono@4.13.28
node matrix.ts
npm install --save-exact hono@5.0.5
```

On 4.13.28, only the version on the first line changed. I also ran the other experiments in this article on both versions, with the same results.

## Cookies set by middleware

Suppose middleware refreshes the session cookie and a handler adds the theme cookie. The two pieces of code are then in different files, which makes the cause harder to find. `middleware.ts` compares three setups: setting the session cookie before `await next()`, setting it after, and setting it before with Hono's `cors()` in front.

```ts
import { Hono, type MiddlewareHandler } from 'hono'
import { generateCookie, setCookie } from 'hono/cookie'
import { cors } from 'hono/cors'

const theme = generateCookie('theme', 'dark')

const before: MiddlewareHandler = async (c, next) => {
  setCookie(c, 'session', 'abc')
  await next()
}
const after: MiddlewareHandler = async (c, next) => {
  await next()
  setCookie(c, 'session', 'abc')
}

const setups: [string, MiddlewareHandler[]][] = [
  ['before', [before]],
  ['after', [after]],
  ['cors+before', [cors(), before]],
]

for (const [name, handlers] of setups) {
  const app = new Hono()
  app.use(...handlers)
  app.get('/third-arg', (c) => c.json({ ok: true }, 200, { 'Set-Cookie': theme }))
  app.get('/second-arg', (c) => c.json({ ok: true }, { headers: { 'Set-Cookie': theme } }))
  app.get('/raw-response', () => new Response('ok', { headers: { 'Set-Cookie': theme } }))
  app.get('/set-cookie', (c) => {
    setCookie(c, 'theme', 'dark')
    return c.json({ ok: true })
  })

  for (const path of ['/third-arg', '/second-arg', '/raw-response', '/set-cookie']) {
    const cookies = (await app.request(path)).headers.getSetCookie()
    console.log(name.padEnd(12), path.padEnd(14), cookies.map((line) => line.split(';')[0]).join(' | '))
  }
}
```

```sh
node middleware.ts
```

```text
before       /third-arg     theme=dark
before       /second-arg    session=abc | theme=dark
before       /raw-response  theme=dark
before       /set-cookie    session=abc | theme=dark
after        /third-arg     theme=dark | session=abc
after        /second-arg    theme=dark | session=abc
after        /raw-response  theme=dark | session=abc
after        /set-cookie    theme=dark | session=abc
cors+before  /third-arg     session=abc
cors+before  /second-arg    session=abc
cors+before  /raw-response  session=abc
cors+before  /set-cookie    session=abc | theme=dark
```

- **`before`**: the session cookie was lost when the handler used the third argument or `new Response()`.
- **`after`**: the session cookie was added to the finished response, so everything survived.
- **`cors+before`**: the opposite happened, and the handler's theme cookie was lost. The second argument was no exception.

Of these four handlers, only the one using `setCookie()` sent both cookies in all three setups.

`cors()` writes headers to `c.res` before the handler runs. According to the source, once `c.res` exists, `setCookie()` puts its cookies there too. When the handler returns a response and `c.res` already has `Set-Cookie`, Hono removes the returned response's `Set-Cookie` lines and uses the ones from `c.res`. Replacing `cors()` with middleware that only reads `c.res` gave the same result, while `logger()` and `secureHeaders()` did not cause it. Both kinds of loss with `new Response()` are reported in a [separate issue, #4992](https://github.com/honojs/hono/issues/4992), which is also open.

## Which fix to use

`fixes.ts` first sets `session` and `theme=light`, then adds `theme=dark` in four ways. It also shows what happens when the same name is set twice.

```ts
import { Hono, type Context } from 'hono'
import { generateCookie, setCookie } from 'hono/cookie'

const dark = generateCookie('theme', 'dark')

const ways: Record<string, (c: Context) => Response> = {
  setCookie: (c) => {
    setCookie(c, 'theme', 'dark')
    return c.json({ ok: true })
  },
  append: (c) => {
    c.header('Set-Cookie', dark, { append: true })
    return c.json({ ok: true })
  },
  'second arg': (c) => c.json({ ok: true }, { headers: { 'Set-Cookie': dark } }),
  'no append': (c) => {
    c.header('Set-Cookie', dark)
    return c.json({ ok: true })
  },
}

for (const [name, addDark] of Object.entries(ways)) {
  const app = new Hono()
  app.get('/', (c) => {
    setCookie(c, 'session', 'abc')
    setCookie(c, 'theme', 'light')
    return addDark(c)
  })
  const cookies = (await app.request('/')).headers.getSetCookie()
  console.log(name.padEnd(11), cookies.map((line) => line.split(';')[0]).join(' | '))
}
```

```sh
node fixes.ts
```

```text
setCookie   session=abc | theme=light | theme=dark
append      session=abc | theme=light | theme=dark
second arg  session=abc | theme=light | theme=dark
no append   theme=dark
```

Apart from `no append`, the approaches give the same result here, but `cors()` in front separates them. The middle column shows what I got when I applied `cors()` to the login routes in `app.ts`.

| Approach | With `cors()` in front | Watch out for |
| --- | --- | --- |
| **Call `setCookie()` again** | Both sent | Recommended. It adds by default, so there is no option to forget |
| `c.header(..., { append: true })` | Both sent | Without `append`, every earlier cookie is lost |
| `headers` in the second argument | **New cookie lost** | For several cookies, pass an array of `[name, value]` pairs |

If a library hands you a finished cookie string, `append` is the right choice. Otherwise, using `setCookie()` everywhere is simpler.

None of the three removes duplicates with the same name. The `theme` line went out twice, and curl kept `dark`, which came last. The [cookie standard](https://www.rfc-editor.org/rfc/rfc6265#section-4.1.1) advises against sending the same cookie name twice in one response, so decide on the value first and set it once.

## A test that fails when a cookie is missing

`login.test.ts` checks the status code and compares the whole cookie list.

```ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { app } from './app.ts'

const path = process.env.LOGIN_PATH ?? '/login/set-cookie'

test(`${path} sends the session and theme cookies`, async () => {
  const res = await app.request(path, { method: 'POST' })
  assert.equal(res.status, 200)
  const pairs = res.headers.getSetCookie().map((line) => line.split(';')[0])
  // Compare the whole list, so a missing, extra or merged cookie fails.
  assert.deepEqual(pairs.sort(), ['session=new-login', 'theme=dark'])
})
```

```sh
node --test login.test.ts
LOGIN_PATH=/login/third-arg node --test login.test.ts
LOGIN_PATH=/login/no-cookie node --test login.test.ts
```

| Route | Result | Actual cookies |
| --- | --- | --- |
| `/login/set-cookie` | Passes | `session=new-login`, `theme=dark` |
| `/login/third-arg` | Fails | `theme=dark` |
| `/login/no-cookie` | Fails | None |

A response with no cookies fails as well. A loop over the received cookies could pass on an empty list, so the test spells out the list it expects. It looks only at names and values. If attributes such as `HttpOnly` matter to you, also check the lines before `split()` cuts them. In a real app the session value changes every time, so compare the list of names and check that the value is not empty. As shown above, middleware changes the result, so test the app with its middleware registered rather than the handler alone. If `cors()` is limited to specific origins, send a matching `Origin` header in the test too. Without it, the test can miss the lost cookie.

## Find it in your code

```sh
grep -rniE "['\"]set-cookie['\"]" --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules .
```

This command does not pick out only the risky calls. In the lab's `app.ts` it prints three lines, but only the one in `/login/third-arg` loses a cookie. For each line, check whether it is a `c.header()` without `append`, or a header in the second argument, the third argument or `new Response()`. Even if a header passed as an argument works today, switching to `setCookie()` is safer, because adding middleware can change the result.

It also misses some cases. If the headers object is built elsewhere and passed in, you see the line that defines it, not the call. Header names in backticks or assembled from parts, and headers built inside `node_modules`, do not show up at all. For responses that matter, the test above is more reliable.

## What I did not check

I did not run this on Bun, Deno, Cloudflare Workers or in a real browser. The issue says it also reproduces on Bun 1.4.4. To see whether a newer version behaves differently, look at the `3rd` lines from `node matrix.ts` and the `cors+before` lines from `node middleware.ts`.

Delete the folder when you are done.

```sh
cd .. && rm -rf cookie-lab
```
