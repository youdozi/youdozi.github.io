---
{
  "language": "zh-CN",
  "translationKey": "2026-12-23-vite-dev-lock",
  "routeSlug": "2026-12-23-vite-dev-lock",
  "title": "AI 智能体又执行了一次 npm run dev：Vite 8.4 的锁能拦住什么，拦不住什么",
  "description": "在 Vite 8.3.8 和 8.4.5 上重复启动 dev 服务器，实测锁文件、kill -9 后重启、Git worktree，以及仅 outDir 不同的并行构建。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）、Node.js 24.13.0 上运行 Vite 8.3.8 和 8.4.5，验证了重复启动、锁文件、强制终止、模式与 worktree 隔离以及并行构建。",
  "reviewSources": [
    "https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md",
    "https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts",
    "https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md",
    "https://github.com/vitejs/vite/pull/23624",
    "https://github.com/vitejs/vite/pull/24238"
  ]
}
---

让 AI 智能体修改页面时，它可能没发现开发服务器已经在运行，又执行一次 `npm run dev`。**Vite 8.3.8 会在 5174 端口启动第二个服务器；8.4.5 则输出现有服务器的 URL 和 PID，并以退出码 1 结束。** 不过，如果两条命令几乎同时启动，8.4.5 也会让两个服务器都跑起来。仅输出目录不同的并行构建是否被拦截，则取决于启动间隔。

