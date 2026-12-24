---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-hono-set-cookie-third-argument",
  "routeSlug": "2026-12-24-hono-set-cookie-third-argument",
  "title": "多发一个 cookie，登录 cookie 却不见了：在 Hono 中安全追加 Set-Cookie",
  "description": "在 Hono 中，通过 c.json() 的第三个参数传入 Set-Cookie，会让 setCookie() 设置的 cookie 悄无声息地丢失。本文在 5.0.5 和 4.13.28 上比较真实的 HTTP 响应，并给出安全写法和回归测试。",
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
  "reviewScope": "在 macOS 27.2.1、Node.js 24.13.0、@hono/node-server 2.1.13 和 curl 上运行了 Hono 5.0.5 与 4.13.28。未在 Bun、Deno、Cloudflare Workers 和真实浏览器中测试。",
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

在 Hono 中，先用 `setCookie()` 设置会话 cookie，再通过 `c.json()` 的**第三个参数**多传一个 `Set-Cookie`，会话 cookie 就会从响应中消失。没有报错，也没有警告，状态码仍是 200。改用第二个参数传入时，两个 cookie 都会发出；但如果前面有 `cors()` 这样的中间件，消失的就会是新传入的 cookie。截至 2026 年 12 月 24 日，最新正式版 5.0.5 和 4.x 的最新版 4.13.28 结果相同。

```ts
// theme is a cookie string such as 'theme=dark; Path=/'
setCookie(c, 'session', id)
return c.json({ ok: true }, 200, { 'Set-Cookie': theme }) // the session cookie is dropped
```

**追加 cookie 时也用 `setCookie()` 即可。**

```ts
setCookie(c, 'session', id)
setCookie(c, 'theme', 'dark')
return c.json({ ok: true })
```

只有使用 `setCookie()`，同时又在返回的响应头中传入 `Set-Cookie` 的代码才会受影响。如果只用 `setCookie()`，就不需要修改。

