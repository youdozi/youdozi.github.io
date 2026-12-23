---
{
  "language": "en",
  "translationKey": "2026-12-23-vite-dev-lock",
  "routeSlug": "2026-12-23-vite-dev-lock",
  "title": "When an AI Agent Runs npm run dev Again: What Vite 8.4's Lock Stops and What It Misses",
  "description": "Start the dev server twice on Vite 8.3.8 and 8.4.5, then test lock files, restarts after kill -9, Git worktrees, and parallel builds that differ only in outDir.",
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
  "reviewScope": "Ran duplicate starts, lock files, forced termination, mode and worktree separation, and parallel builds with Vite 8.3.8 and 8.4.5 on macOS 27.2.1 (Apple M2) and Node.js 24.13.0.",
  "reviewSources": [
    "https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md",
    "https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts",
    "https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md",
    "https://github.com/vitejs/vite/pull/23624",
    "https://github.com/vitejs/vite/pull/24238"
  ]
}
---

Ask an AI agent to change a page, and it may run `npm run dev` again without noticing that a dev server is already up. **Vite 8.3.8 started a second server on port 5174. Vite 8.4.5 printed the existing server's URL and PID, then exited with code 1.** The lock has gaps, though: when both commands started at almost the same time, both servers came up even on 8.4.5. Parallel builds that differed only in their output directory were blocked or allowed depending on the gap between their start times.

