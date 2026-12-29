---
{
  "language": "en",
  "translationKey": "2026-12-29-openui-lang-streaming",
  "routeSlug": "2026-12-29-openui-lang-streaming",
  "title": "When can an OpenUI Lang stream show part of the UI?",
  "description": "Fixed OpenUI Lang chunks show when a usable tree appears, when the stream ends, and what the syntax and schema diagnostics report.",
  "categories": [
    "ai"
  ],
  "tags": [
    "openui",
    "streaming",
    "generative-ui"
  ],
  "kind": "post",
  "publishedAt": "2026-12-29T21:29:16+09:00",
  "reviewedAt": "2026-12-29",
  "reviewStatus": "source-audited",
  "reviewScope": "Checked the OpenUI Lang specification and lang-core README against the installed 1.4.3 README and type declarations. Replayed synthetic chunks on macOS with Node.js 24.13.0 and Zod 4.6.7 to verify per-chunk parser state, tree equivalence on normal completion, and type errors and truncated syntax after completion. Browser widget rendering and model quality were outside the measurement.",
  "reviewSources": [
    "https://github.com/thesysdev/openui",
    "https://www.openui.com/docs/openui-lang/specification",
    "https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md"
  ]
}
---

With `@openuidev/lang-core` `1.4.3`, an app can use the data in a `root` tree to show part of a screen while the stream is still open. In this seedling-tray dashboard, the second chunk makes the North reading available. Both `partial` and `incomplete` are `false` at that point, and the South reference is still unresolved. A stream can also end with truncated syntax or schema errors.