两个参数的差异已在 [Hono issue #5691](https://github.com/honojs/hono/issues/5691) 中报告，目前仍未关闭。我没有找到维护者说明这是否为有意设计的回复，因此本文不把它断定为 bug，只说明结果的差异以及安全的做法。

## 替换响应头与追加响应头

[Hono](https://hono.dev/) 是一个 TypeScript Web 框架，可用于 Node.js、Bun、Cloudflare Workers 等环境。处理函数通过每个请求各自创建的 `c`（Context）准备响应头并生成响应。

响应头通常一个名称对应一个值，而 `Set-Cookie` 是每个 cookie 单独一行。[HTTP 标准](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.3)也指出，这个头无法合并成一个值。所以追加 cookie 时，应该新增一行，而不是替换已有的行。这与 Java Servlet 中 `setHeader()` 和 `addHeader()` 的区别相同。

![登录请求中两个 cookie 的处理过程。setCookie() 把 session 加入准备好的响应头。接下来的结果取决于 theme 的添加方式。通过第三个参数传入时，会替换已有的全部 Set-Cookie，只剩 theme，响应中没有 session。再调用一次 setCookie()，或在 c.header() 中使用 append 选项时，会追加为新的一行，响应同时发出 session 和 theme。](/assets/img/architecture/2026-12-24-hono-set-cookie-third-argument-zh-CN.svg)

图中假设没有 `cors()` 这类中间件。第二个参数的结果取决于中间件，因此没有画进图里，下文会单独说明。

从 [Hono 5.0.5 源码](https://github.com/honojs/hono/blob/v5.0.5/src/context.ts)可以看到，对于第二个参数中的响应头，只有 `set-cookie` 会用 `append` 追加。第三个参数则不区分名称：字符串用 `set`，数组先 `delete` 再 `append`。下面的结果与此一致。

## 准备实验

需要 Node.js 24、Bash 和 curl。Node.js 24 可以直接运行 `.ts` 文件，因此没有构建步骤。以下结果在 macOS 27.2.1、Node.js 24.13.0、`@hono/node-server` 2.1.13 上得到。

```sh
mkdir cookie-lab && cd cookie-lab
npm init -y
npm pkg set type=module
npm install --save-exact hono@5.0.5 @hono/node-server@2.1.13
```

`app.ts` 中有四个尝试发送两个 cookie 的登录路径，以及一个不发送 cookie 的路径。没有会话 cookie 时，`/me` 返回 401。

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

`try-login.sh` 把登录响应中的 cookie 存入 curl 的 cookie 存储文件，再带着它请求 `/me`。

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

## 真实的 HTTP 响应与下一次请求

在一个终端中启动服务器。

```sh
node server.ts
```

在另一个终端中比较两个路径。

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

两次登录都返回 200，但第一个响应中没有 `session` 这一行，所以下一次请求得到 401。`/login/second-arg` 和 `/login/append` 的结果与 `/login/set-cookie` 相同。

用户并不一定会变成未登录状态。如果客户端已有旧的会话 cookie，旧值会原样保留。

```sh
./try-login.sh /login/third-arg old-login
```

```text
== /login/third-arg (already has session=old-login)
HTTP/1.1 200 OK
set-cookie: theme=dark; Path=/
{"session":"old-login"} <- GET /me 200
```

`/me` 返回 200，但会话并没有换成新值。只检查是否已登录的测试会漏掉这种情况。确认完毕后，按 `Ctrl+C` 停止服务器。

## 比较参数位置和值的形式

`matrix.ts` 以八种方式把响应头传给四个响应方法。合并后的字符串无法可靠地统计 cookie 数量，因此用 `headers.getSetCookie()` 返回的数组来判断。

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

响应方法和大小写都不影响结果。先设置的 `session` 能否保留，取决于参数位置。如果在第三个参数中传入空数组，一个 cookie 都不会留下。

第二个参数对数组的处理不同。像 `{ 'Set-Cookie': [...] }` 这样传入数组时，两个 cookie 会合并成一行。用 curl 接收后，它被存为一个值为 `dark,lang=ko` 的 `theme` cookie。TypeScript 5.9.3 的 `strict` 检查会拒绝这段代码，但如果使用 `any` 或直接写 JavaScript，它就会照常运行。要通过第二个参数传多个 cookie，请像 `2nd pairs` 那样使用由 `[名称, 值]` 组成的数组。

4.x 也可以用同一个文件检查。

```sh
npm install --save-exact hono@4.13.28
node matrix.ts
npm install --save-exact hono@5.0.5
```

在 4.13.28 上，只有第一行的版本号不同。本文的其他实验也都在两个版本上运行过，结果相同。

## 中间件设置的 cookie

如果由中间件刷新会话 cookie，再由处理函数添加主题 cookie，两段代码就位于不同的文件中，原因更难找。`middleware.ts` 比较三种情况：在 `await next()` 之前设置会话 cookie、在之后设置，以及在之前设置并把 Hono 的 `cors()` 放在前面。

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

- **`before`**：处理函数使用第三个参数或 `new Response()` 时，会话 cookie 消失。
- **`after`**：会话 cookie 追加到已完成的响应中，所以全部保留。
- **`cors+before`**：情况相反，消失的是处理函数传入的主题 cookie，第二个参数也不例外。

这四个处理函数中，只有使用 `setCookie()` 的那个在三种情况下都发出了两个 cookie。

`cors()` 会在处理函数之前向 `c.res` 写入响应头。从源码看，`c.res` 创建之后，`setCookie()` 也会把 cookie 写到那里。处理函数返回响应时，如果 `c.res` 中已有 `Set-Cookie`，Hono 会删除返回的响应中的 `Set-Cookie`，换成 `c.res` 中的。把 `cors()` 换成只读取 `c.res` 的中间件，结果也一样；`logger()` 和 `secureHeaders()` 则没有出现这种情况。返回 `new Response()` 时的两种丢失情况已在[另一个 issue #4992](https://github.com/honojs/hono/issues/4992) 中报告，同样未关闭。

## 该用哪种方法修复

`fixes.ts` 先设置 `session` 和 `theme=light`，再用四种方式添加 `theme=dark`。从中也能看到同一名称设置两次的结果。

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

除 `no append` 外，三种方法在这里结果相同，但前面加上 `cors()` 后就有了差别。表格中间一列是对 `app.ts` 的登录路径应用 `cors()` 后得到的结果。

| 方法 | 前面有 `cors()` 时 | 注意事项 |
| --- | --- | --- |
| **再调用一次 `setCookie()`** | 两个都发出 | 推荐。默认就是追加，没有会漏写的选项 |
| `c.header(..., { append: true })` | 两个都发出 | 漏写 `append` 时，之前的 cookie 会全部消失 |
| 第二个参数的 `headers` | **新 cookie 消失** | 有多个 cookie 时，传入由 `[名称, 值]` 组成的数组 |

如果从库中拿到的是已经生成好的 cookie 字符串，适合用 `append`。其他情况下，统一使用 `setCookie()` 更简单。

三种方法都不会去掉同名的 cookie。`theme` 这一行发出了两次，curl 保存的是后到的 `dark`。[cookie 标准](https://www.rfc-editor.org/rfc/rfc6265#section-4.1.1)建议不要在一个响应中发送两个同名 cookie，所以请先确定值，再只设置一次。

## 缺少 cookie 就失败的测试

`login.test.ts` 检查状态码，并比较完整的 cookie 列表。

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

| 路径 | 结果 | 实际的 cookie 列表 |
| --- | --- | --- |
| `/login/set-cookie` | 通过 | `session=new-login`、`theme=dark` |
| `/login/third-arg` | 失败 | `theme=dark` |
| `/login/no-cookie` | 失败 | 无 |

一个 cookie 都没有的响应同样会失败。如果只循环检查收到的 cookie，列表为空时可能会通过，所以这里直接写出了期望的列表。这个测试只看名称和值。如果 `HttpOnly` 等属性很重要，还应检查用 `split()` 截断之前的整行内容。真实应用的会话值每次都不同，可以比较名称列表，并确认值不为空。如前所述，中间件会改变结果，因此不要只测试单独的处理函数，而要测试已注册中间件的应用。如果 `cors()` 限定了允许的来源，测试请求还要带上匹配的 `Origin` 头，否则可能漏掉 cookie 丢失的情况。

## 在自己的代码中查找

```sh
grep -rniE "['\"]set-cookie['\"]" --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules .
```

这条命令不会只挑出有风险的调用。在实验的 `app.ts` 中它会输出三行，但丢失 cookie 的只有 `/login/third-arg` 那一行。请逐行确认它是不是没有 `append` 的 `c.header()`，或者是不是第二个参数、第三个参数、`new Response()` 中的响应头。通过参数传入的响应头即使现在没有问题，也建议改用 `setCookie()`，因为增加中间件后结果可能会变。

它也有找不到的情况。如果响应头对象在别处创建后再传入，只会显示定义它的那一行，不会显示调用处。用反引号书写或拼接而成的头名称，以及在 `node_modules` 内部生成的响应头，则完全不会出现。对于重要的响应，用上面的测试确认更可靠。

## 未确认的内容

我没有在 Bun、Deno、Cloudflare Workers 和真实浏览器中运行。issue 中提到 Bun 1.4.4 也能复现。要确认新版本的行为是否有变化，可以查看 `node matrix.ts` 输出中以 `3rd` 开头的行，以及 `node middleware.ts` 输出中以 `cors+before` 开头的行。

实验结束后删除文件夹。

```sh
cd .. && rm -rf cookie-lab
```
