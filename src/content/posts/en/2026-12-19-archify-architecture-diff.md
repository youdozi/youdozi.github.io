---
{
  "title": "How to use Archify to compare architecture before and after a code change",
  "description": "Run a JavaScript preview job before and after adding an in-memory queue. Use Archify v3.4.0 to compare the diagrams and catch a stale direct-call arrow.",
  "language": "en",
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
  "reviewScope": "Ran the JavaScript assertions and Archify v3.4.0 render and compare commands locally. Checked the generated HTML in Chrome and tested an intentionally stale arrow."
}
---
After adding a queue, does `submit()` still render the preview? In this lab, the direct version returns `preview:photo-1`. The queued version returns `queued:photo-1`, and a later call to `runWorker()` produces the preview. Archify v3.4.0 shows the change between two architecture snapshots. The source and assertions tell you whether the arrows match what runs. [Archify v3.4.0 release](https://github.com/tt-a1i/archify/releases/tag/v3.4.0)

The [Archify guide using an order API](/en/posts/2026-12-06-archify-guide/) shows how to choose a diagram and cite source. Here you run both versions of a preview job, compare their diagrams, then reproduce a misleading result by leaving an old arrow in the new diagram.

## Run both versions of the preview job

Use a new empty folder and Node.js. The example ran on Node.js 24.13.0 and uses only built-in modules. Save the first block as `before.mjs` and the second as `after.mjs`.

![Flowchart of both versions. Before, submit calls the renderer and returns the preview. After, submit queues the ID and returns queued. The worker renders a dequeued ID or returns undefined if the queue is empty.](/assets/img/architecture/2026-12-19-archify-architecture-diff-en.svg)

The queue is an array within one process. The script invokes the worker explicitly to control when it runs. The example models neither background scheduling nor durable delivery.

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

Actual output with all assertions passing:

```text
submit -> preview:photo-1
submit -> queued:photo-1
worker -> preview:photo-1
worker (empty) -> undefined
```

`rendered` is a test probe. It starts empty, remains empty when `submit()` returns, and contains one ID after the worker processes the job and checks the empty queue. Those assertions catch an early render even if `submit()` still returns `queued:photo-1`.

## Generate and compare the architecture snapshots

Save this block as `snapshots.mjs`. The script below defines the components, arrows and labels explicitly. Keep the `submit` and `render` component IDs in both versions so Archify can pair them. Each relationship also has a stable ID. In `dequeue`, the arrow follows the job from the array to the worker. The worker initiates the `shift()` call.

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

Run these commands from the same folder. The release checkout supplies the CLI directly for this example. Open `before.html` and `after.html` to see the two rendered diagrams. Open `preview-delta.html` and select **Before**, **Delta**, or **After** to review them in one page. [Official command and example](https://github.com/tt-a1i/archify/blob/v3.4.0/README_EN.md#choose-the-right-diagram) · [Architecture snapshot comparison](https://github.com/tt-a1i/archify/blob/v3.4.0/archify/references/pr-review.md)

```bash
git clone --depth 1 --branch v3.4.0 https://github.com/tt-a1i/archify.git
node snapshots.mjs
node archify/archify/bin/archify.mjs render architecture before.json before.html
node archify/archify/bin/archify.mjs render architecture after.json after.html
node archify/archify/bin/archify.mjs compare architecture before.json after.json preview-delta.html --json
```

The comparison returned `ok: true` with `proofLevel: "authored"`. It counted two added components, three added connections, and one removed connection. The removed ID was `direct`. The PNG captures the generated Delta view in Chrome. Its totals combine components and connections, so it displays **5 added** and **1 removed**.

![Archify Delta view highlighting the newly added queue, worker, and three arrows. The counters show five additions and one removal.](/assets/img/architecture/2026-12-19-archify-architecture-diff-delta.png)

## Check each changed arrow against the code

| Diagram connection | What to check in the code and test |
| --- | --- |
| `direct` removed | In `before.mjs`, `submit()` returns `renderPreview(id)`. In `after.mjs`, it returns `queued:photo-1` for the test input, with `rendered` still empty. |
| `enqueue` added | `submit()` calls `jobs.push(id)`. The test checks the array before invoking the worker. |
| `dequeue` and `worker-render` added | `runWorker()` pulls with `jobs.shift()` and calls `renderPreview(id)` only if it got an ID. The second worker invocation returns `undefined`. |

To reproduce a stale diagram, copy `after.json` to `wrong.json` and append the `direct` entry from `before.json` to its `connections` array. In the compare command, use `wrong.json` for the second input and `wrong-delta.html` for the output. In this run, Archify still returned `ok: true`, but the count of removed connections dropped to zero. In **After**, the direct arrow claims a call that `after.mjs` never makes. Compare that arrow with the `submit()` body and the empty `rendered` assertion.

Archify validates and compares the authored JSON. The code-to-arrow mapping was reviewed manually, and Node.js ran the behavior assertions. Use both checks when a diagram is part of code review.
