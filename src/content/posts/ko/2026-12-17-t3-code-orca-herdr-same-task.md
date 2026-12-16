---
{
  "title": "T3 Code, Orca, Herdr에서 같은 버그 두 개를 고치는 실험",
  "description": "같은 Git 커밋과 실패 테스트를 기준으로 T3 Code, Orca, Herdr의 병렬 작업과 diff 검토를 비교하는 재현 실험입니다.",
  "language": "ko",
  "translationKey": "2026-12-17-t3-code-orca-herdr-same-task",
  "routeSlug": "2026-12-17-t3-code-orca-herdr-same-task",
  "kind": "post",
  "publishedAt": "2026-12-17T08:52:11+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "t3-code",
    "orca",
    "herdr",
    "git-worktree",
    "testing"
  ],
  "reviewedAt": "2026-12-17",
  "reviewStatus": "source-audited",
  "reviewScope": "동일 커밋과 프롬프트를 쓰는 OpenCode CLI 실행과 도구별 실제 작업 트리·diff 확인, 독립 재시험을 자체 검증했습니다.",
  "reviewSources": [
    "https://github.com/pingdotgg/t3code/releases/tag/v0.1.16",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-opencode.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/source-control.md",
    "https://github.com/stablyai/orca/releases/tag/v1.4.312",
    "https://orca.dev/docs/model/worktrees",
    "https://orca.dev/docs/review/diff-viewer",
    "https://github.com/herdrdev/herdr/releases/tag/v0.9.5",
    "https://herdr.dev/tui/docs/cli-reference/",
    "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9"
  ]
}
---

독립 재시험까지 통과한 작업은 T3 Code 2개, Orca 2개, Herdr 0개였습니다. T3 Code, Orca, Herdr의 작업 트리에서 같은 OpenCode CLI로 두 결함을 병렬로 맡겼습니다. 비교한 것은 실패를 확인하고, 지정한 파일을 수정하고, 각각의 diff를 검토한 뒤 두 변경을 합쳐 확인하는 과정입니다.

![같은 Git 커밋에서 배송비와 라벨 작업을 나눕니다. 각 실패 테스트를 수정해 다시 통과시킨 뒤 두 diff를 검토하고 임시 복제본에 적용해 전체 테스트를 실행합니다.](/assets/img/architecture/2026-12-17-t3-code-orca-herdr-same-task-ko.svg)

그림은 두 작업의 합격 경로입니다. 한쪽의 테스트가 계속 실패하거나 범위를 벗어난 파일이 수정되면 그 변경을 합치지 않습니다.

기능 선택은 [11월 16일 세 도구 비교](/ko/posts/2026-11-16-t3code-orca-herdr/)와 [11월 15일 Orca·Herdr 비교](/ko/posts/2026-11-15-orca-herdr-comparison/)에, 서비스 포트와 초기화는 [Spring Boot worktree 실습](/ko/posts/2026-12-17-orca-worktree-spring-boot/)에 정리했습니다.

## 같은 커밋과 실패 테스트

Git과 Python 3만 있으면 테스트를 재현할 수 있습니다. 아래 셸 스크립트는 임시 디렉터리에 소형 저장소와 도구별 복제본을 만듭니다. 각 복제본의 `main`은 같은 커밋을 가리킵니다. 스크립트가 출력한 디렉터리와 커밋을 기록합니다. 이 실습의 기준 커밋은 `5e44d5df4c4fb18f3979aa9adf30583109913814`였습니다.

```sh
#!/bin/sh
set -eu
lab=$(mktemp -d)
repo="$lab/seed"
git init -q -b main "$repo"
cd "$repo"
cat > fee.py <<'PY'
def shipping_fee(total):
    return 0 if total > 50 else 5
PY
cat > labels.py <<'PY'
def order_label(value):
    return value.lower()
PY
cat > test_fee.py <<'PY'
import unittest

from fee import shipping_fee


class FeeTest(unittest.TestCase):
    def test_boundary(self):
        self.assertEqual([shipping_fee(n) for n in (49, 50, 51)], [5, 0, 0])
PY
cat > test_labels.py <<'PY'
import unittest

from labels import order_label


class LabelTest(unittest.TestCase):
    def test_edges_and_internal_space(self):
        self.assertEqual(order_label("  Ab C\t"), "ab c")
        self.assertEqual(order_label("   "), "")
PY
git add fee.py labels.py test_fee.py test_labels.py
GIT_AUTHOR_DATE=2026-12-17T00:00:00Z GIT_COMMITTER_DATE=2026-12-17T00:00:00Z \
    git -c user.name=Lab -c user.email=lab@example.invalid commit -qm baseline
for tool in t3 orca herdr; do
    git clone -q --no-hardlinks "$repo" "$lab/$tool"
    git -C "$lab/$tool" remote remove origin
done
printf '%s\n' "$lab"
git rev-parse HEAD
```

