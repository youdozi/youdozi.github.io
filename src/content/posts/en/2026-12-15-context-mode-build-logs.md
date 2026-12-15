---
kind: post
publishedAt: "2026-12-15T00:58:04+09:00"
updatedAt: "2026-12-15T05:45:00Z"
language: en
translationKey: 2026-12-15-context-mode-build-logs
routeSlug: 2026-12-15-context-mode-build-logs
title: "Trim build logs in Claude Code and Codex with Context Mode"
description: "Compare Context Mode setup in Claude Code and Codex, then measure how many bytes it takes to recover a compiler error from a 186 KB build log."
categories: [dev]
tags: [context-mode, claude-code, codex, mcp, sqlite]
reviewedAt: "2026-12-15"
reviewStatus: source-audited
reviewScope: "Checked Context Mode v2.2.20 execution, indexing, search, and Claude Code and Codex hook setup against official sources. Measured response bytes and retained error clues for a synthetic build log in both MCP server modes on macOS. Live agent hooks, model tokens, and costs were outside the measurement scope."
reviewSources:
  - https://github.com/mksglu/context-mode/blob/v2.2.20/README.md
  - https://github.com/mksglu/context-mode/releases/tag/v2.2.20
  - https://github.com/mksglu/context-mode/blob/v2.2.20/docs/tools.md
  - https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/claude-code.md
  - https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/codex.md
---

When a build fails and Claude Code or Codex reads the entire log with `cat build.log`, even routine progress messages can take up room in the model's context window. Context Mode can keep the log in a local file and search index and return just the parts needed to investigate the failure. In the exercise below, **972 bytes of tool responses recovered the error code, file and line number, and message from a 186,080-byte log**. The first search left out some clues, so a follow-up read retrieved the relevant lines from the original file.

This guide uses **Context Mode v2.2.20**, the latest release checked on December 15, 2026. It was published on December 13 UTC. The exercise calls the npm package's local MCP server directly. [Versioned README](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md) · [v2.2.20 release](https://github.com/mksglu/context-mode/releases/tag/v2.2.20)

## Keep the full log local and retrieve what you need

If you already have a log file, pass its path to `ctx_index`. The server reads it locally, splits it into chunks, and stores them in SQLite's FTS5 full-text search index. `ctx_search` looks in a word index that uses stemming and a trigram index that groups characters in threes. It ranks each set of results using BM25, combines the rankings, and returns snippets. Trigrams are useful when you only know part of a filename or identifier. Use `source` to restrict the search to one log and keep unrelated material out of the results. [How indexing and search work](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#how-it-works) · [Tool arguments and search scopes](https://github.com/mksglu/context-mode/blob/v2.2.20/docs/tools.md)

