---
{
  "language": "ko",
  "translationKey": "2026-12-25-betterleaks-missed-secrets",
  "routeSlug": "2026-12-25-betterleaks-missed-secrets",
  "title": "비밀키 검사는 통과했는데 키가 남아 있다: worktree·바이너리 취급·UTF-16에서 놓치는 이유",
  "description": "Betterleaks 2.0.3이 발견 0건으로 끝났지만 키는 남아 있던 세 경우를 재현합니다. 분리된 HEAD worktree, 바이너리로 취급된 스테이징 파일, UTF-16 파일의 원인과 우회 방법, 내 저장소 점검 스크립트를 제공합니다.",
  "categories": [
    "security"
  ],
  "tags": [
    "git",
    "git-worktree",
    "secret-scanning",
    "betterleaks",
    "pre-commit"
  ],
  "kind": "post",
  "publishedAt": "2026-12-25T15:30:49+09:00",
  "reviewedAt": "2026-12-25",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(arm64), Git 2.50.1에서 가짜 키로 Betterleaks 2.0.3과 Gitleaks 8.30.1을 실행했습니다. pre-commit 4.3.0의 betterleaks-system 훅도 확인했습니다. Linux, Windows, Docker 훅에서는 시험하지 않았습니다.",
  "reviewSources": [
    "https://github.com/betterleaks/betterleaks/issues/734",
    "https://github.com/betterleaks/betterleaks/issues/744",
    "https://github.com/betterleaks/betterleaks/issues/737",
    "https://github.com/betterleaks/betterleaks/releases/tag/v2.0.3",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml",
    "https://github.com/gitleaks/gitleaks/issues/2337",
    "https://github.com/gitleaks/gitleaks/pull/2353",
    "https://git-scm.com/docs/git-rev-list",
    "https://git-scm.com/docs/gitattributes"
  ]
}
---

