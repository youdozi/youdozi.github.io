---
{
  "language": "en",
  "translationKey": "2026-12-20-gemini-python-sdk-examples",
  "routeSlug": "2026-12-20-gemini-python-sdk-examples",
  "title": "Does generate_content() mean an old SDK? How to tell three Gemini Python examples apart",
  "description": "Compare Gemini Python packages, call targets, inputs, and responses, then reproduce a text search misclassification with the standard library.",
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
  "reviewScope": "Checked Google migration guides and classified four examples offline with Python 3.13.0.",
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

`model.generate_content()` is a legacy SDK call when `model` is a `GenerativeModel` instance from `google-generativeai`. You can give a variable any name, and another SDK or a class of your own can also define `generate_content()`. Check the import and how the object was created to identify what the call uses. The current `google-genai` package offers `client.models.generate_content()` and uses `client.interactions.create()` for the Interactions API. [Google SDK migration guide](https://aistudio.google.com/docs/migrate#text) · [Interactions API migration guide](https://aistudio.google.com/docs/migrate-to-interactions#basic-input-output)

The `gemini-api-dev` quickstart in `google-gemini/gemini-skills`, which appeared on both GitHub Trending lists on 2026-12-20 KST, shows the third form. Google recommends the Interactions API for new projects and continues to support the existing `generateContent` API. Switching the package to `google-genai` and adopting the Interactions API are two separate changes. [Daily](https://github.com/trending?since=daily) · [Weekly](https://github.com/trending?since=weekly) · [Pinned skill quickstart](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/skills/gemini-api-dev/SKILL.md#quick-start) · [Interactions API overview](https://aistudio.google.com/docs/interactions-overview)

## Three ways to send the same prompt

| Package | Import | Call and input | Read the text |
| --- | --- | --- | --- |
| `google-generativeai` | `import google.generativeai as genai` | `model.generate_content(prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.models.generate_content(model=..., contents=prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.interactions.create(model=..., input=prompt)` | `interaction.output_text` |

The three snippets show what the calls look like. A live call requires the package listed above, `GEMINI_API_KEY`, and `GEMINI_MODEL` set to a model ID available through that API. Installing `google-genai` 3.12.0 requires Python 3.11 or later. The local exercise reads the example files as source text. [google-genai 3.12.0 on PyPI](https://pypi.org/project/google-genai/3.12.0/)

### 1. Legacy SDK model object — `legacy.py`

Supply the model ID when creating `GenerativeModel` and pass the prompt to the model object's method. Google's documentation lists its legacy libraries as deprecated as of 2025-11-30. [Google library support guide](https://aistudio.google.com/docs/libraries#previous-sdks)

```python
import os

import google.generativeai as genai

genai.configure(api_key=os.environ["GEMINI_API_KEY"])
model = genai.GenerativeModel(os.environ["GEMINI_MODEL"])
response = model.generate_content("Write a one-line greeting.")
print(response.text)
```

### 2. GenerateContent in the current SDK — `models.py`

Create a `Client` and call through `client.models`. The model ID moves into the call, and the prompt goes in `contents`. For a simple text response, the accessor stays `response.text`.

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
response = client.models.generate_content(
    model=os.environ["GEMINI_MODEL"], contents="Write a one-line greeting."
)
print(response.text)
```

### 3. Interactions API in the current SDK — `interactions.py`

The package and import match example 2. Pass the prompt in `input` and read `output_text` from the result. The property provides convenient access to text. An application should handle the response according to its type.

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
interaction = client.interactions.create(
    model=os.environ["GEMINI_MODEL"], input="Write a one-line greeting."
)
print(interaction.output_text)
```

## Reproduce a text search misclassification locally

Save the three snippets under the filenames in their headings. In the same folder, save the following as `custom.py`. This class defines its own `generate_content()` method, which uppercases a string.

```python
class Preview:
    def generate_content(self, prompt):
        return prompt.upper()


preview = Preview()
print(preview.generate_content("hello"))
```

![Inspect Python source for the import, object construction, and method call. Return the matching category when there is exactly one, or unknown when there are zero or several.](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-en.svg)

Save the following as `classify.py`. The text search first looks for `generate_content(`. The AST (abstract syntax tree) version checks the import, the top-level assignment that constructs the object, and the actual method call together. The rules assume the shapes used in these examples. If the code uses renamed aliases, wrappers, reassignment, or dynamic calls, follow the definitions to verify which API it uses.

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

Run the classifier from that folder. It uses `ast.unparse()`, which was introduced in Python 3.9, so it requires Python 3.9 or later. It uses the standard library and needs no SDK or API key. [Python documentation for ast.unparse](https://docs.python.org/3/library/ast.html#ast.unparse)

```sh
python3 classify.py legacy.py models.py interactions.py custom.py
```

Observed output on macOS ARM64 with Python 3.13.0.

```text
legacy.py: text=legacy, ast=legacy
models.py: text=legacy, ast=models
interactions.py: text=interactions, ast=interactions
custom.py: text=legacy, ast=unknown
```

![Text search and AST classification for four Python files](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-terminal.png)

Text search classifies the current SDK in `models.py` as legacy and gives the same label to an unrelated method in `custom.py`. The AST check returns `models` and `unknown`, respectively. In a real repository, check the dependency declaration or lockfile for the package and version, then check how the receiver is constructed, what input keyword the call takes, and which property exposes the text.

## Reference versions and verification

Google's two migration guides were checked on 2026-12-20 KST. The skill is pinned to commit `f4f25e3` from 2026-12-18 UTC. Its `plugin.json` lists `gemini-skills` 2.16.0. The reference Python package versions are `google-generativeai` 0.8.6 and `google-genai` 3.12.0. Local verification covered source classification. SDK installation, authentication, model calls, and live responses were outside that check. [Skill commit](https://github.com/google-gemini/gemini-skills/commit/f4f25e3c8b55af599231b0a00f97dfd56d031cb2) · [Plugin manifest](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/plugin.json) · [Legacy package on PyPI](https://pypi.org/project/google-generativeai/0.8.6/) · [Current package on PyPI](https://pypi.org/project/google-genai/3.12.0/)

Related reading is [Refactoring code with AI agents](/en/posts/2026-10-31-ai-agent-refactoring/).
