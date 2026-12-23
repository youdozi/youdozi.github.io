---
{
  "language": "ko",
  "translationKey": "2026-12-23-vite-dev-lock",
  "routeSlug": "2026-12-23-vite-dev-lock",
  "title": "AI 에이전트가 npm run dev를 또 띄울 때: Vite 8.4 잠금이 막는 것과 못 막는 것",
  "description": "Vite 8.3.8과 8.4.5에서 dev 서버를 두 번 띄워 비교하고, 잠금 파일, kill -9 이후 재실행, Git worktree, outDir만 다른 병렬 빌드를 실측합니다.",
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
  "reviewScope": "macOS 27.2.1(Apple M2), Node.js 24.13.0에서 Vite 8.3.8과 8.4.5의 중복 실행, 잠금 파일, 강제 종료, 모드·worktree 분리와 병렬 빌드를 실행해 확인했습니다.",
  "reviewSources": [
    "https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md",
    "https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts",
    "https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md",
    "https://github.com/vitejs/vite/pull/23624",
    "https://github.com/vitejs/vite/pull/24238"
  ]
}
---

AI 에이전트에게 화면 수정을 맡기면 이미 떠 있는 개발 서버를 모르고 `npm run dev`를 또 실행할 때가 있습니다. **Vite 8.3.8은 5174 포트에 두 번째 서버를 띄웠고, 8.4.5는 기존 서버의 URL과 PID를 알려 주며 종료 코드 1로 끝났습니다.** 다만 두 명령이 거의 동시에 시작되면 8.4.5에서도 둘 다 떴고, 출력 폴더만 다른 병렬 빌드는 시작 간격에 따라 막혔습니다.

