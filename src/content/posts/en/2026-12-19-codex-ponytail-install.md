---
{
  "title": "How to install Ponytail in Codex and verify it with a Python fix",
  "description": "Install the Ponytail skill in a Codex repository, check that Codex finds it, and compare Python test results before and after a one-line fix.",
  "language": "en",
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
  "reviewScope": "Cross-checked the Codex and Ponytail docs and verified skill discovery, plugin installation, and the Python regression in isolation.",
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
To use the base Ponytail skill in Codex CLI, copy the author's file to `.agents/skills/ponytail/SKILL.md` at the root of your repository and look for `ponytail` in `/skills`. In an isolated Codex CLI 0.177.4 run, the skill was absent before the copy and enabled afterward. The plugin adds a bundle of skills and session hooks. [Codex skill documentation](https://learn.chatgpt.com/docs/build-skills) · [Ponytail installation guide for Codex](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex)

## Install the skill in a repository and check discovery

You'll need Git and Codex CLI. These commands create a temporary directory containing the source checkout and a separate Git repository for the exercise.

```bash
lab_dir=$(mktemp -d)
git clone --depth 1 https://github.com/DietrichGebert/ponytail.git "$lab_dir/upstream"
mkdir -p "$lab_dir/project/.agents/skills/ponytail"
cd "$lab_dir/project"
git init -q
cp ../upstream/skills/ponytail/SKILL.md .agents/skills/ponytail/
```

Open `codex` in the exercise repository, then find `ponytail` with `/skills` or the `$` picker. To give it a task, select `$ponytail` in the prompt and add your request. If it is missing, first check the directory you started Codex from, the casing of `SKILL.md`, and the `name` and `description` in its front matter. Restart Codex if the list still hasn't refreshed after adding the file. To make the skill available across repositories, use the user path `~/.agents/skills/ponytail/SKILL.md` instead. [Codex skill locations and invocation](https://learn.chatgpt.com/docs/build-skills)

For this exercise, the user home and Codex configuration directories were isolated in temporary paths. Codex App Server's `skills/list` received the same exercise repository before and after the copy. The list first omitted `ponytail`, then reported `enabled: true` for the copied file. If you set `CODEX_HOME` for an isolated check, create that directory first. This CLI version exits before discovery when the path is missing. [Codex App Server skill listing API](https://learn.chatgpt.com/docs/app-server) · [Ponytail source used for the check](https://github.com/DietrichGebert/ponytail/blob/c01848810e995f356b91dfcf5d1d24fa8c5dda67/skills/ponytail/SKILL.md)

## When to install the plugin

If you also want Ponytail's companion skills and session hooks, add the plugin from the author's marketplace. These two commands installed version 5.4.0 in a separate isolated environment.

```bash
codex plugin marketplace add DietrichGebert/ponytail
codex plugin add ponytail@ponytail
```

After installation, open `/hooks` in the CLI as the author directs and review what the listed hooks run. To use them, trust them, start a new thread, and make sure `node` is on the hook environment's `PATH`. Invoke a bundled skill with its namespace, for example `$ponytail:ponytail-review`. The standalone base file provides the instructions in that file. [Codex plugin documentation](https://learn.chatgpt.com/docs/plugins) · [Ponytail installation guide](https://github.com/DietrichGebert/ponytail/blob/main/INSTALL.md#codex) · [Ponytail commands](https://github.com/DietrichGebert/ponytail#commands)

## Accept TSV with a one-line fix

Extend a function that recognizes CSV filenames to accept TSV, including `REPORT.TSV`, while keeping the existing decisions for CSV and TXT. This exercise only checks filename suffixes.

![Check that Codex finds Ponytail, run the tests, add .tsv to the existing set after the TSV test fails, and rerun the same tests.](/assets/img/architecture/2026-12-19-codex-ponytail-install-en.svg)

Create `table_files.py` in the exercise repository.

```python
from pathlib import Path

TABLE_SUFFIXES = {".csv"}

def is_table_file(filename: str) -> bool:
    return Path(filename).suffix.lower() in TABLE_SUFFIXES
```

Create `test_table_files.py` in the same directory.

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

Run this command with Python 3. In the initial state, only `test_accepts_uppercase_tsv` fails.

```bash
python3 -m unittest -v
```

To give the task to Codex, select the skill and include the requested behavior and the test command.

```text
$ponytail full
Run python3 -m unittest -v first. Make is_table_file accept .tsv, including
uppercase .TSV. Keep accepting .csv and rejecting .txt. Use the existing
suffix set, then run the same tests again.
```

To reproduce the edit manually, add `.tsv` to the existing suffix set and run the same command again.

```diff
-TABLE_SUFFIXES = {".csv"}
+TABLE_SUFFIXES = {".csv", ".tsv"}
```

After applying the one-line edit directly, all three tests passed on Python 3.13.0. The capture shows excerpts from skill discovery and the test summaries. The local check covered discovery and the manual code change without a separate model call. Interactive model responses and plugin hook execution were outside that check.

![Exercise output showing Ponytail absent before copying the skill and enabled afterward, followed by three Python tests with one failure before the fix and all three passing after it.](/assets/img/architecture/2026-12-19-codex-ponytail-install-terminal.png)

For Lite, Full, Ultra, and an example of reusing an existing function, see the [Ponytail skill guide](/en/posts/2026-11-20-ponytail-skill-guide/).