Vite 是前端开发服务器和构建工具。重复进程检测是在 [8.4 中加入](https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md)的。[引入该功能的 PR](https://github.com/vitejs/vite/pull/23624) 提到，最初的动机就是智能体会在服务器已运行时再次启动它。

以下结果均为 2026 年 12 月 23 日在 macOS 27.2.1（Apple M2）、Node.js 24.13.0、npm 11.6.2 上实际运行所得。仅通过源码或文档确认的内容会另行说明。

## 把同一个服务器启动两次

在空目录中创建一个最小项目。本文命令适用于 macOS 或 Linux 上的 bash 和 zsh。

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

在第一个终端中保持 `npm run dev` 运行，然后在同一目录的第二个终端中再次执行。

```sh
npm run dev; echo "exit=$?"
```

以下是 8.4.5 在第二个终端中的输出，省略了堆栈跟踪。

```text
error when starting dev server:
  Plugin: vite:command-lock
  Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 19782).
  Pass --bypass-lock to bypass this check.
exit=1
```

把 `package.json` 中的版本改为 `8.3.8`，重新安装后按同样的步骤执行，结果就不同了。

| 版本 | 第二次 `npm run dev` | 端口 | 锁文件 |
| --- | --- | --- | --- |
| 8.3.8 | 输出 `Port 5173 is in use, trying another one...` 后继续运行 | 5173、5174 | 无 |
| 8.4.5 | 输出 `Found another Vite dev process...` 后以退出码 1 结束 | 5173 | 有 |

在 8.4.5 上，即使加上 `--port 5190`，也同样会被拦截。因为它检查的是项目是否重复运行，而不是端口是否冲突。

## 锁文件里有什么

服务器运行期间，`node_modules/.vite/lock/` 中会生成一个 JSON 文件。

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

这里的 `root` 已缩短为示例路径，`startTime` 使用的是 UTC。根据 [CLI 文档](https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md)，该文件创建在 `cacheDir` 下的 `lock` 目录中；如果命令、项目根目录、配置文件和模式都相同的进程仍在运行，Vite 就会退出。下图概括了 [8.4.5 源码](https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts)中的判断顺序，仅针对 macOS 上由同一用户运行的情况，省略了处理格式错误的锁和其他用户进程的分支。

![逐个检查锁文件：PID 对应的进程已结束则删除锁；命令、根目录、配置或模式不同则保留。命令相同时比较进程启动时间，不一致则删除锁，一致则输出 URL 和 PID，并以退出码 1 结束。没有锁拦截时，写入自己的锁并继续运行。](/assets/img/architecture/2026-12-23-vite-dev-lock-zh-CN.svg)

## kill -9 留下的锁不用手动删除

以下是直接向 Vite 进程（而不是 `npm run dev`）发送信号的结果。

| 信号 | 刚结束时的锁文件 | 再次启动 |
| --- | --- | --- |
| `SIGINT`（Ctrl+C）、`SIGTERM` | 已删除 | 正常 |
| `SIGKILL`（`kill -9`） | 仍保留 | 清除残留的锁，在 5173 正常运行 |

我还放入了一个伪造的锁，其中写的是另一个存活进程的 PID 和错误的启动时间。Vite 同样将其删除并正常启动。这项检查可以避免操作系统复用 PID 后，锁一直挡住启动。

真正造成麻烦的是**只强制终止父进程 `npm`**。向 `npm` 发送 `SIGTERM` 时，Vite 会一起结束；发送 `SIGKILL` 时，Vite 却成了孤儿进程，继续在 5173 提供服务。此时再次启动就会出现锁错误。原因是服务器仍在运行，而不是锁文件本身，因此应检查错误信息中的 PID。

## 模式或 worktree 不同，就能同时运行

| 第一个服务器运行时执行的操作 | 结果 |
| --- | --- |
| `vite --mode staging` | 在 5174 运行，共有 2 个锁文件 |
| 再执行一次 `vite --mode staging` | 输出 5174 服务器的 PID，以退出码 1 结束 |
| `vite build` | 正常完成 |
| 在另一个 Git worktree 中执行 `vite` | 在 5174 运行，每个 worktree 各有 1 个锁文件 |
| `vite --bypass-lock` | 在 5174 运行，不创建自己的锁 |
| 调用 `createServer()` 的 Node.js 脚本 | 在 5174 运行，不创建自己的锁 |

最后一行说明，通过 JavaScript API 启动 Vite 的工具可能不受这项保护。源码也显示，只有 CLI 入口会加上锁。

切换模式或使用 `--bypass-lock` 时，还会输出 `Re-optimizing dependencies because vite config has changed`，因为两个服务器共用 `node_modules/.vite` 缓存。通过符号链接共享 `node_modules` 的 worktree 也出现了同样的消息。如果要长时间并行使用多个 worktree，更稳妥的做法是在每个 worktree 中分别运行 `npm ci`，把缓存也隔离开。

## 几乎同时启动就会漏过

Vite 会先扫描已有的锁，再写入自己的锁。如果两个进程都在对方写入之前完成扫描，就互相看不到。我改变两个 dev 服务器的启动间隔，每种情况各测了 10 次。

| 启动间隔 | 两个都运行 | 第二个被拦截 |
| --- | --- | --- |
| 0ms | 10 | 0 |
| 50ms | 0 | 10 |
| 100ms | 0 | 10 |
| 200ms | 0 | 10 |

如果会同时启动多个智能体，就不能只依赖这个锁。具体的时间边界会随机器速度和负载而变化。

## 仅 outDir 不同的并行构建也会被拦截

判断条件不包含输出目录，因此分别写入 `dist/a` 和 `dist/b` 的构建也会被视为同一个任务。小项目很快就能构建完，两次构建不会重叠，所以这里在 `vite.config.js` 中加入 500ms 延迟来复现。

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

将以下内容保存为 `parallel.sh`，然后运行 `bash parallel.sh 0.1`。参数是启动间隔，单位为秒。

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

我用另一个测量脚本将每种条件各运行了 15 次。React SSR 示例不加延迟，分别构建客户端和服务端产物，单次构建约需 130ms。

| 对象 | 启动间隔 | 两个都成功 | 其中一个被拦截 |
| --- | --- | --- | --- |
| 500ms 延迟，8.4.5 | 0ms | 15 | 0 |
| 500ms 延迟，8.4.5 | 50ms、100ms、200ms | 各 0 | 各 15 |
| 500ms 延迟，8.3.8 | 200ms | 15 | 0 |
| React SSR，8.4.5 | 50ms | 0 | 15 |
| React SSR，8.4.5 | 100ms | 15 | 0 |

在锁出现之前启动，或在第一个构建结束后启动，都能通过；在这两者之间启动则会被拦截。在 CI 中，这可能表现为同一个脚本时而成功、时而失败。

用于修复此问题的 [PR #24238](https://github.com/vitejs/vite/pull/24238) 会把 `outDir` 加入比较条件。截至 12 月 23 日查看时，它仍处于打开状态，尚未合并。PR 作者称，用 `run-p` 运行的 React SSR 应用在 8.4.0 上 10 次中有 8 次失败。在本文环境中，我用 `run-p` 将无延迟构建和 500ms 延迟构建各运行了 15 次，没有一次失败；只有手动拉开启动间隔时才能复现。

## 不同情况的处理方法

**服务器已在运行时，直接复用。** 如果错误信息中的 URL 能响应，就没有必要再启动一个。下面是可以写进项目 `AGENTS.md` 或 `CLAUDE.md` 的指令示例。我没有测量智能体遵守这些指令的程度。

```md
- 如果 `npm run dev` 因 `Found another Vite dev process` 退出，复用输出的 URL 对应的服务器。
- 不要通过添加 `--bypass-lock` 或删除锁文件来绕过。
- 停止不是自己启动的服务器之前，先询问用户。
```

**需要停止时，先确认 PID，再发送 `SIGTERM`。** 将 `19782` 替换为错误信息中的 PID。第二条命令会显示进程的工作目录，有助于避免误停其他项目的服务器。`pkill node` 可能会终止无关进程。

```sh
ps -o pid,lstart,command -p 19782
lsof -a -p 19782 -d cwd
kill 19782
```

**拆分开发任务时，使用 worktree。** 它能同时隔离根目录和 `node_modules`。工作树的创建和清理可参阅 [Orca 工作树实战](/zh-CN/posts/2026-12-17-orca-worktree-spring-boot/)。

**多个构建依次执行最简单。** 如果确实需要并行，且输出目录不同，可以为每个构建设置单独的 `cacheDir`，或加上 `--bypass-lock`。在 100ms 间隔下，两种方法都是 8 次全部成功。输出目录相同的构建应避免使用 `--bypass-lock`，因为它们可能互相覆盖文件。

```sh
VITE_CACHE_DIR=node_modules/.vite-a ./node_modules/.bin/vite build --outDir dist/a &
VITE_CACHE_DIR=node_modules/.vite-b ./node_modules/.bin/vite build --outDir dist/b &
wait
```

本次没有验证 Windows、Linux、容器，以及真实智能体同时工作的情况。
