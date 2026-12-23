---
{
  "language": "ko",
  "translationKey": "2026-12-23-noca-cancel-process",
  "routeSlug": "2026-12-23-noca-cancel-process",
  "title": "취소됐다는데 프로세스는 살아 있다: NOCA 터미널 API로 보는 에이전트 작업 취소의 함정",
  "description": "NVIDIA NOCA v0.0.1의 터미널 API에서 취소·재시도·타임아웃 뒤 프로세스가 남는지 Docker 안에서 10회씩 실측합니다. Python asyncio와 Java로 문제를 줄여 재현하고, 종료를 확인하는 취소로 고칩니다.",
  "categories": [
    "ai"
  ],
  "tags": [
    "ai-agent",
    "python",
    "java",
    "docker"
  ],
  "kind": "post",
  "publishedAt": "2026-12-23T14:19:37+09:00",
  "reviewedAt": "2026-12-23",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1(Apple M2)의 Docker 24.0.5에서 NOCA v0.0.1 터미널 컨트롤러의 취소·재시도·타임아웃·서버 종료를 10회씩, v0.0.2의 취소·재시도·타임아웃을 10회씩 실행했습니다. Python 3.12.16과 Java 21.0.13.1 예제도 컨테이너에서 실행했습니다. Windows, 전체 NOCA 구성, 실제 모델은 시험하지 않았습니다.",
  "reviewSources": [
    "https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/docs/terminal.md",
    "https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/docs/deployment.md",
    "https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/terminal_controller/services/terminal_service.py",
    "https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/terminal_controller/api/operation_routes.py",
    "https://github.com/NVIDIA/NOCA/issues/72",
    "https://github.com/NVIDIA/NOCA/releases/tag/v0.0.2"
  ]
}
---

AI 에이전트가 실행한 명령을 취소하고 `cancelled` 응답을 받았다면, 바로 재시도해도 될까요? NVIDIA NOCA v0.0.1의 터미널 컨트롤러에서 10회 시험해 보니 **취소 응답 뒤에도 10회 모두 프로세스가 살아 있었고, 작업을 끝까지 마쳤습니다.** 바로 재시도하면 같은 작업이 두 번 완료됐습니다.

두 명령이 겹쳐 도는지는 경로에 따라 달랐습니다. 취소 뒤의 재시도는 이전 명령이 끝날 때까지 기다렸다가 실행됐고, 타임아웃 뒤의 재시도는 아직 끝나지 않은 이전 명령과 동시에 돌았습니다.

이 글에서는 일회용 컨테이너에서 이 결과를 재현합니다. 이어서 Python asyncio와 Java로 문제를 줄여 보고, 프로세스 종료를 확인하는 취소로 고칩니다. 결과는 2026년 12월 23일 macOS 27.2.1(Apple M2)의 Docker 24.0.5에서 직접 실행한 것이며, 문서나 소스로만 확인한 내용은 따로 밝혔습니다.

## 이미 문서에 적힌 한계다

NOCA는 에이전트가 컴퓨터를 조작하게 해 주는 NVIDIA의 실험적 연구 도구입니다. 터미널 컨트롤러는 그중 셸 명령을 HTTPS API로 받아 실행하는 서버이고, 모델이나 VM 없이 단독으로 실행할 수 있습니다.

