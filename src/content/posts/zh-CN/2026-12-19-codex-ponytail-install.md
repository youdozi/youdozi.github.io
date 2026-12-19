---
{
  "title": "在 Codex 中安装 Ponytail：确认技能已加载并修复 Python 示例",
  "description": "将 Ponytail 技能安装到 Codex 的仓库目录，确认技能已加载，了解插件的区别，并比较一行 Python 修改前后的测试结果。",
  "language": "zh-CN",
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
  "reviewScope": "核对了 Codex 与 Ponytail 文档，并在隔离环境中验证了技能发现、插件安装和 Python 回归测试。",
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
如果只需要在 Codex CLI 中使用 Ponytail 的基础技能，把作者提供的文件复制到仓库根目录下的 `.agents/skills/ponytail/SKILL.md`，然后在 `/skills` 中查找 `ponytail`。在隔离的 Codex CLI 0.177.4 环境中，复制之前没有找到该技能，复制之后它显示为已启用。插件还包含其他技能和会话钩子。 [Codex 技能文档](https://learn.chatgpt.com/docs/build-skills) · [Ponytail 的 Codex 安装指南](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex)

## 在仓库中安装技能并确认加载

先准备 Git 和 Codex CLI。以下命令在临时目录中克隆上游源码，并单独创建一个用于练习的 Git 仓库。

```bash
lab_dir=$(mktemp -d)
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$lab_dir/upstream"
mkdir -p "$lab_dir/project/.agents/skills/ponytail"
cd "$lab_dir/project"
git init -q
cp ../upstream/skills/ponytail/SKILL.md .agents/skills/ponytail/
```

在练习仓库中运行 `codex`，通过 `/skills` 或输入 `$` 打开技能选择器，找到 `ponytail`。要调用技能，在输入框中选择 `$ponytail`，再写明任务。如果列表里没有它，先检查启动 Codex 的目录、`SKILL.md` 的文件名大小写，以及文件头部的 `name` 和 `description`。添加文件后列表仍未更新时，可以重启 Codex。 如果希望在所有仓库中使用该技能，可将文件放在用户目录下的 `~/.agents/skills/ponytail/SKILL.md`。 [Codex 技能存放路径和调用方法](https://learn.chatgpt.com/docs/build-skills)

实测时，用户主目录和 Codex 的配置目录都设在临时路径。复制前后，分别向 Codex App Server 的 `skills/list` 传入同一个练习仓库。第一次没有返回 `ponytail`，第二次返回了复制后的文件路径和 `enabled: true`。 如果为隔离验证指定了 `CODEX_HOME`，要先创建该目录。目录不存在时，此版本的服务会在查询技能前退出。 [Codex App Server 的技能列表 API](https://learn.chatgpt.com/docs/app-server) · [实测使用的 Ponytail 源文件](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md)

## 什么时候安装插件

如果还需要 Ponytail 的配套技能和会话钩子，可以从作者的插件市场安装。以下两条命令在另一个隔离环境中装好了 5.4.0 版。

```bash
codex plugin marketplace add DietrichGebert/ponytail
codex plugin add ponytail@ponytail
```

根据作者的说明，安装后在 CLI 中打开 `/hooks`，检查列表中的钩子会执行什么。要使用这些钩子，请确认信任后开启新会话，并确保钩子环境的 `PATH` 中有 `node`。调用插件打包的技能时带上命名空间，例如 `$ponytail:ponytail-review`。单独复制基础技能文件时，Codex 只获得该文件中的指令。 [Codex 插件文档](https://learn.chatgpt.com/docs/plugins) · [Ponytail 安装指南](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex) · [Ponytail 命令列表](https://github.com/DietrichGebert/ponytail#commands)

## 改一行代码，让函数接受 TSV

为已有的 CSV 文件识别函数加上 TSV 支持，包括 `REPORT.TSV`，并保持原有的 CSV 和 TXT 判断结果。示例只检查文件名后缀。

![先确认 Codex 找到 Ponytail，再运行测试。TSV 测试失败后，将 .tsv 加入现有集合，然后重跑同一组测试。](/assets/img/architecture/2026-12-19-codex-ponytail-install-zh-CN.svg)

在练习仓库中创建 `table_files.py`。

```python
from pathlib import Path

TABLE_SUFFIXES = {".csv"}

def is_table_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in TABLE_SUFFIXES
```

在同一目录创建 `test_table_files.py`。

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

使用 Python 3 运行以下命令。初始状态下，只有 `test_accepts_uppercase_tsv` 失败。

```bash
python3 -m unittest -v
```

如果要让 Codex 完成修改，选择该技能，并在提示中写明要改的行为和测试命令。

```text
$ponytail full
Run python3 -m unittest -v first. Make is_table_file accept .tsv, including
uppercase .TSV. Keep accepting .csv and rejecting .txt. Use the existing
suffix set, then run the same tests again.
```

如果手动复现，将 `.tsv` 加入现有后缀集合，再运行同一条测试命令。

```diff
-TABLE_SUFFIXES = {".csv"}
+TABLE_SUFFIXES = {".csv", ".tsv"}
```

在 Python 3.13.0 中手动改完这一行后，三个测试全部通过。下图摘录了技能列表检查和测试摘要。实测过程中没有另行调用模型，范围包括技能发现和手动修改后的测试结果。交互式模型响应和插件钩子的执行未作验证。

![实测输出显示，复制前未找到 Ponytail，复制后已启用。Python 测试从三项中一项失败变为三项全部通过。](/assets/img/architecture/2026-12-19-codex-ponytail-install-terminal.png)

有关 Lite、Full、Ultra 模式以及如何复用已有函数，参见 [Ponytail 技能使用指南](/zh-CN/posts/2026-11-20-ponytail-skill-guide/)。
