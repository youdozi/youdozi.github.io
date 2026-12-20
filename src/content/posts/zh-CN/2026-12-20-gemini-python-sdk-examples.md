---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-gemini-python-sdk-examples",
  "routeSlug": "2026-12-20-gemini-python-sdk-examples",
  "title": "看到 generate_content() 就是旧版 SDK 吗？区分三种 Gemini Python 示例",
  "description": "比较 Gemini Python 示例的安装包、调用对象、输入参数和响应，再用标准库复现字符串搜索的误判。",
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
  "reviewScope": "核对 Google 迁移指南，在 Python 3.13.0 中离线验证四个示例的分类。",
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

`model.generate_content()` 只有在 `model` 是旧版 `google-generativeai` 的 `GenerativeModel` 实例时，才是对旧版 SDK 的调用。变量可以任意命名，其他 SDK 或自己编写的类也可以定义名为 `generate_content()` 的方法。要判断调用的是哪个对象，请结合导入语句和创建对象的代码。当前的 `google-genai` 提供 `client.models.generate_content()`，同一个包调用 Interactions API 时使用 `client.interactions.create()`。[Google SDK 迁移指南](https://aistudio.google.com/docs/migrate#text) · [Interactions API 迁移指南](https://aistudio.google.com/docs/migrate-to-interactions#basic-input-output)

2026-12-20（KST），`google-gemini/gemini-skills` 同时出现在 GitHub Trending 日榜和周榜。仓库里 `gemini-api-dev` 的快速入门采用了第三种写法。Google 建议新项目使用 Interactions API，同时继续支持已有的 `generateContent` API。换成 `google-genai` 和迁移到 Interactions API 是两项独立的改动。[日榜](https://github.com/trending?since=daily) · [周榜](https://github.com/trending?since=weekly) · [固定版本的技能快速入门](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/skills/gemini-api-dev/SKILL.md#quick-start) · [Interactions API 概览](https://aistudio.google.com/docs/interactions-overview)

## 发送同一条提示词的三种写法

| 安装包 | 导入方式 | 调用和输入 | 读取文本 |
| --- | --- | --- | --- |
| `google-generativeai` | `import google.generativeai as genai` | `model.generate_content(prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.models.generate_content(model=..., contents=prompt)` | `response.text` |
| `google-genai` | `from google import genai` | `client.interactions.create(model=..., input=prompt)` | `interaction.output_text` |

下面三段代码用于对照调用方式。实际调用需要安装表中的对应包，并设置 `GEMINI_API_KEY` 和 `GEMINI_MODEL`。后者应是相应 API 可用的模型 ID。安装 `google-genai` 3.12.0 要求 Python 3.11 或更高版本。本地练习只把示例文件当作源码文本读取。[PyPI 上的 google-genai 3.12.0](https://pypi.org/project/google-genai/3.12.0/)

### 1. 旧版 SDK 的模型对象 — `legacy.py`

创建 `GenerativeModel` 时传入模型 ID，再把提示词传给模型对象的方法。Google 的文档将旧版库列为自 2025-11-30 起弃用。[Google 库支持说明](https://aistudio.google.com/docs/libraries#previous-sdks)

```python
import os

import google.generativeai as genai

genai.configure(api_key=os.environ["GEMINI_API_KEY"])
model = genai.GenerativeModel(os.environ["GEMINI_MODEL"])
response = model.generate_content("Write a one-line greeting.")
print(response.text)
```

### 2. 当前 SDK 的 GenerateContent — `models.py`

创建 `Client` 后，通过 `client.models` 发起调用。模型 ID 移到调用参数中，提示词放在 `contents` 里。简单的文本响应仍从 `response.text` 读取。

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
response = client.models.generate_content(
    model=os.environ["GEMINI_MODEL"], contents="Write a one-line greeting."
)
print(response.text)
```

### 3. 当前 SDK 的 Interactions API — `interactions.py`

安装包和导入方式与示例 2 相同。调用时把提示词放入 `input`，从结果的 `output_text` 读取文本。这个属性便于读取文本，实际应用还需按响应类型处理。

```python
import os

from google import genai

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
interaction = client.interactions.create(
    model=os.environ["GEMINI_MODEL"], input="Write a one-line greeting."
)
print(interaction.output_text)
```

## 在本地复现字符串搜索的误判

按照标题中的文件名保存上面三段代码，再在同一目录下将下面的代码保存为 `custom.py`。这个类自己定义了一个 `generate_content()` 方法，用来把字符串转成大写。

```python
class Preview:
    def generate_content(self, prompt):
        return prompt.upper()


preview = Preview()
print(preview.generate_content("hello"))
```

![检查 Python 源码的导入语句、对象创建和方法调用。恰好匹配一种类型时返回该类型，匹配不到或有多种匹配时返回 unknown。](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-zh-CN.svg)

将下面的代码保存为 `classify.py`。字符串搜索先查找 `generate_content(`。使用 AST（抽象语法树）的检查会一起核对导入语句、创建对象的顶层赋值语句，以及真正的方法调用。这些规则针对上面的示例写法。遇到不同的导入别名、封装函数、变量重新赋值或动态调用时，请沿定义追踪实际使用的 API。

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

在同一目录下运行检查脚本。脚本使用了 Python 3.9 新增的 `ast.unparse()`，因此需要 Python 3.9 或更高版本。脚本只使用标准库，无需安装 SDK 或设置密钥。[Python 的 ast.unparse 文档](https://docs.python.org/3/library/ast.html#ast.unparse)

```sh
python3 classify.py legacy.py models.py interactions.py custom.py
```

以下输出在 macOS ARM64 上用 Python 3.13.0 实际运行得到。

```text
legacy.py: text=legacy, ast=legacy
models.py: text=legacy, ast=models
interactions.py: text=interactions, ast=interactions
custom.py: text=legacy, ast=unknown
```

![字符串搜索和 AST 对四个 Python 文件的分类结果](/assets/img/architecture/2026-12-20-gemini-python-sdk-examples-terminal.png)

字符串搜索把 `models.py` 中的当前 SDK 判成旧版，也给 `custom.py` 中与 Gemini 无关的方法贴上了旧版标签。AST 检查分别返回 `models` 和 `unknown`。在实际仓库中，先通过依赖声明或锁文件确认包和版本，再核对调用对象的创建方式、输入参数名和读取文本的属性。

## 参考版本与验证范围

本文于 2026-12-20（KST）核对了 Google 的两份迁移指南。技能文件固定到 2026-12-18（UTC）的提交 `f4f25e3`，该提交的 `plugin.json` 标注 `gemini-skills` 2.16.0。Python 包的参考版本为 `google-generativeai` 0.8.6 和 `google-genai` 3.12.0。本地验证覆盖了源代码分类。SDK 安装、身份验证、模型调用和实际响应均在此次验证范围之外。[技能提交](https://github.com/google-gemini/gemini-skills/commit/f4f25e3c8b55af599231b0a00f97dfd56d031cb2) · [插件清单](https://github.com/google-gemini/gemini-skills/blob/f4f25e3c8b55af599231b0a00f97dfd56d031cb2/plugin.json) · [PyPI 旧版包](https://pypi.org/project/google-generativeai/0.8.6/) · [PyPI 当前包](https://pypi.org/project/google-genai/3.12.0/)

相关阅读为[使用 AI 智能体重构代码](/zh-CN/posts/2026-10-31-ai-agent-refactoring/)。
