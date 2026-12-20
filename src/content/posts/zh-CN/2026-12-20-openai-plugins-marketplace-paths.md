---
{
  "language": "zh-CN",
  "translationKey": "2026-12-20-openai-plugins-marketplace-paths",
  "routeSlug": "2026-12-20-openai-plugins-marketplace-paths",
  "title": "62 个 Codex 插件都找不到？用 Python 检查 openai/plugins 的路径",
  "description": "只需改变相对路径的起点，缺失数量就会从 62 降为 0。再隐藏 Linear 的一条路径，验证脚本能否发现缺失。",
  "categories": [
    "ai"
  ],
  "tags": [
    "codex",
    "python",
    "plugins",
    "github"
  ],
  "kind": "post",
  "publishedAt": "2026-12-20T23:14:40+09:00",
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "核对官方市场目录和 Git 文件树，在 Python 3.13.0 中重现路径解析错误和文件缺失。",
  "reviewSources": [
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json",
    "https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4",
    "https://docs.github.com/en/rest/git/trees#get-a-tree"
  ]
}
---

我在 [openai/plugins](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md) 的默认市场中找到了 62 个本地插件。第一次检查显示它们的清单文件全部缺失。保持文件列表不变，只改路径的起点，缺失数量就降到了 0。

## 用 Linear 确定起始目录

[默认目录文件](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json)位于 `.agents/plugins/marketplace.json`。Linear 的 `source.path` 是 `./plugins/linear`。如果从 JSON 所在目录开始拼接，就会得到 `.agents/plugins/plugins/linear`。[实际的清单文件](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json)相对于仓库根目录的路径是 `plugins/linear/.codex-plugin/plugin.json`。

![从 65 个条目中选出 62 个本地插件，对比两个起始目录，再隐藏 Linear 的清单路径](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-zh-CN.svg)

## 获取同一次提交的市场目录和文件树

在空目录中使用 curl 和 Python 3.9 或更高版本。命令固定到 2026 年 12 月 18 日 UTC 的一次[提交](https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4)。只需保存目录文件和 [Git Trees API](https://docs.github.com/en/rest/git/trees#get-a-tree) 的响应，无需安装或运行插件。

```sh
rev=9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4
curl -fsSL "https://raw.githubusercontent.com/openai/plugins/$rev/.agents/plugins/marketplace.json" -o market.json
curl -fsSL "https://api.github.com/repos/openai/plugins/git/trees/$rev?recursive=1" -o tree.json
```

将代码保存为 audit.py，运行 `python3 audit.py`。如果文件树被截断，脚本会停止检查。使用不完整的列表可能会把实际存在的文件误报为缺失。

```python
import json
from pathlib import Path
from posixpath import normpath

entries = json.loads(Path("market.json").read_text(encoding="utf-8"))["plugins"]
tree = json.loads(Path("tree.json").read_text(encoding="utf-8"))
if tree["truncated"]:
    raise SystemExit("incomplete tree")
files = {x["path"] for x in tree["tree"] if x["type"] == "blob"}
local = [x for x in entries if x["source"]["source"] == "local"]
print("total", len(entries), "local", len(local), "external", len(entries) - len(local))


def missing(paths, base):
    result = []
    for item in local:
        folder = item["source"]["path"]
        name = normpath(f"{base}/{folder}/.codex-plugin/plugin.json")
        if name not in paths:
            result.append(item["name"])
    return result


print("catalog directory", len(missing(files, ".agents/plugins")))
print("repository root", len(missing(files, ".")))
target = "plugins/linear/.codex-plugin/plugin.json"
print("without Linear", missing(files - {target}, "."))
```

### Python 3.13.0 实测结果

```text
total 65 local 62 external 3
catalog directory 62
repository root 0
without Linear ['linear']
```

![65 个条目中有 62 个本地插件，修正起点后缺失 0 个，隐藏 Linear 后检出 1 个](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-terminal.png)

## 如何确认零缺失的结果可信？

我从文件路径集合的副本中只移除了 Linear 的清单路径，再运行同一项检查。这次只输出了 linear。远程仓库和下载的文件都没有发生变化。这个对照实验可以发现脚本始终返回空列表的问题。

其余 3 个条目包括 2 个 URL 来源和 1 个 git-subdir 来源。它们指向其他位置，因此不参与本地路径检查。结果为 0 仅说明预期的 62 条本地路径全部存在。未验证清单内容、登录和安装结果。

如果自己的项目中全部检查失败，先对照一个插件的计算路径与实际位置。如果只缺少几个，请检查最近的重命名和大小写。脚本采用这次提交的目录结构，检查其他格式时需要先调整目标文件名。

[相关实验 · 在 Codex 中安装 Ponytail 并确认识别结果](/zh-CN/posts/2026-12-19-codex-ponytail-install/)