`ctx_execute` runs a shell command or script in a local child process and returns a bounded amount of output. For instance, it can find an error code in a log and print the next two lines. This isolates **the output returned to the model**. The child process can still access files and environment variables allowed by the host, and search snippets still reach the agent. Check logs for secrets and personal data before indexing them. [Child processes and output limits](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#how-it-works) · [Security and local storage](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#security-and-privacy)

## Plugin setup in Claude Code and Codex

Install the plugin from the official marketplace and restart the agent. The install commands modify the respective agent's settings. You can run the byte comparison without that setup.

| | Claude Code | Codex |
| --- | --- | --- |
| Add the marketplace | `claude plugin marketplace add mksglu/context-mode` | `codex plugin marketplace add mksglu/context-mode` |
| Install the plugin | `claude plugin install context-mode@context-mode` | `codex plugin add context-mode@context-mode` |
| Check that hooks can run | Check that the plugin is enabled in `claude plugin list`, then run `/ctx-doctor`. Hooks are inactive if `disableAllHooks` is set. | After installing or updating, use `/hooks` to check and approve the plugin's hooks. Check the server and hooks with `codex mcp list` and `/ctx-doctor`. |
| How large outputs are handled | The `PostToolUse` hook can index eligible output after the command runs and replace it with a short search hint. | The `PreToolUse` hook can reject a detected call, such as a whole-file read of a large log, and direct the agent to `ctx_execute`. |

In Claude Code, adding only the server with `claude mcp add` leaves the hooks unconfigured. The plugin can also redirect large reads before they run, and some inputs, including `CLAUDE.md` and skill reference files, can still reach the model in full. In Codex, an enabled MCP server is only one part of the setup. Check hook trust separately. Commands whose output size is unknown before execution may still produce large replies. If you expect a large log, you can tell the agent to use `ctx_index` and `ctx_search` directly. [Claude Code installation and limits](https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/claude-code.md) · [Codex installation and hook trust](https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/codex.md)

## Read the same build failure two ways

The left side of the diagram uses the entire file as the baseline. The right side indexes the same file and searches for the error code. If the search misses clues, `ctx_execute` reads the error line and the two lines that follow it in the original file. The exercise calls the server without automatic hooks.

![Count all the bytes in the synthetic build log, or index the log in local FTS5 and search for the error. If the search misses clues, read the two lines after the error in the original log.](/assets/img/architecture/context-mode-build-logs-en.svg)

You'll need a macOS or Linux shell, Python 3.10 or later, Node.js 24.15.0 or later with `node:sqlite`, and npm. Save the two files below in an empty working directory. The first prints 6,000 synthetic progress lines and deliberately triggers a Python compilation error.

`build_fixture.py`

```python
import sys

for number in range(6000):
    print(f"[build] scanned module_{number:04d}.py")

try:
    compile("ok = True\nif True print('broken')\n", "app/cache.py", "exec")
except SyntaxError as error:
    print("[build] error BUILD_E042", file=sys.stderr)
    print(f"{error.filename}:{error.lineno}: {error.msg}", file=sys.stderr)
    print(error.text.rstrip(), file=sys.stderr)
    raise SystemExit(1)
```

`measure.py` calls the MCP server directly over standard input and output. Each server uses a temporary data directory and a minimal environment with no credentials. The error code also appears in the query, so the clue check skips the query heading in the response.

```python
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

node = Path(shutil.which("node")).resolve()
server_file = Path(sys.argv[1]).resolve(strict=True)
fixture = Path(__file__).with_name("build_fixture.py").resolve()
clues = ("BUILD_E042", "app/cache.py:2", "invalid syntax")


def measure(agent, work, env, raw):
    with subprocess.Popen(
        [node, server_file, "--agent", agent], cwd=work, env=env,
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
    ) as server:
        def rpc(method, params, request_id=None):
            message = {"jsonrpc": "2.0", "method": method, "params": params}
            if request_id is not None:
                message["id"] = request_id
            server.stdin.write(json.dumps(message) + "\n")
            server.stdin.flush()
            if request_id is not None:
                reply = json.loads(server.stdout.readline())
                assert reply["id"] == request_id, reply
                return reply["result"]

        def call(request_id, name, arguments):
            result = rpc("tools/call", {"name": name, "arguments": arguments}, request_id)
            assert not result.get("isError"), result
            return "".join(part["text"] for part in result["content"] if part["type"] == "text")

        rpc("initialize", {
            "protocolVersion": "2024-11-05", "capabilities": {},
            "clientInfo": {"name": "build-log-lab", "version": "1"},
        }, 1)
        rpc("notifications/initialized", {})
        indexed = call(2, "ctx_index", {"path": "build.log"})
        selected = call(3, "ctx_search", {
            "queries": ["BUILD_E042"], "source": "build.log", "scope": "session",
        })
        evidence = "\n".join(selected.splitlines()[1:])
        excerpt = ""
        if not all(clue in evidence for clue in clues):
            excerpt = call(4, "ctx_execute", {
                "language": "shell", "code": "grep -A 2 -F 'BUILD_E042' build.log",
            })
        server.stdin.close()
        server.wait(timeout=10)

    index_bytes = len(indexed.encode("utf-8"))
    search_bytes = len(selected.encode("utf-8"))
    excerpt_bytes = len(excerpt.encode("utf-8"))
    search_kept = sum(clue in evidence for clue in clues)
    kept = sum(clue in evidence + "\n" + excerpt for clue in clues)
    print(f"{agent}: raw={len(raw)} B, index={index_bytes} B, "
          f"search={search_bytes} B ({search_kept}/{len(clues)} clues), "
          f"excerpt={excerpt_bytes} B, total={index_bytes + search_bytes + excerpt_bytes} B, "
          f"clues={kept}/{len(clues)}")
    assert kept == len(clues), (selected, excerpt)


with TemporaryDirectory(prefix="context-mode-lab-") as folder:
    work = Path(folder)
    profile = work / "profile"
    profile.mkdir()
    env = {"HOME": str(profile), "PATH": f"{node.parent}:/usr/bin:/bin"}
    build = subprocess.run(
        [sys.executable, "-I", "-u", fixture], cwd=work, env=env,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, check=False,
    )
    assert build.returncode == 1 and all(clue.encode() in build.stdout for clue in clues)
    (work / "build.log").write_bytes(build.stdout)
    for agent in ("claude-code", "codex"):
        measure(agent, work, dict(env, CONTEXT_MODE_DATA_DIR=str(work / agent)), build.stdout)
```

Run these commands from the working directory. Only the npm install needs network access. It puts the package and npm cache in a temporary directory, and the script cleans up its own temporary log and index.

```sh
lab=$(mktemp -d)
npm install --prefix "$lab" --cache "$lab/cache" --no-audit --no-fund --ignore-scripts context-mode@2.2.20 &&
  python3 measure.py "$lab/node_modules/context-mode/server.mjs"
```

### Measured results

Both server modes produced the same results on macOS arm64 with Node.js 25.5.0 and Python 3.13.0. The raw byte count is the size of the file combining the build's standard output and standard error. Tool response sizes count only the UTF-8 text content of each MCP response.

| Read path | Returned bytes | Error clues retained |
| --- | ---: | --- |
| Full log baseline | 186,080 | 3/3 |
| `ctx_index` confirmation | 58 | 0/3 |
| `ctx_search` excerpt | 834 | 1/3 |
| `ctx_execute` read around the error | 80 | 3/3 |
| Combined tool responses | 972 | 3/3 |

The first search returned `BUILD_E042`. Reading the surrounding lines from the file also recovered `app/cache.py:2` and `invalid syntax`. The combined responses were about 99.5% smaller than the raw log for this input. The comparison counts **bytes of tool response text**. It leaves out the agents' default truncation and actual model inputs, tokenizer behavior, repeat requests, and costs. The README's benchmark table reports the project's own results for other workloads. [Official benchmarks and methodology](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#benchmarks)

For a Gradle test failure, start by narrowing the reproduction to a specific test, such as the [Spring Batch restart checks on H2](/en/posts/2023-10-27-springbatch5-migration/). If the agent can run shell commands or read other files, review the [permissions that govern those actions](/en/posts/2026-11-01-ai-agent-permission-boundaries/).