비밀키 검사가 `no leaks found`, 종료 코드 0으로 끝나도 키가 저장소에 남아 있을 수 있습니다. [Betterleaks](https://github.com/betterleaks/betterleaks) 2.0.3에 같은 형식의 가짜 키를 넣어 보니, 아래 세 경우에 발견 0건, 상태 `complete`로 끝났습니다.

| 키가 있는 곳 | 놓친 검사 | 찾아낸 방법 |
| --- | --- | --- |
| 다른 worktree의 분리된 HEAD에만 있는 커밋 | 주 worktree에서 실행한 이력 검사 | `git rev-list --all`의 커밋 목록을 넘겨 검사 |
| Git이 바이너리로 취급하는 스테이징 파일 | pre-commit 훅 | `git diff`에 `--text` 추가 |
| UTF-16 파일 | 훅, 이력, 파일 검사 모두 | UTF-8로 변환한 사본 검사 |

세 경우 모두 이슈([#734](https://github.com/betterleaks/betterleaks/issues/734), [#744](https://github.com/betterleaks/betterleaks/issues/744), [#737](https://github.com/betterleaks/betterleaks/issues/737))로 보고돼 있고, 2026년 12월 25일 현재 열려 있습니다. 같은 키를 일반 브랜치나 평범한 UTF-8 파일에 넣으면 모두 찾았습니다. 도구가 늘 놓치는 것이 아니라 특정 조건에서 내용이 검사기에 닿지 않거나, 닿아도 알아보지 못하는 문제입니다.

글 끝에 내 저장소에서 이런 커밋과 파일을 찾는 읽기 전용 점검 스크립트가 있습니다.

## 어디서 빠지는가

![세 가지 경로. 1번: 다른 worktree의 분리된 HEAD에만 있는 커밋은 검사 시작점에 없어 읽지 않는다. 2번: -diff 속성이나 NUL 바이트가 있는 스테이징 파일은 git diff가 Binary files differ 한 줄만 내보내 내용이 전달되지 않는다. 3번: UTF-16 파일은 글자 사이에 NUL 바이트가 있어, 파일 검사로 읽어도 키 패턴과 맞지 않는다. 셋 다 발견 0건, complete, 종료 코드 0으로 끝난다.](/assets/img/architecture/2026-12-25-betterleaks-missed-secrets-ko.svg)

그림의 3번은 파일을 직접 읽는 검사입니다. 훅과 이력 검사에서는 UTF-16 파일도 2번처럼 바이너리로 분류돼 먼저 빠집니다.

`complete`는 정해진 범위를 끝까지 처리했다는 뜻입니다. 그 범위에 모든 커밋과 파일이 들어 있었다는 뜻은 아닙니다.

## 실습 준비

실제 키는 쓰지 않습니다. 스크립트가 실행할 때마다 GitHub 토큰 모양의 난수를 만들고, 새로 만든 저장소 안에서만 검사합니다. 출력에서는 값을 가립니다.

Betterleaks에는 찾은 키를 해당 서비스에 보내 유효한지 확인하는 기능이 있습니다. [문서](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md#provider-requests-are-opt-in)에 따르면 기본값은 꺼짐이지만 환경 변수 `BETTERLEAKS_VALIDATE`나 `BETTERLEAKS_ANALYZE`로 켜질 수 있습니다. 그래서 스크립트의 모든 검사에 `--analyze=false --validate=false`를 붙였습니다. **v1에서 상세 출력을 뜻하던 `-v`가 v2에서는 이 확인 기능을 켭니다.** Gitleaks나 v1에서 쓰던 명령을 그대로 옮기지 마세요.

macOS 27.2.1(Apple Silicon), Git 2.50.1, Bash 3.2, jq 1.7.1, Python 3.9.6에서 실행했습니다. 공식 릴리스 파일을 받아 체크섬을 확인합니다. Linux에서는 주석의 파일 이름으로 바꾸면 되지만 직접 실행해 보지는 않았습니다. 아래 내용을 `setup.sh`로 저장합니다.

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir leak-lab && cd leak-lab && mkdir bin downloads
bl=betterleaks_2.0.3_darwin_arm64.tar.gz  # Linux x64: betterleaks_2.0.3_linux_x64.tar.gz
gl=gitleaks_8.30.1_darwin_arm64.tar.gz    # Linux x64: gitleaks_8.30.1_linux_x64.tar.gz
(
  cd downloads
  curl -fsSL --remote-name-all \
    "https://github.com/betterleaks/betterleaks/releases/download/v2.0.3/{$bl,checksums.txt}" \
    "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/{$gl,gitleaks_8.30.1_checksums.txt}"
  shasum -a 256 --ignore-missing -c checksums.txt
  shasum -a 256 --ignore-missing -c gitleaks_8.30.1_checksums.txt
)
tar -xzf "downloads/$bl" -C bin betterleaks
tar -xzf "downloads/$gl" -C bin gitleaks
```

```sh
bash setup.sh && cd leak-lab
```

두 줄 모두 `OK`가 나와야 합니다. 이제부터 나오는 스크립트는 모두 `leak-lab` 폴더에 저장합니다. 먼저 공통 함수를 `lib.sh`로 저장합니다.

```bash
# Shared helpers for the lab scripts. They source this file from its own folder.
set -euo pipefail
lab=$PWD
report=$lab/report-$(basename "$0" .sh).json
export PATH="$lab/bin:$PATH"
# Ignore personal Git settings and hooks inside the lab.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.invalid
export GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.invalid

# A made-up value with the shape of a GitHub token. It is random on every run.
fake() { printf 'gh%s_%s' p "$(openssl rand -hex 18)"; }

new_repo() {
  rm -rf "$1" && mkdir -p "$1" && cd "$1"
  git init -q -b main . && echo base > base.txt && git add . && git commit -qm base
}

# Run a scanner, then print one line from its JSON report.
run() {
  local label=$1 code=0
  shift
  rm -f "$report"
  "$@" || code=$?
  jq -r --arg label "$label" --arg code "$code" '
    if type == "array" then "\($label) | exit=\($code) findings=\(length)"
    else "\($label) | exit=\($code) findings=\(.scan.num_findings) state=\(.scan.state) bytes=\(.scan.bytes_scanned)" end
  ' "$report"
}
bl() { run "betterleaks $1" betterleaks "${@:2}" --analyze=false --validate=false --redact --silent --log-level error -o "$report"; }
gl() { run "gitleaks $1" gitleaks "${@:2}" --redact --no-banner --log-level error -f json -r "$report"; }
```

출력의 `bytes`는 도구가 검사했다고 보고한 바이트 수입니다. Gitleaks의 JSON 보고서에는 완료 상태가 없어 종료 코드와 발견 수만 표시합니다.

## 1. 다른 worktree의 분리된 HEAD에 있는 커밋

`git worktree add --detach`로 만든 작업 폴더에서 커밋하면, 그 커밋을 가리키는 브랜치가 없습니다. 여러 에이전트를 worktree로 나눠 돌릴 때 생기기 쉬운 상태입니다. `worktree.sh`는 브랜치에 올린 커밋과 분리된 HEAD의 커밋을 비교합니다.

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf wt && new_repo "$lab/wt/repo"

echo '== the key is on a branch checked out in a linked worktree'
git worktree add -q -b feature ../branch
(cd ../branch && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a branch')
bl 'from main worktree' git .
git worktree remove ../branch && git branch -qD feature

echo '== the key is on a detached HEAD in a linked worktree'
git worktree add -q --detach ../linked
(cd ../linked && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a detached HEAD')
echo "git rev-list --all --count: $(git rev-list --all --count)"
bl 'from main worktree' git .
bl 'from linked worktree' git ../linked
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
gl 'from main worktree' git .

echo '== the same commit after its reflog entries are gone'
git reflog expire --expire=now --all
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
```

```sh
bash worktree.sh
```

```text
== the key is on a branch checked out in a linked worktree
betterleaks from main worktree | exit=1 findings=1 state=complete bytes=56
== the key is on a detached HEAD in a linked worktree
git rev-list --all --count: 2
betterleaks from main worktree | exit=0 findings=0 state=complete bytes=5
betterleaks from linked worktree | exit=1 findings=1 state=complete bytes=56
betterleaks with reflogs | exit=1 findings=1 state=complete bytes=130
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
gitleaks from main worktree | exit=1 findings=1
== the same commit after its reflog entries are gone
betterleaks with reflogs | exit=0 findings=0 state=complete bytes=5
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
```

- **브랜치에 있는 커밋은 찾습니다.** 연결된 worktree에서 만들었더라도 브랜치가 가리키면 주 worktree에서 검사해도 나왔습니다.
- **분리된 HEAD에만 있는 커밋은 놓칩니다.** Git은 커밋을 2개로 세지만, 검사한 5바이트는 첫 커밋의 `base` 한 줄뿐입니다. [문서](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md#git-options)에 나온 대로 "HEAD와 노트가 아닌 모든 ref"에서 시작하므로 다른 worktree의 HEAD는 빠집니다.
- **reflog 우회는 기록이 있을 때만 됩니다.** `--include=history,reflogs`는 키를 찾았지만 reflog를 만료시키자 다시 0건이 됐습니다. `core.logAllRefUpdates=false`로 기록을 남기지 않은 저장소에서도 0건이었습니다.
- **커밋 목록을 넘기면 reflog가 없어도 찾습니다.** `git rev-list --all`은 기본적으로 [모든 worktree의 HEAD를 포함](https://git-scm.com/docs/git-rev-list#Documentation/git-rev-list.txt---single-worktree)합니다.

실제 저장소에서는 이렇게 실행합니다. 병합 커밋에서 직접 고친 내용은 기본 검사 대상이 아니므로 `--include=merges`도 넣었습니다.

```sh
set -o pipefail
git rev-list --all | betterleaks git . --commit-list-file=- --include=merges --redact --analyze=false --validate=false
```

이 문제는 주로 내 컴퓨터에서 생깁니다. 푸시하지 않은 커밋은 CI가 새로 복제한 저장소에 없기 때문입니다. 연결된 worktree 안에서 검사하면 그 worktree의 HEAD를 읽으므로 키가 나옵니다.

worktree를 지운 뒤에는 더 찾기 어렵습니다. `git worktree remove` 후에는 `git rev-list --all`이 1개로 줄고 reflog 옵션도 0건이었습니다. 커밋 객체는 Git이 정리하기 전까지 남아 있어, 저장된 객체를 검사하는 `--include=unreachable-objects`로는 찾을 수 있었습니다. **지우기 전에 검사하는 편이 낫습니다.** 커밋하지 않은 수정이 여러 worktree에 있을 때의 처리는 [이미 체크아웃된 브랜치 해결 글](/ko/posts/2026-12-19-git-worktree-branch-already-checked-out/)에서, 여러 에이전트에 worktree를 나누는 방법은 [Orca·Herdr 병렬 개발 글](/ko/posts/2026-12-18-orca-herdr-parallel-development/)에서 다룹니다.

## 2. Git이 바이너리로 취급하는 스테이징 파일

v2.0.3의 [`.pre-commit-hooks.yaml`](https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml)이 실행하는 명령은 다음과 같습니다.

```sh
git diff --cached --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact
```

Git이 파일을 바이너리로 보면 `git diff`는 내용 대신 `Binary files ... differ`만 출력합니다. `.gitattributes`에 `-diff`를 적으면 그렇게 됩니다. 생성 파일의 diff를 숨길 때 흔히 쓰는 설정입니다. 앞부분에 NUL 바이트(값이 0인 바이트)가 하나만 있어도 마찬가지입니다. 실습에서는 다루지 않지만, `core.bigFileThreshold`(기본 512MB)를 낮춘 저장소에서는 그보다 큰 텍스트 파일도 같은 이유로 놓쳤습니다. `staged.sh`로 비교합니다.

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf staged

# The command from .pre-commit-hooks.yaml in v2.0.3, plus the report options in bl().
hook() {
  git diff --cached "${@:2}" --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ |
    bl "$1" stdin --git-diff
}

for name in plain nodiff nul; do
  new_repo "$lab/staged/$name"
  echo "== $name"
  echo "token = \"$(fake)\"" > key.txt
  if [ "$name" = nodiff ]; then echo 'key.txt -diff' > .gitattributes; fi
  if [ "$name" = nul ]; then printf 'x\0y\n' >> key.txt; fi
  git add .
  hook 'hook'
  hook 'hook with --text' --text
  gl 'hook' git --pre-commit --staged
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs key.txt
  gl 'files' dir key.txt
done
```

```sh
bash staged.sh
```

```text
== plain
betterleaks hook | exit=1 findings=1 state=complete bytes=51
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=51
gitleaks hook | exit=1 findings=1
betterleaks history | exit=1 findings=1 state=complete bytes=56
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nodiff
betterleaks hook | exit=0 findings=0 state=complete bytes=14
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=65
gitleaks hook | exit=0 findings=0
betterleaks history | exit=1 findings=1 state=complete bytes=70
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nul
betterleaks hook | exit=0 findings=0 state=complete bytes=0
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=55
gitleaks hook | exit=0 findings=0
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=55
gitleaks files | exit=1 findings=1
```

`nodiff`와 `nul` 모두 훅은 통과했고, `--text`를 붙이면 찾았습니다. 커밋한 뒤에는 결과가 서로 다릅니다. Betterleaks 이력 검사는 `-diff` 속성의 영향을 받지 않아 키를 찾았지만, 파일 앞 8,000바이트 안에 NUL 바이트가 있으면 이력에서도 건너뜁니다. `fs`로 파일을 직접 읽으면 둘 다 찾습니다.

pre-commit 4.3.0에서 `betterleaks-system` 훅으로도 확인했습니다. 평범한 파일은 `Failed`, `-diff` 파일은 `Passed`였습니다. 훅의 `args`는 `betterleaks`에만 전달되므로 `--text`를 넣으려면 `.pre-commit-config.yaml`에서 `entry` 전체를 바꿔야 합니다. 아래 설정에서는 `-diff` 파일도 `Failed`가 됐습니다.

```yaml
repos:
- repo: https://github.com/betterleaks/betterleaks
  rev: v2.0.3
  hooks:
  - id: betterleaks-system
    entry: bash -o pipefail -c 'git diff --cached --text --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact "$@"' --
```

`rev`를 올릴 때는 원래 `entry`가 바뀌었는지도 확인하세요.

`--text`에는 두 가지 한계가 있습니다.

- **큰 바이너리도 전부 읽습니다.** 200MB 난수 파일을 함께 스테이징하고 제 컴퓨터에서 한 번씩 재 보니 0.7초가 14.1초로 늘었고, 가장 큰 프로세스의 메모리는 약 44MB에서 1GB로 늘었습니다. 큰 파일을 자주 커밋한다면 훅은 그대로 두고, 뒤에 나오는 점검으로 바이너리 취급 파일만 골라 검사하는 방법도 있습니다.
- **UTF-16은 여전히 놓칩니다.** 다음 절에서 확인합니다.

## 3. UTF-16 파일

UTF-16에서는 영문자 하나가 2바이트이고 그중 하나가 NUL입니다. `ghp_`가 `g 0 h 0 p 0 _ 0`으로 저장되니 UTF-8을 가정한 패턴과 맞지 않습니다. 이슈 #737에 따르면 Windows PowerShell 5.1의 `>`와 `Out-File`이 기본으로 UTF-16LE 파일을 만듭니다.

`utf16.sh`는 UTF-8 대조군과 네 가지 UTF-16 파일을 비교합니다. LE와 BE는 바이트 순서이고, BOM은 그 순서를 알리는 파일 맨 앞의 2바이트입니다.

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf utf16

check() { # name, encoding, byte-order mark
  new_repo "$lab/utf16/$1"
  echo "== $1"
  { printf "$3"; printf '$token = "%s"\r\n' "$(fake)" | iconv -f UTF-8 -t "$2"; } > deploy.ps1
  git add .
  git diff --cached --text | bl 'hook with --text' stdin --git-diff
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs deploy.ps1
  gl 'files' dir deploy.ps1
  git show HEAD:deploy.ps1 | iconv -f "$2" -t UTF-8 | bl 'UTF-8 copy' stdin
}

check utf8 UTF-8 ''
check utf16le-bom UTF-16LE '\377\376'
check utf16le UTF-16LE ''
check utf16be-bom UTF-16BE '\376\377'
check utf16be UTF-16BE ''
```

```sh
bash utf16.sh
```

```text
== utf8
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=53
betterleaks history | exit=1 findings=1 state=complete bytes=58
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=53
gitleaks files | exit=1 findings=1
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=53
== utf16le-bom
betterleaks hook with --text | exit=0 findings=0 state=complete bytes=108
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=0 findings=0 state=complete bytes=108
gitleaks files | exit=0 findings=0
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=56
```

BOM이 없는 `utf16le`와 `utf16be`, BOM이 있는 `utf16be-bom`도 발견 수와 종료 코드가 `utf16le-bom`과 같아 출력에서 줄였습니다. `--text`를 붙이면 108바이트를 읽고도 찾지 못합니다. 변환한 사본에서는 다섯 경우 모두 찾았습니다. 원본을 고치거나 임시 파일을 만들 필요 없이 `git show`의 출력을 변환해 넘기면 됩니다.

앞으로 추가할 `.ps1`을 UTF-16으로 유지해야 한다면 Git에 인코딩을 알려 줄 수 있습니다.

```sh
echo '*.ps1 text working-tree-encoding=UTF-16LE-BOM eol=crlf' >> .gitattributes
```

이 설정에서는 작업 폴더의 파일은 UTF-16이지만 [Git에는 UTF-8로 저장됩니다](https://git-scm.com/docs/gitattributes#_working_tree_encoding). BOM이 있는 UTF-16LE 파일로 확인하니 원래 훅과 이력 검사가 모두 키를 찾았습니다. 작업 폴더를 읽는 `fs`는 여전히 놓칩니다. 이미 커밋된 내용은 바뀌지 않고, 이 속성을 지원하지 않는 Git 클라이언트도 있으니 팀이 쓰는 도구를 먼저 확인하세요.

## Gitleaks 8.30.1과 비교

같은 입력을 Gitleaks 최신 정식판에도 넣었습니다. 이 세 조건의 결과일 뿐, 두 도구의 전체 탐지 능력을 비교한 표는 아닙니다.

| 입력 | 검사 | Betterleaks 2.0.3 | Gitleaks 8.30.1 |
| --- | --- | --- | --- |
| 분리된 HEAD 커밋 | 주 worktree의 이력 | 놓침 | 찾음 |
| `-diff` 파일 | 훅 | 놓침 | 놓침 |
| `-diff` 파일 | 이력 | 찾음 | 놓침 |
| NUL 바이트가 있는 파일 | 훅, 이력 | 놓침 | 놓침 |
| NUL 바이트가 있는 파일 | 파일 | 찾음 | 찾음 |
| UTF-16 파일 | 훅, 이력, 파일 | 놓침 | 놓침 |

Gitleaks는 `git log --all`과 `git diff`를 실행해 결과를 읽습니다. 그래서 다른 worktree의 커밋은 보지만, `-diff`의 영향은 이력 검사에서도 받습니다. 훅 문제는 [gitleaks#2337](https://github.com/gitleaks/gitleaks/issues/2337)로 보고돼 있고, [수정 PR #2353](https://github.com/gitleaks/gitleaks/pull/2353)은 아직 병합되지 않았습니다.

## 내 저장소 점검하기

`audit.sh`는 다른 worktree의 HEAD에만 있는 커밋, 분리된 HEAD인 worktree, 바이너리로 취급되는 스테이징 파일을 보여 줍니다. 저장소를 바꾸지 않습니다. **커밋은 모든 worktree를 함께 확인하지만 스테이징 영역은 실행한 worktree의 것만 봅니다.** 여러 worktree를 쓴다면 각각에서 두 스크립트를 실행하세요.

```bash
#!/usr/bin/env bash
# Read-only. Run it inside the repository you want to check.
set -euo pipefail

echo "commits Git lists: $(git rev-list --all --count)"
echo "without other worktrees' HEADs: $(git rev-list --single-worktree --all --count)"

echo '-- commits only another worktree HEAD reaches'
comm -13 <(git rev-list --single-worktree --all | sort) <(git rev-list --all | sort) |
  while read -r id; do git log -1 --format='%h %s' "$id"; done

echo '-- worktrees with a detached HEAD'
git worktree list --porcelain | awk '/^worktree /{path = substr($0, 10)} /^detached$/{print path}'

echo '-- staged files Git shows as binary'
git diff --cached --numstat --no-renames --diff-filter=d | awk -F '\t' '$1 == "-" {print $3}'
```

`scan_utf16.py`는 Git이 나열하는 모든 커밋과 스테이징 영역에서 UTF-16으로 보이는 파일을 찾아, 메모리에서 UTF-8로 바꾼 사본을 검사합니다. 일부 규칙은 특정 파일 이름에만 적용되므로 경로도 함께 넘깁니다. Git 2.36 이상이 필요합니다.

```python
#!/usr/bin/env python3
"""Find UTF-16 blobs in the index and in all commits Git lists, and scan UTF-8 copies.

Read-only: the copies exist only in memory and are piped to betterleaks.
"""
import json
import subprocess
import sys

LIMIT = 64 * 1024 * 1024  # skip larger blobs, but say so


def git(*args):
    return subprocess.run(["git", *args], stdout=subprocess.PIPE, check=True).stdout


def utf16_codec(data):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "utf-16"
    # Without a byte-order mark, guess: ASCII text in UTF-16 has a zero in every other byte.
    head = data[:4096]
    pairs = len(head) // 2
    even, odd = head[0::2].count(0), head[1::2].count(0)
    if odd > pairs * 0.4 and even < pairs * 0.05:
        return "utf-16-le"
    if even > pairs * 0.4 and odd < pairs * 0.05:
        return "utf-16-be"
    return None


def scan(text, path):
    out = subprocess.run(
        # Some rules apply only to certain file names, so pass the path too.
        ["betterleaks", "stdin", "--set-attr", f"path={path}",
         "--analyze=false", "--validate=false", "--redact", "--silent", "--log-level", "error", "-o", "-"],
        input=text.encode("utf-8"), stdout=subprocess.PIPE).stdout
    result = json.loads(out)  # no report means the scan failed, so stop here
    if result["scan"]["state"] != "complete":
        sys.exit("betterleaks did not finish")
    return [finding["rule_id"] for finding in result["findings"]]


paths = {}
for line in git("rev-list", "--all", "--objects").splitlines():
    oid, _, path = line.partition(b" ")
    paths.setdefault(oid, set()).add(path)
for entry in git("ls-files", "--stage", "-z", ":/").split(b"\0")[:-1]:
    info, path = entry.split(b"\t", 1)
    if not info.startswith(b"160000"):  # a submodule commit is not in this repository
        paths.setdefault(info.split()[1], set()).add(path)

checked = leaks = skipped = 0
reader = subprocess.Popen(["git", "cat-file", "--batch-command"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def ask(command, oid):
    reader.stdin.write(command + b" " + oid + b"\n")
    reader.stdin.flush()
    return reader.stdout.readline().split()


for oid, names in paths.items():
    _, kind, size = ask(b"info", oid)
    if kind != b"blob":
        continue
    names = sorted(name.decode("utf-8", "replace") for name in names)
    if int(size) > LIMIT:
        skipped += 1
        print(f"skipped, too large: {oid[:8].decode()} {names[0]}")
        continue
    ask(b"contents", oid)
    data = reader.stdout.read(int(size) + 1)[:-1]
    codec = utf16_codec(data)
    if codec:
        checked += 1
        for name in names:
            rules = scan(data.decode(codec, "replace"), name)
            leaks += len(rules)
            print(f"{codec}: {oid[:8].decode()} {name}: {', '.join(rules) or 'no findings'}")
print(f"UTF-16 blobs: {checked}, findings: {leaks}, skipped: {skipped}")
sys.exit(1 if leaks else 2 if skipped else 0)
```

앞에서 만든 세 저장소에서 실행합니다.

```sh
lab=$PWD
export PATH="$lab/bin:$PATH"

(cd wt/repo && bash "$lab/audit.sh")

echo changed >> staged/nodiff/key.txt
git -C staged/nodiff add key.txt
(cd staged/nodiff && bash "$lab/audit.sh")

(cd utf16/utf16le && python3 "$lab/scan_utf16.py")
```

```text
commits Git lists: 2
without other worktrees' HEADs: 1
-- commits only another worktree HEAD reaches
efb627c key on a detached HEAD
-- worktrees with a detached HEAD
/path/to/leak-lab/wt/linked
-- staged files Git shows as binary
commits Git lists: 2
without other worktrees' HEADs: 2
-- commits only another worktree HEAD reaches
-- worktrees with a detached HEAD
-- staged files Git shows as binary
key.txt
utf-16-le: 27f3da45 deploy.ps1: github-pat
UTF-16 blobs: 1, findings: 1, skipped: 0
```

커밋 해시와 경로는 실행할 때마다 다릅니다. 내 저장소에서는 이렇게 읽습니다.

1. **두 커밋 수가 다르면** 목록에 나온 커밋이 이력 검사에서 빠집니다. 1절의 커밋 목록 명령으로 검사합니다.
2. **바이너리로 나온 스테이징 파일**에는 이미지 같은 진짜 바이너리도 섞여 있습니다. 텍스트여야 할 파일이 있으면 `git show`로 꺼내 검사합니다. 예를 들어 `key.txt`라면 다음과 같습니다. 경로를 잘못 적으면 빈 입력을 검사해 `no leaks found`가 나오므로, Git의 `fatal` 오류가 없는지도 확인하세요.

```sh
set -o pipefail
git show :key.txt | betterleaks stdin --set-attr path=key.txt --redact --analyze=false --validate=false
```

3. **UTF-16 결과**에 규칙 이름이 나오면 그 파일에 키로 보이는 값이 있다는 뜻입니다. 이 경우 종료 코드는 1입니다. 키는 없지만 64MiB가 넘어 건너뛴 파일이 있으면 2입니다.

검사 도구가 출력한 커밋 수를 `git rev-list --all --count`와 바로 비교하지는 마세요. Betterleaks 2.0.3의 보고서에는 커밋 수가 없습니다. Gitleaks는 표시하지만, 추가된 텍스트가 없는 커밋은 세지 않았습니다. 병합, 빈 커밋, 삭제, 이름 변경, 권한 변경, 바이너리 추가가 섞인 저장소에서 Git은 9개, Gitleaks는 3개였습니다. 그래서 `audit.sh`는 Git의 두 목록끼리 비교합니다.

이 점검에도 빈틈은 있습니다. 추적하지 않는 파일과 이미 지운 worktree의 커밋은 보지 않습니다. 내용이 같은 파일이 이력의 여러 경로에 있으면 Git이 알려 주는 경로 하나로만 검사합니다. 일부 객체만 받은 부분 복제 저장소에서는 Git이 빠진 객체를 내려받을 수 있습니다. BOM 없는 UTF-16은 NUL 바이트의 위치로 추정하므로 한글처럼 영문이 아닌 글자가 대부분인 파일은 놓칠 수 있습니다.

## 키가 나왔다면

**커밋을 지우기 전에 키부터 폐기하고 새로 발급하세요.** 이력을 고쳐도 이미 복제된 저장소, 포크, 로그에 남은 값은 사라지지 않습니다. 새 키로 서비스가 정상 동작하는지 확인한 다음, 파일과 이력 정리가 필요한지 판단합니다.

## 확인하지 못한 것

Linux와 Windows, Docker 훅에서는 실행하지 않았습니다. PowerShell이 만든 파일 대신 `iconv`로 만든 파일을 썼습니다. 세 이슈가 고쳐진 버전이 나오면 `lib.sh`는 그대로 두고 `bin/betterleaks`만 바꿔 세 스크립트를 다시 실행해 보세요. #744는 훅 명령이 바뀌어야 할 수 있으니 새 버전의 `entry`에 있는 `git diff` 명령도 `staged.sh`의 `hook()`에 옮기세요. `exit=0`이던 Betterleaks 줄이 `exit=1`로 바뀌면 고쳐진 것입니다.

실습이 끝나면 폴더를 지웁니다.

```sh
cd .. && rm -rf leak-lab
```
