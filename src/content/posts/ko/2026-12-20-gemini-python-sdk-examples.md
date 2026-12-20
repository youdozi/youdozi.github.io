---
{
  "language": "ko",
  "translationKey": "2026-12-20-gemini-python-sdk-examples",
  "routeSlug": "2026-12-20-gemini-python-sdk-examples",
  "title": "generate_content()가 보이면 구형 SDK일까? Gemini Python 예제 세 가지 구분하기",
  "description": "Gemini Python 예제의 패키지, 호출 대상, 입력과 응답을 비교하고, 문자열 검색의 오판을 표준 라이브러리로 재현합니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "gemini",
    "python",
    "sdk",
    "ast"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T15:21:14+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "Google 이전 문서를 대조하고 Python 3.13.0에서 네 예제의 오프라인 분류를 확인했습니다.",
  "reviewSources": [
    "https://aistudio.google.com/docs/migrate#text",
    "https://aistudio.google.com/docs/migrate-to-interactions#basic-input-output",
    "https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/skills/gemini-api-dev/SKILL.md#quick-start",
    "https://aistudio.google.com/docs/interactions-overview",
    "https://pypi.org/project/google-genai/3.12.0/",
    "https://aistudio.google.com/docs/libraries#previous-sdks",
    "https://docs.python.org/3/library/ast.html#ast.unparse",
    "https://github.com/google-gemini/gemini-skills/commit/f4f25e3c8b55af599231b0a00f97dfd56d031cb2",
    "https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/plugin.json",
    "https://pypi.org/project/google-generativeai/0.8.6/",
    "https://pypi.org/project/google-genai/3.12.0/"
  ]
}
---

