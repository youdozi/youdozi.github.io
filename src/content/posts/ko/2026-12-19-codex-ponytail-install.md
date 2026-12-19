---
{
  "title": "Codex에 Ponytail 설치하기 — 스킬 인식 확인과 Python 실습",
  "description": "Codex CLI에 Ponytail 스킬을 저장소 단위로 설치하고 인식 여부를 확인합니다. 플러그인과의 차이를 짚고 Python 한 줄 수정 전후의 테스트 결과를 비교합니다.",
  "language": "ko",
  "translationKey": "2026-12-19-codex-ponytail-install",
  "routeSlug": "2026-12-19-codex-ponytail-install",
  "kind": "post",
  "publishedAt": "2026-12-19T20:23:00+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "codex",
    "ponytail",
    "agent-skills",
    "python",
    "testing"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "공식 Codex 문서와 Ponytail 원문을 대조하고, 격리 환경에서 스킬 인식·플러그인 설치·Python 수정 전후를 검증했습니다.",
  "reviewSources": [
    "https://learn.chatgpt.com/docs/build-skills",
    "https://learn.chatgpt.com/docs/app-server",
    "https://learn.chatgpt.com/docs/plugins",
    "https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex",
    "https://github.com/DietrichGebert/ponytail#commands",
    "https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md"
  ]
}
---
Codex CLI에서 Ponytail의 기본 스킬만 쓰려면 저장소 루트의 `.agents/skills/ponytail/SKILL.md`에 제작자의 파일을 넣고 `/skills`에서 `ponytail`을 찾으면 된다. 격리된 Codex CLI 0.177.4에서 복사 전에는 스킬이 없고 복사 후에는 활성 상태임을 확인했다. 플러그인을 설치하면 여러 스킬과 세션 훅이 함께 들어온다. [Codex 스킬 문서](https://learn.chatgpt.com/docs/build-skills) · [Ponytail Codex 설치 안내](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex)

## 저장소에 스킬 설치하고 인식 확인하기

Git과 Codex CLI를 준비한다. 다음 명령은 임시 디렉터리에 원본과 실습용 Git 저장소를 만든다.

```bash
lab_dir=$(mktemp -d)
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$lab_dir/upstream"
mkdir -p "$lab_dir/project/.agents/skills/ponytail"
cd "$lab_dir/project"
git init -q
cp ../upstream/skills/ponytail/SKILL.md .agents/skills/ponytail/
```

실습 저장소에서 `codex`를 열고 `/skills` 또는 `$` 선택기에서 `ponytail`을 찾는다. 스킬에 작업을 맡길 때는 입력창에서 `$ponytail`을 선택하고 뒤에 요청을 적는다. 목록에 없으면 먼저 Codex의 시작 디렉터리와 `SKILL.md`의 대소문자, 파일 상단의 `name`과 `description`을 확인한다. 파일을 추가한 뒤 목록이 갱신되지 않으면 Codex를 재시작한다. 모든 저장소에서 쓰려면 대신 사용자 경로인 `~/.agents/skills/ponytail/SKILL.md`에 둔다. [Codex의 로컬 스킬 경로와 호출법](https://learn.chatgpt.com/docs/build-skills)

이 글에서는 사용자 홈과 Codex 설정 디렉터리를 임시 경로로 격리했다. Codex App Server의 `skills/list`에 같은 실습 저장소를 넘겨 복사 전에는 `ponytail`이 없고, 복사 후에는 복사한 경로의 스킬이 `enabled: true`로 나타나는 것을 확인했다. 격리 환경에서 `CODEX_HOME`을 직접 지정할 때는 디렉터리를 먼저 만든다. 경로가 없으면 이 버전에서는 스킬 검사 전에 서버가 종료된다. [Codex App Server의 스킬 목록 API](https://learn.chatgpt.com/docs/app-server) · [검증에 사용한 Ponytail 원본](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md)

## 플러그인은 언제 설치하나

Ponytail의 보조 스킬과 세션 훅까지 쓰려면 아래 명령으로 제작자 마켓플레이스의 플러그인을 추가한다. 두 명령으로 별도의 격리 환경에 5.4.0을 설치했다.

```bash
codex plugin marketplace add DietrichGebert/ponytail
codex plugin add ponytail@ponytail
```

설치 후 CLI에서 제작자가 안내하는 `/hooks`를 열어 표시된 훅의 실행 내용을 검토한다. 훅을 쓰려면 신뢰 처리 후 새 대화를 시작하고, 훅 환경의 `PATH`에 `node`가 있는지 확인한다. 플러그인의 리뷰 스킬은 `$ponytail:ponytail-review`처럼 이름공간을 포함해 호출한다. 독립형 경로에 기본 파일 하나를 복사하는 방식은 그 파일의 지침만 제공한다. [Codex 플러그인 문서](https://learn.chatgpt.com/docs/plugins) · [Ponytail 설치 안내](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex) · [Ponytail 명령 목록](https://github.com/DietrichGebert/ponytail#commands)

## TSV를 허용하는 한 줄 수정

CSV 파일을 알아보는 함수에 TSV를 추가한다. 입력 파일명이 `REPORT.TSV`여도 허용하고 CSV와 TXT의 기존 판정은 유지한다. 이 예제는 파일명 확장자만 검사한다.

![Ponytail 인식 확인 후 테스트를 실행한다. TSV 테스트가 실패하면 기존 확장자 집합에 .tsv를 추가하고 같은 테스트를 다시 실행한다.](/assets/img/architecture/2026-12-19-codex-ponytail-install-ko.svg)

실습 저장소에 `table_files.py`를 만든다.

```python
from pathlib import Path

TABLE_SUFFIXES = {".csv"}

def is_table_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in TABLE_SUFFIXES
```

같은 위치에 `test_table_files.py`를 만든다.

```python
import unittest

from table_files import is_table_file

class TableFilesTest(unittest.TestCase):
    def test_accepts_csv(self):
        self.assertTrue(is_table_file("report.csv"))

    def test_accepts_uppercase_tsv(self):
        self.assertTrue(is_table_file("REPORT.TSV"))

    def test_rejects_text(self):
        self.assertFalse(is_table_file("notes.txt"))
```

Python 3에서 다음 명령을 실행한다. 초기 상태에서는 `test_accepts_uppercase_tsv`만 실패한다.

```bash
python3 -m unittest -v
```

Codex에서 직접 맡기려면 스킬을 선택하고 아래처럼 작업과 검사 명령을 함께 전달한다.

```text
$ponytail full
Run python3 -m unittest -v first. Make is_table_file accept .tsv, including
uppercase .TSV. Keep accepting .csv and rejecting .txt. Use the existing
suffix set, then run the same tests again.
```

수동으로 재현하려면 기존 확장자 집합에 `.tsv`를 추가한 뒤 같은 명령을 다시 실행한다.

```diff
-TABLE_SUFFIXES = {".csv"}
+TABLE_SUFFIXES = {".csv", ".tsv"}
```

Python 3.13.0에서 직접 한 줄을 바꾼 뒤 3개 테스트가 모두 통과했다. 아래 캡처는 스킬 목록과 테스트 요약 출력을 발췌했다. 중첩 모델 호출 없이 스킬 인식과 수동 수정 결과를 확인했으며, 대화형 모델 응답이나 플러그인 훅 실행은 검증 범위에 포함하지 않았다.

![복사 전 Ponytail 미인식, 복사 후 활성 상태. Python 테스트 3개 중 1개 실패에서 3개 통과로 바뀐 실습 출력.](/assets/img/architecture/2026-12-19-codex-ponytail-install-terminal.png)

Lite·Full·Ultra와 기존 함수 재사용 사례는 [Ponytail 스킬 사용법](/ko/posts/2026-11-20-ponytail-skill-guide/)에 있다.
