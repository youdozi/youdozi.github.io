---
kind: post
publishedAt: "2026-11-15T12:55:40.302334+00:00"
updatedAt: "2026-12-25T02:37:40Z"
reviewedAt: "2026-12-25"
reviewStatus: source-audited
reviewScope: "2026년 12월 25일에 Orca 1.4.322, Herdr 앱 0.1.21, herdr-core 0.1.23, Herdr TUI 0.9.5를 공식 문서와 저장소로 확인했습니다. 이 블로그의 이전 실습 두 건의 결과를 인용했으며 제품을 새로 실행하지 않았습니다."
reviewSources:
  - https://orca.dev/docs/review/annotate-ai-diff
  - https://orca.dev/docs/review/commit-push
  - https://orca.dev/docs/model/agents-sessions
  - https://orca.dev/docs/ssh
  - https://orca.dev/docs/mobile
  - https://herdr.dev/tui/docs/connecting-machines/
  - https://herdr.dev/
  - https://herdr.dev/mobile
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md
  - https://orca.dev/
  - https://orca.dev/docs/ways-to-run
  - https://orca.dev/docs/model/worktrees
  - https://orca.dev/docs/review/diff-viewer
  - https://orca.dev/docs/install
  - https://orca.dev/docs/telemetry
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js
  - https://herdr.dev/tui/docs/install/
  - https://orca.dev/docs/plugins/overview
  - https://orca.dev/docs/cli/automations
  - https://herdr.dev/tui/docs/plugins/
  - https://orca.dev/docs/first-session
  - https://herdr.dev/guide/
  - https://herdr.dev/tui/docs/cli-reference/
  - https://orca.dev/docs/review/github
  - https://orca.dev/docs/remote-servers
  - https://orca.dev/docs/model/session-restore
  - https://orca.dev/docs/settings
  - https://herdr.dev/core/
  - https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md
  - https://herdr.dev/tui/docs/session-state/
language: ko
translationKey: 2026-11-15-orca-herdr-comparison
routeSlug: 2026-11-15-orca-herdr-comparison
title: "Orca와 Herdr 비교: AI 코딩 에이전트를 어디서 어떻게 관리할까?"
description: "Orca와 Herdr의 worktree, 세션 유지, 코드 검토, 원격 작업과 확장 방식을 비교하고 장단점을 살펴봅니다."
categories: [ai]
tags: [orca, herdr, ai-agent, git-worktree, developer-tools]
---

**에이전트가 바꾼 코드를 화면에서 검토하고 PR까지 처리하려면 Orca를 고른다. 주로 터미널에서 일하거나 화면을 직접 바꿔 쓰고 싶다면 Herdr를 고른다.** 둘 다 여러 코딩 에이전트를 실행하고 Git worktree를 만들 수 있으므로, 결과를 어디서 검토하고 실행 중인 작업으로 어떻게 돌아올지가 선택을 가른다.

<div style="overflow-wrap: normal">

| 내 상황 | 먼저 써 볼 도구 | 이유 | 주의할 점 |
| --- | --- | --- | --- |
| 코드 변경을 화면에서 검토하고 PR까지 처리 | Orca | worktree마다 diff가 있다. 줄 단위 의견을 모아 에이전트에게 보내고, 같은 앱에서 커밋·푸시·PR 생성까지 할 수 있다 | 지원하는 에이전트를 기본적으로 승인 요청 없이 실행한다 |
| 로컬이든 SSH든 터미널 안에서 오래 실행 | Herdr TUI | 지금 쓰는 터미널 안에서 돌아간다. 연결을 끊어도 에이전트가 계속 실행되고, SSH 머신 여러 대를 한 창에서 볼 수 있다 | TUI의 에이전트는 Herdr 데스크톱 앱과 휴대폰 앱에 나타나지 않는다. Herdr 데스크톱 앱과 Orca도 SSH 호스트에서 에이전트를 계속 실행하므로, 별도 창이 편하다면 함께 검토한다 |
| 휴대폰에서 확인 | 둘 다 가능 | Orca 앱은 대화와 변경 파일을 보여 주고 커밋도 할 수 있다. Herdr 앱은 계정 없이 SSH로 에이전트의 실제 터미널을 연다 | Orca 앱은 베타이고 Relay로 연결하려면 로그인해야 한다. Herdr 앱에는 SSH 접속과 herdr-core가 필요하다. TUI는 SSH 클라이언트로 접속한다 |
| 화면 배치를 바꾸거나 패널을 직접 추가 | Herdr 데스크톱 앱 | 레이아웃·단축키·패널이 모두 파일이라 에이전트에게 수정을 맡길 수 있다 | 앱에 기능을 더하는 스크립트인 모드(mod)는 사용자와 같은 권한으로 실행되며, 프로그램 실행이나 네트워크 요청마다 허락을 구하지 않는다 |
| 짧은 수정 하나 | 둘 다 없어도 됨 | 지금 쓰는 터미널과 Git으로 충분할 수 있다 | 어느 쪽이든 관리할 worktree와 세션이 늘어난다 |

