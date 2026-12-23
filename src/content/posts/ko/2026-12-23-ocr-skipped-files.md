---
{
  "language": "ko",
  "translationKey": "2026-12-23-ocr-skipped-files",
  "routeSlug": "2026-12-23-ocr-skipped-files",
  "title": "AI 코드 리뷰가 건너뛴 파일 찾기: ocr delegate preview로 Spring PR 점검",
  "description": "Open Code Review 1.15.0이 Spring PR의 변경 파일 12개 중 무엇을 제외하는지 Git 목록과 대조하고, 빠진 파일을 찾는 스크립트와 rule.json 설정을 실측합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "code-review",
    "ai-agent",
    "spring-boot",
    "git"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T11:48:42+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(Apple M2), Git 2.42.0, Node.js 22.17.0, Python 3.13.0에서 Open Code Review 1.15.0의 파일 선택, include·exclude, 네트워크 사용과 1.14.5·1.14.6의 차이를 실행해 확인했습니다. 리뷰 품질은 검증하지 않았습니다.",
  "reviewSources": [
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/cmd/opencodereview/delegate_cmd.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/diff/git.go",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/en/review-rules.md",
    "https://github.com/alibaba/open-code-review/blob/v1.15.0/scripts/update.js",
    "https://github.com/alibaba/open-code-review/issues/1804",
    "https://github.com/alibaba/open-code-review/pull/1805"
  ]
}
---

AI 코드 리뷰가 "완료"라고 해도 어떤 파일을 읽지 않았는지는 따로 확인해야 합니다. Alibaba의 오픈소스 리뷰 도구 Open Code Review(이하 OCR) v1.15.0에 파일 12개가 바뀐 Spring 프로젝트 구조를 본뜬 PR을 넣어 보니 **리뷰 대상은 4개였고, 이름이 `vendor`인 패키지의 운영 코드도 제외됐습니다.** 제외된 8개에는 모두 사유가 붙었습니다. 반면 커밋하지 않은 `target/`의 새 파일은 목록과 집계 어디에도 나오지 않았습니다.

`ocr delegate preview`는 이 선택 결과를 LLM 없이 보여 줍니다. 여기에 Git의 변경 목록을 대조하는 스크립트를 붙여, 사유가 있는 제외와 아예 사라진 파일을 구분해 보겠습니다. 이 글은 **파일 선택만** 검증하며 리뷰 품질은 다루지 않습니다.

아래 결과는 2026년 12월 23일 macOS 27.2.1(Apple M2), Git 2.42.0, Node.js 22.17.0, Python 3.13.0에서 직접 실행한 것입니다. 문서나 소스로만 확인한 내용은 따로 표시했습니다. OCR은 [README](https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md) 기준으로 Git 2.41 이상이 필요합니다.

## 버전을 고정해 로컬에 설치하기

명령은 macOS나 Linux의 bash·zsh 기준입니다. 전역 설치 대신 실습 폴더 안에만 설치합니다.

```sh
mkdir ocr-skip-lab && cd ocr-skip-lab
npm init -y
npm install --ignore-scripts @alibaba-group/open-code-review@1.15.0
export OCR_NO_UPDATE=1
export PATH="$PWD/node_modules/.bin:$PATH"
ocr version
```

