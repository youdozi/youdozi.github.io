---
{
  "language": "ko",
  "translationKey": "2026-12-20-ag-ui-text-delta",
  "routeSlug": "2026-12-20-ag-ui-text-delta",
  "title": "AI 답변이 마지막 글자만 남는 이유 — AG-UI의 delta로 채팅 메시지 조립하기",
  "description": "같은 답변이 !, ha!, haha!로 달라지는 이유를 Node.js에서 재현합니다. AG-UI 이벤트 형식 검사와 메시지 순서 검사를 나눠 봅니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "ag-ui",
    "javascript",
    "streaming",
    "nodejs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T22:34:59+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "AG-UI 이벤트 문서와 대조하고 Node.js 22.17.0에서 모의 이벤트 조립과 순서 오류를 재현했습니다.",
  "reviewSources": [
    "https://docs.ag-ui.com/concepts/events",
    "https://github.com/ag-ui-protocol/ag-ui",
    "https://www.npmjs.com/package/@ag-ui/core/v/1.0.5"
  ]
}
---

채팅창에 웃음 대신 느낌표 하나만 남는 상황을 재현해 봅시다. 서버가 보냈다고 가정한 조각은 `ha`, `ha`, `!` 세 개입니다. 매번 말풍선을 새 값으로 바꾸면 `!`만 남고, 중복을 없애면 웃음이 한 번 줄어 `ha!`가 됩니다. 이 경우 기대한 답은 `haha!`입니다.

## 같은 글자가 두 번 오면 중복일까?

[AG-UI 이벤트 문서](https://docs.ag-ui.com/concepts/events)에서 `TEXT_MESSAGE_CONTENT`의 `delta`는 이번에 추가할 텍스트입니다. `messageId`는 어느 말풍선에 붙일지 알려 줍니다. 두 번째 `ha`도 같은 메시지에 속하지만 그 사실만으로 재전송이라고 판단할 수 없습니다.

![메시지 m1을 열고 ha, ha, !를 차례로 이어 붙인 뒤 haha!로 확정하는 흐름](/assets/img/architecture/2026-12-20-ag-ui-text-delta-ko.svg)

## 한 메시지를 세 가지 방식으로 조립하기

빈 폴더에서 다음 명령으로 [공식 SDK](https://github.com/ag-ui-protocol/ag-ui)와 스키마 검사에 필요한 Zod를 설치합니다. 아래 코드는 `replay.mjs`로 저장하세요. 설치 후에는 API 키나 모델 서버 없이 실행할 수 있습니다.

```sh
npm install --ignore-scripts --save-exact @ag-ui/core@1.0.5 zod@3.25.76
```

`last`는 덮어쓰기, `unique`는 같은 문자열 제거, `text`는 순서대로 이어 붙이기입니다. 앞의 두 값은 화면이 어떻게 잘못될 수 있는지 비교하기 위해 남겼습니다.

```js
import { EventType as T } from "@ag-ui/core";
import { EventSchema } from "@ag-ui/core/schemas";

const start = { type: T.TEXT_MESSAGE_START, messageId: "m1", role: "assistant" };
const part = delta => ({ type: T.TEXT_MESSAGE_CONTENT, messageId: "m1", delta });
const end = { type: T.TEXT_MESSAGE_END, messageId: "m1" };
const stream = [start, part("ha"), part("ha"), part("!"), end];

function replay(events) {
  let active;
  let started = false;
  let text = "";
  let last = "";
  const unique = new Set();

  for (const raw of events) {
    const e = EventSchema.parse(raw);
    if (e.type === T.TEXT_MESSAGE_START) {
      if (started) throw Error("second start");
      started = true;
      active = e.messageId;
      continue;
    }
    if (active === undefined) throw Error("no open message");
    if (active !== e.messageId) throw Error("wrong message");
    if (e.type === T.TEXT_MESSAGE_CONTENT) {
      last = e.delta;
      unique.add(e.delta);
      text += e.delta;
    } else if (e.type === T.TEXT_MESSAGE_END) {
      if (!text) throw Error("empty message");
      active = undefined;
    } else {
      throw Error("unexpected event");
    }
  }
  if (active !== undefined || !text) throw Error("incomplete");
  return [last, [...unique].join(""), text];
}

console.log("replace | dedup | append");
console.log(replay(stream).join(" | "));
console.log("shape:", EventSchema.safeParse(part("ha")).success);
for (const test of [[part("ha")], [start, { ...part("ha"), messageId: "m2" }],
                    stream.slice(0, -1)]) {
  try { replay(test); }
  catch (error) { console.log(error.message); }
}
```

```sh
node replay.mjs
```

### Node.js 22.17.0에서 직접 확인한 출력

```text
replace | dedup | append
! | ha! | haha!
shape: true
no open message
wrong message
incomplete
```

![세 가지 조립 결과와 메시지 시작 누락, ID 불일치, 종료 누락을 보여 주는 실행 화면](/assets/img/architecture/2026-12-20-ag-ui-text-delta-terminal.png)

## 형식은 맞는데 왜 실패할까?

`shape: true`와 바로 다음 `no open message`는 같은 내용 조각에 대한 결과입니다. SDK는 조각 하나가 올바른 형식인지 확인했습니다. 반면 예제의 `replay`는 시작 이벤트가 없어서 어느 말풍선에도 붙이지 않았습니다.

두 번째 실패는 m1을 열고 m2의 조각을 넣었을 때입니다. 마지막 실패는 느낌표까지 받은 뒤 종료 이벤트만 뺐을 때입니다. 화면에 `haha!`가 보여도 완료로 저장하면 안 되는 상황입니다. 실제 UI에서는 조립 중인 값과 완료 상태를 따로 관리하면 재시도 안내를 표시할 수 있습니다.

이 실습은 한 번에 한 메시지의 START·CONTENT·END만 처리합니다. 오류 문구는 예제에서 정했습니다. 네트워크 재연결이나 실제 모델 응답은 시험하지 않았습니다. 재전송을 구분해야 한다면 서버가 제공하는 이벤트 식별자나 재개 규칙을 먼저 확인하세요.

[함께 읽기 · Spring AI ChatClient로 첫 모델 응답 받아보기](/ko/posts/2026-12-06-spring-ai-chatclient/)