OpenUI Lang interprets component calls in model-generated text as a tree using a library schema. The specification uses `root` as the entry point and allows forward references. This example has `root` read both `north`, defined earlier, and `south`, defined later. The parser API was checked against the GitHub README, the installed `1.4.3` README, and its type declarations. [OpenUI Lang specification](https://www.openui.com/docs/openui-lang/specification) · [lang-core README](https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md)

## From chunks to a final tree

![The valid input progresses from no root to a North reading, through a cut-off string and an open parenthesis, to both readings. After completion, the stream tree is compared with one-shot parsing. Separate completed inputs retain a type error or incomplete syntax.](/assets/img/architecture/2026-12-29-openui-lang-streaming-en.svg)

The diagram summarizes the dashboard data available after each chunk. The open string and the unclosed parenthesis arrive in separate chunks. Each failing input uses a fresh parser instance.

## Reproduce locally

Start in an empty directory with Node.js `24.13.0` and npm `11.6.2`. Skipping install scripts bypasses the package’s installation telemetry. Once the packages are available locally, the reproduction runs without a model, credentials, user data, or external services.

```sh
node --version
npm --version
npm init -y
npm install --save-exact --ignore-scripts --omit=optional --no-audit --no-fund \
  @openuidev/lang-core@1.4.3 zod@4.6.7
```

Save the following as `dashboard.mjs`. `Bench` accepts an array of `Reading` nodes. The component functions return `null`, and the script never calls a renderer. `push(chunk)` appends the next fragment, and `getResult(true)` tells the parser that transmission ended. `show` prints the title and readings from `root` with each node’s `partial` flag, plus the `code` and `path` from `meta.errors`. The tree assertion compares the original `root` values.

```js
import assert from 'node:assert/strict';
import {
  createLibrary, createParser, createStreamingParser, defineComponent,
} from '@openuidev/lang-core';
import { z } from 'zod';

const Reading = defineComponent({
  name: 'Reading',
  description: 'A read-only count for a greenhouse zone',
  props: z.object({ zone: z.string(), trays: z.number() }),
  component: () => null,
});
const Bench = defineComponent({
  name: 'Bench',
  description: 'A read-only dashboard for seedling trays',
  props: z.object({ title: z.string(), readings: z.array(Reading.ref) }),
  component: () => null,
});
const library = createLibrary({ root: 'Bench', components: [Bench, Reading] });
const schema = library.toJSONSchema();

const chunks = [
  'north = Reading("North", 4)\n',
  'root = Bench("Seedling trays", [north, south])\n',
  'south = Reading("Sou',
  'th", 7',
  ')\n',
];

function show(label, result) {
  const { root, meta: { incomplete, unresolved, errors } } = result;
  const tree = root && {
    title: root.props.title,
    partial: root.partial,
    readings: root.props.readings.map(({ props, partial }) => ({ ...props, partial })),
  };
  console.log(label, JSON.stringify({
    root: tree, incomplete, unresolved,
    errors: errors.map(({ code, path }) => ({ code, path })),
  }));
}

const stream = createStreamingParser(schema, library.root);
for (const [index, chunk] of chunks.entries()) {
  show(`chunk ${index + 1}`, stream.push(chunk));
}
const done = stream.getResult(true);
show('complete', done);
const batch = createParser(schema, library.root).parse(chunks.join(''));
show('batch', batch);
assert.deepStrictEqual(done.root, batch.root);
assert.ok(done.root && !done.meta.incomplete);
assert.deepStrictEqual(done.meta.unresolved, []);
assert.deepStrictEqual(done.meta.errors, []);
console.log('trees match');

const invalid = createStreamingParser(schema, library.root);
const badSource = 'root = Bench("Seedling trays", [Reading("South", "seven")])\n';
const bad = invalid.push(badSource, true);
show('bad complete', bad);
assert.equal(bad.meta.incomplete, false);
assert.deepStrictEqual(bad.meta.errors.map(({ code }) => code), ['type-mismatch']);

const cut = createStreamingParser(schema, library.root);
const truncated = cut.push(chunks.slice(0, 4).join(''), true);
show('cut complete', truncated);
assert.equal(truncated.meta.incomplete, true);
```

```sh
OPENUI_TELEMETRY_DISABLED=1 OPENUI_RUNTIME_TELEMETRY_ENABLED=0 node dashboard.mjs
```

## Actual output

```text
chunk 1 {"root":null,"incomplete":false,"unresolved":[],"errors":[{"code":"no-root","path":""}]}
chunk 2 {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false}]},"incomplete":false,"unresolved":["south"],"errors":[]}
chunk 3 {"root":{"title":"Seedling trays","partial":true,"readings":[{"zone":"North","trays":4,"partial":true}]},"incomplete":true,"unresolved":[],"errors":[{"code":"missing-required","path":"/trays"}]}
chunk 4 {"root":{"title":"Seedling trays","partial":true,"readings":[{"zone":"North","trays":4,"partial":true},{"zone":"South","trays":7,"partial":true}]},"incomplete":true,"unresolved":[],"errors":[]}
chunk 5 {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false},{"zone":"South","trays":7,"partial":false}]},"incomplete":false,"unresolved":[],"errors":[]}
complete {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false},{"zone":"South","trays":7,"partial":false}]},"incomplete":false,"unresolved":[],"errors":[]}
batch {"root":{"title":"Seedling trays","partial":false,"readings":[{"zone":"North","trays":4,"partial":false},{"zone":"South","trays":7,"partial":false}]},"incomplete":false,"unresolved":[],"errors":[]}
trees match
bad complete {"root":{"title":"Seedling trays","partial":false,"readings":[]},"incomplete":false,"unresolved":[],"errors":[{"code":"type-mismatch","path":"/trays"}]}
cut complete {"root":{"title":"Seedling trays","partial":true,"readings":[{"zone":"North","trays":4,"partial":true},{"zone":"South","trays":7,"partial":true}]},"incomplete":true,"unresolved":[],"errors":[]}
```

## What can the app show at each stage?

At `chunk 1`, `north` is defined but the entry point is absent. `root` is `null` and the parser reports `no-root`. At `chunk 2`, `root` gives the app enough data to show the North reading. The call is closed, so `partial` and `incomplete` are `false`, while `unresolved` still contains the undefined name `south`.

At `chunk 3`, the `south` definition begins and `unresolved` becomes empty. The string ends at `"Sou`, and the missing required `trays` produces `missing-required`. At `chunk 4`, the South reading is available and the error array is empty. The missing `)` keeps `incomplete` and the emitted nodes’ `partial` flags `true`.

At `chunk 5`, the closing parenthesis arrives and `incomplete` and `partial` become `false`. The script has yet to send the completion signal. It then uses `assert.deepStrictEqual` to confirm that the full `root` at `complete` equals the `batch` tree from the same text.

In `bad complete`, the parentheses are closed, but `"seven"` in `trays` leaves a `type-mismatch` error. The parser drops the invalid reading and keeps `Bench`. `cut complete` is a separate input marked complete without the closing parenthesis. Both readings are present and `errors` is empty, yet `incomplete` stays `true`.

For this read-only dashboard, the app can start showing provisional content once `root` exists and use `incomplete`, `unresolved`, and `errors` to decide the final state when the stream ends. The experiment checks parser trees and diagnostics from fixed synthetic chunks. Browser widget rendering, how reliably a model follows the schema, and whether the values satisfy business rules are outside its scope.
