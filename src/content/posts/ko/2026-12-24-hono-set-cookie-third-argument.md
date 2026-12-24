---
{
  "language": "ko",
  "translationKey": "2026-12-24-hono-set-cookie-third-argument",
  "routeSlug": "2026-12-24-hono-set-cookie-third-argument",
  "title": "쿠키를 하나 더 보냈더니 로그인 쿠키가 사라졌다: Hono에서 Set-Cookie를 안전하게 추가하는 법",
  "description": "Hono에서 setCookie()로 넣은 쿠키는 c.json()의 세 번째 인자로 Set-Cookie를 넘기면 오류 없이 사라집니다. 5.0.5와 4.13.28에서 실제 HTTP 응답을 비교하고, 안전한 작성법과 회귀 테스트를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1, Node.js 24.13.0, @hono/node-server 2.1.13, curl에서 Hono 5.0.5와 4.13.28을 실행했습니다. Bun, Deno, Cloudflare Workers와 실제 브라우저에서는 시험하지 않았습니다.",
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

Hono에서 `setCookie()`로 세션 쿠키를 넣은 뒤 `c.json()`의 **세 번째 인자**로 `Set-Cookie`를 하나 더 넘기면, 세션 쿠키가 응답에서 사라집니다. 오류도 경고도 없고 상태 코드는 200입니다. 두 번째 인자로 넘기면 둘 다 나가지만, 앞에 `cors()` 같은 미들웨어가 있으면 이번에는 새로 넘긴 쿠키가 사라집니다. 2026년 12월 24일 기준 최신 정식판인 5.0.5와 4.x의 최신판 4.13.28에서 결과가 같았습니다.

```ts
// theme is a cookie string such as 'theme=dark; Path=/'
setCookie(c, 'session', id)
return c.json({ ok: true }, 200, { 'Set-Cookie': theme }) // the session cookie is dropped
```

**쿠키를 추가할 때도 `setCookie()`를 쓰면 됩니다.**

```ts
setCookie(c, 'session', id)
setCookie(c, 'theme', 'dark')
return c.json({ ok: true })
```

`setCookie()`를 쓰면서, 반환하는 응답의 헤더로도 `Set-Cookie`를 넘기는 코드만 해당합니다. `setCookie()`만 쓰고 있다면 고칠 것이 없습니다.

두 인자의 차이는 [Hono 이슈 #5691](https://github.com/honojs/hono/issues/5691)에 보고돼 있고 아직 열려 있습니다. 의도한 동작인지 밝힌 관리자 답변은 찾지 못했습니다. 그래서 이 글은 버그로 단정하지 않고 결과의 차이와 안전한 작성법을 다룹니다.

## 헤더를 바꾸는 방식과 더하는 방식

[Hono](https://hono.dev/)는 Node.js, Bun, Cloudflare Workers 등에서 쓰는 TypeScript 웹 프레임워크입니다. 핸들러는 요청마다 만들어지는 `c`(Context)로 헤더를 준비하고 응답을 만듭니다.

응답 헤더는 대개 이름 하나에 값 하나지만 `Set-Cookie`는 쿠키마다 한 줄씩 보냅니다. [HTTP 표준](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.3)도 이 헤더는 한 값으로 합칠 수 없다고 설명합니다. 그래서 쿠키를 추가할 때는 기존 줄을 바꾸지 말고 새 줄을 더해야 합니다. Java 서블릿의 `setHeader()`와 `addHeader()` 차이와 같습니다.

![로그인 요청에서 두 쿠키가 처리되는 흐름. setCookie()가 준비된 헤더에 session을 추가한다. 이어서 theme을 추가하는 방법에 따라 갈린다. 세 번째 인자로 넘기면 기존 Set-Cookie를 모두 바꿔 theme만 남고, 응답에 session이 없다. setCookie()를 한 번 더 부르거나 c.header()에 append 옵션을 주면 새 줄로 더해져 session과 theme이 모두 응답에 나간다.](/assets/img/architecture/2026-12-24-hono-set-cookie-third-argument-ko.svg)

그림은 `cors()` 같은 미들웨어가 없는 경우입니다. 두 번째 인자는 미들웨어에 따라 결과가 달라져 그림에서 뺐고, 아래에서 따로 다룹니다.

[Hono 5.0.5 소스](https://github.com/honojs/hono/blob/v5.0.5/src/context.ts)를 보면 두 번째 인자의 헤더는 `set-cookie`만 골라 `append`합니다. 세 번째 인자는 이름을 가리지 않고 문자열이면 `set`, 배열이면 `delete` 후 `append`합니다. 아래 결과도 이와 일치합니다.

## 실습 준비

Node.js 24, Bash, curl이 필요합니다. Node.js 24는 `.ts` 파일을 바로 실행하므로 빌드 단계가 없습니다. 결과는 macOS 27.2.1, Node.js 24.13.0, `@hono/node-server` 2.1.13에서 얻었습니다.

```sh
mkdir cookie-lab && cd cookie-lab
npm init -y
npm pkg set type=module
npm install --save-exact hono@5.0.5 @hono/node-server@2.1.13
```

`app.ts`에는 두 쿠키를 보내려는 네 가지 로그인 경로와, 쿠키를 보내지 않는 경로 하나가 있습니다. `/me`는 세션 쿠키가 없으면 401을 돌려줍니다.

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

`try-login.sh`는 로그인 응답의 쿠키를 curl의 쿠키 저장소에 넣고, 그 저장소로 `/me`를 호출합니다.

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

## 실제 HTTP 응답과 다음 요청

터미널 하나에서 서버를 띄웁니다.

```sh
node server.ts
```

다른 터미널에서 두 경로를 비교합니다.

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

로그인은 200으로 끝났지만 첫 번째 경로에는 `session` 줄이 없어 다음 요청이 401을 받았습니다. `/login/second-arg`와 `/login/append`의 결과는 `/login/set-cookie`와 같았습니다.

항상 로그아웃 상태가 되는 것은 아닙니다. 클라이언트에 이전 세션 쿠키가 있으면 그 값이 그대로 남습니다.

```sh
./try-login.sh /login/third-arg old-login
```

```text
== /login/third-arg (already has session=old-login)
HTTP/1.1 200 OK
set-cookie: theme=dark; Path=/
{"session":"old-login"} <- GET /me 200
```

`/me`는 200이지만 세션이 새 값으로 바뀌지 않았습니다. 로그인 여부만 확인하는 테스트는 이 경우를 놓칩니다. 확인을 마쳤으면 서버를 `Ctrl+C`로 종료합니다.

## 인자 위치와 값의 형태 비교

`matrix.ts`는 네 응답 메서드에 여덟 가지 방식으로 헤더를 넘깁니다. 합쳐진 문자열로는 쿠키 수를 정확히 셀 수 없으므로 `headers.getSetCookie()`가 돌려주는 배열로 확인합니다.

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

메서드와 대소문자는 결과를 바꾸지 않았습니다. 먼저 넣은 `session`이 남는지는 인자 위치에 달려 있었습니다. 세 번째 인자에 빈 배열을 넘기면 쿠키가 하나도 남지 않습니다.

두 번째 인자는 배열을 다르게 처리합니다. `{ 'Set-Cookie': [...] }`처럼 배열을 넣으면 두 쿠키가 한 줄로 합쳐집니다. curl로 받아 보니 값이 `dark,lang=ko`인 `theme` 쿠키 하나로 저장됐습니다. TypeScript 5.9.3의 `strict` 검사는 이 코드를 거부했지만 `any`를 쓰거나 JavaScript로 작성하면 그대로 실행됩니다. 두 번째 인자로 여러 개를 넘기려면 `2nd pairs`처럼 `[이름, 값]` 쌍의 배열을 씁니다.

4.x도 같은 파일로 확인할 수 있습니다.

```sh
npm install --save-exact hono@4.13.28
node matrix.ts
npm install --save-exact hono@5.0.5
```

4.13.28에서는 첫 줄의 버전만 달랐습니다. 이 글의 다른 실습도 두 버전에서 모두 실행했고 결과가 같았습니다.

## 미들웨어가 넣은 쿠키

세션 쿠키를 미들웨어에서 갱신하고 핸들러가 테마 쿠키를 붙이는 구조라면, 두 코드가 서로 다른 파일에 있어 원인을 찾기 더 어렵습니다. `middleware.ts`로 세션 쿠키를 `await next()` 전과 후에 넣는 경우, 그리고 전에 넣으면서 Hono의 `cors()`를 앞에 둔 경우를 비교합니다.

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

- **`before`**: 핸들러가 세 번째 인자나 `new Response()`를 쓰면 세션 쿠키가 사라졌습니다.
- **`after`**: 완성된 응답에 세션 쿠키를 더하므로 모두 남았습니다.
- **`cors+before`**: 반대로 핸들러가 넘긴 테마 쿠키가 사라졌습니다. 두 번째 인자도 마찬가지입니다.

네 핸들러 가운데 세 경우 모두 두 쿠키를 보낸 것은 `setCookie()`를 쓴 핸들러뿐입니다.

`cors()`는 핸들러보다 먼저 `c.res`에 헤더를 씁니다. 소스를 보면 이렇게 `c.res`가 만들어진 뒤에는 `setCookie()`도 거기에 쿠키를 넣습니다. 핸들러가 응답을 반환할 때 `c.res`에 `Set-Cookie`가 있으면, Hono는 반환된 응답의 `Set-Cookie`를 지우고 `c.res`의 것으로 채웁니다. `cors()` 대신 `c.res`를 읽기만 하는 미들웨어를 둬도 결과가 같았고, `logger()`와 `secureHeaders()`에서는 이런 일이 없었습니다. `new Response()`를 반환할 때 어느 한쪽 쿠키가 사라지는 문제는 [별도 이슈 #4992](https://github.com/honojs/hono/issues/4992)에 보고돼 있고 역시 열려 있습니다.

## 어떤 방법으로 고칠까

`fixes.ts`는 `session`과 `theme=light`를 먼저 넣은 뒤, `theme=dark`를 네 가지 방법으로 추가합니다. 같은 이름을 두 번 넣었을 때의 결과도 함께 볼 수 있습니다.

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

`no append`를 뺀 세 방법은 여기서 결과가 같지만, `cors()`를 앞에 두면 갈립니다. 표의 가운데 열은 `app.ts`의 로그인 경로에 `cors()`를 적용해 확인한 결과입니다.

| 방법 | `cors()`가 앞에 있을 때 | 주의할 점 |
| --- | --- | --- |
| **`setCookie()`를 한 번 더 호출** | 둘 다 나감 | 권장. 더하는 동작이 기본이라 빠뜨릴 옵션이 없음 |
| `c.header(..., { append: true })` | 둘 다 나감 | `append`를 빠뜨리면 앞의 쿠키가 모두 사라짐 |
| 두 번째 인자의 `headers` | **새 쿠키가 사라짐** | 여러 개면 `[이름, 값]` 쌍의 배열로 전달 |

이미 만들어진 쿠키 문자열을 라이브러리에서 받는 경우에는 `append`가 맞습니다. 그 외에는 `setCookie()`로 통일하는 편이 단순합니다.

세 방법 모두 이름이 같은 쿠키의 중복을 없애 주지는 않습니다. `theme` 줄이 두 번 나갔고, curl은 나중에 온 `dark`를 저장했습니다. [쿠키 표준](https://www.rfc-editor.org/rfc/rfc6265#section-4.1.1)은 한 응답에 같은 이름의 쿠키를 두 번 넣지 말라고 권하므로, 값을 먼저 정하고 한 번만 넣으세요.

## 쿠키가 빠지면 실패하는 테스트

`login.test.ts`는 상태 코드와 함께 쿠키 목록 전체를 비교합니다.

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

| 경로 | 결과 | 실제 쿠키 목록 |
| --- | --- | --- |
| `/login/set-cookie` | 통과 | `session=new-login`, `theme=dark` |
| `/login/third-arg` | 실패 | `theme=dark` |
| `/login/no-cookie` | 실패 | 없음 |

쿠키가 하나도 없는 응답도 실패합니다. 받은 쿠키만 반복문으로 검사하면 목록이 비었을 때 통과할 수 있으므로 기대하는 목록을 직접 적었습니다. 이 테스트는 이름과 값만 봅니다. `HttpOnly` 같은 속성이 중요하면 `split()`으로 자르기 전의 줄도 검사하세요. 실제 앱의 세션 값은 매번 다르므로 이름 목록을 비교하고 값은 비어 있지 않은지 확인하면 됩니다. 앞에서 봤듯이 미들웨어가 결과를 바꾸므로, 핸들러만 떼어 내지 말고 미들웨어까지 등록한 앱을 테스트하세요. `cors()`에 허용할 출처를 지정했다면 요청에 그 `Origin` 헤더도 넣으세요. 헤더가 없으면 쿠키가 사라지는 경우를 놓칠 수 있습니다.

## 내 코드에서 찾기

```sh
grep -rniE "['\"]set-cookie['\"]" --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules .
```

이 명령은 위험한 호출만 골라내지 않습니다. 실습의 `app.ts`에서는 세 줄이 나오지만 쿠키가 사라지는 곳은 `/login/third-arg` 한 줄입니다. 각 줄이 `append` 없는 `c.header()`인지, 두 번째·세 번째 인자나 `new Response()`의 헤더인지 확인하세요. 인자로 넘기는 헤더는 지금 문제가 없어도 `setCookie()`로 바꾸는 편이 안전합니다. 미들웨어가 추가되면 결과가 달라질 수 있기 때문입니다.

놓치는 경우도 있습니다. 헤더 객체를 다른 곳에서 만들어 넘기면 정의한 줄만 나오고 호출한 줄은 나오지 않습니다. 헤더 이름을 백틱으로 감싸거나 조합한 코드, `node_modules` 안에서 만든 헤더는 아예 나오지 않습니다. 중요한 응답은 위 테스트로 확인하는 편이 확실합니다.

## 확인하지 못한 것

Bun, Deno, Cloudflare Workers와 실제 브라우저에서는 실행하지 않았습니다. 이슈에는 Bun 1.4.4에서도 재현된다고 적혀 있습니다. 새 버전에서 동작이 바뀌었는지는 `node matrix.ts`의 `3rd` 줄과 `node middleware.ts`의 `cors+before` 줄로 확인할 수 있습니다.

실습이 끝나면 폴더를 지웁니다.

```sh
cd .. && rm -rf cookie-lab
```