</div>

이 표는 Orca의 [줄 단위 의견](https://orca.dev/docs/review/annotate-ai-diff), [커밋과 PR](https://orca.dev/docs/review/commit-push), [에이전트 실행 기본값](https://orca.dev/docs/model/agents-sessions), [SSH](https://orca.dev/docs/ssh), [모바일](https://orca.dev/docs/mobile) 문서와 Herdr의 [SSH 머신](https://herdr.dev/tui/docs/connecting-machines/), [화면 구성 파일](https://herdr.dev/), [휴대폰 앱](https://herdr.dev/mobile), [모드 보안](https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md) 문서를 근거로 했다.

비교 대상은 [Orca](https://orca.dev/)와 [Herdr](https://herdr.dev/)다. Herdr는 데스크톱 앱, 터미널용 **Herdr TUI**, 별도 터미널 런타임 **herdr-core**로 나뉜다. 2026년 12월 25일에 공식 문서와 저장소를 확인했다. 당시 버전은 Orca 1.4.322, Herdr 앱 0.1.21, herdr-core 0.1.23, Herdr TUI 0.9.5다. 위 선택은 이 자료를 읽고 판단한 것이며 성능 시험 결과가 아니다.

## 한눈에 보는 차이

<div style="overflow-wrap: normal">

| 기준 | Orca | Herdr |
| --- | --- | --- |
| 중심 화면 | 에이전트·편집기·diff·브라우저를 모은 데스크톱 개발 환경 | 데스크톱 앱과 별도의 TUI; herdr-core는 화면 없이 터미널 실행 |
| 작업 분리 | 작업별 Git worktree를 만들고 브랜치·터미널·브라우저를 연결 | 앱과 TUI에서 worktree를 만들 수 있음. 일반 터미널 pane이 항상 독립 worktree인 것은 아님 |
| 코드 확인 | worktree diff, 줄 단위 의견, 파일별 스테이징, PR 화면 | 앱의 Changes 패널은 커밋하지 않은 diff를 보여 주고 전체를 한꺼번에 커밋함. 앱 문서에서 줄 단위 의견이나 PR 기능은 찾지 못함. TUI에서는 터미널 도구나 플러그인을 사용 |
| 창을 닫은 뒤 | 백그라운드 데몬이 살아 있으면 에이전트가 계속 실행됨. Quit Completely를 선택하면 종료됨 | 앱은 herdr-core, TUI는 자체 서버에서 에이전트가 계속 실행됨 |
| 데스크톱 플랫폼 | macOS(Apple silicon·Intel), Windows, Linux | 앱: macOS(Apple silicon), Windows x86_64, Linux. TUI: Intel Mac도 지원 |
| 확장 방식 | CLI·스킬·스케줄·플러그인 | 앱의 레이아웃·모드, TUI 플러그인, herdr-core CLI와 API |
| 사용 정보 수집 | 데스크톱 앱이 제품 사용 정보를 수집하며 설정에서 끌 수 있음 | 데스크톱 앱이 기본적으로 하루 한 번 사용 정보를 보내며 설정에서 끌 수 있음 |
| 라이선스와 가격 | MIT, 앱 무료 | Apache 2.0, 앱 무료 |

</div>

두 도구 모두 모델 사용료와 원격 머신 비용은 별도다. Orca는 호스팅을 판매하지 않으며, 원격 실행에는 사용자가 관리하는 머신이나 클라우드 계정을 쓴다. [Orca 실행 방식](https://orca.dev/docs/ways-to-run)

표는 Orca의 [worktree](https://orca.dev/docs/model/worktrees), [diff](https://orca.dev/docs/review/diff-viewer), [설치](https://orca.dev/docs/install), [사용 정보](https://orca.dev/docs/telemetry) 문서와 Herdr의 [공식 사이트](https://herdr.dev/), [Changes 패널 소스](https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js), [사용 정보 전송 내용](https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md), [TUI 설치 안내](https://herdr.dev/tui/docs/install/)를 기준으로 정리했다. 확장 방식은 [Orca 플러그인](https://orca.dev/docs/plugins/overview), [Orca 자동화](https://orca.dev/docs/cli/automations), [Herdr TUI 플러그인](https://herdr.dev/tui/docs/plugins/) 문서에서 확인했다. 표에 있는 기능을 모두 직접 시험하지는 않았다.

## 같은 일을 맡겼을 때 달라지는 흐름

예를 들어 한 저장소에서 API 수정과 테스트 보강을 동시에 맡긴다고 하자. 두 작업이 같은 파일을 건드릴 가능성이 있다면 먼저 작업별 worktree를 나눈다. 각 에이전트가 무엇을 읽고 쓸지 범위를 정하고, 작업이 끝나면 각각의 변경을 검토한 뒤 통합한다.

Orca에서는 작업마다 worktree를 열고, 그 안에서 에이전트를 실행하고 diff를 확인한다. [첫 작업 안내](https://orca.dev/docs/first-session)는 독립 worktree 여러 개에서 에이전트를 실행한 뒤 각 diff를 검토하는 과정을 설명한다.

Herdr 데스크톱 앱에서는 공식 가이드가 작업별 worktree 생성 요청과 에이전트 실행을 예로 든다. TUI는 workspace·tab·pane을 관리하며 별도의 worktree 기능도 제공한다. 일반 pane을 여러 개 열었다는 사실만으로 각각 다른 작업 디렉터리를 가진다고 가정하지 말고, 작업을 시작하기 전에 경로와 브랜치를 확인한다. [앱 가이드](https://herdr.dev/guide/) · [TUI worktree 명령](https://herdr.dev/tui/docs/cli-reference/)

![기준 커밋에서 작업 트리 A와 B를 만들고 각각 다른 값을 기록한 뒤, 각 파일과 변경 목록을 확인하고 기준 파일과 대조한다](/assets/img/architecture/orca-herdr-workflow-ko.svg)

그림은 아래 Git 예제의 파일 흐름을 보여 준다. 에이전트를 실행하거나 자동으로 결과를 병합하는 과정은 포함하지 않는다.

## worktree 분리를 직접 확인하는 예제

다음 예제는 Git이 설치된 macOS 또는 Linux 셸에서 실행한다. 임시 저장소와 두 worktree를 만들기 때문에 기존 프로젝트를 변경하지 않는다. Orca나 Herdr의 설치·설정 방법을 대체하는 예제는 아니다.

```sh
#!/bin/sh
set -eu
case_dir=$(mktemp -d)
git init -q "$case_dir/repo"
git -C "$case_dir/repo" config user.name 'Example Author'
git -C "$case_dir/repo" config user.email 'example@example.invalid'
printf 'base\n' > "$case_dir/repo/app.txt"
git -C "$case_dir/repo" add app.txt
git -C "$case_dir/repo" commit -qm 'Initial commit'
git -C "$case_dir/repo" worktree add -qb task-a "$case_dir/task-a" HEAD
git -C "$case_dir/repo" worktree add -qb task-b "$case_dir/task-b" HEAD
printf 'task A\n' > "$case_dir/task-a/app.txt"
printf 'task B\n' > "$case_dir/task-b/app.txt"
printf 'A: '; cat "$case_dir/task-a/app.txt"
printf 'B: '; cat "$case_dir/task-b/app.txt"
printf 'base: '; cat "$case_dir/repo/app.txt"
printf 'A 변경 파일: '; git -C "$case_dir/task-a" diff --name-only
printf 'B 변경 파일: '; git -C "$case_dir/task-b" diff --name-only
```

로컬 셸에서 확인한 출력은 다음과 같다.

```text
A: task A
B: task B
base: base
A 변경 파일: app.txt
B 변경 파일: app.txt
```

각 worktree의 파일 내용은 독립적이지만 두 작업 모두 `app.txt`를 수정했다. 따라서 실제 프로젝트에서 두 결과를 합칠 때 충돌이나 의미상 모순이 생길 수 있다. worktree는 파일 변경을 분리할 뿐 DB·포트·외부 서비스·자격 증명을 자동 격리하거나 코드 충돌을 해결하지 않는다. 임시 디렉터리는 예제가 자동으로 삭제하지 않는다.

실제 작업 환경에서 worktree를 정리할 때는 도구별 삭제 범위도 확인한다. Orca는 확인 후 worktree와 브랜치를 제거할 수 있으며, Herdr TUI의 worktree 제거 명령은 체크아웃을 제거해도 브랜치는 삭제하지 않는다고 설명한다. 수정 사항과 미병합 커밋을 확인한 뒤 정리한다. [Orca worktree](https://orca.dev/docs/model/worktrees) · [Herdr TUI CLI](https://herdr.dev/tui/docs/cli-reference/)

## Orca의 장점과 고려할 점

Orca의 강점은 **작업부터 결과 검토까지 이어지는 화면**이다. [diff viewer](https://orca.dev/docs/review/diff-viewer)는 변경된 파일과 줄을 보여 주고, 충돌 해결 화면과 파일별 스테이징을 제공한다. worktree를 벗어나지 않고 PR을 열어 검사 결과까지 볼 수 있다. [PR과 검사](https://orca.dev/docs/review/github) 브라우저와 편집기를 같은 작업 공간에서 사용할 수 있어 웹 UI를 고치고 직접 확인하는 흐름을 구성하기 좋다.

[원격 실행 안내](https://orca.dev/docs/ways-to-run)는 SSH 호스트나 사용자가 관리하는 서버를 선택하는 방법도 설명한다. 실행 중인 Orca 하나를 여러 기기에서 함께 쓰는 Remote Orca Server는 아직 [베타](https://orca.dev/docs/remote-servers)다. 원격 작업이 가능하다는 것과 모든 환경이 기본적으로 같은 권한으로 안전하게 격리된다는 것은 다르다. 원격 머신의 계정과 비밀, 네트워크 접근은 별도로 관리해야 한다.

[세션 복원 안내](https://orca.dev/docs/model/session-restore)에 따르면 앱을 종료해도 백그라운드 데몬이 살아 있으면 에이전트가 계속 실행된다. Quit Completely를 선택하거나 호스트가 재부팅되거나 데몬이 비정상 종료되면 터미널에서 실행 중이던 에이전트도 끝나므로 직접 다시 시작해야 한다.

첫 작업을 맡기기 전에 권한 설정을 확인한다. Orca는 worktree가 샌드박스 역할을 한다고 보고, 지원하는 에이전트를 승인 요청을 건너뛰는 옵션으로 실행한다. Codex는 이 옵션 때문에 자체 샌드박스까지 꺼진다. 하지만 worktree는 저장소의 파일을 나눌 뿐 컴퓨터의 다른 영역이나 네트워크 접근을 막지 않는다. **Settings → Agents**에서 Manual·Auto·Yolo 중 하나를 고르거나 에이전트별 실행 옵션을 바꿀 수 있다. [실행 기본값](https://orca.dev/docs/model/agents-sessions) · [권한 설정](https://orca.dev/docs/settings)

지금 쓰는 터미널을 벗어나고 싶지 않거나 데스크톱 환경을 새로 익히기 부담스럽다면 Orca는 맞지 않는다. 단일 터미널 작업만 필요하다면 여러 화면과 작업 공간이 오히려 불필요할 수 있다. 동시에 여러 에이전트를 돌리면 모델 사용량이 늘 수 있고, 독립적으로 변경한 결과마다 검토가 필요하다. Orca 자체가 모델 응답의 정확성을 보장하지는 않는다.

## Herdr의 장점과 고려할 점

Herdr의 강점은 **실행 중인 터미널과 에이전트를 유지하면서 작업 공간을 구성하는 유연성**이다. [herdr-core](https://herdr.dev/core/)는 창이 닫혀도 관리 중인 터미널을 유지하고, 에이전트가 다른 작업을 시작해 결과를 읽는 인터페이스를 설명한다. 앱의 레이아웃과 모드를 조정하는 사용 방식도 [공식 가이드](https://herdr.dev/guide/)에 소개돼 있다.

Herdr를 쓸 때는 앱과 TUI를 구분해야 한다. 공식 사이트에 따르면 데스크톱 앱은 herdr-core를 사용하지만, **Herdr TUI는 별도 서버를 사용하며 두 환경의 에이전트 목록은 공유되지 않는다.** 앱을 닫는 것과 컴퓨터 또는 런타임을 재시작하는 것도 다르다. 데스크톱 앱 쪽은 창을 닫거나 앱을 업데이트해도 core가 살아 있으면 프로세스가 유지되지만, 기기를 재부팅하거나 core가 중지되면 프로세스가 멈춘다. [FAQ](https://herdr.dev/)는 그 뒤 pane이 같은 폴더의 셸로 돌아오며 에이전트는 직접 다시 시작해야 한다고 설명한다. [herdr-core 0.1.23 변경 기록](https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md)에는 pi처럼 재개 방법을 터미널에 알려 주는 프로그램은 다시 시작된다는 예외가 있다. 이 동작은 직접 시험하지 않았다.

TUI에는 별도의 복원 규칙이 있다. 연결을 끊었다 다시 붙이면 서버가 살아 있는 동안 기존 프로세스가 유지된다. 서버가 재시작되면 프로세스는 종료되고, 레이아웃 복원과 지원 에이전트 세션 재개는 별도 기능이다. [TUI 세션 복원](https://herdr.dev/tui/docs/session-state/)

줄 단위 검토와 PR 처리를 기본 화면 하나에서 끝내고 싶거나 Intel Mac에서 데스크톱 앱을 써야 한다면 Herdr는 맞지 않는다. 커스터마이징이 많을수록 어떤 모드가 어떤 권한과 외부 연결을 사용하는지 확인할 책임도 커진다. 또 Herdr 앱의 상태 표시는 [OSC 7501](https://herdr.dev/core/)을 보고하는 프로그램에 의존한다. 지원하지 않는 프로그램도 실행할 수 있지만 상태가 표시되지 않을 수 있다. TUI의 에이전트 감지 방식과 앱의 상태 표시를 같은 기능으로 단정하지 말자.

## 어떤 상황에서 선택할까?

첫 번째 표에서 시작할 도구를 고른 뒤 작은 작업으로 시험해 본다. 이 블로그의 실습 두 건에서 무엇을 확인해야 하는지 볼 수 있다.

12월 17일에는 [T3 Code, Orca, Herdr에 같은 버그 두 개](/ko/posts/2026-12-17-t3-code-orca-herdr-same-task/)를 맡겼다. Apple M2 Mac 한 대에서 Orca 1.4.311과 Herdr TUI 0.9.5로 worktree를 만들고, 그 안에서 작은 로컬 모델 Qwen3-4B를 쓰는 OpenCode CLI를 실행했다. 테스트를 따로 다시 실행한 결과 Orca는 두 수정이 모두 통과했고 Herdr는 하나도 통과하지 못했다. Herdr에서는 모델이 잘못된 절대 경로를 넣어 파일 읽기나 편집이 거부됐다. 도구마다 작업 경로가 달랐으므로, 이 결과로 어느 제품이 코드를 더 잘 고친다고 말할 수는 없다.

12월 18일에는 [Codex CLI로 다른 수정 두 건](/ko/posts/2026-12-18-orca-herdr-parallel-development/)을 맡기면서 모델을 호출하기 전에 실제 worktree 경로를 확인했다. Orca 1.4.313과 Herdr TUI 0.9.5 모두 두 수정이 통과했다. 모델과 에이전트도 달라졌으므로 두 결과를 직접 비교할 수는 없다. 두 실습 모두 속도를 재지 않았고 Herdr 데스크톱 앱은 시험하지 않았다.

어느 도구를 시험하든 worktree 경로와 권한부터 확인한다. 그다음 같은 저장소·작업·모델로 변경 확인, 중단 후 복귀, 결과 통합 과정을 비교한다. .