`model.generate_content()`는 `model`이 구형 `google-generativeai`의 `GenerativeModel` 인스턴스일 때 구형 SDK 호출입니다. 변수명은 임의로 붙일 수 있고, 다른 SDK나 자체 클래스에도 `generate_content()`라는 메서드가 있을 수 있습니다. 어떤 객체에서 호출하는지 확인하려면 import와 객체를 생성하는 코드를 함께 보세요. 현재 `google-genai`에서는 `client.models.generate_content()`를 쓸 수 있고, 같은 패키지로 Interactions API를 호출할 때는 `client.interactions.create()`를 사용합니다. [Google SDK 이전 가이드](https://aistudio.google.com/docs/migrate#text) · [Interactions API 이전 가이드](https://aistudio.google.com/docs/migrate-to-interactions#basic-input-output)

2026-12-20 KST GitHub Trending 일간·주간 목록에 오른 `google-gemini/gemini-skills`의 `gemini-api-dev` 빠른 시작에는 세 번째 형태가 나옵니다. Google은 새 프로젝트에 Interactions API를 권장하며 기존 `generateContent` API도 계속 지원한다고 안내합니다. SDK를 `google-genai`로 교체하는 일과 Interactions API로 옮기는 일은 별개의 변경입니다. [일간](https://github.com/trending?since=daily) · [주간](https://github.com/trending?since=weekly) · [고정된 스킬의 빠른 시작](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/skills/gemini-api-dev/SKILL.md#quick-start) · [Interactions API 개요](https://aistudio.google.com/docs/interactions-overview)

## 같은 문자열을 보내는 세 가지 예제

| 설치 패키지 | import | 호출과 입력 | 텍스트 읽기 |
| --- | --- | --- | --- |
| `google-generativeai` | `import google.generativeai as genai` | `model.generate_content(prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.models.generate_content(model=..., contents=prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.interactions.create(model=..., input=prompt)` | `interaction.output_text` |

아래 세 코드는 호출 형태를 비교하기 위한 예제입니다. 실제 호출에는 표의 패키지와 `GEMINI_API_KEY`, 해당 API에서 사용할 수 있는 모델 ID를 담은 `GEMINI_MODEL`이 필요합니다. `google-genai` 3.12.0의 설치 요건은 Python 3.11 이상입니다. 로컬 실습에서는 예제 파일을 소스 텍스트로 읽습니다. [PyPI의 google-genai 3.12.0](https://pypi.org/project/google-genai/3.12.0/)

### 1. 구형 SDK의 모델 객체 — `legacy.py`

모델 ID는 `GenerativeModel`을 만들 때 지정합니다. 생성할 문자열은 모델 객체의 메서드에 넘깁니다. Google은 구형 라이브러리를 2025-11-30부터 더 이상 권장하지 않는 라이브러리(deprecated)로 분류합니다. [Google 라이브러리 지원 안내](https://aistudio.google.com/docs/libraries#previous-sdks)

```python
import os

import google.generativeai as genai

genai.configure(api_key=os.environ["GEMINI_API_KEY"])
model = genai.GenerativeModel(os.environ["GEMINI_MODEL"])
response = model.generate_content("Write a one-line greeting.")
print(response.text)
```

### 2. 현재 SDK의 GenerateContent — `models.py`

`Client`를 만들고 `client.models`에서 호출합니다. 모델 ID가 호출 인자로 이동하고 프롬프트는 `contents`에 넣습니다. 단순 텍스트를 읽는 코드는 `response.text`로 같습니다.

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
response = client.models.generate_content(
    model=os.environ["GEMINI_MODEL"], contents="Write a one-line greeting."
)
print(response.text)
```

### 3. 현재 SDK의 Interactions API — `interactions.py`

패키지와 import는 2번과 같습니다. 호출할 때는 `input`에 프롬프트를 넣고 결과의 `output_text`를 읽습니다. 이 속성은 텍스트 응답을 간편하게 읽는 용도이며, 실제 앱은 응답 유형에 맞게 처리해야 합니다.

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
interaction = client.interactions.create(
    model=os.environ["GEMINI_MODEL"], input="Write a one-line greeting."
)
print(interaction.output_text)
```

## 문자열 검색의 오판을 로컬에서 재현하기

위 세 코드 블록을 제목에 적힌 파일명으로 저장합니다. 같은 폴더에 아래 코드도 `custom.py`로 저장하세요. 이 클래스의 `generate_content()`는 문자열을 대문자로 바꾸는 자체 메서드입니다.

```python
class Preview:
    def generate_content(self, prompt):
        return prompt.upper()


preview = Preview()
print(preview.generate_content("hello"))
```

![Python 소스에서 import와 객체 생성, 메서드 호출을 확인합니다. 일치하는 유형이 하나면 해당 유형을, 없거나 여럿이면 unknown을 반환합니다.](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-ko.svg)

아래 코드를 `classify.py`로 저장합니다. 단순 검색은 먼저 `generate_content(`가 있는지 봅니다. AST(추상 구문 트리)를 쓰는 쪽은 import, 최상위에서 객체를 생성한 대입문, 실제 메서드 호출을 함께 대조합니다. 이 실습의 검사 규칙은 위 파일의 형태를 가정하므로 별칭 변경, 래퍼, 변수 재대입, 동적 호출이 있으면 실제 정의를 따라가 확인하세요.

```python
import ast
import sys
from pathlib import Path


def classify(source):
    tree = ast.parse(source)
    imports = {
        ast.unparse(node)
        for node in tree.body
        if isinstance(node, (ast.Import, ast.ImportFrom))
    }
    bindings = {
        node.targets[0].id: ast.unparse(node.value.func)
        for node in tree.body
        if isinstance(node, ast.Assign)
        and len(node.targets) == 1
        and isinstance(node.targets[0], ast.Name)
        and isinstance(node.value, ast.Call)
    }
    patterns = {
        ("import google.generativeai as genai", "genai.GenerativeModel", "generate_content"): "legacy",
        ("from google import genai", "genai.Client", "models.generate_content"): "models",
        ("from google import genai", "genai.Client", "interactions.create"): "interactions",
    }
    matches = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            receiver, _, method = ast.unparse(node.func).partition(".")
            for (import_line, constructor, suffix), label in patterns.items():
                if (
                    import_line in imports
                    and bindings.get(receiver) == constructor
                    and method == suffix
                ):
                    matches.add(label)

    return next(iter(matches)) if len(matches) == 1 else "unknown"


for name in sys.argv[1:]:
    path = Path(name)
    source = path.read_text(encoding="utf-8")
    if "generate_content(" in source:
        naive = "legacy"
    elif "interactions.create(" in source:
        naive = "interactions"
    else:
        naive = "unknown"
    print(f"{path.name}: text={naive}, ast={classify(source)}")
```

같은 폴더에서 검사기만 실행합니다. 검사기에 쓰는 `ast.unparse()`가 Python 3.9에 추가됐으므로 Python 3.9 이상이 필요합니다. 표준 라이브러리로 동작해 SDK 설치나 키 설정은 필요 없습니다. [Python의 ast.unparse 문서](https://docs.python.org/3/library/ast.html#ast.unparse)

```sh
python3 classify.py legacy.py models.py interactions.py custom.py
```

macOS ARM64의 Python 3.13.0에서 확인한 출력입니다.

```text
legacy.py: text=legacy, ast=legacy
models.py: text=legacy, ast=models
interactions.py: text=interactions, ast=interactions
custom.py: text=legacy, ast=unknown
```

![문자열 검색과 AST로 Python 파일 네 개를 분류한 결과](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-terminal.png)

문자열 검색은 `models.py`에서 현재 SDK를 구형으로 분류하고, `custom.py`에서는 Gemini와 무관한 메서드까지 구형으로 분류합니다. AST 검사 결과는 각각 `models`, `unknown`입니다. 실제 저장소에서는 의존성 선언이나 잠금 파일로 패키지·버전을 확인한 뒤, 호출 대상의 생성 코드와 입력 키, 텍스트를 읽는 속성을 함께 확인하세요.

## 확인 기준

Google의 두 이전 가이드는 2026-12-20 KST에 확인했습니다. 스킬은 2026-12-18 UTC의 커밋 `f4f25e3`에 고정했습니다. 그 커밋의 `plugin.json`에는 `gemini-skills` 2.16.0이 표시됩니다. Python 패키지 참조 버전은 `google-generativeai` 0.8.6과 `google-genai` 3.12.0입니다. 로컬에서는 예제 소스 분류를 확인했고 SDK 설치, 인증, 모델 호출, 실제 응답은 검증 범위 밖입니다. [스킬 커밋](https://github.com/google-gemini/gemini-skills/commit/f4f25e3c8b55af599231b0a00f97dfd56d031cb2) · [플러그인 매니페스트](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/plugin.json) · [PyPI 구형 패키지](https://pypi.org/project/google-generativeai/0.8.6/) · [PyPI 현재 패키지](https://pypi.org/project/google-genai/3.12.0/)

관련 글은 [AI 에이전트로 코드 리팩토링하기](/ko/posts/2026-10-31-ai-agent-refactoring/)입니다.