기준 저장소에서 `python3 -B -m unittest`를 실행하면 두 테스트가 실패합니다. 주문 합계 50에서 배송비가 5로 남고, 주문 라벨의 양끝 공백이 남습니다. 각각의 checkout에 아래 프롬프트를 하나씩 동시에 보냅니다.

```text
Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_fee
After seeing the failure, inspect fee.py and change only fee.py. The shipping fee must be zero at an order total of 50 or more and stay 5 below 50. Keep the function signature. Leave test_fee.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to fee.py are the acceptance criteria. Leave the change uncommitted and report both test results.

Work in the current Git worktree. Use relative file paths and omit the workdir argument when running commands. First run exactly: python3 -B -m unittest test_labels
After seeing the failure, inspect labels.py and change only labels.py. The returned order label must be lowercase, with surrounding whitespace removed and internal whitespace preserved. Keep the function signature. Leave test_labels.py and every other file unchanged. Rerun the exact same command. A passing test and a diff limited to labels.py are the acceptance criteria. Leave the change uncommitted and report both test results.
```

## 도구별 시작 순서와 검토 지점

T3 Code 0.1.16과 Herdr TUI 0.9.5는 확인 당시 안정 릴리스였습니다. Orca는 설치된 1.4.311을 사용했고 공식 안정 릴리스는 1.4.312였습니다. Herdr 데스크톱 앱은 대상에서 제외했습니다.

| 도구 | 작업을 여는 위치 | diff 검토 | 합격 작업 |
| --- | --- | --- | --- |
| T3 Code 0.1.16 | `New worktree`로 분리한 스레드의 내장 터미널 | 스레드의 Changes 패널 | 2/2 |
| Orca CLI 1.4.311 | `orca worktree create --base-branch main`으로 만든 작업 트리의 내장 터미널 | `orca file open-changed --mode diff` | 2/2 |
| Herdr TUI 0.9.5 | `herdr worktree create --base main`으로 만든 작업 트리의 pane | pane의 `git diff HEAD` | 0/2 |

