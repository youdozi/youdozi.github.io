---
{
  "title": "AI가 짠 Rust 코드는 어떻게 믿을까 — Google Anneal의 형식 검증",
  "description": "Google Anneal이 Rust 소스와 Lean 4 증명을 연결하는 방식, 명세 검토가 필요한 이유와 알파의 지원 범위를 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Google 공식 저장소의 커밋 874f2bb를 기준으로 README, 알파 가이드, 검증 구조, 검증 원칙과 위협 모델을 대조했다. zero()의 결과는 공식 가이드에 기록된 동작이며 별도로 실행하지 않았다.",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

AI에게 숫자 두 개를 받아 큰 쪽을 반환하는 함수를 맡겼다고 하자. 테스트에 넣은 입력은 전부 통과했다. 그 함수가 가능한 모든 입력에서 요구사항을 만족하는지 확인하려면 무엇이 더 필요할까?

Google이 공개한 오픈소스 알파 **Anneal**은 Rust 코드에 대해 그런 질문을 던질 수 있게 해 준다. 검증 대상 함수가 정의되지 않은 동작을 일으키지 않는지, 개발자가 명시한 조건을 만족하는지 Lean 4로 확인한다. AI는 증명을 만드는 데 참여할 수 있고, Lean의 커널이 그 증명이 성립하는지 검사한다. [Google Anneal 공식 저장소](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## 같은 증명인데 함수가 바뀌면 어떻게 될까

공식 가이드에는 `zero()`가 `0`을 반환한다는 사실을 증명하는 예제가 있다. 아래는 함께 제공되는 Rust 함수다.

```rust
pub fn zero() -> u64 {
    0
}
```

공식 가이드는 x86-64 Linux에서 고정된 도구로 예제를 검증한 뒤, 함수의 반환값을 `1`로 바꾸고 기존 명세와 증명을 그대로 검사해 보라고 안내한다. 가이드에 따르면 원래 코드는 함수 단위 검증을 통과하고, 변경 후에는 `[FAIL]`(종료 코드 `1`)이 나온다. 증명이 확인해야 할 명제에는 실제 소스에서 가져온 함수의 동작이 들어 있기 때문이다. [공식 알파 가이드의 예제](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![zero()의 Rust 소스에서 MIR을 가져와 Lean 4로 기존 명세와 증명을 검사한다. 반환값이 0이면 통과하고 1로 바꾸면 실패한다.](/assets/img/architecture/google-anneal-verification-ko.svg)

Anneal은 Rust 컴파일러의 중간 표현인 **MIR**을 가져와 Lean에서 다룰 수 있는 형태로 옮긴다. 컴파일러가 해석한 분기와 연산을 바탕으로, 지정한 명세를 만족한다는 증명을 검사한다. 커널이 증명을 받아들이려면 증명 과정이 그 명제와 맞아야 한다. AI가 그럴듯한 설명을 붙이거나 스스로 통과했다고 보고하는 것만으로는 검증을 통과할 수 없다. [Anneal의 검증 구조](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## 증명이 통과해도 명세는 사람이 읽어야 한다

처음의 최댓값 함수로 돌아가 보자. 명세를 **“결과는 두 입력 중 하나다”**로만 적으면, 항상 첫 번째 입력을 반환하는 함수도 이를 만족한다. 원하는 동작을 표현하려면 **“결과는 두 입력 각각보다 크거나 같다”**는 조건도 필요하다. 구현과 명세를 함께 AI에 맡겼다면, 리뷰에서는 증명 통과 여부와 함께 명세가 원래 요구사항을 제대로 담았는지 확인해야 한다. [Anneal 위협 모델의 약한 명세 항목](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

증명이 성립하려면 검증 도구 쪽의 전제도 맞아야 한다. MIR을 가져오는 코드가 정확해야 하고, Lean에서 사용한 Rust 동작 모델이 검증 대상에 맞아야 한다. Anneal은 이렇게 정확성을 신뢰해야 하는 구성 요소와 가정을 **신뢰 컴퓨팅 기반(TCB)** 감사 로그에 남긴다. 검증 결과를 읽을 때는 어떤 함수와 빌드 설정을 검사했는지, 어떤 가정에 의존했는지 함께 확인할 수 있다. 공식 문서에 따르면 사람의 검토가 필요한 항목을 빠짐없이 자동으로 보고하는 기능은 아직 개발 중이다. [프로젝트 검증 원칙](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [알파 가이드](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## 지금 써 본다면 작은 함수부터

2026년 12월 9일에 확인한 알파의 기본 프로필은 **x86-64 Linux의 포인터 없는 스칼라 Rust 코드** 일부를 검증한다. 정수나 불리언을 다루는 작은 함수가 출발점이다. 빌린 슬라이스와 원시 포인터는 실험적 프로필에서 일부 다루며, 지원하지 않는 구문은 검증 단계에서 거부한다. 프로젝트는 검증의 신뢰 기반에 대한 독립 보안 감사를 아직 마치지 않았고, 알파 결과를 프로덕션 안전성 보증으로 사용하지 말라고 안내한다. [알파 지원 범위](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

기존 CI에서 테스트와 정적 분석을 돌리고 있다면, Anneal로 확인해 볼 만한 것은 **놓치면 곤란한 조건을 한 문장으로 적을 수 있는 함수**다. 그 조건을 명세로 고정한 뒤 구현을 바꿔도 증명이 통과하는지 보면, AI가 바꾼 코드에 대해 무엇을 확인했는지 리뷰에서 구체적으로 말할 수 있다. [함께 읽기 · AI가 작성한 Java 코드의 품질 높이기](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*확인 범위 · Google 공식 저장소의 커밋 `874f2bb`를 기준으로 README, 알파 가이드, 검증 구조, 검증 원칙과 위협 모델을 대조했다. `zero()`의 결과는 공식 가이드에 기록된 동작이며 별도로 실행하지 않았다.*
