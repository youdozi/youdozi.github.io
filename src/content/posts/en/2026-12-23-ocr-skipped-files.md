---
{
  "language": "en",
  "translationKey": "2026-12-23-ocr-skipped-files",
  "routeSlug": "2026-12-23-ocr-skipped-files",
  "title": "Find the Files Your AI Code Review Skipped: Checking a Spring PR with ocr delegate preview",
  "description": "I compared Open Code Review 1.15.0 with Git on a 12-file Spring PR, then tested a script that finds missing files and a rule.json that brings tests back.",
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
  "reviewScope": "Ran Open Code Review 1.15.0 on macOS 27.2.1 (Apple M2) with Git 2.42.0, Node.js 22.17.0, and Python 3.13.0 to check file selection, include and exclude rules, network use, and differences from 1.14.5 and 1.14.6. Review quality was not tested.",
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

When an AI code review says "done," you still have to check which files it never read. I gave Open Code Review (OCR) v1.15.0, Alibaba's open-source review tool, a Spring-style PR with 12 changed files. **It selected 4 for review, and one of the files it left out was production code in a package named `vendor`.** All 8 excluded files came with a reason. An uncommitted new file under `target/`, however, appeared in neither the list nor the totals.

`ocr delegate preview` shows this selection without calling an LLM. In this post I compare it with Git's own list of changes, using a short script that separates files excluded for a stated reason from files that vanish. I test **file selection only**, not review quality.

I ran everything below on December 23, 2026, on macOS 27.2.1 (Apple M2) with Git 2.42.0, Node.js 22.17.0, and Python 3.13.0. Anything I only read in the docs or source is marked as such. According to its [README](https://github.com/alibaba/open-code-review/blob/v1.15.0/README.md), OCR needs Git 2.41 or later.

## Install a pinned version locally

The commands assume bash or zsh on macOS or Linux. OCR goes into the lab folder only, not into your global packages.

```sh
mkdir ocr-skip-lab && cd ocr-skip-lab
npm init -y
npm install --ignore-scripts @alibaba-group/open-code-review@1.15.0
export OCR_NO_UPDATE=1
export PATH="$PWD/node_modules/.bin:$PATH"
ocr version
```

`OCR_NO_UPDATE=1` stops the launcher from attempting a global upgrade in the background, as [a test below](#network) shows. Even with `--ignore-scripts`, OCR worked on macOS arm64 because the executable ships in a platform-specific package.

## Create a repository with 12 changed files

Save the following as `make-repo.sh`. It changes production code, tests, configuration, docs, and a dummy `.env`, and includes one rename and one deletion. `config/local/pricing.yml` matches `.gitignore`, but it is already tracked because it was added with `git add -f`.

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

Create the repository and run the preview.

```sh
bash make-repo.sh
cd repo
git diff --name-status main...feature
ocr delegate preview --from main --to feature
```

`git diff` listed 12 files. Here is the `ocr` output without the mode and commit details. Lines wrapped in `~~` are excluded files.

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

According to the docs, in [delegation mode](https://github.com/alibaba/open-code-review/blob/v1.15.0/pages/src/content/docs/en/integrations/delegate.md) OCR picks the files and rules, and a host agent such as Claude Code does the actual review. In this repository, `--preview` on `ocr review`, where OCR runs the review itself, picked the same 4 files.

The two commands don't always agree, though. A new 60,000-line Python file was reviewable in `delegate preview` but excluded as `too_large` in `ocr review --preview`. Check the preview of the command you will actually use.

## Read the exclusion reasons

Skipping tests and build output by default can cut review cost and noise, so default exclusions are not a mistake in themselves. The trouble starts when they clash with your repository's conventions. `**/vendor/**` is meant to filter out third-party dependencies, but if your team keeps supplier integrations in `com.example.vendor`, production code is skipped. The [default exclusion list](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/config/allowlist/default_exclude_patterns.json) also contains `**/target/**` and `**/dist/**`.

The diagram summarizes the order of checks in the [selection source](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/selection.go) when comparing a commit range. It leaves out the size limit in `ocr review`.

![A changed file is excluded first if it is in a fixed top-level folder such as vendor or matches .gitignore. Binary files, secret files, and the team's exclude patterns are then removed in turn. A match with the team's include skips the extension and default path checks. Finally, deleted files are removed and the remaining files are selected for review.](/assets/img/architecture/2026-12-23-ocr-skipped-files-en.svg)

The order matters because `include` can only bring back files excluded for certain reasons. I checked this with `"include": ["**/*"]`, which matches every file.

| Reason | Files that hit it in the lab | Restored by `include` |
| --- | --- | --- |
| `default_path` | Tests, `com/example/vendor/` | Yes |
| `unsupported_ext` | `.md`, `.txt` | Yes |
| `gitignore` | Tracked `config/local/pricing.yml` | No |
| `provider_directory` | `vendor/` at the repository root | No |
| `secret_exclude` | `.env` | No |
| `binary`, `deleted` | Binary and deleted files | No |

I tested `provider_directory` and `binary` in a separate repository. Deleted files are excluded as `deleted`, so a person still has to check the callers and decide whether the deletion is safe.

## A script that finds the missing files

If the output gives a reason, you can read it and decide. Files that never appear in the output are the bigger risk. Save the following as `ocr-skip-lab/check_skipped.py`. With two arguments it checks a commit range; with none, it checks your uncommitted working tree.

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

Renames are matched by their new path and printed with the old one. Any file absent from the output is marked `MISSING`, and the script exits with code 1.

```sh
python3 ../check_skipped.py main feature
```

These are the last two lines. In v1.15.0, no files went missing from the commit range, and the exit code was 0.

```text
default_path       M src/test/java/com/example/order/OrderServiceTest.java
git=12 review=4 excluded=8 missing=0 extra=0
```

### In 1.14.5, a tracked file vanished

Checking the same repository with earlier npm releases gives a different result.

| Version | `config/local/pricing.yml` | Summary |
| --- | --- | --- |
| 1.14.5 | `MISSING` | `excluded=7 missing=1` |
| 1.14.6, 1.15.0 | `gitignore` | `excluded=8 missing=0` |

Version 1.14.5 simply reported 11 files in total, with no hint that one was missing. The problem was reported in [issue #1804](https://github.com/alibaba/open-code-review/issues/1804). Since [PR #1805](https://github.com/alibaba/open-code-review/pull/1805) was merged on December 1, the file is listed with a reason. It is only listed, though: 1.15.0 still doesn't review it.

### Files can still vanish in the working tree

Now make three uncommitted changes and run the script without arguments.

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

`ocr` itself reported `2 reviewable / 2 total`. According to a [source comment](https://github.com/alibaba/open-code-review/blob/v1.15.0/internal/agent/preview.go), untracked files in folders such as `target/`, `vendor/`, and `node_modules/` are dropped before a diff is created, so they are not counted either. This is deliberate: it avoids reading huge dependency folders on every run.

Notice that `pricing.yml` gets the opposite result here. The same file is excluded as `gitignore` in a commit range but reviewable in the working tree. A file that was reviewed before you committed it can therefore be skipped in the PR review.

## Bring back tests and the vendor package

Undo the working tree changes and create `.opencodereview/rule.json` in the repository.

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

| File | Without the rule | With the rule |
| --- | --- | --- |
| `OrderServiceTest.java` | `default_path` | `REVIEW` |
| `test_sync_orders.py` | `default_path` | `REVIEW` |
| `vendor/VendorClient.java` | `default_path` | `REVIEW` |
| `docs/runbook.md` | `unsupported_ext` | `user_exclude` |
| Total | 4 selected, 8 excluded | 7 selected, 5 excluded |

`include` does not mean "review only these files." `OrderService.java` and `application-prod.yml` match none of the patterns and were still selected. Think of it as a list of exceptions to the default exclusions. When a file matched both `include` and `exclude`, `exclude` won.

`rule.json` can't bring back a tracked file excluded as `gitignore`. The file was selected once I changed `.gitignore` to `config/local/*` plus `!config/local/pricing.yml` and committed it. Before the commit, the edit had no effect on the commit range check.

<a id="network"></a>

## Does it run without an LLM key or network access?

I ran it with an empty home folder that had no API keys or OCR settings. Using macOS `sandbox-exec`, I had any process killed as soon as it touched the network. A control run of `curl` was killed, while `ocr delegate preview` with `OCR_NO_UPDATE=1` finished normally. Under these lab conditions, it made no network requests.

The npm launcher is another matter. Without that variable, it checks the npm registry for the latest version in the background. According to the source, it does so at most once every 18 minutes by default. I replaced `npm` with a fake command that only logs its arguments and ran 1.14.5. It logged this call:

```text
i -g @alibaba-group/open-code-review@1.15.0
```

OCR was installed locally in the project, yet it **attempted a global upgrade**. With the variable set, the call never happened. Where you need reproducible runs, such as CI, pin the version and set `OCR_NO_UPDATE=1` as well.

## Using this on a team

1. **Start by checking a few typical PRs.** Look for production code or important docs under `default_path` and `unsupported_ext`.
2. **Decide what to leave out on purpose and what to bring back.** Whether AI should review tests too depends on cost and how your team reviews code. List only the files you want back in `include`.
3. **In CI, record both `missing` and the exclusion list.** The script does not fail on files excluded for a reason. Putting "4 of 12 files" next to "review complete" makes it clear what people still need to read.
4. **Have a person review changes to `rule.json`.** Even an uncommitted `rule.json` took effect immediately. If your CI checks out the PR branch, a PR could change its own review scope.

Java files left out of the AI review can still go through tests and static analysis. I covered what each tool is for in [Improving AI-generated Java code](/en/posts/2026-12-04-ai-java-code-quality/).

I did not test Linux, Windows, or actual LLM reviews. In particular, a file being selected doesn't guarantee that the agent read all of it.
