---
kind: post
publishedAt: "2026-11-16T10:00:55.388366+00:00"
updatedAt: "2026-12-25T02:37:40Z"
reviewedAt: "2026-12-25"
reviewStatus: source-audited
reviewScope: "2026년 12월 25일에 T3 Code 0.1.17, Orca 1.4.322, Herdr 앱 0.1.21, herdr-core 0.1.23, Herdr TUI 0.9.5를 공식 문서와 저장소로 확인했습니다. 이 블로그의 이전 실습 두 건의 결과를 인용했으며 제품을 새로 실행하지 않았습니다."
reviewSources:
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/diffs.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/source-control.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/permission-modes.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/remote-access.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/subagents.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/README.md
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/faq.md
  - https://orca.dev/docs/review/annotate-ai-diff
  - https://orca.dev/docs/model/agents-sessions
  - https://orca.dev/docs/ssh
  - https://orca.dev/docs/agents/native-chat
  - https://orca.dev/docs/mobile
  - https://herdr.dev/tui/docs/connecting-machines/
  - https://herdr.dev/
  - https://herdr.dev/core/
  - https://herdr.dev/mobile
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md
  - https://github.com/pingdotgg/t3code/tree/v0.1.17
  - https://orca.dev/
  - https://orca.dev/docs/model/worktrees
  - https://herdr.dev/guide/
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/install.md
  - https://orca.dev/docs/install
  - https://herdr.dev/tui/docs/install/
  - https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js
  - https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/background-service.md
  - https://orca.dev/docs/review/diff-viewer
  - https://orca.dev/docs/review/commit-push
  - https://orca.dev/docs/cli/overview
  - https://orca.dev/docs/settings
  - https://orca.dev/docs/model/session-restore
  - https://orca.dev/docs/ways-to-run
  - https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md
  - https://herdr.dev/tui/docs/session-state/
language: ko
translationKey: 2026-11-16-t3code-orca-herdr
routeSlug: 2026-11-16-t3code-orca-herdr
title: "T3 Code·Orca·Herdr 비교: AI 코딩 작업에 맞는 도구 선택하기"
description: "T3 Code·Orca·Herdr의 작업 관리, worktree, 코드 검토, 권한과 세션 유지 방식을 비교하고 장단점과 선택 조건을 살펴봅니다."
categories: [ai]
tags: [t3-code, orca, herdr, ai-agent, git-worktree]
---

**요청·승인·변경을 대화 스레드에서 확인하면서 데스크톱·웹·휴대폰에서 이어 보고 싶다면 T3 Code부터 써 본다. worktree마다 편집기·브라우저·diff를 함께 두고 싶다면 Orca, 주로 터미널에서 일하거나 화면을 직접 바꿔 쓰고 싶다면 Herdr가 맞는다.** 셋 다 여러 에이전트를 실행하고 worktree를 만들 수 있으므로, 작업을 시작하고 검토하고 다시 돌아오는 방식을 비교한다.

<div style="overflow-wrap: normal">

