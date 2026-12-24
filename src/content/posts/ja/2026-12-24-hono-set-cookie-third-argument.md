---
{
  "language": "ja",
  "translationKey": "2026-12-24-hono-set-cookie-third-argument",
  "routeSlug": "2026-12-24-hono-set-cookie-third-argument",
  "title": "Cookie を 1 つ追加したらログイン Cookie が消えた：Hono で Set-Cookie を安全に追加する方法",
  "description": "Hono では、c.json() の第 3 引数で Set-Cookie を渡すと、setCookie() で設定した Cookie がエラーなしに消えます。5.0.5 と 4.13.28 で実際の HTTP レスポンスを比べ、安全な書き方と回帰テストを紹介します。",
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
  "reviewScope": "macOS 27.2.1、Node.js 24.13.0、@hono/node-server 2.1.13、curl で Hono 5.0.5 と 4.13.28 を実行しました。Bun、Deno、Cloudflare Workers と実際のブラウザーでは試していません。",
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

Hono で `setCookie()` を使ってセッション Cookie を設定したあと、`c.json()` の**第 3 引数**で `Set-Cookie` をもう 1 つ渡すと、セッション Cookie がレスポンスから消えます。エラーも警告も出ず、ステータスコードは 200 のままです。第 2 引数で渡せば両方とも送られますが、手前に `cors()` のようなミドルウェアがあると、今度は新しく渡した Cookie のほうが消えます。2026 年 12 月 24 日時点の最新正式版 5.0.5 と、4.x の最新版 4.13.28 で結果は同じでした。

```ts
// theme is a cookie string such as 'theme=dark; Path=/'
setCookie(c, 'session', id)
return c.json({ ok: true }, 200, { 'Set-Cookie': theme }) // the session cookie is dropped
```

**Cookie を追加するときも `setCookie()` を使えば解決します。**

```ts
setCookie(c, 'session', id)
setCookie(c, 'theme', 'dark')
return c.json({ ok: true })
```

該当するのは、`setCookie()` を使いながら、返すレスポンスのヘッダーでも `Set-Cookie` を渡しているコードだけです。`setCookie()` しか使っていなければ、直す必要はありません。

2 つの引数の違いは [Hono の issue #5691](https://github.com/honojs/hono/issues/5691) で報告されていて、まだオープンです。意図した動作かどうかを説明するメンテナーの回答は見つかりませんでした。そのため、この記事ではバグと断定せず、結果の違いと安全な書き方を扱います。

## ヘッダーの置き換えと追加

[Hono](https://hono.dev/) は、Node.js、Bun、Cloudflare Workers などで使える TypeScript の Web フレームワークです。ハンドラーは、リクエストごとに作られる `c`（Context）でヘッダーを準備し、レスポンスを作ります。

レスポンスヘッダーはたいてい 1 つの名前に 1 つの値ですが、`Set-Cookie` は Cookie ごとに 1 行ずつ送ります。[HTTP の標準](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.3)も、このヘッダーは 1 つの値にまとめられないと説明しています。したがって Cookie を追加するときは、既存の行を置き換えるのではなく、新しい行を足す必要があります。Java サーブレットの `setHeader()` と `addHeader()` の違いと同じです。

![ログインリクエストで 2 つの Cookie が処理される流れ。setCookie() が準備済みのヘッダーに session を追加する。その後は theme の追加方法で分かれる。第 3 引数で渡すと既存の Set-Cookie をすべて置き換え、theme だけが残り、レスポンスに session がない。setCookie() をもう一度呼ぶか、c.header() に append オプションを付けると新しい行として追加され、session と theme の両方がレスポンスで送られる。](/assets/img/architecture/2026-12-24-hono-set-cookie-third-argument-ja.svg)

図は、`cors()` のようなミドルウェアがない場合の流れです。第 2 引数はミドルウェアによって結果が変わるため図から省き、あとで説明します。

[Hono 5.0.5 のソース](https://github.com/honojs/hono/blob/v5.0.5/src/context.ts)を見ると、第 2 引数のヘッダーは `set-cookie` だけを `append` で追加しています。第 3 引数は名前を区別せず、文字列なら `set`、配列なら `delete` のあとに `append` します。以下の結果もこれと一致します。

## 実験の準備

Node.js 24、Bash、curl が必要です。Node.js 24 は `.ts` ファイルをそのまま実行できるので、ビルドの手順はありません。結果は macOS 27.2.1、Node.js 24.13.0、`@hono/node-server` 2.1.13 で得たものです。

```sh
mkdir cookie-lab && cd cookie-lab
npm init -y
npm pkg set type=module
npm install --save-exact hono@5.0.5 @hono/node-server@2.1.13
```

`app.ts` には、2 つの Cookie を送ろうとするログイン用のパスが 4 つと、Cookie を送らないパスが 1 つあります。`/me` は、セッション Cookie がなければ 401 を返します。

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

`try-login.sh` は、ログインのレスポンスの Cookie を curl の Cookie 保存用ファイルに入れ、それを使って `/me` を呼び出します。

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

## 実際の HTTP レスポンスと次のリクエスト

1 つのターミナルでサーバーを起動します。

```sh
node server.ts
```

別のターミナルで 2 つのパスを比べます。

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

ログインはどちらも 200 でしたが、1 つ目のレスポンスには `session` の行がないため、次のリクエストは 401 になりました。`/login/second-arg` と `/login/append` の結果は `/login/set-cookie` と同じでした。

必ず未ログインの状態になるわけではありません。クライアントに以前のセッション Cookie があれば、その値がそのまま残ります。

```sh
./try-login.sh /login/third-arg old-login
```

```text
== /login/third-arg (already has session=old-login)
HTTP/1.1 200 OK
set-cookie: theme=dark; Path=/
{"session":"old-login"} <- GET /me 200
```

`/me` は 200 ですが、セッションは新しい値に変わっていません。ログイン済みかどうかだけを確かめるテストでは、このケースを見逃します。確認が終わったら、`Ctrl+C` でサーバーを止めます。

## 引数の位置と値の形を比べる

`matrix.ts` は、4 つのレスポンスメソッドに 8 通りの方法でヘッダーを渡します。結合された文字列では Cookie の数を正確に数えられないため、`headers.getSetCookie()` が返す配列で確認します。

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

メソッドや大文字・小文字による違いはありませんでした。先に設定した `session` が残るかどうかは、引数の位置で決まりました。第 3 引数に空の配列を渡すと、Cookie は 1 つも残りません。

第 2 引数では配列の扱いが異なります。`{ 'Set-Cookie': [...] }` のように配列を渡すと、2 つの Cookie が 1 行にまとめられます。curl で受け取ると、値が `dark,lang=ko` の `theme` という 1 つの Cookie として保存されました。TypeScript 5.9.3 の `strict` の型チェックではこのコードはエラーになりますが、`any` を使った場合や JavaScript で書いた場合はそのまま動きます。第 2 引数で複数渡すには、`2nd pairs` のように `[名前, 値]` のペアの配列を使います。

4.x も同じファイルで確認できます。

```sh
npm install --save-exact hono@4.13.28
node matrix.ts
npm install --save-exact hono@5.0.5
```

4.13.28 で違ったのは、1 行目のバージョンだけでした。この記事のほかの実験も両方のバージョンで実行し、結果は同じでした。

## ミドルウェアが設定した Cookie

ミドルウェアがセッション Cookie を更新し、ハンドラーがテーマ Cookie を追加する構成では、2 つのコードが別々のファイルにあるため、原因がさらに見つけにくくなります。`middleware.ts` で、セッション Cookie を `await next()` の前に設定する場合、後に設定する場合、そして前に設定しつつ手前に Hono の `cors()` を置く場合を比べます。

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

- **`before`**: ハンドラーが第 3 引数や `new Response()` を使うと、セッション Cookie が消えました。
- **`after`**: できあがったレスポンスにセッション Cookie を追加するため、すべて残りました。
- **`cors+before`**: 逆に、ハンドラーが渡したテーマ Cookie が消えました。第 2 引数でも同じです。

4 つのハンドラーのうち、3 つの場合すべてで両方の Cookie を送れたのは、`setCookie()` を使ったものだけです。

`cors()` は、ハンドラーより先に `c.res` にヘッダーを書き込みます。ソースによると、`c.res` が作られたあとは、`setCookie()` もそこに Cookie を追加します。ハンドラーがレスポンスを返したとき、`c.res` に `Set-Cookie` があれば、Hono は返されたレスポンスの `Set-Cookie` を削除し、`c.res` のものに置き換えます。`cors()` の代わりに `c.res` を読むだけのミドルウェアを置いても結果は同じで、`logger()` と `secureHeaders()` では起きませんでした。`new Response()` を返すとどちらか一方の Cookie が消える問題は[別の issue #4992](https://github.com/honojs/hono/issues/4992) で報告されていて、こちらもオープンです。

## どの方法で直すか

`fixes.ts` は、先に `session` と `theme=light` を設定し、そのあと `theme=dark` を 4 通りの方法で追加します。同じ名前を 2 回設定したときの結果もわかります。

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

`no append` を除く 3 つの方法は、ここでは同じ結果ですが、手前に `cors()` を置くと差が出ます。表の中央の列は、`app.ts` のログイン用のパスに `cors()` を適用して確認した結果です。

| 方法 | 手前に `cors()` があるとき | 注意点 |
| --- | --- | --- |
| **`setCookie()` をもう一度呼ぶ** | 両方送られる | 推奨。追加が標準の動作なので、書き忘れるオプションがない |
| `c.header(..., { append: true })` | 両方送られる | `append` を書き忘れると、先の Cookie がすべて消える |
| 第 2 引数の `headers` | **新しい Cookie が消える** | 複数なら `[名前, 値]` のペアの配列で渡す |

生成済みの Cookie 文字列をライブラリから受け取る場合は、`append` が適しています。それ以外は `setCookie()` に統一するほうが簡単です。

3 つの方法はいずれも、同じ名前の Cookie の重複を取り除いてはくれません。`theme` の行は 2 回送られ、curl は後に届いた `dark` を保存しました。[Cookie の標準](https://www.rfc-editor.org/rfc/rfc6265#section-4.1.1)は、1 つのレスポンスに同じ名前の Cookie を 2 回入れないよう勧めているので、先に値を決めて 1 回だけ設定してください。

## Cookie が欠けたら失敗するテスト

`login.test.ts` は、ステータスコードを確認し、Cookie の一覧全体を比べます。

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

| パス | 結果 | 実際の Cookie の一覧 |
| --- | --- | --- |
| `/login/set-cookie` | 成功 | `session=new-login`、`theme=dark` |
| `/login/third-arg` | 失敗 | `theme=dark` |
| `/login/no-cookie` | 失敗 | なし |

Cookie が 1 つもないレスポンスも失敗します。受け取った Cookie だけをループで調べると、一覧が空のときに成功してしまうことがあるため、期待する一覧を直接書きました。このテストが見るのは名前と値だけです。`HttpOnly` などの属性が重要なら、`split()` で切り取る前の行も検査してください。実際のアプリではセッションの値が毎回変わるので、名前の一覧を比べ、値は空でないことを確認します。前述のとおりミドルウェアで結果が変わるため、ハンドラーだけを切り出さず、ミドルウェアを登録したアプリをテストしてください。`cors()` で許可するオリジンを指定している場合は、テストのリクエストにも一致する `Origin` ヘッダーを付けてください。付けないと、Cookie が消えるケースを見逃すことがあります。

## 自分のコードから探す

```sh
grep -rniE "['\"]set-cookie['\"]" --include='*.[jt]s' --include='*.[jt]sx' --include='*.[cm][jt]s' --exclude-dir=node_modules .
```

このコマンドは、危険な呼び出しだけを選び出すわけではありません。実験の `app.ts` では 3 行見つかりますが、Cookie が消えるのは `/login/third-arg` の 1 行だけです。それぞれの行が、`append` のない `c.header()` なのか、第 2 引数・第 3 引数や `new Response()` のヘッダーなのかを確認してください。引数で渡すヘッダーは、今は問題がなくても `setCookie()` に置き換えるほうが安全です。ミドルウェアを追加すると結果が変わる可能性があるためです。

見逃すケースもあります。ヘッダーのオブジェクトを別の場所で作って渡している場合は、定義した行だけが見つかり、呼び出した行は出ません。ヘッダー名をバッククォートで囲んだコードや組み立てたコード、`node_modules` の中で作られたヘッダーは、まったく出てきません。重要なレスポンスは、上のテストで確認するほうが確実です。

## 確認していないこと

Bun、Deno、Cloudflare Workers と実際のブラウザーでは実行していません。issue には Bun 1.4.4 でも再現すると書かれています。新しいバージョンで動作が変わったかどうかは、`node matrix.ts` の `3rd` の行と `node middleware.ts` の `cors+before` の行で確認できます。

実験が終わったらフォルダーを削除します。

```sh
cd .. && rm -rf cookie-lab
```
