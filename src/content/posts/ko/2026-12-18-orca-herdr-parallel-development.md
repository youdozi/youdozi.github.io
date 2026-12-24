---
{
  "title": "Orca vs Herdr 실전 활용법 — 병렬 개발과 작업 관리",
  "description": "같은 Git 커밋에서 할인과 SKU 작업을 나누고, Orca와 Herdr에서 경로·권한·diff·통합 테스트·정리까지 확인합니다.",
  "language": "ko",
  "translationKey": "2026-12-18-orca-herdr-parallel-development",
  "routeSlug": "2026-12-18-orca-herdr-parallel-development",
  "kind": "post",
  "publishedAt": "2026-12-18T15:31:50+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "orca",
    "herdr",
    "codex",
    "git-worktree",
    "testing"
  ],
  "reviewedAt": "2026-12-18",
  "reviewStatus": "source-audited",
  "reviewScope": "같은 기준 커밋과 Codex CLI로 경로·권한 검사, 파일 범위, 통합 테스트와 작업 트리 제거를 확인했습니다.",
  "reviewSources": [
    "https://github.com/stablyai/orca/releases/tag/v1.4.313",
    "https://github.com/herdrdev/herdr/releases/tag/v0.9.5",
    "https://orca.dev/docs/cli/reference",
    "https://herdr.dev/tui/docs/cli-reference/",
    "https://learn.chatgpt.com/docs/sandboxing"
  ]
}
---

Orca와 Herdr에서 같은 커밋으로 할인 계산과 SKU 정규화 작업을 나눴습니다. 두 도구 모두 Codex CLI로 두 수정을 완료했고, 각각 합친 코드에서 테스트 2개가 통과했습니다. 앞선 실험에서 Herdr의 편집을 막았던 경로 문제는 pane의 실제 Git 루트를 시작 전에 검사하고, 그 값을 Codex의 `--cd`에 넘긴 뒤 상대 경로로 편집하게 하니 이번 실습에서 재현되지 않았습니다. 공백이 있는 경로도 그대로 사용했습니다.

![기준 커밋에서 할인과 SKU 작업을 나눈다. 경로와 쓰기 검사를 통과한 작업만 실행하고, diff를 검토해 통합 테스트를 통과한 뒤 작업 트리를 정리한다.](/assets/img/architecture/2026-12-18-orca-herdr-parallel-development-ko.svg)

그림의 검사에서 멈췄다면 실제 경로와 권한을 다시 확인합니다. 스크립트는 각 작업의 전후 테스트와 수정 파일도 검사한 뒤 패치를 합칩니다.

[11월 Orca·Herdr 비교](/ko/posts/2026-11-15-orca-herdr-comparison/)에서는 도구를 고르는 기준을, [같은 결함을 맡긴 세 도구 실험](/ko/posts/2026-12-17-t3-code-orca-herdr-same-task/)에서는 이전 Herdr 경로 실패를 다룹니다. 포트·초기화 문제는 [Orca Spring Boot 작업 트리 실습](/ko/posts/2026-12-17-orca-worktree-spring-boot/)에서 재현합니다. T3 Code까지 후보에 넣어 고르는 중이라면 [T3 Code·Orca·Herdr 비교](/ko/posts/2026-11-16-t3code-orca-herdr/)를 먼저 보세요.

## 같은 커밋에서 작업 두 개 열기

macOS 27.2.1 arm64, Git 2.42.0, Orca 1.4.313, Herdr TUI 0.9.5, Codex CLI 0.177.4, `gpt-6.2-sol`(medium)로 검증했습니다. 2026년 12월 18일 확인한 Orca와 Herdr TUI의 최신 안정 릴리스입니다. 실행 중인 Orca, 설치한 Herdr TUI와 로그인한 Codex, Git·Python 3·jq가 필요합니다. 두 터미널에서도 같은 실행 파일이 보이게 한 뒤, 아래 블록을 같은 POSIX 셸에서 순서대로 실행합니다. 실습은 홈 아래 새 디렉터리에서 시작하고 세션과 설정 경로를 따로 지정합니다.