| 내 상황 | 먼저 써 볼 도구 | 이유 | 주의할 점 |
| --- | --- | --- | --- |
| 코드 변경을 화면에서 검토하고 PR까지 처리 | Orca 또는 T3 Code | 둘 다 diff의 줄에 의견을 달아 에이전트에게 보내고 PR을 열 수 있다. Orca는 worktree, T3 Code는 대화 스레드를 중심으로 묶는다 | 둘 다 기본적으로 승인 요청 없이 에이전트를 실행한다. T3 Code는 웹과 데스크톱에서 Git actions가 기본으로 숨겨져 있으므로 먼저 켜야 하며, 한 턴의 diff가 브랜치 전체의 변경은 아니다 |
| 로컬이든 SSH든 터미널 안에서 오래 실행 | Herdr TUI | 지금 쓰는 터미널 안에서 돌아간다. 연결을 끊어도 에이전트가 계속 실행되고, SSH 머신 여러 대를 한 창에서 볼 수 있다 | TUI의 에이전트는 Herdr 데스크톱 앱과 휴대폰 앱에 나타나지 않는다. Herdr 데스크톱 앱과 Orca도 SSH 호스트에서 에이전트를 계속 실행하며, T3 Code를 켜 두고 쓰려면 백그라운드 서비스가 필요하다 |
| 휴대폰에서 확인 | T3 Code | 정식 출시된 iOS·Android 앱에서 데스크톱·웹과 같은 스레드를 보고 승인과 PR까지 처리할 수 있다 | Orca 앱에서도 승인과 PR 의견을 처리할 수 있지만 아직 베타다. Herdr 앱은 SSH로 실제 터미널을 연다. 어느 앱을 쓰든 에이전트를 실행하는 컴퓨터가 깨어 있어야 한다 |
| 대화 중에 모델을 바꾸거나 다른 에이전트에게 일을 넘김 | T3 Code 또는 Orca | T3 Code는 한 스레드에서 모델을 바꾸거나 다른 에이전트에게 작업을 맡길 수 있다. Orca도 채팅 화면에서 모델을 바꾸고 다른 에이전트에게 대화를 넘길 수 있다 | T3 Code에는 지원하는 에이전트나 ACP를 쓰는 에이전트가 필요하며, FAQ는 로컬 모델을 지원하지 않는다고 설명한다. Orca에서는 에이전트에 따라 고를 수 있는 항목이 다르다. Herdr에는 보조 에이전트를 실행하는 명령이 있다 |
| 화면 배치를 바꾸거나 패널을 직접 추가 | Herdr 데스크톱 앱 | 레이아웃·단축키·패널이 모두 파일이라 에이전트에게 수정을 맡길 수 있다 | 앱에 기능을 더하는 스크립트인 모드(mod)는 사용자와 같은 권한으로 실행되며, 프로그램 실행이나 네트워크 요청마다 허락을 구하지 않는다 |
| 짧은 수정 하나 | 셋 다 없어도 됨 | 지금 쓰는 터미널과 Git으로 충분할 수 있다 | 어느 도구든 관리할 세션과 설정이 늘어난다 |

</div>

