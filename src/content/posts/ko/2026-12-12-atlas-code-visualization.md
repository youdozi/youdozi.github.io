---
{
  "title": "Claude가 바꾼 코드는 어디에 걸쳐 있을까? Atlas로 보는 PR의 변경 범위",
  "description": "Claude Code 플러그인 Atlas로 PR의 변경이 걸친 구성 요소를 찾고, 주문 취소 가상 사례에서 diff와 실패 경로 테스트로 확인할 질문을 정합니다.",
  "language": "ko",
  "translationKey": "2026-12-12-atlas-code-visualization",
  "routeSlug": "2026-12-12-atlas-code-visualization",
  "kind": "post",
  "publishedAt": "2026-12-12T15:34:29+09:00",
  "categories": ["ai"],
  "tags": ["claude-code", "code-review", "code-visualization"],
  "reviewedAt": "2026-12-12",
  "reviewStatus": "source-audited",
  "reviewScope": "GeekNews가 소개한 Pi 적용기와 Atlas·Pi 공개 문서를 대조했다. 주문 취소 PR은 가상 사례이며 Atlas 설치와 지도 생성은 직접 수행하지 않았다.",
  "reviewSources": [
    "https://github.com/papapitufo/atlas",
    "https://github.com/papapitufo/atlas#how-it-works",
    "https://www.robimoller.com/blog/article/2026/12/visualizing-code-helps-a-lot",
    "https://github.com/earendil-works/pi#packages",
    "https://github.com/earendil-works/pi/blob/main/packages/agent/README.md",
    "https://github.com/papapitufo/atlas#what-you-can-do",
    "https://news.hada.io/topic?id=38794"
  ]
}
---

주문 취소 기능을 추가한 PR에 파일 20개가 올라왔다. GitHub의 파일 목록을 보면 컨트롤러, 결제 연동 코드, 배치 작업이 바뀌었다는 사실은 알 수 있다. 리뷰를 시작할 때 필요한 정보는 한 단계 더 위에 있다. 이 세 영역이 주문 취소 흐름에서 어떻게 연결되고, 어느 경계부터 확인해야 할까?

