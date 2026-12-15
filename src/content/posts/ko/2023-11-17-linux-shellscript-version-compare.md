---
title: "셸에서 버전 비교하기: Python으로 1.9와 1.10 비교"
language: "ko"
translationKey: "2023-11-17-linux-shellscript-version-compare"
routeSlug: "2023-11-17-linux-shellscript-version-compare"
kind: "post"
publishedAt: "2023-11-16T15:00:00.000Z"
categories:
  - "linux"
tags:
  - "linux"
  - "bash"
  - "shell script"
  - "function"
legacyUrl: "/linux/linux-shellscript-version-compare/"
legacySource: "_posts/linux/shell-script/version-compare/2023-11-17-linux-shell\
  script-version-compare.markdown"
updatedAt: "2026-12-15T07:53:00Z"
reviewedAt: "2026-12-15"
reviewStatus: "revised"
reviewScope: "공식 문서 대조 및 원고 실행 예제 검증"
archiveBodySha256: "f37ceec00fdff01e81f73fcc49dae62b19867ad2b93ab3dfd840987a01b0521f"
reviewSources:
  - "https://docs.python.org/3/library/itertools.html#itertools.zip_longest"
  - "https://semver.org/"
description: "셸에서 1.9와 1.10의 순서를 비교하고, 실제 출력과 종료 코드로 선행 0·접미사·잘못된 입력을 확인합니다."
---
`1.9`와 `1.10`을 문자열 오름차순으로 정렬하면 `1.10`이 먼저 나옵니다. 버전은 점으로 구분한 정수 구간을 왼쪽부터 비교하므로 두 번째 구간에서 `9 < 10`입니다. 여기서는 빠진 뒤쪽 구간을 0으로 채워 `1.2`와 `1.2.0`을 같게 취급합니다.

입력은 점으로 구분한 ASCII 숫자입니다. `v1.2`처럼 접두사가 붙은 값도 형식 오류로 처리합니다.

## 처리 흐름

![점으로 나눈 숫자 버전 비교 흐름도](/assets/diagrams/2023-11-17-linux-shellscript-version-compare-ko.svg)

숫자 전용 입력을 검사한 뒤 부족한 구간을 0으로 맞추고 처음 다른 구간에서 비교를 결정합니다. 작은 버전이라는 결과도 정상 실행입니다.

## 실행 가능한 비교 스크립트

Python 3가 필요합니다. `version-compare.sh`로 저장하고 `sh`로 실행합니다.

### `version-compare.sh`

```sh
#!/bin/sh
set -eu
python3 - "$@" <<'PYTHON'
import re
import sys
from itertools import zip_longest

if len(sys.argv) != 3 or any(not re.fullmatch(r"[0-9]+(?:\.[0-9]+)*", value) for value in sys.argv[1:]):
    print("usage: version-compare.sh CURRENT LATEST (numeric dotted versions)", file=sys.stderr)
    raise SystemExit(2)
current, latest = sys.argv[1:]
try:
    left = [int(part) for part in current.split('.')]
    right = [int(part) for part in latest.split('.')]
except ValueError:
    print("numeric component exceeds this Python runtime's conversion limit", file=sys.stderr)
    raise SystemExit(2)
comparison = 0
for a, b in zip_longest(left, right, fillvalue=0):
    if a != b:
        comparison = -1 if a < b else 1
        break
operator = '<' if comparison < 0 else '>' if comparison > 0 else '='
print(f"{current} {operator} {latest}")
PYTHON
```

macOS arm64의 `/bin/sh`와 Python 3.13.0으로 원고의 스크립트를 실행했습니다. 비교에 성공하면 크기와 관계없이 종료 코드는 0입니다. 표기와 인자 개수 오류는 stdout을 비워 두고 stderr에 사용법을 쓴 뒤 2로 종료합니다.

| 입력 | 실제 stdout 또는 stderr | 종료 |
| --- | --- | --- |
| `1.9` · `1.10` | stdout `1.9 < 1.10` | 0 |
| `1.2` · `1.2.0` | stdout `1.2 = 1.2.0` | 0 |
| `01.002` · `1.2` | stdout `01.002 = 1.2` | 0 |
| `1.2.0-rc.1` 또는 `1.2.0+build.7` · `1.2.0` | stderr 사용법 | 2 |
| `1..2` 또는 빈 문자열 · `1.2` | stderr 사용법 | 2 |

`PYTHONINTMAXSTRDIGITS=4300`으로 설정하고 9를 4,301개 잇댄 구간을 넣으면, 모양 검사는 통과하지만 정수 변환이 실패합니다. 이 경우에도 stdout은 비어 있고 stderr에 변환 한도 안내를 쓴 뒤 2로 종료했습니다.

## 업데이트 자동화에서 결과를 어떻게 해석하나

아래 호출 예제는 비교 명령이 성공한 뒤에만 stdout을 읽습니다. 현재 버전이 낮을 때 업데이트 가능 여부를 출력하며, 입력 오류는 호출자에게 그대로 전달합니다.

```sh
current=1.9
latest=1.10
if result=$(sh ./version-compare.sh "$current" "$latest"); then
    case "$result" in
        *" < "*) printf '%s\n' 'update available' ;;
        *) printf '%s\n' 'already at or above target' ;;
    esac
else
    status=$?
    exit "$status"
fi
```

위 입력에서는 `update available`을 출력했습니다. `latest=1..10`으로 바꾸면 stderr에 사용법이 나오고 종료 코드는 2였습니다. 업데이트 판단 메시지는 출력되지 않았습니다.

이 스크립트는 버전 공급자가 점으로 구분한 ASCII 숫자만 사용하고, 선행 0과 생략된 뒤쪽 0을 무시해도 되는 경우에 맞습니다. [SemVer](https://semver.org/)에서는 `1.2.0-rc.1`이 `1.2.0`보다 앞서고 `+build.7`은 우선순위에 영향을 주지 않습니다. 이런 규칙이 필요하면 SemVer 파서를, 배포판 패키지 버전이라면 해당 패키지 관리자의 비교 규칙을 사용하세요. [GitHub 릴리스 태그](/ko/posts/2023-09-23-linux-shellscript-github-latest/)를 읽을 때도 태그를 발행하는 프로젝트의 버전 규칙을 먼저 확인하세요.

## 고정 자릿수로 합치지 않는 이유

아카이브의 `awk`는 처음 네 구간을 `%d%03d%03d%03d`로 합쳤습니다. 같은 형식을 로컬에서 실행하면 `1.1000`은 `11000000000`, `2.0`은 `2000000000`이 되어 원래 순서가 뒤집힙니다. 또한 `1.2.3.4.5`와 `1.2.3.4.4`는 다섯 번째 구간이 사라져 둘 다 `1002003004`가 됩니다. `%03d`는 표시 폭의 최솟값입니다.

이 예제는 구간별로 정수 변환을 하고 [`zip_longest(..., fillvalue=0)`](https://docs.python.org/3/library/itertools.html#itertools.zip_longest)로 길이를 맞춥니다. 인터프리터 호출 방식은 [POSIX sh 함수 예제](/ko/posts/2023-09-20-linux-shellscript-function-error/)를 참고할 수 있습니다.