이 표는 T3 Code의 [diff](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/diffs.md), [Git actions](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/source-control.md), [권한](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/permission-modes.md), [원격 접속](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/remote-access.md), [작업 위임](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/subagents.md) 문서와 [README](https://github.com/pingdotgg/t3code/blob/v0.1.17/README.md), [FAQ](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/faq.md), Orca의 [줄 단위 의견](https://orca.dev/docs/review/annotate-ai-diff), [에이전트 실행 기본값](https://orca.dev/docs/model/agents-sessions), [SSH](https://orca.dev/docs/ssh), [채팅 화면](https://orca.dev/docs/agents/native-chat), [모바일](https://orca.dev/docs/mobile) 문서, Herdr의 [SSH 머신](https://herdr.dev/tui/docs/connecting-machines/), [화면 구성 파일](https://herdr.dev/), [보조 에이전트](https://herdr.dev/core/), [휴대폰 앱](https://herdr.dev/mobile), [모드 보안](https://github.com/herdrdev/herdr-app/blob/v0.1.21/docs/security.md) 문서를 근거로 했다.

비교 대상은 [T3 Code](https://github.com/pingdotgg/t3code/tree/v0.1.17), [Orca](https://orca.dev/), [Herdr](https://herdr.dev/)다. T3 Code는 T3 Stack과 별개다. 2026년 12월 25일에 공식 문서와 저장소를 확인했다. 당시 버전은 T3 Code 0.1.17, Orca 1.4.322, Herdr 앱 0.1.21, herdr-core 0.1.23, Herdr TUI 0.9.5다. 위 선택은 이 자료를 읽고 판단한 것이며 성능 시험 결과가 아니다.

## 무엇을 중심으로 작업하는가?

<div style="overflow-wrap: normal">

| 기준 | T3 Code | Orca | Herdr |
| --- | --- | --- | --- |
| 주된 사용 흐름 | 프로젝트와 스레드에서 요청·승인·변경 확인 | worktree별 에이전트·파일·브라우저·diff 관리 | 앱이나 TUI에서 터미널과 에이전트를 관리하고 화면을 직접 구성 |
| 작업 분리 | 스레드마다 새 worktree나 기본 체크아웃을 선택 | 작업마다 worktree와 브랜치 생성 | 앱과 TUI에 worktree 기능이 있음. pane 자체가 worktree는 아님 |
| 변경 검토 | 한 턴의 변경, 커밋하지 않은 변경, 브랜치 전체를 나눠 확인 | worktree diff·줄 단위 의견·파일별 스테이징 | 앱의 Changes 패널은 커밋하지 않은 diff를 보여 주고 전체를 한꺼번에 커밋함. TUI에서는 터미널 도구나 플러그인을 사용 |
| 승인 요청 | 새 스레드의 기본값은 Full access이며 스레드마다 바꿀 수 있음 | 지원하는 에이전트를 승인 요청을 건너뛰는 옵션으로 실행하며, 설정에서 Manual·Auto·Yolo를 고를 수 있음 | 에이전트가 실제 터미널에서 돌므로 각 에이전트에서 권한을 설정 |
| 창을 닫은 뒤 | 데스크톱 앱의 마지막 창을 닫으면 로컬 서버가 멈춤. 백그라운드 서비스는 계속 실행됨 | 백그라운드 데몬이 살아 있으면 에이전트가 계속 실행됨. Quit Completely를 선택하면 종료됨 | 앱은 herdr-core, TUI는 자체 서버에서 에이전트가 계속 실행됨 |
| 원격 활용 | 서버에 다른 기기를 연결하거나 데스크톱 앱에서 SSH 호스트를 추가 | SSH 호스트와 원격 Orca 서버 | SSH 머신을 앱/core와 TUI에 각각 등록 |
| 데스크톱 플랫폼 | macOS, Windows, Linux | macOS(Apple silicon·Intel), Windows, Linux | 앱: macOS(Apple silicon), Windows x86_64, Linux. TUI: Intel Mac도 지원 |
| 라이선스와 가격 | MIT, 앱 무료. T3 Connect는 호스트 3대까지 무료이며 유료 T3 Chat 요금제로 한도를 늘릴 수 있음 | MIT, 앱 무료 | Apache 2.0, 앱 무료 |

</div>

세 도구 모두 모델 사용료와 원격 머신 비용은 별도다. T3 Code의 [소스 제어 문서](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/source-control.md), Orca의 [worktree 문서](https://orca.dev/docs/model/worktrees), Herdr의 [앱 가이드](https://herdr.dev/guide/)가 각 흐름의 근거다. 플랫폼은 [T3 Code](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/install.md), [Orca](https://orca.dev/docs/install), [Herdr TUI](https://herdr.dev/tui/docs/install/)의 설치 안내에서, Changes 패널은 [소스](https://github.com/herdrdev/herdr-app/blob/v0.1.21/defaults/mods/changes/main.js)에서 확인했다. 표에 없는 기능이라고 해서 지원하지 않는다는 뜻은 아니다.

## T3 Code: 대화와 실행 결과를 함께 따라가고 싶을 때

T3 Code는 설치된 제공자를 프로젝트와 스레드에 연결해 작업한다. [v0.1.17 README](https://github.com/pingdotgg/t3code/blob/v0.1.17/README.md)는 모바일·웹·데스크톱 클라이언트와 Codex·Claude Code 등 기존 제공자 연결을 설명한다. T3 Code가 모델을 제공하지는 않으므로 에이전트를 먼저 설치하고 로그인해야 한다.

장점은 작업 요청과 실행 과정, 승인, 변경 내용을 한 스레드에서 따라갈 수 있다는 점이다. 소스 제어 문서는 턴 자체의 변경과 기준 브랜치 전체의 변경을 구분한다. 예를 들어 에이전트가 최신 코드를 가져온 뒤 수정했다면, 턴의 변경 목록만 읽고 전체 브랜치 검토를 끝냈다고 판단해서는 안 된다.

새 스레드는 Full access로 시작하므로 명령과 편집을 승인 요청 없이 실행한다. 권한 모드의 의미도 제공자마다 같지 않다. [권한 문서](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/permission-modes.md)를 기준으로 모드를 고르고 실제 승인 요청을 확인해야 한다. 승인 화면이 있다는 사실이 운영체제의 파일·네트워크 접근까지 격리했다는 뜻은 아니다.

원격 사용에서도 서버 수명이 중요하다. [원격 접속 문서](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/remote-access.md)는 데스크톱 앱의 마지막 창을 닫으면 로컬 서버가 중지된다고 설명한다. 작업을 계속 실행하려면 별도의 [백그라운드 서비스](https://github.com/pingdotgg/t3code/blob/v0.1.17/docs/user/background-service.md)를 설치한다. Linux, macOS, Windows에서 쓸 수 있다. Windows와 macOS에서는 로그아웃하면 서비스가 멈추며, 어느 플랫폼이든 컴퓨터가 깨어 있어야 한다. 서버에 제공자의 인증과 저장소도 준비해야 한다.

쓰려는 에이전트를 T3 Code가 지원하지 않고 ACP로도 연결할 수 없거나, 에이전트의 원래 터미널 화면을 중심으로 일하고 싶다면 T3 Code는 맞지 않는다.

## Orca: 작업별 개발 화면과 변경 검토를 묶고 싶을 때

Orca는 작업마다 worktree를 만들고 해당 공간에서 에이전트·편집기·브라우저·diff를 다루는 개발 환경이다. [diff 문서](https://orca.dev/docs/review/diff-viewer)는 변경 줄, 파일별 스테이징과 충돌 해결 화면 등을 설명한다. 같은 worktree에서 [커밋·푸시·PR 생성](https://orca.dev/docs/review/commit-push)까지 할 수 있다. UI를 수정하면서 브라우저로 확인하고 변경 내용을 검토하는 개발 흐름을 구성하기 좋다.

장점은 작업 파일과 검토 화면을 같은 worktree 안에서 함께 볼 수 있다는 점이다. 여러 에이전트를 쓰더라도 어느 브랜치의 변경인지 화면에서 바로 확인할 수 있다. CLI와 스킬로 작업 공간과 터미널을 제어하는 방법도 제공한다. [CLI 안내](https://orca.dev/docs/cli/overview)

첫 작업을 맡기기 전에 권한 설정을 확인한다. Orca는 지원하는 에이전트를 승인 요청을 건너뛰는 옵션으로 실행하며, Codex는 이 옵션 때문에 자체 샌드박스까지 꺼진다. worktree는 컴퓨터의 다른 영역이나 네트워크 접근을 막지 않는다. **Settings → Agents**에서 Manual·Auto·Yolo 중 하나를 고르거나 에이전트별 실행 옵션을 바꿀 수 있다. [실행 기본값](https://orca.dev/docs/model/agents-sessions) · [권한 설정](https://orca.dev/docs/settings)

지금 쓰는 터미널을 벗어나고 싶지 않거나 데스크톱 환경과 그 안의 Git 흐름을 새로 익히기 부담스럽다면 Orca는 맞지 않는다. 짧은 단일 수정이라면 worktree와 여러 화면을 관리하는 비용이 편의보다 클 수 있다. 에이전트 수를 늘릴수록 검토할 결과와 자원 사용량도 늘 수 있다. 병렬 실행이 같은 비율의 시간 절감으로 이어진다는 보장은 없다.

[세션 복원 문서](https://orca.dev/docs/model/session-restore)에 따르면 앱을 닫아도 데몬이 살아 있으면 에이전트가 계속 실행된다. Quit Completely를 선택하거나 호스트가 재부팅되거나 데몬이 비정상 종료되면 프로세스가 멈추며, 작업 공간과 스크롤백 복원은 실행 중인 프로세스의 복원과 다르다. [원격 실행](https://orca.dev/docs/ways-to-run)도 가능하지만 작업을 수행하는 호스트의 도구와 인증은 별도로 준비해야 한다.

## Herdr: 터미널과 작업 화면을 직접 구성하고 싶을 때

Herdr는 **데스크톱 앱·herdr-core·Herdr TUI를 구분**해야 한다. 앱은 herdr-core 위에서 동작하고, TUI는 별도 서버를 사용한다. 공식 FAQ는 앱과 TUI가 에이전트 목록을 공유하지 않는다고 명시한다. [Herdr 공식 사이트](https://herdr.dev/)

장점은 터미널이 화면과 별도로 실행되므로, 터미널을 멈추지 않고 화면을 바꿀 수 있다는 점이다. [core 안내](https://herdr.dev/core/)는 프로그램 실행, 다른 작업 시작, 결과 읽기와 원격 머신 연결을 설명한다. [앱 가이드](https://herdr.dev/guide/)는 레이아웃이나 기능을 에이전트에게 수정하도록 요청하는 사용 방식도 소개한다. 터미널 위주의 기존 개발 환경을 유지하면서 원하는 대시보드를 구성하려는 경우 검토할 만하다.

줄 단위 검토와 PR 처리를 기본 화면 하나에서 끝내고 싶거나 Intel Mac에서 데스크톱 앱을 써야 한다면 Herdr는 맞지 않는다. 구성 요소와 확장 기능을 이해할 책임도 늘어난다. 앱의 상태 표시는 프로그램이 보고하는 OSC 7501에 의존하며, 상태 보고가 없는 프로그램은 실행되더라도 상태가 표시되지 않을 수 있다. 이를 TUI의 에이전트 감지 규칙과 혼동하지 않아야 한다. 사용자 모드나 플러그인이 어떤 명령과 외부 연결을 사용하는지도 확인한다.

앱 창을 닫아도 core가 살아 있으면 터미널은 유지된다. 기기를 재부팅하거나 core가 중지되면 프로세스가 종료되며, [FAQ](https://herdr.dev/)는 에이전트를 직접 다시 시작해야 한다고 설명한다. [herdr-core 0.1.23 변경 기록](https://github.com/herdrdev/herdr-core/blob/v0.1.23/CHANGELOG.md)에는 pi처럼 재개 방법을 터미널에 알려 주는 프로그램은 다시 시작된다는 예외가 있다. 이 동작은 직접 시험하지 않았다. TUI는 서버 재시작 뒤 레이아웃 복원과 지원 에이전트의 세션 재개를 별도 기능으로 제공한다. [TUI 복원 문서](https://herdr.dev/tui/docs/session-state/)

## 세 도구에 공통인 worktree의 경계

여러 에이전트가 같은 파일을 동시에 바꾸는 상황이라면 작업별 worktree를 사용하는 편이 변경을 추적하기 쉽다. 하지만 파일 디렉터리를 나눠도 DB·개발 서버 포트·외부 계정·자격 증명까지 자동으로 분리되지는 않는다. 이 제약은 세 도구에 공통으로 적용된다.

![기준 저장소에서 작업 트리 두 개를 만들고 서로 다른 파일 내용을 기록한다. 각 파일과 변경 목록을 기준 파일과 대조하며 실제 병합은 별도로 검토한다](/assets/img/architecture/t3code-orca-herdr-ko.svg)

아래 예제는 그림의 파일 분리를 확인하는 코드다. Git이 설치된 macOS·Linux 셸에서 임시 저장소를 만들며 기존 프로젝트는 수정하지 않는다. 에이전트 실행이나 제품 성능 비교는 포함하지 않는다.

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

로컬 셸에서 실행해 확인한 출력이다.

```text
A: task A
B: task B
base: base
A 변경 파일: app.txt
B 변경 파일: app.txt
```

A와 B는 서로 다른 내용을 보존하지만 같은 파일을 수정했다. 통합할 때 두 변경의 의도를 검토해야 한다. 예제는 임시 디렉터리를 자동으로 삭제하지 않는다.

## 어떤 도구부터 써 볼까?

첫 번째 표에서 시작할 도구를 고른 뒤 작은 작업으로 시험해 본다. 이 블로그의 실습 두 건에서 무엇을 확인해야 하는지 볼 수 있다.

12월 17일에는 [세 도구에 같은 버그 두 개](/ko/posts/2026-12-17-t3-code-orca-herdr-same-task/)를 같은 커밋에서 맡겼다. 각 도구가 만든 worktree의 터미널에서 작은 로컬 모델 Qwen3-4B를 쓰는 OpenCode CLI를 실행했다. 버전은 T3 Code 0.1.16, Orca 1.4.311, Herdr TUI 0.9.5였고 Apple M2 Mac 한 대를 썼다. 테스트를 따로 다시 실행한 결과 T3 Code와 Orca는 두 수정이 모두 통과했고 Herdr는 하나도 통과하지 못했다.

Herdr에서는 모델이 잘못된 절대 경로를 넣어 파일 읽기나 편집이 거부됐다. 도구마다 작업 경로가 달랐으므로, 이 결과로 어느 제품이 코드를 더 잘 고친다고 말할 수는 없다. 속도는 재지 않았고, T3 Code의 대화 스레드로 코드를 고치거나 Herdr 데스크톱 앱을 시험하지도 않았다. 12월 18일에 [Codex CLI로 다른 수정 두 건](/ko/posts/2026-12-18-orca-herdr-parallel-development/)을 맡길 때는 실제 worktree 경로를 먼저 확인했고, Orca와 Herdr TUI 모두 두 수정이 통과했다. 모델과 에이전트도 달라졌으므로 두 결과를 직접 비교할 수는 없다.

어느 도구를 시험하든 worktree 경로와 권한부터 확인한다. 그다음 같은 저장소·작업·모델을 쓰고, 앱 창 종료, 클라이언트 연결 끊기, 서버 중지, 호스트 재부팅을 서로 다른 시험으로 다룬다.

개별 사용 흐름은 [T3 Code 예제](/ko/posts/2026-11-12-t3-code-workflow/), [Orca 사용법](/ko/posts/2026-11-12-orca-worktree-guide/), [Orca와 Herdr 상세 비교](/ko/posts/2026-11-15-orca-herdr-comparison/)에서 이어 볼 수 있다. .
