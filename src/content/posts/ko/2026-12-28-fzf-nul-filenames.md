---
{
  "language": "ko",
  "translationKey": "2026-12-28-fzf-nul-filenames",
  "routeSlug": "2026-12-28-fzf-nul-filenames",
  "title": "find와 fzf에서 줄바꿈이 든 파일명 보존하기",
  "description": "find의 기본 줄 출력, fzf의 --read0만 사용한 경우, NUL을 끝까지 유지한 경우를 실제 인자 개수와 바이트로 비교합니다.",
  "categories": [
    "shell"
  ],
  "tags": [
    "shell",
    "find",
    "fzf",
    "xargs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-28T17:49:22+09:00",
  "reviewedAt": "2026-12-28",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1 arm64에서 Bash 3.2.57, fzf 0.77.0, Python 3.13.0으로 합성 파일의 인자 전달 사례 다섯 가지를 비대화식으로 검증했습니다.",
  "reviewSources": [
    "https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1"
  ]
}
---

줄바꿈이 든 파일명을 `find`에서 `fzf`를 거쳐 다른 명령으로 전달하려면, `find -print0`, `fzf --read0 --print0`, `xargs -0`처럼 모든 단계에서 NUL(바이트 `0x00`)을 경로 구분자로 사용하세요. 공백과 줄바꿈은 파일명에 들어갈 수 있고 NUL은 파일명에 들어갈 수 없습니다. `--read0`은 fzf가 입력 항목을 나누는 기준을, `--print0`은 선택한 항목을 출력할 때 붙이는 구분자를 바꿉니다. [fzf 0.77.0 매뉴얼](https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1)

## 같은 파일 두 개로 구분자 바꿔 보기

macOS 27.2.1 (26B131, arm64)의 시스템 BSD `find`와 `xargs`, Bash 3.2.57, fzf 0.77.0 (d93e5f50), Python 3.13.0에서 실행했습니다. BSD `find -s`로 경로 출력 순서를 고정했습니다. fzf는 빈 쿼리 `--filter=''`로 모든 항목을 비대화식으로 통과시킵니다. 대화식 선택 화면, 다른 셸과 플랫폼은 검증 범위 밖입니다.

코드를 `demo.sh`로 저장하고 `/bin/bash --noprofile --norc demo.sh`로 실행합니다. 스크립트는 새 임시 디렉터리에 빈 파일 두 개를 만들고 그 위치를 표준 오류에 표시합니다. Python은 받은 경로 인자 개수와 각 인자의 바이트 표현만 출력합니다.

![find, fzf, xargs -0을 차례로 통과하는 세 경로. A는 LF 입력에서 경로가 쪼개져 인자 3개, B는 LF 출력에서 경로가 합쳐져 인자 1개, C는 끝까지 NUL로 구분해 원래 경로 2개를 전달합니다.](/assets/img/architecture/2026-12-28-fzf-nul-filenames-ko.svg)

그림의 LF는 줄바꿈 바이트(`0x0a`)입니다. A~C에서 `xargs -0`은 같은 구분자를 기대하고, `find`와 fzf 쪽 구분자만 달라집니다.

```bash
set -eo pipefail
unset FZF_DEFAULT_OPTS FZF_DEFAULT_OPTS_FILE

demo=$(mktemp -d "${TMPDIR:-/tmp}/fzf-nul.XXXXXXXX")
printf 'fixture: %s\n' "$demo" >&2
cd "$demo"
touch $'line\nbreak.txt' 'two words.txt'

show_argv='import os, sys
args = sys.argv[1:]
print(f"argc={len(args)}")
for arg in args:
    print(repr(os.fsencode(arg)))'

selected() {
    find -s . -type f -print0 | fzf --no-sort --filter='' --read0 --print0
}

printf '%s\n' 'A: newline input, NUL output'
find -s . -type f | fzf --no-sort --filter='' --print0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'B: NUL input, newline output'
find -s . -type f -print0 | fzf --no-sort --filter='' --read0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'C: NUL input and output'
selected | xargs -0 python3 -c "$show_argv"

printf '%s\n' 'D: command substitution in Bash'
paths=$(selected)
python3 -c "$show_argv" "$paths"

printf '%s\n' 'E: newline reader'
selected | while IFS= read -r path; do
    python3 -c "$show_argv" "$path"
done
```

## 실제 출력에서 경로가 깨진 위치

아래는 표준 출력입니다. `b'…'` 안의 `\n`은 인자에 실제 줄바꿈 바이트가 있다는 뜻입니다.

```text
A: newline input, NUL output
argc=3
b'./line'
b'break.txt'
b'./two words.txt'
B: NUL input, newline output
argc=1
b'./line\nbreak.txt\n./two words.txt\n'
C: NUL input and output
argc=2
b'./line\nbreak.txt'
b'./two words.txt'
D: command substitution in Bash
argc=1
b'./line\nbreak.txt./two words.txt'
E: newline reader
argc=1
b'./line'
```

**A — 입력에서 분리.** `find`의 기본 출력에서 파일명 안의 LF와 경로 끝의 LF가 같은 바이트입니다. fzf가 `./line`과 `break.txt`를 별도 항목으로 읽습니다. `--print0`은 이미 나뉜 항목에 NUL을 붙입니다.

**B — 출력에서 합쳐짐.** `--read0`은 두 경로를 온전히 읽습니다. fzf가 각 결과 뒤에 LF를 붙여 출력하므로 NUL을 기다리는 `xargs -0`에는 마지막 LF까지 포함한 인자 하나가 들어갑니다.

**C — 경로 두 개 보존.** `xargs -0`이 NUL 경계에서만 자릅니다. `./line\nbreak.txt`의 LF와 `./two words.txt`의 공백은 각각 인자 안에 남습니다.

## 올바른 NUL 출력도 셸에서 깨질 수 있다

D에서 테스트한 Bash 3.2.57의 명령 치환 `$(selected)`은 NUL 바이트를 버렸습니다. 변수 확장을 따옴표로 감싸도 두 경로가 한 인자로 붙습니다. E의 `IFS= read -r`은 여전히 LF에서 읽기를 끝냅니다. 파일명 중간의 LF 앞 조각만 처리하고, 남은 데이터는 LF 없이 EOF에 닿아 루프 본문으로 들어가지 않습니다. 두 경우 모두 C의 출력 스트림에서 시작하므로, 그대로 `xargs -0`에 연결하면 같은 NUL 경계를 유지할 수 있습니다.
