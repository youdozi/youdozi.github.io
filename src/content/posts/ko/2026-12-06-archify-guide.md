---
{
  "title": "Archify 사용법 — 코드에서 근거를 따라갈 수 있는 아키텍처 다이어그램 만들기",
  "description": "Archify v3.3.5로 코드 근거를 담은 아키텍처 다이어그램을 만드는 흐름과 주문 생성 API용 예시 프롬프트, 리뷰에서 확인할 항목을 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-06-archify-guide",
  "routeSlug": "2026-12-06-archify-guide",
  "kind": "post",
  "publishedAt": "2026-12-06T23:08:33+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "archify",
    "architecture-diagram",
    "ai-agent"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "검증 범위. 2026년 12월 6일 공개된 v3.3.5의 문서, 예제 JSON, 생성된 HTML 소스를 대조했다. 위 프롬프트는 적용 예시이며, Archify를 설치해 새 다이어그램을 생성하거나 브라우저에서 상호작용을 검증하는 단계는 수행하지 않았다.",
  "reviewSources": [
    "https://github.com/tt-a1i/archify",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html",
    "https://archify.si/",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md",
    "https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install",
    "https://github.com/tt-a1i/archify/releases/tag/v3.3.5"
  ]
}
---

주문 API의 구조를 팀원에게 설명하려고 그림을 그리면, 컨트롤러와 데이터베이스 사이에 화살표부터 긋게 된다. 리뷰에서 중요한 질문은 그다음에 나온다. 주문이 저장되는 지점은 어디인가? 결제 실패 시 어떤 분기를 타는가? **Archify는 AI 코딩 에이전트가 읽은 코드와 설정을 바탕으로, 구성 요소와 연결을 살펴볼 수 있는 인터랙티브 HTML을 만드는 오픈소스 스킬이다.** 코드 기반 그림에서는 어떤 커밋과 파일을 근거로 그렸는지 함께 남길 수 있다. [Archify 저장소](https://github.com/tt-a1i/archify) · [저장소 근거 작성 가이드](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## 에이전트가 구조를 읽고, 렌더러가 그림을 만든다

Archify는 Claude Code, Codex CLI, Cursor, OpenCode 등에 연결해 쓴다. 에이전트가 요구사항이나 저장소를 읽고 구성 요소와 연결을 **JSON 중간 표현(IR)**으로 작성한다. 렌더러는 이 JSON을 바탕으로 HTML을 만들고, `finalize`는 스키마 검증, HTML 생성, 산출물 검사, 브라우저 검사를 거쳐 결과를 전달한다. [Archify 스킬 정의](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md) · [산출물 검증 규약](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md)

![검사를 통과해 전달되는 흐름. 요구사항 또는 저장소 → 에이전트가 JSON IR 작성 → 스키마 검증 → HTML 생성 → 산출물 검사 → 브라우저 검사 → 인터랙티브 HTML 전달.](/assets/img/architecture/archify-guide-ko.svg)

공식 예제에는 Archify 자체를 설명하는 JSON과 렌더링된 HTML이 함께 있다. `v3.3.5`의 예제 JSON을 읽어보니 `components` 11개와 `connections` 10개가 들어 있었다. 대응하는 HTML은 외부 `src`가 달린 스크립트 없이 스크립트를 파일 안에 담고 있었다. 공식 문서에 따르면 보는 사람은 Archify를 설치하지 않고 HTML을 브라우저에서 열 수 있다. 외부 문서 링크를 열 때는 네트워크가 필요하다. [예제 JSON](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.architecture.json) · [대응 HTML](https://github.com/tt-a1i/archify/blob/v3.3.5/examples/archify-repo.html) · [공식 데모](https://archify.si/)

## 먼저 그림이 답할 질문을 정한다

Archify는 열 가지 다이어그램 유형을 지원한다. 같은 주문 기능을 그리더라도 독자가 궁금해하는 것에 따라 유형이 달라진다. [다이어그램 유형과 스키마](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/SKILL.md)

| 궁금한 점 | 적합한 유형 | 그림에 담을 내용 |
|---|---|---|
| 주문 기능은 어느 서비스에 있고 무엇에 의존하나? | 아키텍처 | 주문 API, 서비스, 저장소, 외부 연동과 경계 |
| 주문 한 건이 들어오면 어떤 순서로 호출되나? | 시퀀스 | 호출 순서, 성공 응답, 실패 분기 |
| 주문은 어떤 조건에서 취소 상태로 바뀌나? | 상태 전이 | 전이 조건, 재시도, 종료 상태 |
| 주문과 주문 항목은 어떻게 연결되나? | ERD | 기본 키·외래 키, 관계의 카디널리티 |

여러 질문에 함께 답해야 한다면 **Explainer**로 결론, 표, 코드, 다이어그램을 한 HTML에 담을 수 있다. 저장소의 순환 의존성이나 결합도를 살펴보려면 **Architecture Diagnosis**, 변경된 호출 경로를 PR 리뷰에서 설명하려면 **PR walkthrough**가 각각 맞는다. [Archify 공식 README](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md)

## 실습 예시 · 주문 생성 API 한 경로 그리기

공식 설치 안내를 따라 사용하는 에이전트에 Archify를 추가한다. 프로젝트에 먼저 적용해 보려면 설치 범위도 프로젝트 단위로 지정할 수 있다. 설치 후에는 저장소의 모든 구성 요소를 한 번에 그리기보다, 주문 생성처럼 검토할 수 있는 진입점 하나를 지정한다. 다음은 Spring Boot 저장소에서 사용할 수 있는 예시 프롬프트다. [공식 설치 안내](https://github.com/tt-a1i/archify/blob/v3.3.5/README.md#1-install)

```text
Archify로 이 저장소의 주문 생성 API 시퀀스 다이어그램을 만들어 줘.

현재 커밋 기준으로 주문 생성 엔드포인트부터 주문을 저장하는 지점과
HTTP 응답까지 따라가 줘. 정상 처리와 코드에서 확인되는 실패 분기
한 가지를 포함해 줘.

주요 호출과 분기마다 근거 파일과 줄 범위를 연결해 줘.
외부 결제 호출이 보이면 실제 호출 코드까지 확인하고,
설정만 있거나 구현을 확인할 수 없으면 그 상태를 표시해 줘.

애플리케이션 코드는 읽기만 하고, 다이어그램 JSON과 HTML을 전달해 줘.
```

생성된 그림을 받으면 **화살표 두 개부터 원문과 대조**한다. 첫째, 주문 저장 화살표가 실제 쓰기 메서드나 SQL까지 이어지는지 확인한다. 둘째, 실패 경로의 조건과 반환 결과가 코드와 같은지 확인한다. Archify의 저장소 작성 가이드는 근거를 특정 커밋에 연결한다. 아직 커밋하지 않은 변경을 설명해야 한다면, 어느 부분이 현재 작업 중인 코드에 해당하는지도 따로 확인한다. [저장소 근거 작성 가이드](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

## 그림이 통과한 검사와 리뷰에서 확인할 사실

검사를 통과하면 산출물이 스키마와 렌더링 조건을 만족했는지 확인할 수 있다. 팀에서 이 그림을 설계 근거로 쓰려면, 인용된 코드가 실제 설정에서 호출되는지와 저장·실패 분기가 빠짐없이 표현됐는지를 리뷰한다. 예를 들어 결제 클라이언트가 설정에 등록돼 있어도 주문 생성 경로에서 실제로 호출하는지는 호출부를 열어 확인해야 한다. [산출물 검증 규약](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/delivery-contract.md) · [호출 경로 근거 작성 가이드](https://github.com/tt-a1i/archify/blob/v3.3.5/archify/references/repository-authoring.md)

*검증 범위. 2026년 12월 6일 공개된 `v3.3.5`의 문서, 예제 JSON, 생성된 HTML 소스를 대조했다. 위 프롬프트는 적용 예시이며, Archify를 설치해 새 다이어그램을 생성하거나 브라우저에서 상호작용을 검증하는 단계는 수행하지 않았다.* [v3.3.5 릴리스](https://github.com/tt-a1i/archify/releases/tag/v3.3.5)