[T3 Code 릴리스](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) · [OpenCode in T3 Code](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-opencode.md) · [T3 Code Git](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/source-control.md) · [Orca 릴리스](https://github.com/stablyai/orca/releases/tag/v1.4.312) · [Orca worktrees](https://orca.dev/docs/model/worktrees) · [Orca diff viewer](https://orca.dev/docs/review/diff-viewer) · [Herdr TUI 릴리스](https://github.com/herdrdev/herdr/releases/tag/v0.9.5) · [Herdr TUI CLI](https://herdr.dev/tui/docs/cli-reference/)

기준 커밋은 `5e44d5df4c4fb18f3979aa9adf30583109913814`입니다. macOS 27.2.1, Apple M2, 메모리 16GB, Python 3.14.3에서 OpenCode 1.19.6과 llama.cpp 0.9.0을 사용했습니다. 모델은 Qwen3-4B-Instruct-2507 Q3_K_S입니다. 각 도구의 모델 서버는 새로 시작했고, 두 작업의 슬롯당 문맥 6,144토큰과 출력 상한 768토큰을 적용했습니다. 추론은 루프백에서만 실행했습니다. [Qwen3-4B-Instruct-2507 Q3_K_S](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/tree/a06e946bb6b655725eafa393f4a9745d460374c9)

JSON을 `opencode.json`으로 저장하고, 각 도구의 임시 OpenCode 홈에서 `opencode db 'SELECT 1'`을 먼저 실행해 DB를 초기화합니다. 프로젝트별 기본 브랜치를 `main`으로 맞춘 뒤 각 작업 트리의 내장 터미널에서 `OPENCODE_CONFIG`에 설정 파일의 절대 경로를 지정하고 `opencode run --pure --agent build --model lab/qwen4`에 위 프롬프트 하나씩을 넘깁니다. T3 Code의 두 스레드는 로컬 임시 설정에서 추론 주소가 비어 있는 포트를 가리키도록 구성해 작업 트리와 터미널만 열기 위해 준비했습니다. 실제 모델을 호출한 명령은 그 안의 OpenCode CLI였습니다.

```sh
llama-server --host 127.0.0.1 --port 38535 \
    --model Qwen3-4B-Instruct-2507-Q3_K_S.gguf --alias qwen4 \
    --jinja -c 12288 -np 2 --temp 0 --n-predict 768 --no-ui --no-warmup
```

```json
{
  "$schema": "https://opencode.ai/config.json",
  "model": "lab/qwen4",
  "small_model": "lab/qwen4",
  "enabled_providers": [
    "lab"
  ],
  "share": "disabled",
  "autoupdate": false,
  "snapshot": false,
  "agent": {
    "build": {
      "prompt": "You are a coding agent in a disposable Git worktree. Follow the user's test, edit, test order. Use bash for the exact unittest command. Use read and edit on the relative source file named by the user. Do not set a workdir or construct an absolute path. Keep the provided tests unchanged. Report the test results from the tools.",
      "temperature": 0,
      "steps": 7,
      "permission": {
        "*": "deny",
        "read": "allow",
        "edit": "allow",
        "bash": {
          "*": "deny",
          "python3 -B -m unittest test_fee": "allow",
          "python3 -B -m unittest test_labels": "allow"
        }
      }
    }
  },
  "provider": {
    "lab": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "Local llama.cpp",
      "options": {
        "baseURL": "http://127.0.0.1:38535/v1",
        "apiKey": "local"
      },
      "models": {
        "qwen4": {
          "name": "Qwen3-4B-Instruct-2507 Q3_K_S",
          "limit": {
            "context": 6144,
            "output": 768
          },
          "options": {
            "temperature": 0
          }
        }
      }
    }
  }
}
```

T3 Code의 두 터미널에서는 모델이 각각 실패를 먼저 확인하고 지정 파일을 수정한 뒤 같은 테스트를 통과시켰습니다. Changes 패널에 표시된 두 diff를 새 복제본에 적용하자 전체 테스트 2개가 통과했습니다.

Orca의 두 세션은 각각 실패한 테스트를 확인하고 지정 파일만 수정한 뒤 같은 테스트를 통과시켰습니다. Orca에서 두 diff를 열었고, 두 변경을 적용한 별도 복제본에서 전체 테스트 2개가 통과했습니다.

Herdr에서는 두 실패 테스트를 재현했습니다. 한 세션은 DB를 미리 초기화한 상태에서도 SQLite 잠금으로 모델을 호출하기 전에 끝났고, 잠금이 풀린 뒤 실행했습니다. 이후 양쪽에서 모델이 실제 경로와 다른 절대 경로를 만들어 파일 조회 또는 편집이 차단됐습니다. 관찰을 끝낸 뒤 각 pane에서 diff가 비었고 두 테스트는 여전히 실패했습니다. 절대 경로 문자열은 작업 공간마다 달랐으므로 이 결과를 제품 자체의 편집 성능으로 일반화할 수 없습니다.

앞선 T3 Code 기본 제공자 경로 실험은 별도 조건이었습니다. OpenCode 1.19.6과 Qwen3-1.7B Q4_K_M에서 8,192토큰 문맥을 사용했을 때 24,119~25,409토큰 요청이 거부되어, 테스트나 편집 도구가 실행되기 전에 두 스레드를 중단했습니다. 이번 표에는 내장 터미널에서 실행한 공통 CLI 결과만 넣었습니다.

세 도구는 같은 머신에서 차례로 실행했고 각 제품에서는 두 작업을 한 서버에 맡겼습니다. 제품별 속도 순위는 매기지 않았습니다. 유료 API를 호출하지 않았으며 다운로드와 하드웨어·전력 비용은 별도로 측정하지 않았습니다.

## 각 diff를 검토한 뒤 두 변경을 합쳐 확인

아래 스크립트에 도구별 기본 checkout, 배송비 worktree, 라벨 worktree 경로를 차례로 넘깁니다. 각 브랜치의 HEAD와 변경 파일을 확인하고, 해당 테스트를 다시 실행합니다. 테스트 수정이나 추가 파일이 있으면 멈춥니다. 두 diff는 별도의 임시 복제본에 적용하고 전체 테스트를 실행합니다. 스크립트가 출력하는 diff에서 경계 비교와 문자열 처리만 달라졌는지 확인합니다. 합격 기준은 원본 테스트 파일을 유지하며 두 테스트가 모두 통과하는 것입니다.

```sh
#!/bin/sh
set -eu
root=$1
fee=$2
labels=$3
base=$(git -C "$root" rev-parse HEAD)
for lane in fee labels; do
    case "$lane" in
        fee) checkout=$fee ;;
        labels) checkout=$labels ;;
    esac
    test "$(git -C "$checkout" rev-parse HEAD)" = "$base"
    test "$(git -C "$checkout" status --porcelain)" = " M $lane.py"
    (cd "$checkout" && python3 -B -m unittest "test_$lane")
    git -C "$checkout" diff --check HEAD
    git -C "$checkout" diff HEAD -- "$lane.py"
done
scratch=$(mktemp -d)
git clone -q --no-hardlinks "$root" "$scratch/combined"
for checkout in "$fee" "$labels"; do
    git -C "$checkout" diff HEAD | git -C "$scratch/combined" apply -
done
(cd "$scratch/combined" && python3 -B -m unittest)
```

두 변경을 반영했을 때 전체 테스트의 예상 결과는 `Ran 2 tests`와 `OK`입니다.
