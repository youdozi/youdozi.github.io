---
{
  "language": "en",
  "translationKey": "2026-12-25-betterleaks-missed-secrets",
  "routeSlug": "2026-12-25-betterleaks-missed-secrets",
  "title": "The Secret Scan Passed, but the Key Is Still There: Worktrees, Binary Handling and UTF-16",
  "description": "Three cases where Betterleaks 2.0.3 reports 0 findings while a key remains: a detached-HEAD worktree, a staged file Git treats as binary, and a UTF-16 file. Includes tested workarounds and read-only scripts to check your own repository.",
  "categories": [
    "security"
  ],
  "tags": [
    "git",
    "git-worktree",
    "secret-scanning",
    "betterleaks",
    "pre-commit"
  ],
  "kind": "post",
  "publishedAt": "2026-12-25T15:30:49+09:00",
  "reviewedAt": "2026-12-25",
  "reviewStatus": "source-audited",
  "reviewScope": "Ran Betterleaks 2.0.3 and Gitleaks 8.30.1 on fake keys with macOS 27.2.1 (arm64) and Git 2.50.1. Also checked the betterleaks-system hook under pre-commit 4.3.0. Not tested on Linux, Windows or with the Docker hook.",
  "reviewSources": [
    "https://github.com/betterleaks/betterleaks/issues/734",
    "https://github.com/betterleaks/betterleaks/issues/744",
    "https://github.com/betterleaks/betterleaks/issues/737",
    "https://github.com/betterleaks/betterleaks/releases/tag/v2.0.3",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md",
    "https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml",
    "https://github.com/gitleaks/gitleaks/issues/2337",
    "https://github.com/gitleaks/gitleaks/pull/2353",
    "https://git-scm.com/docs/git-rev-list",
    "https://git-scm.com/docs/gitattributes"
  ]
}
---