`OCR_NO_UPDATE=1`은 실행기가 백그라운드에서 전역 업그레이드를 시도하지 않게 합니다. [뒤에서](#network) 실측으로 설명합니다. `--ignore-scripts`를 붙여도 macOS arm64에서는 플랫폼별 패키지에 든 실행 파일로 동작했습니다.

## 12개 파일이 바뀐 저장소 만들기

다음을 `make-repo.sh`로 저장합니다. 운영 코드와 테스트, 설정, 문서, 가짜 `.env`를 바꾸고 이름 변경과 삭제도 하나씩 넣습니다. `config/local/pricing.yml`은 `.gitignore`에 걸리지만 `git add -f`로 이미 추적 중인 파일입니다.

```bash
set -eu
mkdir repo && cd repo
git init -q -b main
git config user.name lab
git config user.email lab@example.invalid
git config commit.gpgsign false

main=src/main/java/com/example
test=src/test/java/com/example
mkdir -p "$main/order" "$main/vendor" "$test/order" src/main/resources scripts docs config/local

printf 'config/local/\n' > .gitignore
printf 'class OrderService { int total(int n) { return n; } }\n' > "$main/order/OrderService.java"
printf 'class OrderMapper {\n  String id;\n  String name;\n  int price;\n  int count;\n}\n' > "$main/order/OrderMapper.java"
printf 'class LegacyClient {}\n' > "$main/order/LegacyClient.java"
printf 'class VendorClient { int retry = 1; }\n' > "$main/vendor/VendorClient.java"
printf 'class OrderServiceTest {}\n' > "$test/order/OrderServiceTest.java"
printf 'limit: 10\n' > src/main/resources/application-prod.yml
printf 'RETRY = 1\n' > scripts/sync_orders.py
printf 'def test_retry(): pass\n' > scripts/test_sync_orders.py
printf '# Runbook\n' > docs/runbook.md
printf 'requests==2.32.0\n' > requirements.txt
printf 'rate: 1\n' > config/local/pricing.yml
git add .
git add -f config/local/pricing.yml
git commit -qm "base"

git switch -qc feature
printf 'class OrderService { int total(int n) { return n * 2; } }\n' > "$main/order/OrderService.java"
git mv "$main/order/OrderMapper.java" "$main/order/OrderConverter.java"
printf 'class OrderConverter {\n  String id;\n  String name;\n  int price;\n  int count;\n}\n' > "$main/order/OrderConverter.java"
git rm -q "$main/order/LegacyClient.java"
printf 'class VendorClient { int retry = 5; }\n' > "$main/vendor/VendorClient.java"
printf 'class OrderServiceTest { void total() {} }\n' > "$test/order/OrderServiceTest.java"
printf 'limit: 500\n' > src/main/resources/application-prod.yml
printf 'RETRY = 5\n' > scripts/sync_orders.py
printf 'def test_retry(): assert True\n' > scripts/test_sync_orders.py
printf '# Runbook v2\n' > docs/runbook.md
printf 'requests==2.32.3\n' > requirements.txt
printf 'rate: 9\n' > config/local/pricing.yml
printf 'TOKEN=dummy\n' > .env
git add -A
git add -f .env
git commit -qm "change"
```

저장소를 만들고 미리 보기를 실행합니다.

```sh
bash make-repo.sh
cd repo
git diff --name-status main...feature
ocr delegate preview --from main --to feature
```

`git diff`에는 12개가 나왔습니다. 다음은 `ocr` 출력에서 모드와 커밋 정보를 생략한 것입니다. `~~`로 감싼 줄이 제외된 파일입니다.

```text
# Files (4 reviewable / 12 total)

~~- `.env` [added] +1/-0 (excluded: secret_exclude)~~
~~- `config/local/pricing.yml` [modified] +1/-1 (excluded: gitignore)~~
~~- `docs/runbook.md` [modified] +1/-1 (excluded: unsupported_ext)~~
~~- `requirements.txt` [modified] +1/-1 (excluded: unsupported_ext)~~
  - `scripts/sync_orders.py` [modified] +1/-1
~~- `scripts/test_sync_orders.py` [modified] +1/-1 (excluded: default_path)~~
~~- `src/main/java/com/example/order/LegacyClient.java` [deleted] +0/-1 (excluded: deleted)~~
  - `src/main/java/com/example/order/OrderConverter.java` [renamed] +1/-1
  - `src/main/java/com/example/order/OrderService.java` [modified] +1/-1
~~- `src/main/java/com/example/vendor/VendorClient.java` [modified] +1/-1 (excluded: default_path)~~
  - `src/main/resources/application-prod.yml` [modified] +1/-1
~~- `src/test/java/com/example/order/OrderServiceTest.java` [modified] +1/-1 (excluded: default_path)~~
```

문서상 [위임 모드](https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/ko/integrations/delegate.md)는 OCR이 파일과 규칙을 고르고, Claude Code 같은 호스트 에이전트가 실제 리뷰를 맡는 방식입니다. 이 저장소에서는 OCR이 직접 리뷰하는 `ocr review`의 `--preview`도 같은 4개를 골랐습니다.

다만 두 명령이 항상 같지는 않습니다. 6만 줄짜리 새 Python 파일은 `delegate preview`에서 대상이었지만 `ocr review --preview`에서는 `too_large`로 빠졌습니다. 실제로 쓸 명령의 미리 보기를 확인해야 합니다.

## 제외 사유 읽기

테스트나 빌드 산출물을 기본으로 빼면 리뷰 비용과 잡음을 줄일 수 있으므로 기본 제외 자체가 잘못은 아닙니다. 문제는 우리 저장소의 관례와 어긋날 때입니다. `**/vendor/**`는 외부 의존성을 거르는 패턴이지만, 공급사 연동 코드를 `com.example.vendor`에 둔 팀이라면 운영 코드가 빠집니다. [기본 제외 목록](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json)에는 `**/target/**`과 `**/dist/**`도 있습니다.

아래 그림은 [선택 소스](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go)의 판정 순서를 커밋 범위 비교 기준으로 요약한 것입니다. `ocr review`의 크기 제한은 뺐습니다.

![변경 파일이 최상위 vendor 같은 고정 폴더나 .gitignore에 걸리면 먼저 제외되고, 바이너리와 비밀 파일, 팀의 exclude가 차례로 제외된다. 팀의 include에 맞으면 확장자와 기본 경로 검사를 건너뛴다. 마지막으로 삭제된 파일을 빼고 남은 파일이 리뷰 대상이 된다.](/assets/img/architecture/2026-12-23-ocr-skipped-files-ko.svg)

순서가 중요한 이유는 `include`로 되살릴 수 있는 사유가 정해져 있기 때문입니다. 모든 파일에 맞는 `"include": ["**/*"]`로 확인한 결과입니다.

| 사유 | 실습에서 걸린 파일 | `include`로 복구 |
| --- | --- | --- |
| `default_path` | 테스트, `com/example/vendor/` | 됨 |
| `unsupported_ext` | `.md`, `.txt` | 됨 |
| `gitignore` | 추적 중인 `config/local/pricing.yml` | 안 됨 |
| `provider_directory` | 저장소 최상위의 `vendor/` | 안 됨 |
| `secret_exclude` | `.env` | 안 됨 |
| `binary`, `deleted` | 바이너리, 삭제된 파일 | 안 됨 |

`provider_directory`와 `binary`는 별도 저장소에서 확인했습니다. 삭제된 파일은 `deleted`로 빠지므로, 삭제해도 되는지는 사람이 호출부를 보고 판단해야 합니다.

## 사라진 파일을 찾는 대조 스크립트

출력에 사유가 있으면 읽고 판단할 수 있습니다. 더 위험한 것은 출력에 없는 파일입니다. 다음을 `ocr-skip-lab/check_skipped.py`로 저장합니다. 인수가 둘이면 커밋 범위를, 없으면 커밋하지 않은 작업 폴더를 대조합니다.

```python
import json
import subprocess
import sys


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout


def parse_name_status(raw):
    fields = iter(raw.split("\0")[:-1])
    changes = {}
    for status in fields:
        old = next(fields)
        new = next(fields) if status[0] in "RC" else old
        changes[new] = (status[0], old)
    return changes


refs = sys.argv[1:]
if len(refs) not in (0, 2):
    sys.exit("usage: check_skipped.py [<from> <to>]")

diff = ["git", "diff", "--name-status", "-z", "--find-renames"]
if refs:
    changes = parse_name_status(run(*diff, f"{refs[0]}...{refs[1]}", "--"))
    scope = ["--from", refs[0], "--to", refs[1]]
else:
    changes = parse_name_status(run(*diff, "HEAD", "--"))
    untracked = run("git", "ls-files", "-z", "--others", "--exclude-standard")
    changes.update({path: ("?", path) for path in untracked.split("\0")[:-1]})
    scope = []

preview = json.loads(run("ocr", "delegate", "preview", *scope, "--format", "json"))
listed = {f["path"]: "REVIEW" for f in preview["reviewable_files"]}
listed.update({f["path"]: f["exclude_reason"] for f in preview["excluded_files"]})

for path, (status, old) in sorted(changes.items()):
    name = f"{old} -> {path}" if status in "RC" else path
    print(f"{listed.get(path, 'MISSING'):18} {status} {name}")

missing = changes.keys() - listed.keys()
extra = listed.keys() - changes.keys()
review = sum(result == "REVIEW" for result in listed.values())
print(f"git={len(changes)} review={review} excluded={len(listed) - review} "
      f"missing={len(missing)} extra={len(extra)}")
sys.exit(1 if missing or extra else 0)
```

이름 변경은 새 경로로 대조하고 옛 경로를 함께 출력합니다. 출력에 없는 파일은 `MISSING`으로 표시하고 종료 코드 1을 반환합니다.

```sh
python3 ../check_skipped.py main feature
```

마지막 두 줄입니다. v1.15.0의 커밋 범위 비교에서는 사라진 파일이 없었고 종료 코드는 0이었습니다.

```text
default_path       M src/test/java/com/example/order/OrderServiceTest.java
git=12 review=4 excluded=8 missing=0 extra=0
```

### 1.14.5에서는 추적 파일이 사라졌다

같은 저장소를 npm의 이전 버전으로 검사하면 결과가 달라집니다.

| 버전 | `config/local/pricing.yml` | 요약 |
| --- | --- | --- |
| 1.14.5 | `MISSING` | `excluded=7 missing=1` |
| 1.14.6, 1.15.0 | `gitignore` | `excluded=8 missing=0` |

1.14.5는 전체가 11개라고만 출력해서 빠진 파일이 있다는 단서가 없었습니다. [이슈 #1804](https://github.com/alibaba/open-code-review/issues/1804)로 보고된 문제이며, [PR #1805](https://github.com/alibaba/open-code-review/pull/1805)가 12월 1일 병합된 뒤 사유와 함께 표시됩니다. 표시만 될 뿐, 1.15.0에서도 리뷰 대상은 아닙니다.

### 작업 폴더에서는 지금도 사라질 수 있다

이번에는 커밋하지 않은 변경 3개를 만들고 인수 없이 실행합니다.

```sh
mkdir target
printf 'class Report {}\n' > target/Report.java
printf 'class OrderFilter {}\n' > src/main/java/com/example/order/OrderFilter.java
printf 'rate: 12\n' > config/local/pricing.yml
python3 ../check_skipped.py; echo "exit=$?"
```

```text
REVIEW             M config/local/pricing.yml
REVIEW             ? src/main/java/com/example/order/OrderFilter.java
MISSING            ? target/Report.java
git=3 review=2 excluded=0 missing=1 extra=0
exit=1
```

`ocr`은 `2 reviewable / 2 total`이라고 출력했습니다. [소스 주석](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go)에 따르면 `target/`, `vendor/`, `node_modules/` 같은 폴더의 추적되지 않은 파일은 diff를 만들기 전에 버리므로 집계에서도 빠집니다. 거대한 의존성 폴더를 매번 읽지 않으려는 의도된 동작입니다.

`pricing.yml`의 결과가 반대인 점도 눈에 띕니다. 같은 파일인데 커밋 범위에서는 `gitignore`로 제외되고 작업 폴더에서는 리뷰 대상입니다. 커밋 전에 리뷰받은 파일이 PR 리뷰에서는 빠질 수 있다는 뜻입니다.

## 테스트와 vendor 패키지를 다시 넣기

작업 폴더의 실습 변경을 되돌리고 저장소에 `.opencodereview/rule.json`을 만듭니다.

```sh
git restore config/local/pricing.yml
rm target/Report.java src/main/java/com/example/order/OrderFilter.java
mkdir .opencodereview
```

```json
{
  "include": [
    "src/test/java/**/*.java",
    "**/test_*.py",
    "src/main/java/**/vendor/**"
  ],
  "exclude": ["docs/**"]
}
```

```sh
python3 ../check_skipped.py main feature
```

| 파일 | 규칙 없음 | 규칙 적용 |
| --- | --- | --- |
| `OrderServiceTest.java` | `default_path` | `REVIEW` |
| `test_sync_orders.py` | `default_path` | `REVIEW` |
| `vendor/VendorClient.java` | `default_path` | `REVIEW` |
| `docs/runbook.md` | `unsupported_ext` | `user_exclude` |
| 합계 | 리뷰 4, 제외 8 | 리뷰 7, 제외 5 |

`include`는 "이 파일만 리뷰하라"는 목록이 아닙니다. 패턴에 없는 `OrderService.java`와 `application-prod.yml`도 그대로 대상이었습니다. 기본 제외를 우회하는 예외 목록으로 이해하면 됩니다. 같은 파일이 `include`와 `exclude`에 모두 맞으면 `exclude`가 이겼습니다.

`gitignore`로 빠진 추적 파일은 `rule.json`으로 되살릴 수 없습니다. `.gitignore`를 `config/local/*`와 `!config/local/pricing.yml`로 바꿔 커밋하자 대상이 됐습니다. 수정만 하고 커밋하지 않았을 때는 커밋 범위 비교에 반영되지 않았습니다.

<a id="network"></a>

## LLM 키와 네트워크 없이 실행되는가

API 키와 OCR 설정이 없는 빈 홈 폴더에서 실행했습니다. macOS의 `sandbox-exec`로 네트워크를 쓰는 순간 프로세스를 강제 종료하게 했더니 비교용 `curl`은 종료됐고, `OCR_NO_UPDATE=1`을 준 `ocr delegate preview`는 정상 완료됐습니다. 이 실습 조건에서는 네트워크를 쓰지 않은 것입니다.

npm판 실행기는 다릅니다. 이 변수가 없으면 백그라운드에서 npm 레지스트리의 최신 버전을 확인합니다. 소스상 기본 확인 간격은 18분입니다. `npm`을 인수만 기록하는 가짜 명령으로 바꾸고 1.14.5를 실행하자 다음 호출이 기록됐습니다.

```text
i -g @alibaba-group/open-code-review@1.15.0
```

프로젝트에 로컬로 설치했는데도 **전역 업그레이드를 시도한 것**입니다. 변수를 설정하면 이 호출이 없었습니다. CI처럼 재현성이 필요한 곳에서는 버전 고정과 `OCR_NO_UPDATE=1`을 함께 쓰세요.

## 팀에 적용할 때

1. **대표 PR 몇 개로 먼저 대조합니다.** `default_path`와 `unsupported_ext`에 운영 코드나 중요한 문서가 있는지 봅니다.
2. **일부러 뺄 것과 다시 넣을 것을 정합니다.** 테스트까지 AI가 봐야 하는지는 비용과 팀의 리뷰 방식에 따라 다릅니다. 되살릴 파일만 `include`에 적습니다.
3. **CI에서는 `missing`과 제외 목록을 함께 남깁니다.** 이 스크립트는 사유가 있는 제외를 실패로 처리하지 않습니다. "리뷰 완료" 옆에 "12개 중 4개"를 적으면 사람이 볼 파일이 분명해집니다.
4. **`rule.json` 변경은 사람이 리뷰합니다.** 커밋하지 않은 `rule.json`도 바로 적용됐습니다. PR 브랜치를 체크아웃하는 CI라면 PR이 자기 리뷰 범위를 바꿀 수 있습니다.

리뷰에서 빠진 Java 파일도 테스트와 정적 분석은 거치게 할 수 있습니다. 도구별 역할은 [AI가 작성한 Java 코드의 품질 높이기](/ko/posts/2026-12-04-ai-java-code-quality/)에서 다뤘습니다.

Linux와 Windows, 실제 LLM 리뷰 결과는 확인하지 않았습니다. 특히 대상 파일로 뽑혔다고 해서 에이전트가 끝까지 읽었다는 보장은 없습니다.
