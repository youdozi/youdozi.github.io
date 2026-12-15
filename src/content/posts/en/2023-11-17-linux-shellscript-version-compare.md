---
title: "Compare Versions in Shell with Python (1.9 vs. 1.10)"
language: "en"
translationKey: "2023-11-17-linux-shellscript-version-compare"
routeSlug: "2023-11-17-linux-shellscript-version-compare"
kind: "post"
publishedAt: "2026-10-27T02:36:39+00:00"
categories: ["linux"]
tags: ["linux", "bash", "shell script", "function"]
updatedAt: "2026-12-15T07:53:00Z"
reviewedAt: "2026-12-15"
reviewStatus: "revised"
reviewScope: "Primary documentation checked; published runnable example verified."
reviewSources: ["https://docs.python.org/3/library/itertools.html#itertools.zip_longest", "https://semver.org/"]
description: "Compare 1.9 and 1.10 in a shell script and check how leading zeros, suffixes, and invalid input affect stdout and exit status."
---
Sorting `1.9` and `1.10` as strings puts `1.10` first. Comparing dotted integer components gives `9 < 10` at the second component. Padding missing trailing components with zero also makes `1.2` equal to `1.2.0`.

Input must use dotted ASCII numbers. A prefix such as the `v` in `v1.2` is a format error.

## Processing flow

![Compare dotted numeric versions workflow](/assets/diagrams/2023-11-17-linux-shellscript-version-compare-en.svg)

Validate the numeric-only contract, align missing components with zero and stop at the first differing pair. A less-than result is still a successful comparison.

## A runnable comparison script

Python 3 is required. Save this as `version-compare.sh` and invoke it with `sh`.

### `version-compare.sh`

```sh
#!/bin/sh
set -eu
python3 - "$@" <<'PYTHON'
import re
import sys
from itertools import zip_longest

if len(sys.argv) != 3 or any(not re.fullmatch(r"[0-9]+(?:\.[0-9]+)*", value) for value in sys.argv[1:]):
    print("usage: version-compare.sh CURRENT LATEST (numeric dotted versions)", file=sys.stderr)
    raise SystemExit(2)
current, latest = sys.argv[1:]
try:
    left = [int(part) for part in current.split('.')]
    right = [int(part) for part in latest.split('.')]
except ValueError:
    print("numeric component exceeds this Python runtime's conversion limit", file=sys.stderr)
    raise SystemExit(2)
comparison = 0
for a, b in zip_longest(left, right, fillvalue=0):
    if a != b:
        comparison = -1 if a < b else 1
        break
operator = '<' if comparison < 0 else '>' if comparison > 0 else '='
print(f"{current} {operator} {latest}")
PYTHON
```

I ran the published script with `/bin/sh` and Python 3.13.0 on macOS arm64. A successful comparison exits with status 0 regardless of the ordering. Syntax errors and incorrect argument counts leave stdout empty, print usage to stderr, and exit with status 2.

| Inputs | Observed stdout or stderr | Exit |
| --- | --- | --- |
| `1.9` and `1.10` | stdout `1.9 < 1.10` | 0 |
| `1.2` and `1.2.0` | stdout `1.2 = 1.2.0` | 0 |
| `01.002` and `1.2` | stdout `01.002 = 1.2` | 0 |
| `1.2.0-rc.1` or `1.2.0+build.7` vs. `1.2.0` | usage on stderr | 2 |
| `1..2` or the empty string vs. `1.2` | usage on stderr | 2 |

With `PYTHONINTMAXSTRDIGITS=4300`, a component of 4,301 consecutive nines passed the syntax check and failed integer conversion. This also left stdout empty, reported the conversion limit on stderr, and exited with status 2.

## Use the result in an update script

This caller reads stdout only after the comparison succeeds. It reports an available update when the current version is lower and returns the original exit status on error.

```sh
current=1.9
latest=1.10
if result=$(sh ./version-compare.sh "$current" "$latest"); then
    case "$result" in
        *" < "*) printf '%s\n' 'update available' ;;
        *) printf '%s\n' 'already at or above target' ;;
    esac
else
    status=$?
    exit "$status"
fi
```

With the inputs shown, the caller printed `update available`. Changing the input to `latest=1..10` printed usage to stderr, exited with status 2, and produced no update message.

Use this script when the producer emits only dotted ASCII numbers and treats leading zeros and missing trailing zeros as insignificant. Under [SemVer](https://semver.org/), `1.2.0-rc.1` precedes `1.2.0` and `+build.7` does not affect precedence. Use a SemVer parser when those rules apply, or the package manager's comparator for distribution package versions. When reading [GitHub release tags](/en/posts/2023-09-23-linux-shellscript-github-latest/), check the publishing project's version rules first.

## Why not concatenate fixed-width numbers?

The archived `awk` script packed the first four components with `%d%03d%03d%03d`. Running the same format locally produced `11000000000` for `1.1000` and `2000000000` for `2.0`, reversing the intended order. It also produced `1002003004` for both `1.2.3.4.5` and `1.2.3.4.4` because it drops the fifth component. The width `%03d` sets a minimum display width.

This example converts each component to an integer and aligns the lengths with [`zip_longest(..., fillvalue=0)`](https://docs.python.org/3/library/itertools.html#itertools.zip_longest). For interpreter selection, see the [POSIX sh function example](/en/posts/2023-09-20-linux-shellscript-function-error/).