A secret scan can print `no leaks found`, exit 0, and still leave a key in your repository. I planted fake keys of the same shape and scanned them with [Betterleaks](https://github.com/betterleaks/betterleaks) 2.0.3. In these three cases the scan ended with 0 findings and the state `complete`.

| Where the key is | Scan that missed it | What found it |
| --- | --- | --- |
| A commit only on another worktree's detached HEAD | History scan run from the main worktree | Passing the commit list from `git rev-list --all` |
| A staged file Git treats as binary | pre-commit hook | Adding `--text` to `git diff` |
| A UTF-16 file | Hook, history and file scans | Scanning a copy converted to UTF-8 |

All three are reported upstream ([#734](https://github.com/betterleaks/betterleaks/issues/734), [#744](https://github.com/betterleaks/betterleaks/issues/744), [#737](https://github.com/betterleaks/betterleaks/issues/737)) and were still open on December 25, 2026. With the same kind of key on a normal branch or in a plain UTF-8 file, every scan found it. So the scanner isn't broken across the board. Under specific conditions the content either never reaches it, or arrives in a form it can't recognize.

Near the end there are read-only scripts that look for such commits and files in your own repository.

## Where the key drops out

![Three paths. 1: a commit only on another worktree's detached HEAD is not a starting point for the scan, so it is never read. 2: for a staged file with the -diff attribute or a NUL byte, git diff prints only a Binary files differ line, so the content is not passed on. 3: a UTF-16 file has NUL bytes between letters, so even a file scan that reads it cannot match the key pattern. All three end with 0 findings, complete and exit code 0.](/assets/img/architecture/2026-12-25-betterleaks-missed-secrets-en.svg)

Path 3 shows a scan that reads the file directly. In the hook and in history scans, a UTF-16 file is also classified as binary, so it drops out earlier, as in path 2.

`complete` means the scanner finished everything in its scope. It doesn't mean that every commit and file was in that scope.

## Set up the lab

No real keys are involved. On every run the scripts generate random values shaped like GitHub tokens and scan only the repositories they just created. The output masks the values.

Betterleaks can also send the keys it finds to the provider to check whether they work. According to [its documentation](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/v2_migration.md#provider-requests-are-opt-in), this is off by default, but the environment variables `BETTERLEAKS_VALIDATE` and `BETTERLEAKS_ANALYZE` can turn it on. That's why every scan in the scripts has `--analyze=false --validate=false`. **In v1, `-v` meant verbose output. In v2, it turns this validation on.** Don't carry commands over from Gitleaks or v1 without checking.

I ran everything on macOS 27.2.1 (Apple Silicon) with Git 2.50.1, Bash 3.2, jq 1.7.1 and Python 3.9.6. Download the official release files and verify their checksums. On Linux, use the file names in the comments; I haven't run it there. Save this as `setup.sh`.

```bash
#!/usr/bin/env bash
set -euo pipefail
mkdir leak-lab && cd leak-lab && mkdir bin downloads
bl=betterleaks_2.0.3_darwin_arm64.tar.gz  # Linux x64: betterleaks_2.0.3_linux_x64.tar.gz
gl=gitleaks_8.30.1_darwin_arm64.tar.gz    # Linux x64: gitleaks_8.30.1_linux_x64.tar.gz
(
  cd downloads
  curl -fsSL --remote-name-all \
    "https://github.com/betterleaks/betterleaks/releases/download/v2.0.3/{$bl,checksums.txt}" \
    "https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/{$gl,gitleaks_8.30.1_checksums.txt}"
  shasum -a 256 --ignore-missing -c checksums.txt
  shasum -a 256 --ignore-missing -c gitleaks_8.30.1_checksums.txt
)
tar -xzf "downloads/$bl" -C bin betterleaks
tar -xzf "downloads/$gl" -C bin gitleaks
```

```sh
bash setup.sh && cd leak-lab
```

Both checks must say `OK`. Save every script from here on in the `leak-lab` folder, starting with the shared functions in `lib.sh`.

```bash
# Shared helpers for the lab scripts. They source this file from its own folder.
set -euo pipefail
lab=$PWD
report=$lab/report-$(basename "$0" .sh).json
export PATH="$lab/bin:$PATH"
# Ignore personal Git settings and hooks inside the lab.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=lab GIT_AUTHOR_EMAIL=lab@example.invalid
export GIT_COMMITTER_NAME=lab GIT_COMMITTER_EMAIL=lab@example.invalid

# A made-up value with the shape of a GitHub token. It is random on every run.
fake() { printf 'gh%s_%s' p "$(openssl rand -hex 18)"; }

new_repo() {
  rm -rf "$1" && mkdir -p "$1" && cd "$1"
  git init -q -b main . && echo base > base.txt && git add . && git commit -qm base
}

# Run a scanner, then print one line from its JSON report.
run() {
  local label=$1 code=0
  shift
  rm -f "$report"
  "$@" || code=$?
  jq -r --arg label "$label" --arg code "$code" '
    if type == "array" then "\($label) | exit=\($code) findings=\(length)"
    else "\($label) | exit=\($code) findings=\(.scan.num_findings) state=\(.scan.state) bytes=\(.scan.bytes_scanned)" end
  ' "$report"
}
bl() { run "betterleaks $1" betterleaks "${@:2}" --analyze=false --validate=false --redact --silent --log-level error -o "$report"; }
gl() { run "gitleaks $1" gitleaks "${@:2}" --redact --no-banner --log-level error -f json -r "$report"; }
```

In the output, `bytes` is the number of bytes the tool says it scanned. The Gitleaks JSON report has no completion state, so its lines show only the exit code and findings.

## 1. A commit on another worktree's detached HEAD

If you commit in a directory created with `git worktree add --detach`, no branch points to that commit. It's an easy state to end up in when you run several agents in separate worktrees. `worktree.sh` compares a commit on a branch with one on a detached HEAD.

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf wt && new_repo "$lab/wt/repo"

echo '== the key is on a branch checked out in a linked worktree'
git worktree add -q -b feature ../branch
(cd ../branch && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a branch')
bl 'from main worktree' git .
git worktree remove ../branch && git branch -qD feature

echo '== the key is on a detached HEAD in a linked worktree'
git worktree add -q --detach ../linked
(cd ../linked && echo "token = \"$(fake)\"" > key.txt && git add . && git commit -qm 'key on a detached HEAD')
echo "git rev-list --all --count: $(git rev-list --all --count)"
bl 'from main worktree' git .
bl 'from linked worktree' git ../linked
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
gl 'from main worktree' git .

echo '== the same commit after its reflog entries are gone'
git reflog expire --expire=now --all
bl 'with reflogs' git . --include=history,reflogs
git rev-list --all | bl 'with commit list' git . --commit-list-file=-
```

```sh
bash worktree.sh
```

```text
== the key is on a branch checked out in a linked worktree
betterleaks from main worktree | exit=1 findings=1 state=complete bytes=56
== the key is on a detached HEAD in a linked worktree
git rev-list --all --count: 2
betterleaks from main worktree | exit=0 findings=0 state=complete bytes=5
betterleaks from linked worktree | exit=1 findings=1 state=complete bytes=56
betterleaks with reflogs | exit=1 findings=1 state=complete bytes=130
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
gitleaks from main worktree | exit=1 findings=1
== the same commit after its reflog entries are gone
betterleaks with reflogs | exit=0 findings=0 state=complete bytes=5
betterleaks with commit list | exit=1 findings=1 state=complete bytes=56
```

- **Commits on a branch are found.** Even if you made the commit in a linked worktree, a scan from the main worktree finds it as long as a branch points to it.
- **Commits only on a detached HEAD are missed.** Git counts 2 commits, but the 5 bytes scanned are just the `base` line from the first one. As [the docs say](https://github.com/betterleaks/betterleaks/blob/v2.0.3/docs/scanning.md#git-options), the scan starts from "HEAD and all non-note refs", which leaves out other worktrees' HEADs.
- **The reflog workaround needs a reflog.** `--include=history,reflogs` found the key, but went back to 0 findings once I expired the reflog. It also found nothing in a repository that never recorded one because of `core.logAllRefUpdates=false`.
- **Passing the commit list works without a reflog.** By default, `git rev-list --all` [includes the HEAD of every worktree](https://git-scm.com/docs/git-rev-list#Documentation/git-rev-list.txt---single-worktree).

In a real repository, run the command below. Edits made directly in a merge commit aren't scanned by default, so it also has `--include=merges`.

```sh
set -o pipefail
git rev-list --all | betterleaks git . --commit-list-file=- --include=merges --redact --analyze=false --validate=false
```

This is mostly a problem on your own machine. A commit you haven't pushed doesn't exist in the fresh clone your CI uses. Scanning from inside the linked worktree reads that worktree's HEAD, so it finds the key.

Once the worktree is gone, the key is harder to find. After `git worktree remove`, `git rev-list --all` dropped to 1 commit and the reflog option found nothing. The commit object stays until Git cleans it up, so a scan of stored objects with `--include=unreachable-objects` could still find it. **Scan before you remove the worktree.** For working with uncommitted edits across worktrees, see [fixing "branch is already checked out"](/en/posts/2026-12-19-git-worktree-branch-already-checked-out/). For giving each agent its own worktree, see [parallel development with Orca and Herdr](/en/posts/2026-12-18-orca-herdr-parallel-development/).

## 2. A staged file Git treats as binary

This is the command that [`.pre-commit-hooks.yaml`](https://github.com/betterleaks/betterleaks/blob/v2.0.3/.pre-commit-hooks.yaml) runs in v2.0.3.

```sh
git diff --cached --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact
```

When Git considers a file binary, `git diff` prints only `Binary files ... differ` instead of the content. A `-diff` entry in `.gitattributes` is enough, and that is a common way to hide diffs of generated files. A single NUL byte (a byte with the value 0) near the start of the file does the same. The lab doesn't cover it, but the hook also missed a plain text file larger than `core.bigFileThreshold` in a repository where I had lowered that setting from its 512 MB default. `staged.sh` compares these cases.

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf staged

# The command from .pre-commit-hooks.yaml in v2.0.3, plus the report options in bl().
hook() {
  git diff --cached "${@:2}" --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ |
    bl "$1" stdin --git-diff
}

for name in plain nodiff nul; do
  new_repo "$lab/staged/$name"
  echo "== $name"
  echo "token = \"$(fake)\"" > key.txt
  if [ "$name" = nodiff ]; then echo 'key.txt -diff' > .gitattributes; fi
  if [ "$name" = nul ]; then printf 'x\0y\n' >> key.txt; fi
  git add .
  hook 'hook'
  hook 'hook with --text' --text
  gl 'hook' git --pre-commit --staged
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs key.txt
  gl 'files' dir key.txt
done
```

```sh
bash staged.sh
```

```text
== plain
betterleaks hook | exit=1 findings=1 state=complete bytes=51
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=51
gitleaks hook | exit=1 findings=1
betterleaks history | exit=1 findings=1 state=complete bytes=56
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nodiff
betterleaks hook | exit=0 findings=0 state=complete bytes=14
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=65
gitleaks hook | exit=0 findings=0
betterleaks history | exit=1 findings=1 state=complete bytes=70
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=51
gitleaks files | exit=1 findings=1
== nul
betterleaks hook | exit=0 findings=0 state=complete bytes=0
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=55
gitleaks hook | exit=0 findings=0
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=1 findings=1 state=complete bytes=55
gitleaks files | exit=1 findings=1
```

The hook let both `nodiff` and `nul` through, and `--text` caught both. After the commit, the two differ. The Betterleaks history scan ignores the `-diff` attribute and finds the key, but it also skips a file with a NUL byte in its first 8,000 bytes. Reading the file directly with `fs` finds both.

I confirmed this with the `betterleaks-system` hook under pre-commit 4.3.0: `Failed` for the plain file, `Passed` for the `-diff` file. The hook's `args` go only to `betterleaks`, so adding `--text` means replacing the whole `entry` in `.pre-commit-config.yaml`. With the configuration below, the `-diff` file is `Failed` too.

```yaml
repos:
- repo: https://github.com/betterleaks/betterleaks
  rev: v2.0.3
  hooks:
  - id: betterleaks-system
    entry: bash -o pipefail -c 'git diff --cached --text --no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/ | betterleaks stdin --git-diff --redact "$@"' --
```

When you raise `rev`, check whether the original `entry` has changed.

`--text` has two limits.

- **It reads large binaries in full.** I staged a 200 MB file of random bytes alongside the key and timed one run each way on my machine. The time went from 0.7 to 14.1 seconds, and the largest process's memory from about 44 MB to 1 GB. If you commit large files often, you could leave the hook alone and scan only the files the audit below lists as binary.
- **It still misses UTF-16.** The next section shows this.

## 3. A UTF-16 file

In UTF-16, an English letter takes two bytes and one of them is NUL. `ghp_` is stored as `g 0 h 0 p 0 _ 0`, which doesn't match a pattern that expects UTF-8. According to issue #737, `>` and `Out-File` in Windows PowerShell 5.1 write UTF-16LE by default.

`utf16.sh` compares a UTF-8 control with four UTF-16 files. LE and BE are byte orders, and a BOM is two bytes at the start of the file that announce the order.

```bash
#!/usr/bin/env bash
cd "$(dirname "$0")" && source ./lib.sh || exit 1
rm -rf utf16

check() { # name, encoding, byte-order mark
  new_repo "$lab/utf16/$1"
  echo "== $1"
  { printf "$3"; printf '$token = "%s"\r\n' "$(fake)" | iconv -f UTF-8 -t "$2"; } > deploy.ps1
  git add .
  git diff --cached --text | bl 'hook with --text' stdin --git-diff
  git commit -qm key
  bl 'history' git .
  gl 'history' git .
  bl 'files' fs deploy.ps1
  gl 'files' dir deploy.ps1
  git show HEAD:deploy.ps1 | iconv -f "$2" -t UTF-8 | bl 'UTF-8 copy' stdin
}

check utf8 UTF-8 ''
check utf16le-bom UTF-16LE '\377\376'
check utf16le UTF-16LE ''
check utf16be-bom UTF-16BE '\376\377'
check utf16be UTF-16BE ''
```

```sh
bash utf16.sh
```

```text
== utf8
betterleaks hook with --text | exit=1 findings=1 state=complete bytes=53
betterleaks history | exit=1 findings=1 state=complete bytes=58
gitleaks history | exit=1 findings=1
betterleaks files | exit=1 findings=1 state=complete bytes=53
gitleaks files | exit=1 findings=1
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=53
== utf16le-bom
betterleaks hook with --text | exit=0 findings=0 state=complete bytes=108
betterleaks history | exit=0 findings=0 state=complete bytes=5
gitleaks history | exit=0 findings=0
betterleaks files | exit=0 findings=0 state=complete bytes=108
gitleaks files | exit=0 findings=0
betterleaks UTF-8 copy | exit=1 findings=1 state=complete bytes=56
```

I left out `utf16le` and `utf16be` (no BOM) and `utf16be-bom`, because their findings and exit codes match `utf16le-bom`. With `--text`, the scanner reads all 108 bytes and still finds nothing. It found the key in the converted copy in all five cases. You don't have to touch the original or create a temporary file: convert the output of `git show` and pipe it in.

If new `.ps1` files have to stay in UTF-16, you can tell Git about the encoding.

```sh
echo '*.ps1 text working-tree-encoding=UTF-16LE-BOM eol=crlf' >> .gitattributes
```

With this setting the file in your working directory is UTF-16, but [Git stores it as UTF-8](https://git-scm.com/docs/gitattributes#_working_tree_encoding). I tested it with a UTF-16LE file that has a BOM, and both the original hook and the history scan found the key. `fs`, which reads the working directory, still misses it. Content already committed doesn't change, and some Git clients don't support the attribute, so check your team's tools first.

## Compared with Gitleaks 8.30.1

I gave the latest stable Gitleaks the same input. The table covers only these three conditions and says nothing about overall detection quality.

| Input | Scan | Betterleaks 2.0.3 | Gitleaks 8.30.1 |
| --- | --- | --- | --- |
| Commit on a detached HEAD | History, from the main worktree | Missed | Found |
| `-diff` file | Hook | Missed | Missed |
| `-diff` file | History | Found | Missed |
| File with a NUL byte | Hook, history | Missed | Missed |
| File with a NUL byte | File | Found | Found |
| UTF-16 file | Hook, history, file | Missed | Missed |

Gitleaks runs `git log --all` and `git diff` and reads their output. That lets it see commits in other worktrees, but `-diff` affects its history scan as well. The hook problem is reported as [gitleaks#2337](https://github.com/gitleaks/gitleaks/issues/2337), and [the fix in PR #2353](https://github.com/gitleaks/gitleaks/pull/2353) hasn't been merged yet.

## Check your own repository

`audit.sh` lists commits only on another worktree's HEAD, worktrees with a detached HEAD, and staged files treated as binary. It doesn't change the repository. **Commits are checked across all worktrees, but staged files only in the worktree where you run it.** If you use several worktrees, run both scripts in each one.

```bash
#!/usr/bin/env bash
# Read-only. Run it inside the repository you want to check.
set -euo pipefail

echo "commits Git lists: $(git rev-list --all --count)"
echo "without other worktrees' HEADs: $(git rev-list --single-worktree --all --count)"

echo '-- commits only another worktree HEAD reaches'
comm -13 <(git rev-list --single-worktree --all | sort) <(git rev-list --all | sort) |
  while read -r id; do git log -1 --format='%h %s' "$id"; done

echo '-- worktrees with a detached HEAD'
git worktree list --porcelain | awk '/^worktree /{path = substr($0, 10)} /^detached$/{print path}'

echo '-- staged files Git shows as binary'
git diff --cached --numstat --no-renames --diff-filter=d | awk -F '\t' '$1 == "-" {print $3}'
```

`scan_utf16.py` looks for files that appear to be UTF-16 in the staging area and in every commit Git lists, then scans a UTF-8 copy held in memory. Some rules apply only to certain file names, so it passes the path along too. It needs Git 2.36 or later.

```python
#!/usr/bin/env python3
"""Find UTF-16 blobs in the index and in all commits Git lists, and scan UTF-8 copies.

Read-only: the copies exist only in memory and are piped to betterleaks.
"""
import json
import subprocess
import sys

LIMIT = 64 * 1024 * 1024  # skip larger blobs, but say so


def git(*args):
    return subprocess.run(["git", *args], stdout=subprocess.PIPE, check=True).stdout


def utf16_codec(data):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "utf-16"
    # Without a byte-order mark, guess: ASCII text in UTF-16 has a zero in every other byte.
    head = data[:4096]
    pairs = len(head) // 2
    even, odd = head[0::2].count(0), head[1::2].count(0)
    if odd > pairs * 0.4 and even < pairs * 0.05:
        return "utf-16-le"
    if even > pairs * 0.4 and odd < pairs * 0.05:
        return "utf-16-be"
    return None


def scan(text, path):
    out = subprocess.run(
        # Some rules apply only to certain file names, so pass the path too.
        ["betterleaks", "stdin", "--set-attr", f"path={path}",
         "--analyze=false", "--validate=false", "--redact", "--silent", "--log-level", "error", "-o", "-"],
        input=text.encode("utf-8"), stdout=subprocess.PIPE).stdout
    result = json.loads(out)  # no report means the scan failed, so stop here
    if result["scan"]["state"] != "complete":
        sys.exit("betterleaks did not finish")
    return [finding["rule_id"] for finding in result["findings"]]


paths = {}
for line in git("rev-list", "--all", "--objects").splitlines():
    oid, _, path = line.partition(b" ")
    paths.setdefault(oid, set()).add(path)
for entry in git("ls-files", "--stage", "-z", ":/").split(b"\0")[:-1]:
    info, path = entry.split(b"\t", 1)
    if not info.startswith(b"160000"):  # a submodule commit is not in this repository
        paths.setdefault(info.split()[1], set()).add(path)

checked = leaks = skipped = 0
reader = subprocess.Popen(["git", "cat-file", "--batch-command"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def ask(command, oid):
    reader.stdin.write(command + b" " + oid + b"\n")
    reader.stdin.flush()
    return reader.stdout.readline().split()


for oid, names in paths.items():
    _, kind, size = ask(b"info", oid)
    if kind != b"blob":
        continue
    names = sorted(name.decode("utf-8", "replace") for name in names)
    if int(size) > LIMIT:
        skipped += 1
        print(f"skipped, too large: {oid[:8].decode()} {names[0]}")
        continue
    ask(b"contents", oid)
    data = reader.stdout.read(int(size) + 1)[:-1]
    codec = utf16_codec(data)
    if codec:
        checked += 1
        for name in names:
            rules = scan(data.decode(codec, "replace"), name)
            leaks += len(rules)
            print(f"{codec}: {oid[:8].decode()} {name}: {', '.join(rules) or 'no findings'}")
print(f"UTF-16 blobs: {checked}, findings: {leaks}, skipped: {skipped}")
sys.exit(1 if leaks else 2 if skipped else 0)
```

Run them in the three repositories created earlier.

```sh
lab=$PWD
export PATH="$lab/bin:$PATH"

(cd wt/repo && bash "$lab/audit.sh")

echo changed >> staged/nodiff/key.txt
git -C staged/nodiff add key.txt
(cd staged/nodiff && bash "$lab/audit.sh")

(cd utf16/utf16le && python3 "$lab/scan_utf16.py")
```

```text
commits Git lists: 2
without other worktrees' HEADs: 1
-- commits only another worktree HEAD reaches
efb627c key on a detached HEAD
-- worktrees with a detached HEAD
/path/to/leak-lab/wt/linked
-- staged files Git shows as binary
commits Git lists: 2
without other worktrees' HEADs: 2
-- commits only another worktree HEAD reaches
-- worktrees with a detached HEAD
-- staged files Git shows as binary
key.txt
utf-16-le: 27f3da45 deploy.ps1: github-pat
UTF-16 blobs: 1, findings: 1, skipped: 0
```

Commit hashes and paths differ on every run. In your own repository, read the result like this.

1. **If the two commit counts differ,** the listed commits are missing from the history scan. Scan them with the commit list command from section 1.
2. **Staged files listed as binary** include real binaries such as images. If one of them should be text, pull it out with `git show` and scan it. The example below is for `key.txt`. If you mistype the path, the scanner gets empty input and prints `no leaks found`, so also check for a `fatal` error from Git.

```sh
set -o pipefail
git show :key.txt | betterleaks stdin --set-attr path=key.txt --redact --analyze=false --validate=false
```

3. **If a rule name appears in the UTF-16 result,** that file contains something that looks like a key. The exit code is then 1. It is 2 if no key was found but files over 64 MiB were skipped.

Don't compare the commit count a scanner prints directly with `git rev-list --all --count`. The Betterleaks 2.0.3 report has no commit count. Gitleaks prints one, but it didn't count commits that add no text. In a repository with a merge, an empty commit, a deletion, a rename, a mode change and an added binary, Git counted 9 and Gitleaks 3. That's why `audit.sh` compares two lists that both come from Git.

The audit has gaps too. It doesn't look at untracked files or at commits from worktrees you already removed. If the same content appears under several paths in history, it is scanned under the one path Git reports. In a partial clone, Git may download missing objects. It guesses UTF-16 without a BOM from where the NUL bytes are, so it can miss files made up mostly of non-English text.

## If you find a key

**Revoke the key and issue a new one before you delete any commits.** Rewriting history doesn't remove the value from existing clones, forks or logs. Once the service works with the new key, decide whether the file and the history need cleaning up.

## What I didn't check

I didn't run this on Linux or Windows, or with the Docker hook. The UTF-16 files came from `iconv`, not PowerShell. When a version with fixes comes out, keep `lib.sh`, replace only `bin/betterleaks`, and run the three scripts again. Fixing #744 may take a change to the hook command, so also copy the `git diff` command from the new `entry` into `hook()` in `staged.sh`. A Betterleaks line that changes from `exit=0` to `exit=1` is fixed.

Delete the folder when you're done.

```sh
cd .. && rm -rf leak-lab
```