**Atlas**는 저장소를 펼쳐 볼 수 있는 상자와 연결선으로 그리는 Claude Code 플러그인이다. 커밋을 선택하면 변경이 걸친 구성 요소가 강조된다. AI가 여러 파일을 한꺼번에 수정했을 때, 어떤 파일부터 열어야 할지 정하는 데 쓸 수 있다. [Atlas 공식 저장소](https://github.com/papapitufo/atlas)

## Claude가 구조를 묶고, 빌더가 코드에서 관계를 읽는다

Atlas는 두 단계로 그림을 만든다. 먼저 Claude가 파일을 역할에 따라 묶고 구성 요소의 이름과 설명을 붙인다. 그다음 빌더가 코드의 `import`, 인식할 수 있는 데이터베이스 테이블, 외부 서비스, Git 이력을 읽어 지도에 반영한다. 상자를 더블클릭하면 더 작은 구성 요소와 파일을 볼 수 있다. [Atlas의 동작 방식](https://github.com/papapitufo/atlas#how-it-works)

그림을 읽을 때는 상자의 이름과 화살표의 의미를 따로 확인할 필요가 있다. 가령 `주문 → 결제`의 근거가 결제 클라이언트를 가져오는 `import`라면, 코드에 의존성이 있다는 사실까지 알 수 있다. **주문 취소 요청에서 실제로 결제 API를 호출하는지**는 진입점과 호출 조건을 열어 확인해야 한다. 화살표를 따라가며 근거를 좁히면, 넓은 그림에서 구체적인 리뷰 질문으로 넘어가기 쉽다.

## Pi 사례에서 지도가 답한 질문과 CLI로 돌아간 질문

Robi Möller는 오픈소스 에이전트 도구인 **Pi**에 Atlas를 적용했다. 첫 화면에서 주요 구성 요소와 외부 연결을 보고, Pi 상자를 펼쳐 CLI 중심의 내부 구조를 살폈다. 여기까지는 지도가 탐색 범위를 좁혀 줬다. 주요 에이전트 루프의 정확한 위치를 물었을 때는 시각화에 담긴 정보만으로 답을 얻기 어려워 Claude Code CLI에서 다시 질문했다. [Möller의 Pi 적용기](https://www.robimoller.com/blog/article/2026/12/visualizing-code-helps-a-lot)

이때 Pi의 패키지 설명이 다음 단서가 된다. 공식 저장소는 `pi-ai`를 여러 모델 제공자를 연결하는 API로, `pi-agent-core`를 도구 호출과 상태를 관리하는 런타임으로 소개한다. 루프의 진입점을 찾는다면 `pi-agent-core` 문서에서 시작해 CLI의 호출부로 이어가는 편이 구체적이다. [Pi 패키지 구성](https://github.com/earendil-works/pi#packages) · [Pi 에이전트 런타임 문서](https://github.com/earendil-works/pi/blob/main/packages/agent/README.md)

## PR 리뷰에서는 변경이 건넌 경계부터 본다

Atlas 하단의 Git 타임라인에서는 커밋 하나나 여러 커밋을 골라 변경된 상자를 확인할 수 있다. 플러그인의 훅을 사용하는 환경에서는 Claude가 코드를 바꾼 작업 턴도 별도 줄에 표시되며, 커밋 전 수정도 살펴볼 수 있다. 작업 턴은 Claude에게 맡긴 수정의 범위를 확인할 때, 커밋 범위는 PR에 들어간 변경을 검토할 때 유용하다. [Atlas 기능 설명](https://github.com/papapitufo/atlas#what-you-can-do)

앞의 주문 취소 PR이라면 먼저 **주문 상태를 바꾸는 코드**, **외부 결제에 취소를 요청하는 코드**, **실패 후 재시도를 담당하는 코드**를 연다. 그다음 결제 취소는 성공했지만 주문 상태 저장은 실패한 상황을 떠올려 본다. 다시 실행했을 때 이미 취소된 결제를 어떻게 처리하는가? 이 질문에 답하려면 변경된 파일의 diff와 실패 경로를 다룬 테스트를 확인해야 한다. 상자 세 개를 확인하고 나면 나머지 파일도 어떤 동작에 영향을 주는지 맥락을 잡고 읽을 수 있다.

![PR의 커밋을 선택하고 주문 상태·결제 취소·재시도 코드를 연다. 결제 취소가 성공하고 주문 상태 저장이 실패한 경우의 diff와 테스트를 살펴, 재시도 시 이미 취소된 결제를 어떻게 처리하는지 확인한다.](/assets/img/architecture/atlas-pr-review-ko.svg)

그림과 아래 의사코드는 가상 PR에서 리뷰어가 확인할 순서를 보여준다.

```text
PR의 커밋 범위를 선택한다
주문 상태 변경, 외부 결제 취소, 재시도를 담당하는 코드를 연다
결제 취소 성공과 주문 상태 저장 실패를 가정한다
변경 파일의 diff와 해당 실패 경로의 테스트를 읽는다
재시도 시 이미 취소된 결제를 어떻게 처리하는지 확인한다
```

생성한 지도를 팀에 전달할 때는 공유본에 소스 코드가 포함되는지도 확인할 필요가 있다. Atlas 문서에 따르면 질문 기능에 쓰이는 소스가 산출물에 들어갈 수 있으며, 빌드의 `--no-source` 옵션으로 뺄 수 있다. [Atlas 공유 및 빌드 옵션](https://github.com/papapitufo/atlas#how-it-works)

이 글은 GeekNews가 소개한 Pi 적용기와 Atlas·Pi의 공개 문서를 대조해 작성했다. 주문 취소 PR은 검토 순서를 설명하기 위한 가상 사례이며, 이 글을 위해 Atlas를 설치하거나 지도를 생성하지 않았다. [GeekNews 소개 글](https://news.hada.io/topic?id=38794)
