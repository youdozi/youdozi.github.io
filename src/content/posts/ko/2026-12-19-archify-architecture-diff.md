---
{
  "title": "Archify로 코드 변경 전후의 아키텍처 비교하기",
  "description": "JavaScript 미리보기 작업에 메모리 큐를 추가하기 전후를 실행합니다. Archify v3.4.0으로 그림을 비교하고 남아 있는 직접 호출 화살표를 찾아봅니다.",
  "language": "ko",
  "translationKey": "2026-12-19-archify-architecture-diff",
  "routeSlug": "2026-12-19-archify-architecture-diff",
  "kind": "post",
  "publishedAt": "2026-12-19T22:27:00+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "architecture-delta",
    "testing"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewSources": [
    "https://github.com/tt-a1i/archify/releases/tag/v3.4.0",
    "https://github.com/tt-a1i/archify/blob/v3.4.0/README_EN.md#choose-the-right-diagram",
    "https://github.com/tt-a1i/archify/blob/v3.4.0/archify/references/pr-review.md"
  ],
  "reviewScope": "JavaScript 단언과 Archify v3.4.0 렌더링·비교 명령을 로컬에서 실행했습니다. Chrome에서 생성 HTML을 확인하고 실제 코드에 없는 화살표를 넣어 비교 결과를 확인했습니다."
}
---
큐를 추가한 뒤에도 `submit()`이 미리보기를 직접 만들까요? 이 예제에서 직접 호출 버전은 `preview:photo-1`을 반환합니다. 큐 버전은 `queued:photo-1`을 반환하고, 나중에 호출한 `runWorker()`가 미리보기를 만듭니다. Archify v3.4.0은 두 아키텍처 스냅샷의 차이를 보여줍니다. 화살표가 실제 호출과 맞는지는 소스와 테스트로 확인합니다. [Archify v3.4.0 릴리스](https://github.com/tt-a1i/archify/releases/tag/v3.4.0)

[주문 API를 예로 든 Archify 가이드](/ko/posts/2026-12-06-archify-guide/)에서는 그림 유형을 고르고 소스 근거를 연결합니다. 이번에는 미리보기 작업의 두 버전을 실행하고, 변경 후 그림에 기존 화살표를 남겼을 때 어떤 결과가 나오는지 확인합니다.

## 미리보기 작업의 두 버전 실행하기

새 빈 폴더와 Node.js를 준비합니다. 예제는 Node.js 24.13.0에서 실행했으며 내장 모듈만 사용합니다. 첫 번째 코드를 `before.mjs`, 두 번째 코드를 `after.mjs`로 저장합니다.

![미리보기 처리 흐름. 변경 전에는 submit이 렌더러를 호출해 미리보기를 반환합니다. 변경 후에는 ID를 큐에 넣고 접수를 반환합니다. 워커는 꺼낸 ID를 렌더링하거나 큐가 비면 undefined를 반환합니다.](/assets/img/architecture/2026-12-19-archify-architecture-diff-ko.svg)

큐는 한 프로세스 안의 배열입니다. 스크립트가 워커를 직접 호출하므로 실행 시점을 제어할 수 있습니다. 이 예제는 백그라운드 스케줄링과 메시지 내구성을 다루지 않습니다.

```js
import assert from "node:assert/strict";

function renderPreview(id) {
  return `preview:${id}`;
}

function submit(id) {
  return renderPreview(id);
}

const result = submit("photo-1");
assert.equal(result, "preview:photo-1");
console.log(`submit -> ${result}`);
```

```js
import assert from "node:assert/strict";

const jobs = [];
const rendered = [];

function renderPreview(id) {
  rendered.push(id);
  return `preview:${id}`;
}

function submit(id) {
  jobs.push(id);
  return `queued:${id}`;
}

function runWorker() {
  const id = jobs.shift();
  return id === undefined ? undefined : renderPreview(id);
}

const result = submit("photo-1");
assert.equal(result, "queued:photo-1");
assert.deepEqual(jobs, ["photo-1"]);
assert.deepEqual(rendered, []);
console.log(`submit -> ${result}`);

const preview = runWorker();
assert.equal(preview, "preview:photo-1");
console.log(`worker -> ${preview}`);

const empty = runWorker();
assert.equal(empty, undefined);
assert.deepEqual(rendered, ["photo-1"]);
console.log(`worker (empty) -> ${empty}`);
```

```bash
node before.mjs
node after.mjs
```

모든 단언을 통과한 실제 출력입니다.

```text
submit -> preview:photo-1
submit -> queued:photo-1
worker -> preview:photo-1
worker (empty) -> undefined
```

`rendered`는 테스트에서 렌더링 호출을 기록하는 배열입니다. `submit()` 반환 직후에는 비어 있고, 워커가 작업을 처리한 뒤 빈 큐를 한 번 더 확인하면 ID가 하나만 남습니다. `submit()`이 `queued:photo-1`을 반환하더라도 미리보기를 먼저 만들어 버리면 이 단언에 걸립니다.

## 아키텍처 스냅샷 만들고 비교하기

다음 코드를 `snapshots.mjs`로 저장합니다. 구성 요소와 화살표, 라벨은 코드에서 직접 지정합니다. `submit`과 `render`의 구성 요소 ID를 두 버전에서 유지하면 Archify가 같은 요소로 짝지을 수 있습니다. 각 연결에도 고정 ID를 부여합니다. `dequeue` 화살표는 배열에서 워커로 전달되는 작업의 방향을 나타냅니다. `shift()`를 호출하는 주체는 워커입니다.

```js
import { writeFileSync } from "node:fs";

const submit = { id: "submit", type: "backend", label: "Submit", sublabel: "submit()" };
const renderer = { id: "render", type: "backend", label: "Preview renderer", sublabel: "renderPreview()" };

function save(name, components, connections) {
  const diagram = {
    schema_version: 1,
    diagram_type: "architecture",
    meta: { title: "Preview rendering", locale: "en", output: `${name}.html` },
    layout: { mode: "auto" },
    components,
    connections,
  };
  writeFileSync(`${name}.json`, JSON.stringify(diagram, null, 2));
}

save("before", [submit, renderer], [
  { id: "direct", from: "submit", to: "render", label: "Render now" },
]);

save("after", [
  submit,
  { id: "queue", type: "messagebus", label: "In-memory queue", sublabel: "jobs array" },
  { id: "worker", type: "backend", label: "Worker", sublabel: "runWorker()" },
  renderer,
], [
  { id: "enqueue", from: "submit", to: "queue", label: "Push job" },
  { id: "dequeue", from: "queue", to: "worker", label: "Job on shift" },
  { id: "worker-render", from: "worker", to: "render", label: "Render job" },
]);
```

같은 폴더에서 다음 명령을 실행합니다. 이 예제에서는 체크아웃한 릴리스의 CLI를 직접 실행합니다. `before.html`과 `after.html`을 열면 각 그림을 볼 수 있습니다. `preview-delta.html`의 **Before**, **Delta**, **After**를 선택하면 한 페이지에서 세 화면을 확인할 수 있습니다. [공식 명령과 예제](https://github.com/tt-a1i/archify/blob/v3.4.0/README_EN.md#choose-the-right-diagram) · [아키텍처 스냅샷 비교](https://github.com/tt-a1i/archify/blob/v3.4.0/archify/references/pr-review.md)

```bash
git clone --depth 1 --branch v3.4.0 https://github.com/tt-a1i/archify.git
node snapshots.mjs
node archify/archify/bin/archify.mjs render architecture before.json before.html
node archify/archify/bin/archify.mjs render architecture after.json after.html
node archify/archify/bin/archify.mjs compare architecture before.json after.json preview-delta.html --json
```

실행 결과는 `ok: true`, `proofLevel: "authored"`였습니다. 구성 요소 두 개와 연결 세 개가 추가됐고, `direct` 연결 한 개가 제거됐습니다. 아래 PNG는 Chrome에서 캡처한 실제 Delta 화면입니다. 화면은 구성 요소와 연결을 합산해 추가 **5개**, 제거 **1개**로 표시합니다.

![Archify Delta 화면에 추가된 큐와 워커, 화살표 세 개가 강조돼 있습니다. 집계에는 추가 다섯 개와 제거 한 개가 표시됩니다.](/assets/img/architecture/2026-12-19-archify-architecture-diff-delta.png)

## 바뀐 화살표를 코드와 대조하기

| 그림의 연결 | 코드와 테스트에서 확인할 점 |
| --- | --- |
| `direct` 제거 | `before.mjs`의 `submit()`은 `renderPreview(id)`를 반환합니다. `after.mjs`는 테스트 입력에 대해 `queued:photo-1`을 반환하고, 이때 `rendered`는 비어 있습니다. |
| `enqueue` 추가 | `submit()`이 `jobs.push(id)`를 호출합니다. 테스트는 워커를 호출하기 전에 배열을 확인합니다. |
| `dequeue`와 `worker-render` 추가 | `runWorker()`는 `jobs.shift()`로 ID를 꺼내고 ID가 있을 때만 `renderPreview(id)`를 호출합니다. 워커를 두 번째로 호출하면 `undefined`가 반환됩니다. |

잘못된 그림을 재현하려면 `after.json`을 `wrong.json`으로 복사하고, `before.json`의 `direct` 항목을 복사본의 `connections` 배열에 추가합니다. 비교 명령의 두 번째 입력과 출력을 각각 `wrong.json`, `wrong-delta.html`로 바꿔 실행합니다. 실제로 `ok: true`는 유지됐지만 제거된 연결 수는 0이 됐습니다. **After** 화면의 직접 호출 화살표는 `after.mjs`에서 일어나지 않는 호출을 가리킵니다. `submit()` 본문과 `rendered`가 비어 있다는 단언을 대조하면 이 오류를 찾을 수 있습니다.

Archify는 작성한 JSON을 검증하고 비교합니다. 소스와 화살표의 대응은 사람이 검토했고 동작에 대한 단언은 Node.js가 실행했습니다. 코드 리뷰에 그림을 쓸 때는 두 확인을 함께 수행합니다.