Vite is a frontend dev server and build tool. Duplicate process detection was [added in 8.4](https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md), and the [PR that introduced it](https://github.com/vitejs/vite/pull/23624) says it was first implemented for agents that start a dev server while one is already running.

I ran everything below on December 23, 2026, with macOS 27.2.1 (Apple M2), Node.js 24.13.0, and npm 11.6.2. Anything confirmed only from source code or documentation is marked as such.

## Start the same server twice

Create a minimal project in an empty directory. The commands in this post assume bash or zsh on macOS or Linux.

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

Leave `npm run dev` running in one terminal, then run it again from the same directory in a second terminal.

```sh
npm run dev; echo "exit=$?"
```

This is what the second terminal showed on 8.4.5, with the stack trace omitted.

```text
error when starting dev server:
  Plugin: vite:command-lock
  Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 19782).
  Pass --bypass-lock to bypass this check.
exit=1
```

Change the version in `package.json` to `8.3.8`, reinstall, and repeat the same steps to see the difference.

| Version | Second `npm run dev` | Ports | Lock file |
| --- | --- | --- | --- |
| 8.3.8 | Prints `Port 5173 is in use, trying another one...` and keeps running | 5173, 5174 | None |
| 8.4.5 | Prints `Found another Vite dev process...` and exits with code 1 | 5173 | Present |

On 8.4.5, adding `--port 5190` made no difference: the second server was still blocked. Vite is checking for a duplicate run of the project, not a port conflict.

## What the lock file contains

While the server is running, a JSON file appears in `node_modules/.vite/lock/`.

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

The `root` value is shortened to an example path, and `startTime` was in UTC. According to the [CLI documentation](https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md), Vite creates this file in the `lock` directory under `cacheDir` and exits if a running process has the same command, project root, config file, and mode. The diagram below summarizes the order of checks in the [8.4.5 source](https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts) for processes run by the same user on macOS. It leaves out the branches for malformed locks and processes owned by other users.

![For each lock file, Vite deletes the lock if its PID is dead and leaves it alone if the command, root, config, or mode differs. For a matching command, it compares process start times: a mismatch deletes the lock, while a match prints the URL and PID and exits with code 1. If no lock blocks it, Vite writes its own lock and continues.](/assets/img/architecture/2026-12-23-vite-dev-lock-en.svg)

## You don't need to delete the lock left by kill -9

These results are from sending signals directly to the Vite process, not to `npm run dev`.

| Signal | Lock file right after exit | Next start |
| --- | --- | --- |
| `SIGINT` (Ctrl+C), `SIGTERM` | Removed | Normal |
| `SIGKILL` (`kill -9`) | Left behind | Removes the leftover lock and runs normally on 5173 |

I also planted a fake lock with the PID of an unrelated live process and the wrong start time. Vite deleted it and started normally. This check keeps a lock from blocking you forever after the operating system reuses a PID.

The case that did cause trouble was **force-killing only the parent `npm` process**. Sending `SIGTERM` to `npm` stopped Vite too, but `SIGKILL` left Vite orphaned and still serving on 5173. The next start then hit the lock error. The cause is a live server, not a stale lock file, so check the PID shown in the error.

## Different modes and worktrees can run side by side

| Run while the first server is up | Result |
| --- | --- |
| `vite --mode staging` | Runs on 5174; two lock files |
| `vite --mode staging` once more | Reports the PID of the 5174 server and exits with code 1 |
| `vite build` | Completes normally |
| `vite` in another Git worktree | Runs on 5174; one lock file per worktree |
| `vite --bypass-lock` | Runs on 5174 without creating its own lock |
| A Node.js script that calls `createServer()` | Runs on 5174 without creating its own lock |

The last row means that tools that start Vite through its JavaScript API may not get this protection. The source agrees: the lock is attached only at the CLI entry point.

Changing the mode or using `--bypass-lock` also printed `Re-optimizing dependencies because vite config has changed`, because both servers share the `node_modules/.vite` cache. The same message appeared in a worktree that shared `node_modules` through a symbolic link. If you run worktrees in parallel for long stretches, it is safer to run `npm ci` in each one so that the caches are separate too.

## Near-simultaneous starts slip through

Vite scans existing locks first and writes its own afterward. If two processes both scan before either one writes, neither sees the other. I varied the gap between two dev server starts and ran each case 10 times.

| Start gap | Both running | Second blocked |
| --- | --- | --- |
| 0 ms | 10 | 0 |
| 50 ms | 0 | 10 |
| 100 ms | 0 | 10 |
| 200 ms | 0 | 10 |

If you launch several agents at once, you can't rely on the lock alone. Where the boundary falls depends on machine speed and load.

## Parallel builds that differ only in outDir are blocked too

The output directory isn't part of the comparison, so builds that write to `dist/a` and `dist/b` count as the same job. Small projects finish building too quickly to overlap, so add a 500 ms delay in `vite.config.js` to reproduce the problem.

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

Save the following as `parallel.sh` and run `bash parallel.sh 0.1`. The argument is the start gap in seconds.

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

I used a separate measurement script to run each case 15 times. The React SSR example builds client and server bundles with no added delay; a single build took about 130 ms.

| Target | Start gap | Both succeeded | One blocked |
| --- | --- | --- | --- |
| 500 ms delay, 8.4.5 | 0 ms | 15 | 0 |
| 500 ms delay, 8.4.5 | 50 ms, 100 ms, 200 ms | 0 each | 15 each |
| 500 ms delay, 8.3.8 | 200 ms | 15 | 0 |
| React SSR, 8.4.5 | 50 ms | 0 | 15 |
| React SSR, 8.4.5 | 100 ms | 15 | 0 |

A build gets through if it starts before the lock exists or after the first build has finished. Anything in between is blocked. In CI, this can look like the same script passing one day and failing the next.

[PR #24238](https://github.com/vitejs/vite/pull/24238), which would add `outDir` to the comparison, was still open and unmerged when I checked on December 23. Its author reports that a React SSR app run with `run-p` failed 8 out of 10 times on 8.4.0. In this environment, 15 `run-p` runs without a delay and 15 with the 500 ms delay all passed. I could reproduce the failure only by spacing out the start times myself.

## What to do in each case

**If a server is already running, reuse it.** When the URL in the error responds, there is no reason to start another one. Here is an example you can add to your project's `AGENTS.md` or `CLAUDE.md`. I did not measure how reliably agents follow it.

```md
- If `npm run dev` exits with `Found another Vite dev process`, reuse the server at the printed URL.
- Do not work around it by adding `--bypass-lock` or deleting lock files.
- Ask the user before stopping a server you did not start.
```

**If you need to stop it, check the PID and send `SIGTERM`.** Replace `19782` with the PID from the error. The second command shows the process's working directory, which helps you avoid stopping another project's server. `pkill node` can take down unrelated processes.

```sh
ps -o pid,lstart,command -p 19782
lsof -a -p 19782 -d cwd
kill 19782
```

**To split up development work, use worktrees.** They separate the root path and `node_modules` together. For creating and cleaning up worktrees, see [Orca Worktrees in Practice](/en/posts/2026-12-17-orca-worktree-spring-boot/).

**For multiple builds, running them one after another is the simplest option.** If you do need them in parallel and their output directories differ, give each build its own `cacheDir` or add `--bypass-lock`. With a 100 ms gap, both approaches succeeded 8 out of 8 times. Avoid `--bypass-lock` for builds that share an output directory, because they can overwrite each other's files.

```sh
VITE_CACHE_DIR=node_modules/.vite-a ./node_modules/.bin/vite build --outDir dist/a &
VITE_CACHE_DIR=node_modules/.vite-b ./node_modules/.bin/vite build --outDir dist/b &
wait
```

I did not test Windows, Linux, containers, or real agents working concurrently.
