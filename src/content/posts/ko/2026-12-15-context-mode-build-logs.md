---
kind: post
publishedAt: "2026-12-15T00:58:04+09:00"
updatedAt: "2026-12-15T05:45:00Z"
language: ko
translationKey: 2026-12-15-context-mode-build-logs
routeSlug: 2026-12-15-context-mode-build-logs
title: "Context Mode로 Claude Code와 Codex의 빌드 로그 줄이기"
description: "Claude Code와 Codex의 Context Mode 설정 차이를 살펴보고, 186KB 빌드 로그에서 오류 코드와 파일 위치를 찾아 반환 바이트를 비교합니다."
categories: [dev]
tags: [context-mode, claude-code, codex, mcp, sqlite]
reviewedAt: "2026-12-15"
reviewStatus: source-audited
reviewScope: "Context Mode v2.2.20의 실행·색인·검색과 Claude Code 및 Codex의 훅 설정을 공식 자료와 대조했다. macOS에서 두 MCP 서버 모드로 합성 빌드 로그의 응답 바이트와 오류 단서를 측정했다. 에이전트 훅의 실제 세션 동작, 토큰, 비용은 측정 범위 밖이다."
reviewSources:
  - https://github.com/mksglu/context-mode/blob/v2.2.20/README.md
  - https://github.com/mksglu/context-mode/releases/tag/v2.2.20
  - https://github.com/mksglu/context-mode/blob/v2.2.20/docs/tools.md
  - https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/claude-code.md
  - https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/codex.md
---

빌드가 실패했는데 Claude Code나 Codex가 `cat build.log`로 로그 전체를 읽으면, 대부분을 차지하는 진행 메시지까지 모델의 컨텍스트를 사용한다. Context Mode를 쓰면 로그는 로컬 파일과 검색 인덱스에 두고 오류를 찾는 데 필요한 부분만 반환할 수 있다. 아래 실습에서는 **186,080바이트 로그에서 오류 코드, 파일과 줄 번호, 오류 메시지를 972바이트의 도구 응답으로 확인**했다. 첫 검색에서 빠진 단서는 원본의 해당 줄을 다시 읽어 보완했다.

