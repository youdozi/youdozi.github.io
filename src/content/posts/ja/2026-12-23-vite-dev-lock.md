---
{
  "language": "ja",
  "translationKey": "2026-12-23-vite-dev-lock",
  "routeSlug": "2026-12-23-vite-dev-lock",
  "title": "AI エージェントが npm run dev を二重に起動するとき：Vite 8.4 のロックで防げること、防げないこと",
  "description": "Vite 8.3.8 と 8.4.5 で dev サーバーを二重に起動して比較し、ロックファイル、kill -9 後の再起動、Git worktree、outDir だけが異なる並列ビルドを実測します。",
  "categories": [
    "util"
  ],
  "tags": [
    "vite",
    "ai-agent",
    "git-worktree",
    "nodejs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T10:05:40+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1（Apple M2）、Node.js 24.13.0 で Vite 8.3.8 と 8.4.5 を実行し、二重起動、ロックファイル、強制終了、モードと worktree の分離、並列ビルドを確認しました。",
  "reviewSources": [
    "https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md",
    "https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts",
    "https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md",
    "https://github.com/vitejs/vite/pull/23624",
    "https://github.com/vitejs/vite/pull/24238"
  ]
}
---

AI エージェントに画面の修正を任せると、すでに動いている開発サーバーに気づかず、`npm run dev` をもう一度実行することがあります。**Vite 8.3.8 は 5174 番ポートで 2 つ目のサーバーを起動しました。一方、8.4.5 は既存サーバーの URL と PID を表示し、終了コード 1 で終了しました。** ただし、2 つのコマンドをほぼ同時に始めると、8.4.5 でも両方が起動しました。出力先だけが異なる並列ビルドは、開始間隔によってブロックされました。

Vite はフロントエンドの開発サーバー兼ビルドツールです。二重起動の検出は [8.4 で追加](https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md)されました。[導入時の PR](https://github.com/vitejs/vite/pull/23624) は、エージェントが起動済みのサーバーを再び立ち上げる問題を最初の動機に挙げています。

以下は、2026 年 12 月 23 日に macOS 27.2.1（Apple M2）、Node.js 24.13.0、npm 11.6.2 で実際に実行した結果です。ソースやドキュメントだけで確認した内容は、その旨を記しています。

## 同じサーバーを 2 回起動して比べる

空のディレクトリに最小構成のプロジェクトを作ります。この記事のコマンドは macOS または Linux の bash・zsh を前提としています。

```sh
mkdir vite-lock-lab && cd vite-lock-lab
mkdir src
cat > package.json <<'EOF'
{
  "name": "vite-lock-lab",
  "private": true,
  "type": "module",
  "scripts": { "dev": "vite", "build": "vite build" },
  "devDependencies": { "vite": "8.4.5" }
}
EOF
echo '<!doctype html><script type="module" src="/src/main.js"></script>' > index.html
echo 'document.body.append("hello")' > src/main.js
npm install
```

1 つ目のターミナルで `npm run dev` を実行したまま、同じディレクトリで開いた 2 つ目のターミナルからもう一度実行します。

```sh
npm run dev; echo "exit=$?"
```

8.4.5 では、2 つ目のターミナルに次のように出力されました。スタックトレースは省略しています。

```text
error when starting dev server:
  Plugin: vite:command-lock
  Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 19782).
  Pass --bypass-lock to bypass this check.
exit=1
```

`package.json` のバージョンを `8.3.8` に変えてインストールし直し、同じ手順を実行すると結果が変わります。

| バージョン | 2 回目の `npm run dev` | ポート | ロックファイル |
| --- | --- | --- | --- |
| 8.3.8 | `Port 5173 is in use, trying another one...` を出力して実行を継続 | 5173、5174 | なし |
| 8.4.5 | `Found another Vite dev process...` を出力して終了コード 1 | 5173 | あり |

8.4.5 では `--port 5190` を付けても同じようにブロックされました。ポートの競合ではなく、プロジェクトの二重起動を調べているためです。

## ロックファイルの中身

サーバーの実行中は、`node_modules/.vite/lock/` に JSON ファイルが 1 つ作られます。

```sh
cat node_modules/.vite/lock/*.json
```

```json
{
  "command": "dev",
  "root": "/tmp/vite-lock-lab",
  "configFile": null,
  "mode": "development",
  "pid": 19782,
  "startTime": "darwin:Wed Dec 23 00:49:57 2026",
  "urls": {
    "local": [
      "http://localhost:5173/"
    ],
    "network": []
  }
}
```

`root` は例示用のパスに短縮しています。`startTime` は UTC でした。[CLI ドキュメント](https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md)によると、このファイルは `cacheDir` 配下の `lock` ディレクトリに作られ、コマンド、プロジェクトルート、設定ファイル、モードが同じプロセスが動いていれば Vite は終了します。次の図は、[8.4.5 のソース](https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts)にある判定順序を、macOS で同じユーザーが実行した場合に絞ってまとめたものです。形式が不正なロックや、他のユーザーのプロセスを扱う分岐は省いています。

![ロックファイルごとに、PID のプロセスが終了していれば削除し、コマンド・ルート・設定・モードが異なればそのまま残す。同じコマンドならプロセスの開始時刻を比べ、異なれば削除し、一致すれば URL と PID を出力して終了コード 1 で終わる。ブロックするロックがなければ、自分のロックを書いて実行を続ける。](/assets/img/architecture/2026-12-23-vite-dev-lock-ja.svg)

## kill -9 で残ったロックは消さなくてよい

`npm run dev` ではなく、Vite のプロセスに直接シグナルを送った結果です。

| シグナル | 終了直後のロックファイル | 次回の起動 |
| --- | --- | --- |
| `SIGINT`（Ctrl+C）、`SIGTERM` | 削除される | 正常 |
| `SIGKILL`（`kill -9`） | 残る | 残ったロックを削除し、5173 で正常に起動 |

動作中の別プロセスの PID と誤った開始時刻を書いた偽のロックも、Vite が削除して正常に起動しました。OS が PID を再利用しても、ロックが永久に残って起動を妨げないようにする処理です。

実際に問題になったのは、**親の `npm` だけを強制終了した場合**です。`npm` に `SIGTERM` を送ると Vite も一緒に終了しましたが、`SIGKILL` では Vite が孤児プロセスとして残り、5173 で応答し続けました。この状態で再び起動するとロックのエラーになります。原因はロックファイルではなく動作中のサーバーなので、エラーに表示された PID を確認します。

## モードや worktree が違えば同時に動く

| 1 つ目のサーバーの起動中に実行したもの | 結果 |
| --- | --- |
| `vite --mode staging` | 5174 で起動、ロックファイルは 2 つ |
| `vite --mode staging` をもう一度 | 5174 のサーバーの PID を表示して終了コード 1 |
| `vite build` | 正常に完了 |
| 別の Git worktree で `vite` | 5174 で起動、ロックファイルは worktree ごとに 1 つ |
| `vite --bypass-lock` | 5174 で起動、自分のロックは作らない |
| `createServer()` を呼ぶ Node.js スクリプト | 5174 で起動、自分のロックは作らない |

最後の行は、JavaScript API で Vite を起動するツールにはこの保護が働かない可能性があることを示しています。ソースでも、ロックを組み込むのは CLI のエントリーポイントだけです。

モードを変えたり `--bypass-lock` を使ったりすると、`Re-optimizing dependencies because vite config has changed` も出力されました。2 つのサーバーが同じ `node_modules/.vite` キャッシュを使うためです。シンボリックリンクで `node_modules` を共有した worktree でも同じメッセージが出ました。worktree を長時間並行して使うなら、それぞれで `npm ci` を実行し、キャッシュも分けるほうが安全です。

## ほぼ同時に起動するとすり抜ける

Vite は既存のロックを調べてから、自分のロックを書きます。2 つのプロセスがどちらも書き込む前に調べると、互いを検出できません。2 つの dev サーバーの開始間隔を変え、10 回ずつ測定しました。

| 開始間隔 | 両方が起動 | 2 つ目をブロック |
| --- | --- | --- |
| 0ms | 10 | 0 |
| 50ms | 0 | 10 |
| 100ms | 0 | 10 |
| 200ms | 0 | 10 |

複数のエージェントを一斉に起動する環境では、ロックだけに頼れません。この境界はマシンの速度や負荷によって変わります。

## outDir だけが異なる並列ビルドもブロックされる

判定条件に出力先が含まれないため、`dist/a` と `dist/b` に分けたビルドも同じ処理とみなされます。小さなプロジェクトではビルドがすぐ終わって重ならないので、`vite.config.js` に 500ms の遅延を入れて再現します。

```js
import { defineConfig } from 'vite'

export default defineConfig({
  cacheDir: process.env.VITE_CACHE_DIR ?? 'node_modules/.vite',
  plugins: [{
    name: 'slow-build',
    apply: 'build',
    async buildStart() {
      await new Promise((resolve) => setTimeout(resolve, 500))
    },
  }],
})
```

次の内容を `parallel.sh` として保存し、`bash parallel.sh 0.1` を実行します。引数は開始間隔（秒）です。

```bash
gap=${1:-0.1}
ok=0
blocked=0
for i in $(seq 10); do
  ./node_modules/.bin/vite build --outDir dist/a > a.log 2>&1 &
  first=$!
  sleep "$gap"
  ./node_modules/.bin/vite build --outDir dist/b > b.log 2>&1
  second_code=$?
  wait "$first"
  first_code=$?
  if [ "$first_code" -eq 0 ] && [ "$second_code" -eq 0 ]; then
    ok=$((ok + 1))
  elif grep -q 'Found another Vite build' a.log b.log; then
    blocked=$((blocked + 1))
  fi
done
echo "gap=${gap}s ok=$ok blocked=$blocked"
```

別の測定スクリプトで、各条件を 15 回ずつ実行しました。React SSR の例は、遅延を入れずにクライアントとサーバーのバンドルを作るもので、1 回のビルドは約 130ms でした。

| 対象 | 開始間隔 | 両方成功 | 片方をブロック |
| --- | --- | --- | --- |
| 500ms 遅延、8.4.5 | 0ms | 15 | 0 |
| 500ms 遅延、8.4.5 | 50ms、100ms、200ms | 各 0 | 各 15 |
| 500ms 遅延、8.3.8 | 200ms | 15 | 0 |
| React SSR、8.4.5 | 50ms | 0 | 15 |
| React SSR、8.4.5 | 100ms | 15 | 0 |

ロックができる前に始めるか、最初のビルドが終わった後に始めれば通ります。その間に始めるとブロックされます。CI では、同じスクリプトが日によって成功したり失敗したりする形で現れる可能性があります。

これを修正する [PR #24238](https://github.com/vitejs/vite/pull/24238) は、比較条件に `outDir` を加えるものです。12 月 23 日の確認時点では、マージされずオープンのままでした。PR の作成者は、`run-p` で実行した React SSR アプリが 8.4.0 で 10 回中 8 回失敗したと報告しています。この記事の環境では、遅延なしのビルドと 500ms 遅延のビルドを `run-p` で 15 回ずつ実行しましたが、一度も失敗しませんでした。再現できたのは、開始間隔を自分で空けたときだけです。

## 状況別の対処

**すでに動いていれば再利用します。** エラーに表示された URL が応答するなら、新しく起動する理由はありません。次は、プロジェクトの `AGENTS.md` や `CLAUDE.md` に書ける指示の例です。エージェントがこの指示をどの程度守るかは測定していません。

```md
- `npm run dev` が `Found another Vite dev process` で終了したら、表示された URL のサーバーを再利用する。
- `--bypass-lock` を付けたり、ロックファイルを削除したりして回避しない。
- 自分が起動していないサーバーは、終了する前にユーザーに確認する。
```

**終了する必要があれば、PID を確認して `SIGTERM` を送ります。** `19782` はエラーに表示された PID に置き換えます。2 つ目のコマンドはプロセスの作業ディレクトリを表示するので、別プロジェクトのサーバーを誤って止めるのを防げます。`pkill node` は無関係なプロセスまで終了させるおそれがあります。

```sh
ps -o pid,lstart,command -p 19782
lsof -a -p 19782 -d cwd
kill 19782
```

**開発作業を分けるなら worktree を使います。** ルートパスと `node_modules` をまとめて分離できます。作業ツリーの作成と片付けは [Orca Worktree 実践](/ja/posts/2026-12-17-orca-worktree-spring-boot/)で扱いました。

**複数のビルドは、順番に実行するのが最も簡単です。** どうしても並列にする必要があり、出力先が異なる場合は、ビルドごとに `cacheDir` を分けるか、`--bypass-lock` を付けます。100ms 間隔では、どちらの方法も 8 回中 8 回成功しました。出力先が同じビルドに `--bypass-lock` を使うと、互いのファイルを上書きするおそれがあるので避けてください。

```sh
VITE_CACHE_DIR=node_modules/.vite-a ./node_modules/.bin/vite build --outDir dist/a &
VITE_CACHE_DIR=node_modules/.vite-b ./node_modules/.bin/vite build --outDir dist/b &
wait
```

Windows、Linux、コンテナ、実際のエージェントによる同時作業は、今回は確認していません。
