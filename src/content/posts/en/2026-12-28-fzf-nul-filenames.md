---
{
  "language": "en",
  "translationKey": "2026-12-28-fzf-nul-filenames",
  "routeSlug": "2026-12-28-fzf-nul-filenames",
  "title": "Keep newlines in filenames through find and fzf",
  "description": "Compare line-based find output, fzf with only --read0, and a NUL-delimited pipeline by inspecting the argument count and bytes.",
  "categories": [
    "shell"
  ],
  "tags": [
    "shell",
    "find",
    "fzf",
    "xargs"
  ],
  "kind": "post",
  "publishedAt": "2026-12-28T17:49:22+09:00",
  "reviewedAt": "2026-12-28",
  "reviewStatus": "source-audited",
  "reviewScope": "Verified five synthetic filename argument cases in non-interactive mode on macOS 27.2.1 arm64 with Bash 3.2.57, fzf 0.77.0 and Python 3.13.0.",
  "reviewSources": [
    "https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1"
  ]
}
---

To pass filenames containing newlines from `find` through `fzf` to another command, use NUL (byte `0x00`) as the path delimiter at every stage with `find -print0`, `fzf --read0 --print0`, and `xargs -0`. Filenames can contain spaces and newlines. They cannot contain NUL. With fzf, `--read0` changes how it splits input items, and `--print0` changes the delimiter it writes after each selected item. [fzf 0.77.0 manual](https://github.com/junegunn/fzf/blob/v0.77.0/man/man1/fzf.1)

## Change the delimiters on the same two files

The example ran on macOS 27.2.1 (26B131, arm64) with the system BSD `find` and `xargs`, Bash 3.2.57, fzf 0.77.0 (d93e5f50), and Python 3.13.0. BSD `find -s` makes the path order reproducible. The empty query `--filter=''` passes every item through fzf in non-interactive mode. The interactive picker, other shells, and other platforms are outside the test scope.

Save the code as `demo.sh` and run it with `/bin/bash --noprofile --norc demo.sh`. The script creates two empty files in a new temporary directory and prints its location to standard error. Python prints only the number of path arguments it receives and the byte representation of each.

![Three paths through find, fzf, and xargs -0. A splits a path at LF on input, producing three arguments. B joins paths into one argument because fzf emits LF. C keeps NUL delimiters throughout and returns both original paths.](/assets/img/architecture/2026-12-28-fzf-nul-filenames-en.svg)

LF in the diagram is the newline byte (`0x0a`). In A–C, `xargs -0` expects the same delimiter while the delimiters used by `find` and fzf vary.

```bash
set -eo pipefail
unset FZF_DEFAULT_OPTS FZF_DEFAULT_OPTS_FILE

demo=$(mktemp -d "${TMPDIR:-/tmp}/fzf-nul.XXXXXXXX")
printf 'fixture: %s\n' "$demo" >&2
cd "$demo"
touch $'line\nbreak.txt' 'two words.txt'

show_argv='import os, sys
args = sys.argv[1:]
print(f"argc={len(args)}")
for arg in args:
    print(repr(os.fsencode(arg)))'

selected() {
    find -s . -type f -print0 | fzf --no-sort --filter='' --read0 --print0
}

printf '%s\n' 'A: newline input, NUL output'
find -s . -type f | fzf --no-sort --filter='' --print0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'B: NUL input, newline output'
find -s . -type f -print0 | fzf --no-sort --filter='' --read0 |
    xargs -0 python3 -c "$show_argv"

printf '%s\n' 'C: NUL input and output'
selected | xargs -0 python3 -c "$show_argv"

printf '%s\n' 'D: command substitution in Bash'
paths=$(selected)
python3 -c "$show_argv" "$paths"

printf '%s\n' 'E: newline reader'
selected | while IFS= read -r path; do
    python3 -c "$show_argv" "$path"
done
```

## Where the path boundaries break in the actual output

Here is the standard output. A `\n` inside `b'…'` represents a literal newline byte in an argument.

```text
A: newline input, NUL output
argc=3
b'./line'
b'break.txt'
b'./two words.txt'
B: NUL input, newline output
argc=1
b'./line\nbreak.txt\n./two words.txt\n'
C: NUL input and output
argc=2
b'./line\nbreak.txt'
b'./two words.txt'
D: command substitution in Bash
argc=1
b'./line\nbreak.txt./two words.txt'
E: newline reader
argc=1
b'./line'
```

**A splits a path on input.** With the default `find` output, LF inside the filename and LF after the path are the same byte. fzf reads `./line` and `break.txt` as separate items. `--print0` then writes NUL after each of those items.

**B merges the paths on output.** `--read0` reads both paths intact. fzf writes an LF after each result, so `xargs -0`, which looks for NUL, passes one argument that includes the final LF.

**C preserves both paths.** `xargs -0` splits only at NUL boundaries. The LF in `./line\nbreak.txt` and the space in `./two words.txt` stay inside their respective arguments.

## The shell can still break a NUL-delimited stream

In D, command substitution `$(selected)` in the tested Bash 3.2.57 discarded the NUL bytes. Quoting the variable expansion still gives one argument with both paths joined together. In E, `IFS= read -r` still reads up to LF. It processes the prefix before the LF inside the filename. The rest reaches EOF without an LF, so it never enters the loop body. Both cases start with the same output stream as C. Piping it directly to `xargs -0` keeps the NUL boundaries.
