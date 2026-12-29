---
{
  "language": "ko",
  "translationKey": "2026-12-29-openui-lang-streaming",
  "routeSlug": "2026-12-29-openui-lang-streaming",
  "title": "OpenUI Lang 스트리밍에서 화면 일부를 언제 표시할 수 있을까?",
  "description": "고정된 OpenUI Lang 응답 조각으로 표시할 수 있는 트리가 생기는 시점, 전송 종료, 구문·스키마 진단을 비교합니다.",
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
  "reviewScope": "OpenUI Lang 명세와 lang-core README를 설치된 1.4.3의 README·타입 선언과 대조했습니다. macOS에서 Node.js 24.13.0과 Zod 4.6.7로 합성 조각을 재생해 조각별 파서 상태, 정상 종료 시 트리 동등성, 종료 후 타입 오류와 잘린 구문을 확인했습니다. 실제 UI 위젯 렌더링과 모델 품질은 측정 범위 밖입니다.",
  "reviewSources": [
    "https://github.com/thesysdev/openui",
    "https://www.openui.com/docs/openui-lang/specification",
    "https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md"
  ]
}
---

`@openuidev/lang-core` `1.4.3`에서 스트림 도중에도 `root` 트리가 생기면 앱은 그 시점에 확보된 데이터로 화면 일부를 표시할 수 있습니다. 묘목 트레이 대시보드 예제에서는 두 번째 조각에서 북쪽 구역이 트리에 들어옵니다. 이때 `partial`과 `incomplete`는 모두 `false`지만 남쪽 구역은 아직 미해결 참조입니다. 전송이 끝난 뒤에도 잘린 구문이나 스키마 오류가 남을 수 있습니다.

OpenUI Lang은 모델이 내보낸 텍스트의 컴포넌트 호출을 라이브러리 스키마에 맞춰 트리로 해석합니다. 명세에서 `root`는 진입점이며 뒤에서 정의되는 이름도 참조할 수 있습니다. 이 예제는 `root`가 먼저 정의된 `north`와 나중에 올 `south`를 모두 읽도록 구성합니다. 파서 API는 GitHub의 README와 설치된 `1.4.3` 패키지의 README·타입 선언을 대조해 확인했습니다. [OpenUI Lang 명세](https://www.openui.com/docs/openui-lang/specification) · [lang-core README](https://github.com/thesysdev/openui/blob/main/packages/lang-core/README.md)

## 조각에서 최종 트리까지

![정상 입력은 아직 root가 없는 단계, 북쪽 행만 있는 단계, 문자열과 괄호가 잘린 단계, 두 행이 완성된 단계를 거친다. 종료 시 일괄 파싱과 비교한다. 따로 종료한 입력은 각각 타입 오류 또는 미완성 구문이 남는다.](/assets/img/architecture/2026-12-29-openui-lang-streaming-ko.svg)

그림은 청크마다 남는 대시보드 데이터를 요약합니다. 열린 문자열과 닫히지 않은 괄호는 별도 조각으로 보냅니다. 두 실패 입력은 각각 새 파서 인스턴스로 검사합니다.

## 로컬에서 재현하기

빈 디렉터리에서 Node.js `24.13.0`과 npm `11.6.2`를 사용합니다. 설치 스크립트를 생략해 패키지의 설치 텔레메트리를 건너뜁니다. 패키지를 받은 뒤 재현 코드는 모델, 키, 사용자 데이터, 외부 서비스 없이 실행됩니다.

```sh
node --version
npm --version
npm init -y
npm install --save-exact --ignore-scripts --omit=optional --no-audit --no-fund \
  @openuidev/lang-core@1.4.3 zod@4.6.7
```

아래를 `dashboard.mjs`로 저장합니다. `Bench`는 `Reading` 배열을 받습니다. 렌더 함수는 `null`만 반환하며 이 코드는 렌더러를 호출하지 않습니다. `push(chunk)`는 다음 조각을 누적하고 `getResult(true)`는 이 예제에서 전송이 끝났음을 파서에 전달합니다. `show`는 `root`의 제목·행·노드별 `partial`과 `meta.errors`의 `code`·`path`만 골라서 출력합니다. 트리 동등성 비교에는 가공하지 않은 `root`를 사용합니다.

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

## 실제 실행 출력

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

## 어떤 상태에서 무엇을 표시할 수 있나?

`chunk 1`에서는 `north`가 정의돼도 진입점이 없어 `root`가 `null`이고 `no-root`가 기록됩니다. `chunk 2`에서는 `root`가 생겨 북쪽 행을 표시할 데이터가 확보됩니다. 닫힌 호출이라 `partial`과 `incomplete`는 `false`이고, 아직 정의되지 않은 `south`는 `unresolved`에 남습니다.

`chunk 3`에서는 `south`의 정의가 시작되므로 `unresolved`가 비워집니다. 문자열은 `"Sou`에서 잘렸고 필수 `trays`가 없어 `missing-required`가 기록됩니다. `chunk 4`에서는 남쪽의 행 데이터도 생기고 오류 배열이 비지만 닫는 `)`가 없어 `incomplete`와 출력된 노드의 `partial`이 `true`입니다.

`chunk 5`에서는 닫는 괄호가 들어와 `incomplete`와 `partial`이 `false`가 됩니다. 이 시점까지 종료 신호는 보내지 않았습니다. 그 뒤 `complete`의 전체 `root`를 같은 텍스트의 `batch` 결과와 `assert.deepStrictEqual`로 비교해 이 입력에서 같음을 확인했습니다.

`bad complete`는 괄호까지 닫혔지만 `trays`에 `"seven"`을 보내 `type-mismatch`가 남습니다. 파서는 잘못된 행을 빼고 `Bench`는 보존합니다. `cut complete`는 닫는 괄호 없이 완료를 표시한 별도 입력입니다. `errors`가 비어 있고 두 행이 있어도 `incomplete`가 `true`로 남습니다.

이 읽기 전용 대시보드라면 앱은 `root`가 생겼을 때 임시 표시를 시작하고, 완료 시점에는 `incomplete`, `unresolved`, `errors`를 확인해 최종 상태를 결정할 수 있습니다. 예제가 검증하는 범위는 고정된 합성 조각에서 나오는 파서 트리와 진단입니다. 실제 브라우저에서 위젯이 어떻게 표시되는지, 모델이 스키마를 얼마나 잘 따르는지, 업무 규칙에 맞는 값인지 여부는 이 실험의 측정 범위 밖입니다.
