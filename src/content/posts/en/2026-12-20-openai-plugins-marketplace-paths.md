---
{
  "language": "en",
  "translationKey": "2026-12-20-openai-plugins-marketplace-paths",
  "routeSlug": "2026-12-20-openai-plugins-marketplace-paths",
  "title": "Are all 62 Codex plugins missing? Check openai/plugins paths with Python",
  "description": "Changing the base directory takes the missing count from 62 to zero. Hide one Linear path to check that the audit still catches a real discrepancy.",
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
  "reviewScope": "Compared the official catalog with the Git tree and reproduced incorrect path resolution and a missing file in Python 3.13.0.",
  "reviewSources": [
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json",
    "https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json",
    "https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4",
    "https://docs.github.com/en/rest/git/trees#get-a-tree"
  ]
}
---

I found 62 local entries in the default [openai/plugins](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/README.md) marketplace. My first check reported a missing manifest for every one of them. I kept the same file list and changed only the base directory. The missing count dropped to zero.

## Find the base directory with one Linear entry

The [default catalog](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/.agents/plugins/marketplace.json) lives at `.agents/plugins/marketplace.json`. Linear declares `./plugins/linear` in `source.path`. Resolving it beside the JSON file gives `.agents/plugins/plugins/linear`. The [actual manifest](https://github.com/openai/plugins/blob/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4/plugins/linear/.codex-plugin/plugin.json) lives at `plugins/linear/.codex-plugin/plugin.json` relative to the repository root.

![Select 62 local entries out of 65, compare two base directories and hide the Linear manifest](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-en.svg)

## Fetch the catalog and file tree at the same commit

Use curl and Python 3.9 or later in an empty directory. The commands pin a [commit](https://github.com/openai/plugins/commit/9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4) dated December 18, 2026 UTC. They save the catalog and a [Git Trees API](https://docs.github.com/en/rest/git/trees#get-a-tree) response. No plugins need to be installed or run.

```sh
rev=9eb71b6f05d57134d5f7ec35875f9e6bf0338eb4
curl -fsSL "https://raw.githubusercontent.com/openai/plugins/$rev/.agents/plugins/marketplace.json" -o market.json
curl -fsSL "https://api.github.com/repos/openai/plugins/git/trees/$rev?recursive=1" -o tree.json
```

Save the following code as audit.py and run `python3 audit.py`. The script stops on a truncated tree because an incomplete list can make existing files appear missing.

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

### Output observed on Python 3.13.0

```text
total 65 local 62 external 3
catalog directory 62
repository root 0
without Linear ['linear']
```

![62 local entries out of 65, zero missing with the correct base, one detected when Linear is hidden](/assets/img/architecture/2026-12-20-openai-plugins-marketplace-paths-terminal.png)

## Can you trust a zero count?

I ran the same check against a copy of the file set with just the Linear manifest removed. Only linear appeared. Neither the repository nor the downloaded files changed. This control catches a checker that always returns an empty list.

The other three entries use two URL sources and one git-subdir source. They refer elsewhere, so this local audit excludes them. Zero means all 62 expected local paths were present. I did not validate manifest contents, authentication or installation.

If every check fails in your project, compare one calculated path with its actual location. For isolated failures, check recent renames and capitalization. The manifest layout here belongs to this revision. Adjust the expected filename before checking a different plugin format.

[Related lab · Install Ponytail and check discovery in Codex](/en/posts/2026-12-19-codex-ponytail-install/)