아래 결과는 새로 발견한 취약점이 아닙니다. [터미널 문서](https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/docs/terminal.md#timeouts-and-cancellation)는 `DELETE /operation/{operation_id}`가 Python 백그라운드 작업을 취소할 뿐 셸 명령을 명시적으로 종료하지 않는다고 설명합니다. 후속 작업 전에 프로세스 상태를 따로 확인하라는 안내도 있습니다. [이슈 #72](https://github.com/NVIDIA/NOCA/issues/72)는 Linux에서 12회 중 12회 재현한 결과와 함께, 이 차이를 API 응답에도 드러내 달라고 요청합니다. 12월 23일 확인했을 때 열려 있었고, 관리자가 조사 중이라고 답한 상태였습니다.

같은 날 v0.0.2가 나왔지만 `terminal_controller` 폴더는 v0.0.1과 완전히 같았습니다. 뒤에 나오는 취소, 취소 후 재시도, 타임아웃 후 재시도를 v0.0.2에서도 10회씩 실행해 같은 결과를 얻었습니다.

## 실행 전 주의: 호스트에서 돌리지 않기

**터미널 컨트롤러는 받은 명령을 실행 계정의 권한으로 그대로 실행합니다. 아래 코드를 호스트에서 직접 실행하지 마세요.** 소스 실행기의 기본 바인딩 주소는 `0.0.0.0`이라 다른 기기에서도 접속할 수 있습니다. 이 실습은 다음 조건을 지킵니다.

- 서버와 클라이언트를 같은 일회용 컨테이너에서 실행하고, 서버는 `127.0.0.1`에만 바인딩합니다.
- 일반 사용자로 실행하고, 이미지를 준비한 뒤에는 네트워크를 끊습니다.
- 호스트 폴더, 홈, Docker 소켓, 자격 증명을 연결하지 않고 포트도 공개하지 않습니다. 명령에 `-v`, `--mount`, `-p`를 추가하지 마세요.
- 토큰과 인증서는 실행할 때마다 컨테이너 안에서 새로 만들고, 컨테이너와 함께 버립니다.

취소 후 재시도에서 확인할 흐름은 다음과 같습니다.

![DELETE 요청이 200을 받으면 API의 작업 기록은 cancelled로 바뀌고 completed_at도 기록된다. 그러나 공유 bash의 자식인 job.sh는 종료 신호를 받지 않아 계속 실행된다. 같은 작업을 재시도하면 새 작업으로 접수되어 셸에서 기다린다. 이전 작업이 done을 남긴 뒤 재시도도 done을 남겨 같은 작업이 두 번 완료된다.](/assets/img/architecture/2026-12-23-noca-cancel-process-ko.svg)

## 실습 이미지 만들기

명령은 macOS나 Linux의 bash·zsh 기준입니다. 빈 폴더를 만들고 아래 파일 다섯 개를 저장합니다.

`Dockerfile`은 v0.0.1의 커밋을 고정하고 터미널 컨트롤러에 필요한 파일과 패키지만 설치합니다. 저장소의 공용 `requirements.txt`에는 Playwright처럼 이 실습에 필요 없는 패키지도 있어 사용하지 않습니다.

```dockerfile
FROM python:3.12-slim-bookworm
RUN pip install --no-cache-dir "fastapi~=0.125.0" "starlette>=0.49.1" \
    "pydantic~=2.11.7" "uvicorn~=0.38.0" websockets
# v0.0.1
ARG NOCA_COMMIT=9f8e5467dd15b950cb00017c225e88d0e4275787
ADD https://github.com/NVIDIA/NOCA/archive/${NOCA_COMMIT}.tar.gz /tmp/noca.tar.gz
RUN mkdir -p /opt/noca && tar xzf /tmp/noca.tar.gz -C /opt/noca --strip-components=2 --wildcards \
    '*/controllers/terminal_controller' '*/controllers/http_auth' \
    '*/controllers/service_transport.py' '*/controllers/service_child_env.py' \
 && rm /tmp/noca.tar.gz
WORKDIR /lab
COPY job.sh lab.py noca_cancel.py asyncio_cancel.py ./
RUN useradd --create-home lab
USER lab
```

`job.sh`는 취소할 작업입니다. 시작과 완료를 장부 파일에 적고, 실제 일은 자식 프로세스에서 합니다. 주문 처리나 배포처럼 두 번 실행되면 곤란한 작업을 대신합니다.

```sh
#!/bin/bash
# Usage: job.sh TAG SECONDS [ignore-term]
export JOB_TAG="$1"
[ "$3" = ignore-term ] && trap '' TERM
record() { echo "$JOB_TAG $1 $(date +%s.%N)" >> /tmp/ledger.txt; }
record start
( sleep "$2"; record done )   # The work runs in a child process.
echo "$JOB_TAG finished"
```

`lab.py`는 API를 거치지 않고 장부와 `/proc`을 직접 읽습니다. 취소됐다는 응답과 실제 상태를 따로 확인하기 위해서입니다.

```python
import os
import time
from pathlib import Path

if not Path("/.dockerenv").exists():
    raise SystemExit("Run this only inside the lab container")

LEDGER = Path("/tmp/ledger.txt")


def events(tag):
    """Return {"start": time, "done": time} written by job.sh."""
    lines = LEDGER.read_text().splitlines() if LEDGER.exists() else []
    return {kind: float(at) for name, kind, at in map(str.split, lines) if name == tag}


def alive(tag):
    """Return PIDs of the job and its children. Zombies have no environment."""
    pids = []
    for entry in Path("/proc").glob("[0-9]*"):
        try:
            if (f"JOB_TAG={tag}\0".encode() in (entry / "environ").read_bytes()
                    or f"job.sh\0{tag}\0".encode() in (entry / "cmdline").read_bytes()):
                pids.append(int(entry.name))
        except OSError:
            pass  # The process ended while we were looking.
    return pids


def wait_until(check, timeout=15):
    deadline = time.monotonic() + timeout
    while not check():
        if time.monotonic() > deadline:
            raise TimeoutError("condition was not met")
        time.sleep(0.05)
```

`noca_cancel.py`는 매번 새 컨트롤러를 띄워 다섯 가지 상황을 10회씩 시험합니다.

```python
import json
import os
import secrets
import signal
import ssl
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from lab import alive, events, wait_until

SECONDS = 4
TRIALS = 10


class Controller:
    """One terminal controller on 127.0.0.1 with throwaway credentials."""

    def __init__(self, port):
        self.url = f"https://127.0.0.1:{port}"
        home = Path(tempfile.mkdtemp())
        cert, key, token = home / "cert.pem", home / "key.pem", home / "token"
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-noenc", "-days", "1",
             "-keyout", key, "-out", cert, "-subj", "/CN=localhost",
             "-addext", "subjectAltName=IP:127.0.0.1"],
            check=True, capture_output=True)
        self.token = secrets.token_urlsafe(32)
        token.write_text(self.token + "\n")
        token.chmod(0o600)
        self.tls = ssl.create_default_context(cafile=cert)
        env = os.environ | {
            "PYTHONPATH": "/opt/noca", "TERMINAL_USE_RELOAD": "false",
            "TERMINAL_HOST": "127.0.0.1", "TERMINAL_PORT": str(port),
            "NOCA_SERVICE_TLS_CERT_FILE": str(cert), "NOCA_SERVICE_TLS_KEY_FILE": str(key),
            "NOCA_SERVICE_AUTH_TOKEN_FILE": str(token)}
        self.process = subprocess.Popen(
            [sys.executable, "/opt/noca/terminal_controller/run_server.py"],
            cwd=home, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        wait_until(self.ready, 60)

    def ready(self):
        try:
            return self.call("GET", "/health")[0] == 200
        except OSError:
            return False

    def call(self, method, path, body=None):
        request = urllib.request.Request(
            self.url + path, method=method, data=json.dumps(body).encode() if body else None,
            headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"})
        with urllib.request.urlopen(request, context=self.tls, timeout=30) as response:
            return response.status, json.load(response)

    def submit(self, tag, timeout=30):
        body = {"command": f"bash /lab/job.sh {tag} {SECONDS}", "timeout": timeout}
        return self.call("POST", "/command/execute-async", body)[1]["operation_id"]

    def status(self, operation):
        return self.call("GET", f"/operation/{operation}")[1]

    def stop(self):
        self.process.send_signal(signal.SIGTERM)
        self.process.wait(30)


def started(tag):
    wait_until(lambda: events(tag))


def finished(tag):
    wait_until(lambda: not alive(tag))
    return "done" in events(tag)


def cancel(api, tag):
    job = api.submit(tag)
    started(tag)
    code, _ = api.call("DELETE", f"/operation/{job}")
    record, pids, early = api.status(job), alive(tag), "done" in events(tag)
    done = finished(tag)
    return {"http": code, "status": record["status"], "alive_after": bool(pids),
            "done_at_cancel": early, "done_later": done,
            "completed_at_too_early": done and record["completed_at"] < events(tag)["done"]}


def cancel_queued(api, tag):
    first = api.submit(f"{tag}-front")
    started(f"{tag}-front")
    queued = api.submit(tag)
    before = api.status(queued)["status"]
    code, _ = api.call("DELETE", f"/operation/{queued}")
    record = api.status(queued)
    wait_until(lambda: api.status(first)["status"] == "completed")
    return {"status_before": before, "http": code, "status": record["status"],
            "ever_started": bool(events(tag))}


def retry(api, tag, first_ended):
    """Submit the same work again and compare the two runs."""
    again = f"{tag}-retry"
    job = api.submit(again)
    wait_until(lambda: api.status(job)["status"] not in ("pending", "running"), 40)
    finished(tag)
    old, new = events(tag), events(again)
    output = api.status(job)["result"]["output"] or ""
    return {**first_ended, "both_done": "done" in old and "done" in new,
            "overlap": new["start"] < old.get("done", 0),
            "old_output_in_retry": f"{tag} finished" in output}


def cancel_retry(api, tag):
    job = api.submit(tag)
    started(tag)
    api.call("DELETE", f"/operation/{job}")
    return retry(api, tag, {"status": api.status(job)["status"]})


def timeout_retry(api, tag):
    job = api.submit(tag, timeout=1)
    wait_until(lambda: api.status(job)["status"] != "running")
    record, pids = api.status(job), alive(tag)
    return retry(api, tag, {"status": record["status"], "error": record["result"]["error"],
                            "alive_after": bool(pids)})


def shutdown(api, tag):
    api.submit(tag)
    started(tag)
    api.stop()
    pids = alive(tag)
    return {"server_exit": api.process.returncode, "alive_after": bool(pids),
            "done_later": finished(tag)}


def trial(scenario, number):
    api = Controller(18000 + number)
    try:
        return scenario(api, f"{scenario.__name__}-{number}")
    finally:
        if api.process.poll() is None:
            api.stop()


scenarios = {f.__name__: f for f in (cancel, cancel_queued, cancel_retry, timeout_retry, shutdown)}
for scenario in (scenarios[name] for name in sys.argv[1:] or scenarios):
    with ThreadPoolExecutor(5) as pool:
        rows = list(pool.map(lambda n: trial(scenario, n), range(TRIALS)))
    print(f"\n{scenario.__name__}: {TRIALS} trials")
    for field in rows[0]:
        values = [row[field] for row in rows]
        for value in sorted(set(values), key=str):
            print(f"  {field:<24}{value!s:<36}{values.count(value)}/{TRIALS}")
```

`asyncio_cancel.py`는 NOCA 없이 같은 문제를 재현하고 고칩니다. 내용은 뒤에서 설명합니다.

```python
import asyncio
import os
import signal

from lab import alive, events, wait_until


async def run_before(*command):
    process = await asyncio.create_subprocess_exec(*command)
    return await process.wait()


async def run_leader_only(*command):
    process = await asyncio.create_subprocess_exec(*command)
    try:
        return await process.wait()
    except asyncio.CancelledError:
        process.terminate()
        await process.wait()
        raise


def send(group, signum):
    """Signal a process group. Return False when no member is left."""
    try:
        os.killpg(group, signum)
        return True
    except ProcessLookupError:
        return False


async def group_gone(group, seconds):
    deadline = asyncio.get_running_loop().time() + seconds
    while send(group, 0):
        if asyncio.get_running_loop().time() > deadline:
            return False
        await asyncio.sleep(0.05)
    return True


async def stop_group(process, grace):
    send(process.pid, signal.SIGTERM)
    if not await group_gone(process.pid, grace):
        send(process.pid, signal.SIGKILL)
        if not await group_gone(process.pid, 5):
            raise RuntimeError(f"process group {process.pid} is still alive")
    await process.wait()


async def run_after(*command, grace=1.0):
    process = await asyncio.create_subprocess_exec(*command, start_new_session=True)
    try:
        return await process.wait()
    except asyncio.CancelledError:
        cleanup = asyncio.create_task(stop_group(process, grace))
        while not cleanup.done():
            try:
                await asyncio.shield(cleanup)
            except asyncio.CancelledError:
                pass  # A second cancel must not interrupt the cleanup.
        cleanup.result()
        raise


async def check(name, runner, tag, *command, cancels=1):
    task = asyncio.create_task(runner(*command))
    await asyncio.to_thread(wait_until, lambda: events(tag))
    before = asyncio.get_running_loop().time()
    for _ in range(cancels):
        task.cancel()
        await asyncio.wait([task], timeout=0.3)
    await asyncio.wait([task])
    took = asyncio.get_running_loop().time() - before
    left = len(alive(tag))
    await asyncio.to_thread(wait_until, lambda: not alive(tag))
    print(f"{name:<24}cancelled={task.cancelled()} took={took:.1f}s "
          f"alive={left} done_later={'done' in events(tag)}")


async def main():
    job = ("bash", "/lab/job.sh")
    await asyncio.gather(
        check("before", run_before, "before", *job, "before", "3"),
        check("leader only", run_leader_only, "leader", *job, "leader", "3"),
        check("group", run_after, "group", *job, "group", "3"),
        check("group, ignores TERM", run_after, "stubborn", *job, "stubborn", "3", "ignore-term"),
        check("group, cancelled twice", run_after, "twice", *job, "twice", "3", "ignore-term", cancels=2),
        check("group, setsid child", run_after, "escaped",
              "bash", "-c", "setsid bash /lab/job.sh escaped 3 & wait"),
    )


asyncio.run(main())
```

이미지를 빌드하고, 격리 옵션을 모은 `lab` 함수로 실행합니다. `--init`은 부모를 잃은 프로세스가 끝났을 때 이를 거둬 주는 작은 init을 넣습니다.

```sh
docker build -t noca-cancel-lab:0.0.1 .
lab() {
  docker run --rm --init --network none --cap-drop ALL \
    --security-opt no-new-privileges --pids-limit 512 --memory 1g "$@"
}
lab noca-cancel-lab:0.0.1 python noca_cancel.py
```

## 결과: 취소, 재시도, 타임아웃, 서버 종료

첫 번째와 세 번째 상황의 실제 출력입니다.

```text
cancel: 10 trials
  http                    200                                 10/10
  status                  cancelled                           10/10
  alive_after             True                                10/10
  done_at_cancel          False                               10/10
  done_later              True                                10/10
  completed_at_too_early  True                                10/10

cancel_retry: 10 trials
  status                  cancelled                           10/10
  both_done               True                                10/10
  overlap                 False                               10/10
  old_output_in_retry     True                                10/10
```

`completed_at_too_early`는 API가 기록한 완료 시각이 실제 완료보다 빨랐다는 뜻입니다. 다섯 상황을 모으면 다음과 같습니다. 상황마다 10회의 결과가 모두 같았습니다.

| 상황 | API 응답 | 응답 직후 프로세스 | 이전 작업 | 재시도와 겹침 |
| --- | --- | --- | --- | --- |
| 실행 중 취소 | 200, `cancelled` | 살아 있음 | 끝까지 완료 | - |
| 대기 중 취소 | 200, `cancelled` | 시작 안 함 | 실행 안 됨 | - |
| 취소 후 재시도 | `cancelled` | - | 완료, 재시도도 완료 | 겹치지 않음 |
| 타임아웃 후 재시도 | `failed` | 살아 있음 | 완료, 재시도도 완료 | **겹침** |
| 서버에 SIGTERM | 서버 종료 | 살아 있음 | 끝까지 완료 | - |

**취소 기록만으로는 실행 여부를 알 수 없습니다.** 앞 명령에 막혀 시작도 못 한 작업을 취소하면 정말로 실행되지 않습니다. 그런데 이 작업도 취소 전에는 `running`이었고, 취소 뒤의 응답 코드와 상태는 실행 중이던 작업과 같았습니다.

**취소 후 재시도는 겹치지 않았지만 중복됐습니다.** 컨트롤러에서는 모든 명령이 bash 하나를 함께 씁니다. 취소하면 Python 쪽 잠금만 풀리고 bash는 이전 명령에 묶여 있으므로, 재시도 명령은 그 뒤에서 기다립니다. 이전 작업의 출력도 재시도 결과에 섞였습니다(`old_output_in_retry`). 에이전트가 이 출력을 읽으면 무엇이 끝났는지 잘못 판단할 수 있습니다.

**타임아웃 후 재시도는 정말로 함께 돌았습니다.** 타임아웃이 나면 컨트롤러는 bash를 종료하고 다음 명령에서 새 bash를 띄웁니다. 하지만 bash의 자식인 `job.sh`는 살아남습니다. 새 bash는 기다릴 이유가 없으므로, 이전 작업이 아직 돌고 있으면 두 작업이 동시에 실행됩니다. 소스를 보면 컨트롤러는 이전 셸의 출력이 닫히기를 최대 2초 기다린 뒤 타임아웃을 알립니다. 4초짜리 작업은 그 뒤에도 돌고 있어 겹쳤고, 2.5초로 줄인 작업은 그사이 끝나 10회 모두 겹치지 않았습니다. 그래도 두 번 완료된 것은 같습니다. 셸 종료가 프로세스 트리 전체의 종료를 보장하지 않는다는 점도 문서에 있습니다.

**서버를 꺼도 작업은 남았습니다.** 세션만 닫는 API가 없어 서버 프로세스에 SIGTERM을 보냈습니다. 서버가 끝난 뒤에도 `job.sh`는 작업을 마쳤습니다. 컨테이너 자체를 멈추면 안의 프로세스도 함께 끝나므로 이 결과와는 다릅니다.

## asyncio로 줄여 보면

이 문제는 NOCA만의 것이 아닙니다. `asyncio_cancel.py`의 `run_before`는 외부 명령을 띄우고 `wait()`로 기다립니다. 이 작업을 취소하면 기다리는 일만 멈추고 외부 명령은 그대로 돕니다.

고친 `run_after`는 명령을 새 세션에서 시작해 별도의 프로세스 그룹으로 묶습니다. 취소되면 그룹 전체에 신호를 보내고, 그룹이 사라진 것을 확인한 뒤에야 취소를 끝냅니다.

![작업이 취소되면 프로세스 그룹에 SIGTERM을 보낸다. 1초 안에 모두 끝나면 취소 완료다. 남아 있으면 그룹에 SIGKILL을 보내고, 5초 안에 모두 끝나면 취소 완료다. 그래도 남아 있으면 RuntimeError를 내고 재시도하지 않는다.](/assets/img/architecture/2026-12-23-noca-cancel-process-stop-ko.svg)

그림은 `run_after`가 취소됐을 때의 흐름입니다. 정상 종료하면 종료 코드를 바로 반환합니다.

```sh
lab noca-cancel-lab:0.0.1 python asyncio_cancel.py
```

실제 출력에서 `job.sh`가 찍은 줄은 빼고, 읽기 쉽게 순서를 맞췄습니다. `alive`는 취소가 끝난 직후 남아 있던 프로세스 수입니다.

```text
before                  cancelled=True took=0.0s alive=3 done_later=True
leader only             cancelled=True took=0.0s alive=2 done_later=True
group                   cancelled=True took=0.1s alive=0 done_later=False
group, ignores TERM     cancelled=True took=1.1s alive=0 done_later=False
group, cancelled twice  cancelled=True took=1.1s alive=0 done_later=False
group, setsid child     cancelled=True took=0.1s alive=3 done_later=True
```

- **`before`**: 취소는 즉시 끝났지만 프로세스 3개가 남아 작업을 마쳤습니다.
- **`leader only`**: 직접 띄운 프로세스에만 `terminate()`를 부르면 자식이 남아 작업을 마칩니다.
- **`group`**: 자식까지 모두 끝났고 완료 기록도 남지 않았습니다.
- **`group, ignores TERM`**: SIGTERM을 무시하는 작업은 유예 시간 1초 뒤 SIGKILL로 끝났습니다.
- **`group, cancelled twice`**: 정리하는 동안 한 번 더 취소해도 정리를 끝까지 마쳤습니다. 정리를 별도 작업으로 떼어 `shield`로 보호하지 않으면 두 번째 취소가 SIGKILL 단계를 건너뛰게 할 수 있습니다.
- **`group, setsid child`**: 자식이 `setsid`로 새 세션을 만들면 그룹을 벗어나 살아남습니다. 그룹에 보내는 신호의 한계입니다.

마지막 경우까지 막으려면 작업마다 컨테이너를 따로 두고 컨테이너째 없애는 식의 더 강한 격리가 필요합니다. 이 구성은 시험하지 않았습니다.

`--init` 없이 실행하면 `group`도 `RuntimeError`로 끝났습니다. 자식은 이미 죽었지만 거둬 줄 부모가 없어 좀비로 남았고, 그룹이 아직 있는 것으로 보였기 때문입니다. 컨테이너에서 이런 코드를 쓴다면 PID 1이 고아 프로세스를 거두는지 확인하세요.

## Java에서는 `isDone()`도 믿을 수 없다

`Future.cancel(true)`도 기다리는 스레드를 인터럽트할 뿐, `ProcessBuilder`로 띄운 프로세스를 끝내지 않습니다. 고친 버전은 인터럽트를 받으면 자식 목록을 먼저 확보하고, 모두 종료한 뒤 `stopped`로 알립니다. `CancelDemo.java`로 저장합니다.

```java
import java.nio.file.*;
import java.util.List;
import java.util.concurrent.*;
import java.util.stream.Stream;

public class CancelDemo {
    static Process start(Path marker, String trap) throws Exception {
        String work = trap + "(sleep 3; echo done > " + marker + "); true";
        return new ProcessBuilder("sh", "-c", work).start();
    }

    static List<ProcessHandle> tree(Process root) {
        return Stream.concat(Stream.of(root.toHandle()), root.descendants()).toList();
    }

    static boolean gone(List<ProcessHandle> tree, long millis) throws InterruptedException {
        long deadline = System.nanoTime() + millis * 1_000_000;
        while (tree.stream().anyMatch(ProcessHandle::isAlive)) {
            if (System.nanoTime() > deadline) return false;
            Thread.sleep(50);
        }
        return true;
    }

    static void stop(Process root) throws InterruptedException {
        List<ProcessHandle> tree = tree(root); // Read it before the parent dies.
        tree.forEach(ProcessHandle::destroy);
        if (gone(tree, 1000)) return;
        tree.forEach(ProcessHandle::destroyForcibly);
        if (!gone(tree, 5000)) throw new IllegalStateException("still alive: " + tree);
    }

    static void check(String name, boolean fixed, String trap) throws Exception {
        Path marker = Files.createTempDirectory("cancel").resolve("done.txt");
        var started = new CompletableFuture<Process>();
        var stopped = new CompletableFuture<Void>();
        try (var pool = Executors.newSingleThreadExecutor()) {
            Future<Integer> job = pool.submit(() -> {
                Process process = start(marker, trap);
                started.complete(process);
                try {
                    return process.waitFor();
                } catch (InterruptedException e) {
                    try {
                        if (fixed) stop(process);
                        stopped.complete(null);
                    } catch (Exception failure) {
                        stopped.completeExceptionally(failure);
                    }
                    throw e;
                }
            });
            Process process = started.get();
            Thread.sleep(300);
            List<ProcessHandle> tree = tree(process);
            job.cancel(true);
            boolean isDone = job.isDone();
            long atCancel = tree.stream().filter(ProcessHandle::isAlive).count();
            stopped.get(10, TimeUnit.SECONDS);
            long atStopped = tree.stream().filter(ProcessHandle::isAlive).count();
            Thread.sleep(3500);
            System.out.printf("%-20s isDone=%s aliveAtCancel=%d aliveAtStopped=%d doneLater=%s%n",
                    name, isDone, atCancel, atStopped, Files.exists(marker));
        }
    }

    public static void main(String[] args) throws Exception {
        if (!Files.exists(Path.of("/.dockerenv"))) throw new IllegalStateException("Run this only inside a container");
        check("before", false, "");
        check("after", true, "");
        check("after, ignores TERM", true, "trap '' TERM; ");
    }
}
```

```sh
docker pull eclipse-temurin:21-jdk-jammy
lab -i --user nobody eclipse-temurin:21-jdk-jammy \
  sh -c 'cat > /tmp/CancelDemo.java && java /tmp/CancelDemo.java' < CancelDemo.java
```

```text
before               isDone=true aliveAtCancel=3 aliveAtStopped=3 doneLater=true
after                isDone=true aliveAtCancel=3 aliveAtStopped=0 doneLater=false
after, ignores TERM  isDone=true aliveAtCancel=3 aliveAtStopped=0 doneLater=false
```

고친 뒤에도 `cancel(true)` 직후에는 `isDone=true`이면서 프로세스 3개가 살아 있었습니다. `Future`는 정리 코드가 끝나기를 기다리지 않기 때문입니다. `aliveAtCancel`은 다른 스레드가 정리를 시작한 상태에서 세므로 실행할 때마다 달라질 수 있습니다. **재시도는 `isDone()`이 아니라 종료를 확인한 `stopped` 신호 뒤에 해야 합니다.** Spring에서 `Future`를 직접 다룰 때도 이 차이를 확인하세요. Spring의 비동기 기능 자체는 시험하지 않았습니다.

Java 표준 API에는 프로세스 그룹에 신호를 보내는 기능이 없어 `descendants()`로 자손을 찾았습니다. 목록을 읽은 뒤에 생긴 프로세스는 놓칠 수 있습니다.

## 자신의 에이전트 도구에 적용할 점검표

1. **취소 요청과 종료를 다른 상태로 둡니다.** 예를 들어 `cancel_requested`, `terminated`, `unknown`으로 나누고, 종료를 확인하기 전에는 완료 시각을 적지 않습니다.
2. **종료를 확인한 뒤에만 재시도합니다.** 확인하지 못했다면 `unknown`으로 남기고 자동 재시도를 멈춥니다.
3. **취소, 타임아웃, 서버 종료를 따로 시험합니다.** 이번 실습에서도 취소와 타임아웃의 결과가 달랐습니다. API 응답만 보지 말고 프로세스와 결과물을 함께 확인하세요.
4. **자식과 SIGTERM을 무시하는 작업을 시험에 넣습니다.** 프로세스 하나로 끝나는 명령만 시험하면 `leader only` 같은 구현도 통과할 수 있습니다.
5. **작업에 멱등성 키를 둡니다.** 종료를 확인해도 그전에 끝난 결제나 메시지 발송은 되돌아가지 않습니다. 재시도에 같은 키를 쓰고, 결과를 저장하는 쪽에서 중복을 거르세요. 구현 예는 [Kafka 주문 이벤트 중복 처리와 컨슈머 멱등성 실습](/ko/posts/2026-12-19-kafka-idempotent-consumer/)에 있습니다.

NOCA를 그대로 쓴다면 취소한 작업의 프로세스와 결과를 직접 확인한 뒤 다음 명령을 보내야 합니다. 문서도 셸을 멈추거나 바꿔야 할 때는 서비스를 관리하는 프로세스 관리자와 대상 쪽 프로세스 확인을 쓰라고 안내합니다.

실습이 끝나면 이미지를 지웁니다. 컨테이너는 `--rm` 때문에 이미 삭제됐습니다. 다른 곳에서 Temurin 이미지를 쓰고 있다면 두 번째 명령은 건너뛰세요.

```sh
docker image rm noca-cancel-lab:0.0.1
docker image rm eclipse-temurin:21-jdk-jammy
```

Windows의 PowerShell 경로, macOS에서 직접 실행한 컨트롤러, NOCA CLI와 VM을 거치는 전체 구성, 실제 모델이 취소 뒤 재시도하는 빈도는 확인하지 않았습니다.
