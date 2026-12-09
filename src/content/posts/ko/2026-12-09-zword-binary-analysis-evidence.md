---
{
  "title": "Zword GitHub 분석 — AI가 바이너리를 설명할 때 근거는 어디에 있을까",
  "description": "Zword의 C 형태 의사코드와 MCP 응답을 원본 바이트에 대조하는 방식, 분석 범위와 벤치마크의 한계를 살펴봅니다.",
  "language": "ko",
  "translationKey": "2026-12-09-zword-binary-analysis-evidence",
  "routeSlug": "2026-12-09-zword-binary-analysis-evidence",
  "kind": "post",
  "publishedAt": "2026-12-09T14:39:07+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "zword",
    "binary-analysis",
    "mcp",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "sai2fast/zword의 커밋 13399e6을 기준으로 공식 문서, MCP 서버 소스와 테스트, 벤치마크 방법을 대조했다. 도구 설치, 바이너리 분석 실행, 성능 재측정은 수행하지 않았다.",
  "reviewSources": [
    "https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md"
  ]
}
---

소스 없이 실행 파일만 받았을 때, AI가 “이 함수는 두 값을 비교합니다”라고 답할 수 있다. 그 답을 검토하려면 어떤 명령어에서 비교를 읽었는지, 함수 이름은 파일에 있었는지 도구가 추정했는지 알아야 한다. **Zword**는 이런 질문에 답하기 위해 Rust로 만든 오픈소스 바이너리 분석 엔진이다. 터미널용 CLI와 AI 에이전트가 호출하는 MCP 서버를 제공하며, 분석 결과를 원본 바이트와 파일 오프셋으로 대조할 수 있게 설계됐다. [Zword 공식 저장소](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## 실행 파일에서 C 형태의 의사코드가 나오기까지

Zword는 ELF, PE, Mach-O 같은 실행 파일 형식을 읽고, 파일 속 바이트가 메모리의 어느 주소에 대응하는지 파악한다. 그다음 함수와 분기를 찾고, CPU마다 다른 명령어를 공통 중간 표현으로 옮긴다. 디컴파일러는 이를 바탕으로 변수, 타입, 제어 흐름을 복원해 C 형태의 의사코드를 만든다. 프로젝트 문서에서 말하는 전체 바이너리 분석의 범위는 **선택한 분석 설정에서 발견한 함수**다. 탐색하지 못한 실행 영역이나 불확실한 함수 경계는 별도로 보고하도록 설계돼 있다. [Zword 아키텍처 문서](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

예를 들어 팀에서 빌드한 작은 유틸리티의 릴리스 파일을 검토한다고 하자. 의사코드에서 `if`를 보면 분기 구조를 빠르게 읽을 수 있다. 그 분기가 실제 파일의 어느 위치에 있는지 확인할 때는 명령어와 원본 바이트를 본다. 변수 이름이나 타입은 컴파일 과정에서 사라질 수 있으므로, 의사코드가 매끄럽게 읽혀도 그 이름과 타입이 원래 소스에 있었다고 단정할 수 없다. Zword의 의사코드 명세는 복원하지 못한 값이나 동작을 `unknown` 또는 `partial` 등으로 표시하는 방식을 설명한다. [의사코드 출력 명세](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## MCP 응답에서 관찰과 추정을 구분한다

MCP 서버 소스를 보면 파일의 심볼이나 내보내기 테이블에서 읽은 이름에는 `named_by`, 도구가 추론한 이름에는 `name_inferred_from`을 표시한다. 원본 바이트를 반환하는 코드에는 축약된 응답에서도 바이트 근거가 보존되는지 확인하는 테스트가 있다. 도구에 따라 응답이 잘리면 `next_offset`이나 `next_call`로 이어서 읽을 위치를 제공한다. 이 구조 덕분에 AI의 설명을 검토할 때 **파일에 기록된 사실, 분석 엔진이 복원한 결과, AI가 붙인 해석**을 구별할 수 있다. 특히 `partial` 응답에 어떤 항목이 없더라도, 그 항목이 파일에 없다고 결론 내리기에는 근거가 부족하다. [MCP 서버 구현](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

다음 그림과 의사코드는 팀이 직접 빌드한 파일에 대한 주장을 읽기 전용으로 검토할 때의 판단을 요약한다. 응답에 딸린 근거는 원본 파일의 해당 바이트와 대조한다. 문자열은 설명용 판정이며 실제 MCP 출력이 아니다.

![Zword 응답의 원본 바이트가 주장을 뒷받침하면 확인한 바이트 범위에서 근거가 있다. 그렇지 않으면 partial 응답은 판단을 유보하고 그 외에는 확인되지 않은 주장으로 남긴다.](/assets/img/architecture/zword-evidence-review-ko.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## 벤치마크가 보여주는 범위

저장소에는 Ghidra 12.2의 고정 결과를 기준으로 **바이너리 5개에서 고른 함수 105개**를 대상으로 의사코드를 비교한 기록이 있다. 이 중 함수 하나는 Ghidra에서 시간 초과로 채점되지 않았다. 줄 수, 중첩 깊이, 형변환 수처럼 코드의 읽기 부담에 영향을 주는 지표를 세고, 동작 검증은 별도 항목에서 다룬다. 입력과 비교용 기준 결과는 저장소 밖에 준비해야 하며, 에이전트 경로 항목은 기록된 도구 호출을 모델 없이 재생한다. 이 수치는 해당 표본의 출력과 검증 범위를 읽는 데 쓸 수 있다. 실제 AI 에이전트의 답변 정확도나 다른 바이너리에서의 성능까지 판단하려면 별도 측정이 필요하다. [벤치마크 설명](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [비교 방법과 입력 조건](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

Zword에서 눈여겨볼 부분은 AI가 한 설명을 **어디까지 확인할 수 있는지 보여주는 응답 구조**다. 팀이 직접 빌드한 작은 유틸리티를 검토할 때도, 요약에 나온 주장을 원본 바이트까지 따라갈 수 있고 확인하지 못한 부분이 드러나면 리뷰에서 판단할 근거가 생긴다.

*확인 범위 · `sai2fast/zword`의 커밋 `13399e6`을 기준으로 공식 문서, MCP 서버 소스와 테스트, 벤치마크 방법을 대조했다. 도구 설치, 바이너리 분석 실행, 성능 재측정은 수행하지 않았다.*
