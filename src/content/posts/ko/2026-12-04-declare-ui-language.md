---
{
  "title": "Declare 분석 — AI가 만든 UI를 컴파일러는 어디까지 검사할 수 있을까?",
  "description": "버튼을 누른 횟수가 화면에 반영되는 예제로 Declare의 제약식과 컴파일러를 살펴보고, 실제 입력과 화면을 검사하는 declare-verify의 범위를 정리합니다.",
  "language": "ko",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "저장소 커밋 91a0be6의 언어 문서, 컴파일러·런타임 소스, 캘린더 예제와 검증 도구 문서를 대조했다. 예제 실행과 성능·접근성 측정은 수행하지 않았다.",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

AI가 버튼과 화면을 빠르게 만들어도, 상태가 바뀔 때 어떤 요소가 함께 갱신되는지 확인하는 일은 남는다. David Temkin의 Declare는 화면 구조, 상태, 상태에 따라 달라지는 속성을 언어 차원에서 표현하는 UI 전용 언어다. 화면은 `.declare` 파일에 기술하고, 이벤트 처리와 계산에는 TypeScript를 쓴다. 컴파일러는 UI에 정의한 관계를 검사하고, 별도 검증 도구는 실제 입력을 보내 앱의 상태와 화면을 확인한다. [Declare 저장소](https://github.com/davidtemkin/declarelang)

## 버튼을 누르면 무엇이 갱신될까?

아래 코드는 Declare 언어 문서의 카운터를 바탕으로 했다. `App`은 화면의 최상위 요소이고 `count: number = 0`은 0에서 시작하는 숫자 상태다. 대괄호 `[...]`는 요소의 속성, 핸들러, 하위 요소를 묶는다. `View`의 세로 레이아웃은 버튼과 텍스트를 쌓는다. `onClick() { ... }`의 중괄호 안에는 클릭할 때 실행할 TypeScript가 들어간다. `text = { ... }`의 중괄호 안에는 `app.count`를 읽어 표시 문구를 만드는 식이 들어간다. [언어 문서의 카운터 예제](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "한 번 더",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `클릭 ${app.count}회` }
        ]
    ]
]
```

![버튼 클릭으로 onClick이 실행되고 count가 1 늘어나면 런타임이 Text.text를 다시 계산해 새 횟수를 표시한다.](/assets/img/architecture/declare-counter-ko.svg)

첫 클릭에서 `onClick`은 `count`를 0에서 1로 바꾼다. 런타임은 이 값에 의존하는 `Text.text`를 다시 계산하므로 예상 표시 문구는 «클릭 1회»다. `text = { ... }`는 런타임이 유지하는 제약식(constraint)이다. 같은 상태를 읽는 버튼의 활성 여부나 안내 문구도 상태가 바뀌면 다시 계산된다. 컴파일러가 미리 연결한 의존성을 사용하는 경로와 실행 중 실제로 읽은 값을 추적하는 경로가 있다. [컴파일러 소스](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [반응형 런타임 소스](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

공식 캘린더도 같은 모델을 쓴다. 하나의 달력 화면에서 일·주·월·년 보기를 오가며 보이는 범위를 연속적으로 이동하고 확대할 수 있다. 카운터에서는 상태가 문구를 바꾸고, 캘린더에서는 드래그 상태와 확대 값이 뷰의 위치와 표시 범위를 바꾼다. [캘린더 데모](https://davidtemkin.github.io/declarelang/apps/calendar/), [캘린더 소스](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## 컴파일을 통과한 뒤에는 무엇을 확인할까?

`declare-verify`는 비용이 적은 검사부터 실행하고 첫 실패에서 멈춘다. 문법과 타입을 확인한 뒤 앱을 띄우고, 스크립트를 제공하면 실제 입력과 화면 상태도 검사한다. [declare-verify 문서](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| 단계 | 확인 사항 |
| --- | --- |
| 1–3 구조·이름 해석·분석 | 문법 오류, 찾을 수 없는 이름, 타입 오류 등 |
| 4 앱 시작 | 초기 화면이 뜨는지, 관찰 가능한 화면에서 텍스트가 잘리는지, 터치 모드에서 조작 요소가 너무 작은지 |
| 5 동작 | 스크립트가 클릭이나 드래그를 수행했을 때 기대 상태가 되는지 |
| 6 시각 비교 | 지정한 화면 상태가 기준 이미지와 일치하는지 |

앱이 정상적으로 시작돼도 일정을 다른 날짜로 옮겼을 때 저장된 날짜도 바뀌어야 한다는 요구사항은 동작 스크립트로 확인해야 한다. 처음에 보이지 않는 화면은 테스트에서 직접 열어야 검사할 수 있다. 실시간 Inspector로 값이 어떤 식과 입력에서 나왔는지 추적하고, 발견한 문제는 검증 스크립트에 남겨 재발 여부를 확인할 수 있다. [Declare 공식 사이트](https://davidtemkin.github.io/declarelang/)

## 어떤 프로젝트에서 시험해 볼 만할까?

상태에 따라 여러 UI 속성이 함께 변하는 작은 설정 화면이나 대화형 프로토타입이 평가하기 좋은 출발점이다. 패널 하나를 골라 상태 전환, 키보드 조작, 작은 화면에서의 배치를 넣고 AI가 수정한 뒤에도 같은 스크립트로 세 항목을 확인할 수 있는지 본다. 실제 앱에 도입할 때는 대상 렌더러에서 포커스와 스크린 리더 동작도 확인해야 한다. 프로젝트는 DOM과 Canvas 렌더링을 제공하고, WebGPU와 네이티브 macOS는 실험 경로로 소개한다. 저장소는 MIT 라이선스를 따른다. [Declare 저장소](https://github.com/davidtemkin/declarelang), [접근성 가이드](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [MIT 라이선스](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

공식 사이트에는 같은 티켓 구매 요구사항을 Declare와 React로 구현한 사례가 있다. 프로젝트가 공개한 단일 비교 사례이므로 수치는 해당 과제의 결과로 읽는 편이 정확하다. 팀에 적용할 때는 요구사항을 어떤 검사로 표현할 수 있었고 AI가 수정한 뒤 어떤 동작을 다시 확인할 수 있었는지를 판단 기준으로 삼는다. [Declare 공식 사이트](https://davidtemkin.github.io/declarelang/)

저장소 커밋 91a0be6의 언어 문서, 컴파일러·런타임 소스, 캘린더 예제와 검증 도구 문서를 대조했다. 예제 실행과 성능·접근성 측정은 수행하지 않았다.

관련 글 — [AI가 작성한 Java 코드의 품질 높이기](/ko/posts/2026-12-04-ai-java-code-quality/)