Vite는 프런트엔드 개발 서버이자 빌드 도구입니다. 중복 실행 감지는 [8.4에 추가](https://github.com/vitejs/vite/blob/main/docs/blog/announcing-vite8-4.md)됐으며, [도입 PR](https://github.com/vitejs/vite/pull/23624)은 에이전트가 이미 실행 중인 서버를 다시 띄우는 문제를 첫 동기로 듭니다.

아래 결과는 2026년 12월 23일 macOS 27.2.1(Apple M2), Node.js 24.13.0, npm 11.6.2에서 직접 실행한 것입니다. 소스나 문서로만 확인한 내용은 따로 표시했습니다.

## 같은 서버를 두 번 띄워 비교하기

빈 폴더에 최소 프로젝트를 만듭니다. 이 글의 명령은 macOS나 Linux의 bash·zsh 기준입니다.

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

첫 터미널에서 `npm run dev`를 실행해 둔 채, 같은 폴더의 두 번째 터미널에서 다시 실행합니다.

```sh
npm run dev; echo "exit=$?"
```

8.4.5의 두 번째 터미널에 나온 출력입니다. 스택 추적은 생략했습니다.

```text
error when starting dev server:
  Plugin: vite:command-lock
  Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 19782).
  Pass --bypass-lock to bypass this check.
exit=1
```

`package.json`의 버전을 `8.3.8`로 바꿔 설치하고 같은 순서로 실행하면 결과가 다릅니다.

| 버전 | 두 번째 `npm run dev` | 포트 | 잠금 파일 |
| --- | --- | --- | --- |
| 8.3.8 | `Port 5173 is in use, trying another one...` 출력 후 계속 실행 | 5173, 5174 | 없음 |
| 8.4.5 | `Found another Vite dev process...` 출력 후 종료 코드 1 | 5173 | 있음 |

8.4.5에서 `--port 5190`을 붙여도 똑같이 막혔습니다. 포트 충돌이 아니라 프로젝트의 중복 실행을 검사하기 때문입니다.

## 잠금 파일에 적힌 것

서버가 떠 있는 동안 `node_modules/.vite/lock/`에 JSON 파일이 하나 생깁니다.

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

`root`는 예시 경로로 줄였고, `startTime`은 UTC였습니다. [CLI 문서](https://github.com/vitejs/vite/blob/v8.4.5/docs/guide/cli.md)에 따르면 이 파일은 `cacheDir` 아래 `lock` 폴더에 만들어지고, 명령·프로젝트 루트·설정 파일·모드가 같은 프로세스가 살아 있으면 Vite가 종료됩니다. 아래 그림은 [8.4.5 소스](https://github.com/vitejs/vite/blob/v8.4.5/packages/vite/src/node/commandLock.ts)의 판정 순서를 macOS에서 같은 사용자가 실행한 경우로 요약한 것입니다. 형식이 잘못된 잠금이나 다른 사용자의 프로세스를 처리하는 분기는 뺐습니다.

![잠금 파일마다 PID가 죽었으면 삭제하고, 명령·루트·설정·모드가 다르면 그대로 둔다. 같은 명령이면 프로세스 시작 시각을 비교해 다르면 삭제하고, 맞으면 URL과 PID를 출력하며 종료 코드 1로 끝난다. 막는 잠금이 없으면 자기 잠금을 쓰고 실행한다.](/assets/img/architecture/2026-12-23-vite-dev-lock-ko.svg)

## kill -9 뒤에 남은 잠금은 지울 필요가 없다

`npm run dev`가 아니라 Vite 프로세스에 직접 신호를 보낸 결과입니다.

| 신호 | 종료 직후 잠금 파일 | 이후 재실행 |
| --- | --- | --- |
| `SIGINT`(Ctrl+C), `SIGTERM` | 삭제됨 | 정상 |
| `SIGKILL`(`kill -9`) | 남음 | 남은 잠금을 지우고 5173에서 정상 실행 |

살아 있는 다른 프로세스의 PID와 틀린 시작 시각을 넣은 가짜 잠금도 Vite가 지우고 정상 실행됐습니다. 운영체제가 PID를 재사용해도 잠금이 영구히 걸리지 않게 하는 처리입니다.

실제로 문제가 된 쪽은 **부모인 `npm`만 강제 종료한 경우**입니다. `npm`에 `SIGTERM`을 보내면 Vite도 함께 끝났지만, `SIGKILL`을 보내면 Vite가 고아 프로세스로 남아 5173을 계속 서비스했습니다. 이때 다시 실행하면 잠금 오류가 납니다. 잠금 파일이 아니라 살아 있는 서버가 원인이므로 오류에 나온 PID를 확인해야 합니다.

## 모드나 worktree가 다르면 함께 뜬다

| 첫 서버가 떠 있을 때 실행한 것 | 결과 |
| --- | --- |
| `vite --mode staging` | 5174에서 실행, 잠금 파일 2개 |
| `vite --mode staging`을 한 번 더 | 5174 서버의 PID를 알리며 종료 코드 1 |
| `vite build` | 정상 완료 |
| 다른 Git worktree에서 `vite` | 5174에서 실행, worktree마다 잠금 파일 1개 |
| `vite --bypass-lock` | 5174에서 실행, 자기 잠금은 만들지 않음 |
| `createServer()`를 호출하는 Node.js 스크립트 | 5174에서 실행, 자기 잠금은 만들지 않음 |

마지막 줄은 Vite를 JavaScript API로 띄우는 도구에는 이 보호가 적용되지 않을 수 있다는 뜻입니다. 소스에서도 잠금은 CLI 진입점에서만 붙습니다.

모드를 바꾸거나 `--bypass-lock`을 쓰면 `Re-optimizing dependencies because vite config has changed`도 출력됐습니다. 두 서버가 같은 `node_modules/.vite` 캐시를 쓰기 때문입니다. `node_modules`를 심볼릭 링크로 공유한 worktree에서도 같은 메시지가 나왔습니다. worktree를 오래 병렬로 쓸 때는 각각 `npm ci`를 실행해 캐시까지 나누는 편이 안전합니다.

## 거의 동시에 시작하면 빠져나간다

Vite는 기존 잠금을 먼저 훑고 나서 자기 잠금을 씁니다. 두 프로세스가 모두 쓰기 전에 훑으면 서로를 보지 못합니다. 두 dev 서버의 시작 간격을 바꿔 10회씩 측정했습니다.

| 시작 간격 | 둘 다 실행 | 두 번째가 차단 |
| --- | --- | --- |
| 0ms | 10 | 0 |
| 50ms | 0 | 10 |
| 100ms | 0 | 10 |
| 200ms | 0 | 10 |

에이전트 여러 개를 한꺼번에 시작하는 환경이라면 잠금만 믿을 수 없습니다. 이 경계는 기기 속도와 부하에 따라 달라집니다.

## outDir만 다른 병렬 빌드도 막힌다

판정 기준에 출력 폴더가 없어서 `dist/a`와 `dist/b`로 나눈 빌드도 같은 작업으로 취급됩니다. 작은 프로젝트는 빌드가 금방 끝나 겹치지 않으므로, `vite.config.js`에 500ms 지연을 넣어 재현합니다.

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

다음 내용을 `parallel.sh`로 저장하고 `bash parallel.sh 0.1`을 실행합니다. 인수는 시작 간격(초)입니다.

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

별도 측정 스크립트로 각 조건을 15회씩 반복했습니다. React SSR 예제는 지연 없이 클라이언트와 서버 번들을 만든 것으로, 한 번의 빌드가 약 130ms였습니다.

| 대상 | 시작 간격 | 둘 다 성공 | 한쪽 차단 |
| --- | --- | --- | --- |
| 500ms 지연, 8.4.5 | 0ms | 15 | 0 |
| 500ms 지연, 8.4.5 | 50ms, 100ms, 200ms | 각 0 | 각 15 |
| 500ms 지연, 8.3.8 | 200ms | 15 | 0 |
| React SSR, 8.4.5 | 50ms | 0 | 15 |
| React SSR, 8.4.5 | 100ms | 15 | 0 |

잠금이 없을 때 시작하거나 첫 빌드가 이미 끝났으면 통과하고, 그 사이에 시작하면 막힙니다. CI에서는 같은 스크립트가 어떤 날은 성공하고 어떤 날은 실패하는 모습으로 나타날 수 있습니다.

이 문제를 고치는 [PR #24238](https://github.com/vitejs/vite/pull/24238)은 `outDir`을 비교 기준에 추가하며, 12월 23일 확인 시점에 병합되지 않고 열려 있습니다. PR 작성자는 `run-p`로 실행한 React SSR 앱이 8.4.0에서 10회 중 8회 실패했다고 보고했습니다. 이 글의 환경에서는 `run-p`로 지연 없는 빌드와 500ms 지연 빌드를 15회씩 실행해 한 번도 실패하지 않았고, 시작 간격을 직접 벌렸을 때만 재현됐습니다.

## 상황별 대처

**이미 떠 있으면 재사용합니다.** 오류에 나온 URL이 응답하면 새로 띄울 이유가 없습니다. 프로젝트의 `AGENTS.md`나 `CLAUDE.md`에 넣을 수 있는 지침 예시입니다. 에이전트가 이 지침을 얼마나 지키는지는 측정하지 않았습니다.

```md
- `npm run dev`가 `Found another Vite dev process`로 끝나면 출력된 URL의 서버를 재사용한다.
- `--bypass-lock`을 붙이거나 잠금 파일을 지워서 우회하지 않는다.
- 내가 띄우지 않은 서버는 종료하기 전에 사용자에게 묻는다.
```

**끝내야 하면 PID를 확인하고 `SIGTERM`을 보냅니다.** `19782`는 오류에 나온 PID로 바꿉니다. 두 번째 명령은 프로세스의 작업 폴더를 보여 주므로 다른 프로젝트의 서버를 끄는 실수를 막아 줍니다. `pkill node`는 관계없는 프로세스까지 끝낼 수 있습니다.

```sh
ps -o pid,lstart,command -p 19782
lsof -a -p 19782 -d cwd
kill 19782
```

**개발 작업을 나눌 때는 worktree를 씁니다.** 루트 경로와 `node_modules`가 함께 분리됩니다. 작업 트리를 만들고 정리하는 과정은 [Orca Worktree 실전](/ko/posts/2026-12-17-orca-worktree-spring-boot/)에서 다뤘습니다.

**병렬 빌드는 순차 실행이 가장 단순합니다.** 병렬이 꼭 필요하고 출력 폴더가 서로 다르면 빌드마다 `cacheDir`을 나누거나 `--bypass-lock`을 붙일 수 있습니다. 100ms 간격에서 두 방법 모두 8회 중 8회 성공했습니다. 출력 폴더가 같은 빌드에 `--bypass-lock`을 쓰면 서로의 파일을 덮어쓸 수 있으니 피해야 합니다.

```sh
VITE_CACHE_DIR=node_modules/.vite-a ./node_modules/.bin/vite build --outDir dist/a &
VITE_CACHE_DIR=node_modules/.vite-b ./node_modules/.bin/vite build --outDir dist/b &
wait
```

Windows와 Linux, 컨테이너, 실제 에이전트의 동시 작업은 이번 실습에서 확인하지 않았습니다.
