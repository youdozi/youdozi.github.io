---
{
  "title": "T3 Code GitHub 설치 가이드: 첫 Git 프로젝트 실행까지",
  "description": "공식 GitHub 릴리스에서 T3 Code 설치 파일을 고르고, 제공자 준비 상태와 첫 로컬 Git 프로젝트의 실행 결과를 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-17-t3-code-github-first-project",
  "routeSlug": "2026-12-17-t3-code-github-first-project",
  "kind": "post",
  "publishedAt": "2026-12-17T16:09:28+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "t3-code",
    "github",
    "git",
    "codex"
  ],
  "reviewedAt": "2026-12-17",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS arm64의 격리 환경에서 릴리스 CLI, 로컬 웹 앱, Git 프로젝트와 터미널 실행을 확인했습니다. 데스크톱 설치와 제공자 로그인은 공식 문서를 확인했습니다.",
  "reviewSources": [
    "https://github.com/pingdotgg/t3code/releases/tag/v0.1.16",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/welcome-page.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/operations/00_development.md#first-checkout"
  ]
}
---

T3 Code의 공식 GitHub 저장소는 [pingdotgg/t3code](https://github.com/pingdotgg/t3code)입니다. GitHub에서 설치하려면 Releases에서 운영체제와 CPU에 맞는 파일을 고르세요. 설치 후에는 앱이 열리는지, 작업 환경에 코딩 에이전트가 준비됐는지, 프로젝트에서 실제 명령이 성공하는지 차례로 확인하면 어느 단계에서 막혔는지 알 수 있습니다.

2026년 12월 17일에 확인한 최신 안정판은 [v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16)입니다. GitHub 공개 시각은 2026년 12월 12일 12:02 UTC입니다.

![운영체제와 CPU에 맞는 릴리스를 선택합니다. 앱을 열고 제공자 상태를 확인합니다. Git 프로젝트의 터미널에서 명령을 실행해 예상 출력과 작업 트리를 확인합니다.](/assets/img/architecture/2026-12-17-t3-code-github-first-project-ko.svg)

## 운영체제에 맞는 설치 파일 고르기

처음 설치한다면 [릴리스의 Assets](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16#assets)에서 데스크톱 파일을 고르세요. macOS와 Linux에서는 `uname -m`, Windows에서는 설정의 시스템 종류에서 CPU 아키텍처를 확인할 수 있습니다.

| 환경 | v0.1.16 데스크톱 파일 |
| --- | --- |
| macOS | Apple Silicon Mac은 `arm64.dmg`, Intel Mac은 `x64.dmg` |
| Windows | `arm64.exe` 또는 `x64.exe` |
| Linux | Debian·Ubuntu는 `arm64.deb` 또는 `amd64.deb`. AppImage는 `arm64` 또는 `x86_64` |

브라우저에서 사용할 때는 [공식 설치 문서](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md)의 CLI 경로를 따르세요. Node.js가 있다면 `npx t3@latest`로 현재 안정판을 체험할 수 있습니다. Intel Mac에서는 데스크톱 앱을 쓰세요. v0.1.16은 Intel Mac용 독립 `t3` 아카이브를 제공하지 않습니다. 소스 수정이 목적이라면 설치 파일 대신 [개발 문서](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/operations/00_development.md#first-checkout)를 따르세요.

## 앱을 열고 제공자 준비 상태 확인하기

데스크톱 앱을 열거나 로컬 웹 앱에 연결하세요. 데스크톱 첫 실행에서 T3 Connect가 나오면 로컬 실습은 **Skip for now**로 진행할 수 있습니다. Welcome 화면에서 사용할 에이전트 하나의 **Set up**을 선택하거나 **Settings → Providers**에서 해당 환경을 확인하세요. 이미 설치하고 로그인했다면 상태가 준비됐는지 확인합니다. 예를 들어 환경의 컴퓨터에서 `codex login` 또는 `claude auth login`으로 로그인할 수 있습니다. 앱을 보는 컴퓨터와 에이전트가 실행되는 컴퓨터가 다르면 CLI 설치와 로그인은 에이전트가 실행되는 쪽에서 합니다.

[Welcome 화면](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/welcome-page.md) · [Codex 설정](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude Code 설정](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)

터미널은 에이전트 없이도 실행할 수 있습니다. 메시지를 보내려면 제공자가 준비돼 있어야 합니다.

## 첫 로컬 Git 프로젝트 실행하기

Git과 Python 3가 있는 POSIX 셸에서 아래 명령을 실행합니다. 임시 저장소에만 커밋을 만들며 Git 사용자 설정은 이 커밋에만 적용합니다. 마지막에 표시되는 경로를 복사하세요.

```sh
set -eu
lab=$(mktemp -d)
git init -q -b main "$lab/project"
cd "$lab/project"
printf '%s\n' 'print("T3 Code first run")' > hello.py
git add hello.py
git -c user.name="T3 Lab" -c user.email="lab@example.invalid" commit -qm "Add hello script"
git rev-parse --show-toplevel
```

T3 Code에서 해당 폴더를 프로젝트로 추가하세요. 실행 중인 데스크톱 앱에서는 폴더를 사이드바에 끌어 놓을 수 있습니다. `t3 serve`로 로컬 서버를 시작했다면 서버가 출력한 페어링 URL로 웹 앱에 연결합니다. `t3 project add /absolute/path/to/project`에서 예시 경로를 복사한 경로로 바꾸세요. 서버에 `--base-dir`을 지정했다면 프로젝트 명령에도 `T3CODE_HOME`으로 같은 디렉터리를 지정합니다. 그 프로젝트에서 새 스레드 초안을 열고 **Current checkout**과 `main`을 확인한 뒤 **Toggle terminal drawer**로 터미널을 엽니다. 아래 명령을 실행하세요.

[CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md) · [Terminal](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

```sh
git rev-parse --show-toplevel && python3 hello.py && git status --short && echo RUN_OK
```

이번 실습에서 첫 줄에는 준비 단계에서 출력한 프로젝트 경로가, 둘째 줄에는 `T3 Code first run`이 나타났습니다. `git status --short`의 출력은 비어 있었고 이어서 `RUN_OK`가 표시됐습니다. 이 결과로 명령이 복사한 Git 루트에서 실행됐고 작업 트리가 깨끗한지 확인할 수 있습니다.

에이전트까지 확인하려면 준비된 제공자와 모델을 고르고 같은 스레드에서 “파일을 수정하지 말고 `python3 hello.py`를 실행한 뒤 출력을 보여 줘”라고 요청하세요. 완료된 턴의 도구 실행 기록에서 명령, 출력과 종료 상태를 확인하세요. 이 단계의 실제 응답과 모델은 검증 범위에 포함되지 않습니다.

## 실행 환경과 오류 진단

macOS 27.2.1 arm64에서 남은 디스크 공간 8.7 GiB를 확인하고, GitHub의 `t3-0.1.16-darwin-arm64.tar.gz`를 임시 폴더에 풀었습니다. SHA-256을 릴리스 자산 정보와 대조한 뒤 `t3 --version`에서 `t3 v0.1.16`을 확인했습니다. 별도 데이터 디렉터리와 루프백에 바인딩한 `t3 serve`를 사용해 웹 앱에 연결하고, **Start without an agent**로 진입해 위 예제를 실행했습니다. 데스크톱 설치 파일, Intel Mac·Windows·Linux, 패키지 관리자와 `npx` 명령, 제공자 설치·로그인·모델 실행은 문서 기준입니다.

- 파일을 실행할 수 없으면 릴리스의 OS 및 CPU 표기부터 확인하세요. `t3`가 PATH에 없다면 데스크톱의 **Settings → About → t3 command** 또는 설치 문서에서 PATH 설정을 확인하고 새 터미널을 여세요.
- 서버가 이미 실행 중이라고 나오면 같은 데이터 디렉터리를 사용하는 인스턴스에서 `t3 pair`로 연결하세요. 별도 서버가 필요하면 `--base-dir`과 점유되지 않은 포트를 지정합니다.
- 앱은 열리지만 메시지를 보낼 수 없다면 **Settings → Providers**에서 현재 환경에 제공자가 활성화됐고 설치·인증됐는지 확인하세요. 준비 상태 검사에서 시간 초과가 나면 해당 CLI를 같은 환경에서 실행해 보고 설치 문서의 제공자별 제한 시간을 확인하세요.
- `hello.py`가 없거나 Git 루트가 다르면 `git rev-parse --show-toplevel`을 확인하고 준비 단계에 출력된 폴더의 **Current checkout**으로 돌아가세요. 출력이 일치해도 모델 실행 성공은 턴 기록에서 별도로 확인합니다.

## 관련 글

- [11월 12일 T3 Code 작업 흐름](/ko/posts/2026-11-12-t3-code-workflow/)
- [12월 17일 T3 Code·Orca·Herdr 비교 실습](/ko/posts/2026-12-17-t3-code-orca-herdr-same-task/)