[Orca 릴리스](https://github.com/stablyai/orca/releases/tag/v1.4.313) · [Herdr TUI 릴리스](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Orca CLI](https://orca.dev/docs/cli/reference) · [Herdr CLI](https://herdr.dev/tui/docs/cli-reference/)

기준 커밋은 `90f8d4661e52498a0bfdab5ef548db28fc05b387`였습니다. 할인은 2,000센트에서 15%를 빼고, SKU는 앞뒤 공백을 제거한 다음 대문자로 바꿉니다. 실패 테스트를 커밋에 넣어 두었습니다. Orca는 등록한 저장소에서 작업별 터미널을 열고, Herdr는 작업 트리 생성 응답에서 첫 pane ID를 받습니다. Herdr 경로에 의도적으로 공백을 넣습니다.

```sh
set -eu
umask 077
lab=$(mktemp -d "$HOME/orca-herdr-lab.XXXXXX")
orca_repo="$lab/orca-catalog-${lab##*.}"
herdr_repo="$lab/herdr-catalog"
git init -q -b main "$lab/seed"

cat > "$lab/seed/price.py" <<'PY'
def discounted_price(cents, percent):
    return cents - (cents * percent)
PY
cat > "$lab/seed/sku.py" <<'PY'
def normalize_sku(value):
    return value.upper()
PY
cat > "$lab/seed/test_catalog.py" <<'PY'
import unittest

from price import discounted_price
from sku import normalize_sku


class CatalogTests(unittest.TestCase):
    def test_discount(self):
        self.assertEqual(discounted_price(2000, 15), 1700)

    def test_sku(self):
        self.assertEqual(normalize_sku("  ab-12  "), "AB-12")
PY

git -C "$lab/seed" add price.py sku.py test_catalog.py
GIT_AUTHOR_DATE=2026-12-18T00:00:00Z GIT_COMMITTER_DATE=2026-12-18T00:00:00Z \
  git -C "$lab/seed" -c user.name=Lab -c user.email=lab@example.invalid \
  -c commit.gpgsign=false commit -qm 'Add catalog exercise'
base=$(git -C "$lab/seed" rev-parse HEAD)
git clone -q "$lab/seed" "$orca_repo"
git clone -q "$lab/seed" "$herdr_repo"

orca repo add --path "$orca_repo" --json > "$lab/orca-repo.json"
mkdir "$lab/herdr-config" "$lab/herdr-data"
touch "$lab/herdr.toml"
h() {
  env HERDR_SESSION=parallel-lab HERDR_SOCKET_PATH="$lab/herdr.sock" \
    HERDR_CONFIG_PATH="$lab/herdr.toml" XDG_CONFIG_HOME="$lab/herdr-config" \
    XDG_DATA_HOME="$lab/herdr-data" XDG_STATE_HOME="$lab/herdr-data" herdr "$@"
}
h server > "$lab/herdr-server.log" 2>&1 &
server_pid=$!
for _ in 1 2 3 4 5; do
  [ ! -S "$lab/herdr.sock" ] || break
  kill -0 "$server_pid"
  sleep 1
done
test -S "$lab/herdr.sock"

for task in discount sku; do
  orca worktree create --repo "path:$orca_repo" --name "$task" --branch "$task" \
    --base-branch "$base" --no-parent --setup skip --json > "$lab/orca-$task.json"
  h worktree create --cwd "$herdr_repo" --base "$base" --branch "$task" \
    --path "$lab/herdr $task" --label "$task" --no-focus > "$lab/herdr-$task.json"
done
```

## 경로와 권한을 모델 호출 전에 확인하기

`pwd -P`, `git rev-parse --show-toplevel`, 생성 응답의 경로가 서로 일치해야 합니다. 그 뒤 커밋·브랜치·작업 트리 상태를 확인합니다. 권한은 별도의 Codex `:workspace` 검사로 확인합니다. 체크아웃 안에는 임시 파일을 만들고 지울 수 있었고, 홈 아래 실습 폴더의 체크아웃 바깥 쓰기는 네 번 모두 `Operation not permitted`로 거부됐습니다. 실제 수정은 `workspace-write`, 승인 정책 `never`, 도구 명령의 네트워크 접근 비활성화 상태에서 실행했습니다. Codex 자체의 모델 요청은 로그인한 서비스를 사용합니다. 권한 거부 메시지를 보면 작업 위치를 먼저 확인하세요. Git worktree는 편집 파일을 나누고, 명령 실행 권한은 Codex가 적용합니다. [Codex](https://learn.chatgpt.com/docs/sandboxing)

```sh
cat > "$lab/run.sh" <<'SH'
#!/bin/sh
set -eu
task=$1
expected=$2
base=$3
probe=$4
case "$task" in
  discount) file=price.py; goal='For integer cents, subtract cents times percent divided by 100 using integer arithmetic.' ;;
  sku) file=sku.py; goal='Strip surrounding whitespace, then uppercase the SKU.' ;;
  *) exit 64 ;;
esac
here=$(pwd -P)
root=$(git rev-parse --show-toplevel)
test "$here" = "$expected"
test "$root" = "$expected"
test "$(git rev-parse HEAD)" = "$base"
test "$(git branch --show-current)" = "$task"
test -z "$(git status --porcelain)"
printf 'cwd=%s\nroot=%s\nbranch=%s\nHEAD=%s\n' "$here" "$root" "$task" "$base"
test ! -e "$probe"
codex sandbox -P :workspace -C "$root" -- /bin/sh -c '
  set -eu
  : > .write-probe
  rm .write-probe
  if ( : > "$1" ); then exit 90; fi
' sh "$probe"
test ! -e "$probe"
testcase="test_catalog.CatalogTests.test_$task"
if python3 -B -m unittest "$testcase"; then
  exit 65
fi
codex exec --ephemeral --sandbox workspace-write --cd "$root" \
  -c 'approval_policy="never"' -c 'model_reasoning_effort="medium"' \
  -c 'sandbox_workspace_write.network_access=false' -c 'web_search="disabled"' \
  --model gpt-6.2-sol \
  "Edit only the existing relative path $file in this checkout. $goal Run python3 -B -m unittest $testcase. Do not change tests, commit, or write outside the checkout."
test "$(git status --porcelain)" = " M $file"
git diff --check
git diff HEAD -- "$file"
python3 -B -m unittest "$testcase"
SH
```

먼저 Herdr pane에 실제 작업 트리 경로 대신 부모 저장소 경로를 넘깁니다. 두 검사 모두 종료 코드 1에서 멈췄고 모델을 호출하지 않았습니다. 올바른 경로를 넘기는 본 실행은 시작 명령이 반환된 뒤에도 터미널에서 계속됩니다. 네 `.exit` 파일이 생긴 뒤 다음 단계로 넘어갑니다.

```sh
for task in discount sku; do
  pane=$(jq -er .result.root_pane.pane_id "$lab/herdr-$task.json")
  h pane run "$pane" "/bin/sh '$lab/run.sh' '$task' '$herdr_repo' '$base' '$lab/unused'; printf '%s\n' \$? > '$lab/herdr-$task-mismatch.exit'"
done

for task in discount sku; do
  for _ in 1 2 3 4 5; do
    [ ! -s "$lab/herdr-$task-mismatch.exit" ] || break
    sleep 1
  done
  test "$(cat "$lab/herdr-$task-mismatch.exit")" = 1
done

for task in discount sku; do
  for tool in orca herdr; do
    receipt="$lab/$tool-$task.json"
    checkout=$(jq -er '.result.worktree.path' "$receipt")
    log="$lab/$tool-$task.log"
    result="$lab/$tool-$task.exit"
    probe="$lab/$tool-$task.blocked"
    run="/bin/sh '$lab/run.sh' '$task' '$checkout' '$base' '$probe' > '$log' 2>&1; printf '%s\n' \$? > '$result'"
    if [ "$tool" = orca ]; then
      orca terminal create --worktree "path:$checkout" --title "$task" \
        --command "$run" --json > "$lab/$tool-$task-launch.json"
    else
      pane=$(jq -er '.result.root_pane.pane_id' "$receipt")
      h pane run "$pane" "$run" > "$lab/$tool-$task-launch.json"
    fi
  done
done
```

## 각 변경을 검토하고 통합하기

초기 테스트는 할인 `-28000 != 1700`, SKU `'  AB-12  ' != 'AB-12'`로 실패했습니다. 최종 네 실행은 각각 지정된 파일 하나만 수정했고, 별도로 다시 실행한 대상 테스트도 모두 통과했습니다. 먼저 시도한 다른 모델은 계정에서 지원하지 않아 양쪽 모두 편집 전에 종료됐습니다. 아래 검토와 통합은 `gpt-6.2-sol`을 사용한 실행의 결과입니다.

```sh
for task in discount sku; do
  test "$(cat "$lab/herdr-$task-mismatch.exit")" = 1
  for tool in orca herdr; do
    test "$(cat "$lab/$tool-$task.exit")" = 0
    cat "$lab/$tool-$task.log"
  done
done
```

각 로그에서 대상 파일의 diff를 확인합니다. Orca에서도 Git diff를 기준으로 삼고, Herdr에서도 해당 pane과 작업 경로를 대응시킵니다. 한 도구의 두 패치는 별도 복제본에 합칩니다. 실제 두 복제본 모두 2개 테스트가 통과했고, 작업별 패치의 내용도 도구 간에 일치했습니다.

```sh
for tool in orca herdr; do
  integrated="$lab/$tool-integrated"
  git clone -q "$lab/seed" "$integrated"
  test "$(git -C "$integrated" rev-parse HEAD)" = "$base"
  for task in discount sku; do
    checkout=$(jq -er .result.worktree.path "$lab/$tool-$task.json")
    case "$task" in discount) file=price.py ;; sku) file=sku.py ;; esac
    test "$(git -C "$checkout" status --porcelain)" = " M $file"
    test "$(git -C "$checkout" rev-parse HEAD)" = "$base"
    git -C "$checkout" diff --check HEAD
    patch="$lab/$tool-$task.patch"
    git -C "$checkout" diff --binary HEAD -- "$file" > "$patch"
    git -C "$integrated" apply --check "$patch"
    git -C "$integrated" apply "$patch"
  done
  (cd "$integrated" && python3 -B -m unittest -v)
done

cmp "$lab/orca-discount.patch" "$lab/herdr-discount.patch"
cmp "$lab/orca-sku.patch" "$lab/herdr-sku.patch"
```

## 변경을 보관하고 작업 트리 닫기

패치를 저장한 뒤 임시 브랜치에 커밋해 작업 트리를 깨끗하게 만듭니다. 제거 후 각 저장소의 `git worktree list`에는 `main` 체크아웃만 남았고, 작업 브랜치는 두 도구 모두 유지됐습니다. Herdr 실습 서버를 종료하고 Orca에서 임시 프로젝트를 숨깁니다. 패치와 로그까지 폐기할 때는 실습 폴더를 확인한 뒤 지우면 됩니다.

```sh
for tool in orca herdr; do
  for task in discount sku; do
    receipt="$lab/$tool-$task.json"
    checkout=$(jq -er .result.worktree.path "$receipt")
    case "$task" in discount) file=price.py ;; sku) file=sku.py ;; esac
    test -s "$lab/$tool-$task.patch"
    git -C "$checkout" add -- "$file"
    git -C "$checkout" -c user.name=Lab -c user.email=lab@example.invalid \
      -c commit.gpgsign=false commit -qm "Save $task"
    test -z "$(git -C "$checkout" status --porcelain)"
    if [ "$tool" = orca ]; then
      orca worktree rm --worktree "path:$checkout" --json
    else
      h worktree remove --workspace "$(jq -er .result.workspace.workspace_id "$receipt")"
    fi
    test ! -d "$checkout"
  done
done
git -C "$orca_repo" worktree list
git -C "$herdr_repo" worktree list
h server stop
orca repo hide --repo "path:$orca_repo" --host local
```

관찰한 차이는 작업을 다시 찾는 방법입니다. Orca는 등록한 프로젝트에서 worktree 경로로 터미널을 지정할 수 있고, Herdr는 worktree를 연 뒤 pane ID로 명령을 보냈습니다. macOS의 같은 예제로 각 도구를 두 차례 실행했습니다. 두 번째는 아래에 실은 셸 블록을 그대로 이어서 실행했습니다. 실행 시간, GUI 작업 상태 추적, 팀 단위 권한 및 다른 운영체제는 비교하지 않았습니다.