기준은 2026년 12월 15일에 확인한 최신 릴리스 **Context Mode v2.2.20**이다. 이 버전은 12월 13일 UTC에 공개됐다. 실습은 npm 패키지의 로컬 MCP 서버를 직접 호출한다. [버전 고정 README](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md) · [v2.2.20 릴리스](https://github.com/mksglu/context-mode/releases/tag/v2.2.20)

## 원본은 로컬에 두고 필요한 부분을 조회한다

이미 만들어진 로그라면 `ctx_index`에 파일 경로를 넘긴다. 서버는 파일을 로컬에서 읽어 청크로 나누고 SQLite의 FTS5 전문 검색 인덱스에 저장한다. `ctx_search`는 단어 형태를 정규화한 인덱스와 문자 세 개씩 묶은 트라이그램 인덱스를 검색한다. BM25로 두 결과의 순위를 매기고 순위를 합쳐 발췌문을 반환한다. 트라이그램은 파일명이나 식별자의 일부로 검색할 때 쓸 수 있다. `source`로 로그 하나를 지정하면 다른 자료가 섞이는 일을 줄일 수 있다. [색인과 검색 구현 설명](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#how-it-works) · [도구 인자와 검색 범위](https://github.com/mksglu/context-mode/blob/v2.2.20/docs/tools.md)

`ctx_execute`는 셸이나 스크립트를 로컬 자식 프로세스에서 실행하고 출력만 제한된 크기로 돌려준다. 로그에서 오류 토큰을 찾은 뒤 주변 두 줄을 읽는 식으로 쓸 수 있다. 여기서 격리하는 대상은 **모델에 돌아가는 출력**이다. 자식 프로세스는 호스트가 허용하는 파일과 환경에 접근할 수 있고, 검색 발췌문도 에이전트에 전달된다. 로그를 색인하기 전에 비밀 값이나 개인정보가 없는지 확인한다. [하위 프로세스와 출력 상한](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#how-it-works) · [보안과 데이터 저장](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#security-and-privacy)

## Claude Code와 Codex의 플러그인 설정

두 도구 모두 공식 마켓플레이스에서 플러그인을 설치한 뒤 재시작한다. 설치 명령은 각 제품의 설정을 바꾼다. 바이트 실습은 그 설정 없이 실행할 수 있다.

| | Claude Code | Codex |
| --- | --- | --- |
| 마켓플레이스 추가 | `claude plugin marketplace add mksglu/context-mode` | `codex plugin marketplace add mksglu/context-mode` |
| 플러그인 설치 | `claude plugin install context-mode@context-mode` | `codex plugin add context-mode@context-mode` |
| 훅 활성화 확인 | `claude plugin list`에서 활성 상태를 확인하고 `/ctx-doctor`를 실행한다. `disableAllHooks`가 켜져 있으면 훅이 동작하지 않는다. | 설치하거나 업데이트한 뒤 `/hooks`에서 플러그인 훅의 신뢰 상태를 확인하고 승인한다. `codex mcp list`와 `/ctx-doctor`로 서버와 훅 상태를 확인한다. |
| 대용량 출력 처리 | 실행 후 `PostToolUse` 훅이 대상 출력을 색인하고 짧은 검색 안내로 바꿀 수 있다. | 실행 전 `PreToolUse` 훅이 큰 파일의 전체 읽기 등 감지된 호출을 거절하고 `ctx_execute`로 유도한다. |

Claude Code에서 `claude mcp add`로 서버만 연결하면 자동 훅이 구성되지 않는다. 큰 읽기에 대한 실행 전 유도도 가능하며, 플러그인은 모든 입력을 줄이지 않는다. 예를 들어 `CLAUDE.md`와 스킬 참조 파일은 통째로 전달될 수 있다. Codex에서는 MCP 서버가 활성이어도 훅 신뢰 상태를 따로 확인해야 한다. 실행 전에 크기를 판별할 수 없는 모든 명령의 출력이 자동으로 교체된다고 가정하기 어렵다. 큰 출력이 예상되면 에이전트에 `ctx_index`와 `ctx_search`를 직접 쓰도록 지시할 수 있다. [Claude Code 설치와 제한](https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/claude-code.md) · [Codex 설치와 훅 신뢰](https://github.com/mksglu/context-mode/blob/v2.2.20/docs/install/codex.md)

## 같은 빌드 실패를 두 경로로 읽기

아래 그림에서 왼쪽은 로그 파일 전체를 반환한다고 가정한 비교 기준이다. 오른쪽은 같은 파일을 색인한 뒤 오류 코드로 검색한다. 검색 응답에서 단서가 빠진 경우에만 `ctx_execute`로 원본의 오류 줄과 뒤따르는 두 줄을 읽는다. 자동 훅을 거치지 않는 실험이다.

![합성 빌드 로그에서 원본 전체 바이트를 세거나, 로컬 FTS5에 색인하고 오류를 검색한다. 검색에 단서가 빠지면 원본의 오류 주변 두 줄을 추가로 읽는다.](/assets/img/architecture/context-mode-build-logs-ko.svg)

실습에는 macOS 또는 Linux의 셸, Python 3.10 이상, `node:sqlite`를 제공하는 Node.js 24.15.0 이상과 npm이 필요하다. 아래 두 파일을 빈 작업 폴더에 저장한다. 첫 파일은 합성 진행 메시지 6,000줄을 출력하고 Python 컴파일 단계를 의도적으로 실패시킨다.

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

`measure.py`는 표준 입출력으로 MCP 서버를 직접 호출한다. 서버별 임시 데이터 디렉터리와 자격 증명이 없는 최소 환경을 사용한다. 오류 문자열이 검색 질의에도 들어 있으므로 단서를 검사할 때는 응답의 질의 제목 줄을 제외한다.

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

작업 폴더에서 다음 명령을 실행한다. npm 설치만 네트워크가 필요하다. 패키지와 캐시는 임시 폴더에 설치하며 실행 스크립트가 자체 임시 로그와 인덱스를 정리한다.

```sh
lab=$(mktemp -d)
npm install --prefix "$lab" --cache "$lab/cache" --no-audit --no-fund --ignore-scripts context-mode@2.2.20 &&
  python3 measure.py "$lab/node_modules/context-mode/server.mjs"
```

### 실제 측정 결과

macOS arm64, Node.js 25.5.0, Python 3.13.0에서 두 서버 모드의 결과가 같았다. 원본 바이트는 빌드 표준 출력과 표준 오류를 합친 파일 크기다. 도구 응답은 MCP 응답의 텍스트 내용만 UTF-8로 셌다.

| 읽기 경로 | 반환 바이트 | 남은 오류 단서 |
| --- | ---: | --- |
| 원본 전체를 읽는 기준 | 186,080 | 3/3 |
| `ctx_index` 확인 응답 | 58 | 0/3 |
| `ctx_search` 발췌문 | 834 | 1/3 |
| `ctx_execute`로 오류 주변 읽기 | 80 | 3/3 |
| 도구 응답 합계 | 972 | 3/3 |

첫 검색에는 `BUILD_E042`만 남았고, 원본 주변 줄을 읽자 `app/cache.py:2`와 `invalid syntax`도 확인됐다. 전체 응답은 이 입력의 원본보다 약 99.5% 작았다. 비교는 **도구 응답 텍스트의 바이트**에 한정된다. 에이전트의 기본 잘림과 실제 모델 입력, 토크나이저, 요청 반복, 비용은 측정 범위 밖이다. README의 성능 표는 프로젝트가 다른 작업에서 측정한 별도 자료다. [공식 벤치마크와 측정 조건](https://github.com/mksglu/context-mode/blob/v2.2.20/README.md#benchmarks)

실제 Gradle 테스트 실패에 적용할 때는 먼저 [Spring Batch의 H2 재시작 테스트](/ko/posts/2023-10-27-springbatch5-migration/)처럼 재현할 테스트를 좁히세요. 에이전트가 로그 외에 셸이나 파일에 접근한다면 [에이전트에 부여할 실행 권한](/ko/posts/2026-11-01-ai-agent-permission-boundaries/)도 검토하세요.
