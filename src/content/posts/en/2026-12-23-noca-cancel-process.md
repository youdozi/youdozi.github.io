---
{
  "language": "en",
  "translationKey": "2026-12-23-noca-cancel-process",
  "routeSlug": "2026-12-23-noca-cancel-process",
  "title": "Cancelled, but the Process Is Still Running: Testing Agent Job Cancellation with NOCA's Terminal API",
  "description": "Measure what survives a cancel, retry, or timeout in NVIDIA NOCA v0.0.1's terminal API, 10 trials each in Docker. Then reproduce the problem in Python asyncio and Java and fix it with a cancel that confirms the exit.",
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
  "reviewScope": "Ran cancel, retry, timeout, and server shutdown 10 times each on the NOCA v0.0.1 terminal controller, and cancel, retry, and timeout 10 times each on v0.0.2, with Docker 24.0.5 on macOS 27.2.1 (Apple M2). Also ran the Python 3.12.16 and Java 21.0.13.1 examples in containers. Windows, the full NOCA setup, and real models were not tested.",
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

You cancelled a command that an AI agent was running, and the API answered `cancelled`. Is it safe to retry right away? I tried this 10 times against the terminal controller in NVIDIA NOCA v0.0.1. **All 10 times, the process was still alive after the cancel response and went on to finish its work.** Retrying immediately made the same job complete twice.

Whether the two commands overlapped depended on the path. After a cancel, the retry waited for the earlier command to finish. After a timeout, the retry ran at the same time as the earlier command, which had not finished yet.

This article reproduces those results in a disposable container, reduces the problem to Python asyncio and Java, and fixes it with a cancel that confirms the process exit. I ran everything on December 23, 2026, with Docker 24.0.5 on macOS 27.2.1 (Apple M2). Anything I checked only in documentation or source is marked as such.

## This limit is already documented

NOCA is an experimental research tool from NVIDIA that lets agents operate a computer. Its terminal controller is a server that accepts shell commands over an HTTPS API and runs them. It can run on its own, without a model or a VM.

The results below are not a newly found vulnerability. The [terminal documentation](https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/docs/terminal.md#timeouts-and-cancellation) says that `DELETE /operation/{operation_id}` cancels the Python background task and does not explicitly kill the shell command. It also tells you to inspect process state separately before issuing dependent work. [Issue #72](https://github.com/NVIDIA/NOCA/issues/72) reports 12 reproductions in 12 attempts on Linux and asks for the API response to show this difference. When I checked on December 23, it was open and a maintainer had replied that they were investigating.

v0.0.2 came out the same day, but its `terminal_controller` folder is identical to the one in v0.0.1. I also ran the cancel, retry-after-cancel, and retry-after-timeout cases below 10 times each on v0.0.2 and got the same results.

## Before you run it: keep it off your host

**The terminal controller runs whatever command it receives with the permissions of the account that started it. Do not run the code below directly on your host.** The source runner binds to `0.0.0.0` by default, so other machines can reach it. This lab follows these rules:

- The server and client run in the same disposable container, and the server binds only to `127.0.0.1`.
- Everything runs as a regular user, with networking disabled once the images are ready.
- No host folder, home directory, Docker socket, or credential is attached, and no port is published. Do not add `-v`, `--mount`, or `-p` to the commands.
- The token and certificate are created inside the container on every run and discarded with it.

This is the flow to check when retrying after a cancel:

![When the DELETE request returns 200, the API operation record changes to cancelled and completed_at is set. But job.sh, a child of the shared bash, receives no signal and keeps running. Retrying the same job is accepted as a new job and waits in the shell. After the first job records done, the retry records done too, so the same job completes twice.](/assets/img/architecture/2026-12-23-noca-cancel-process-en.svg)

## Build the lab image

The commands assume bash or zsh on macOS or Linux. Create an empty folder and save the following five files in it.

The `Dockerfile` pins the v0.0.1 commit and installs only the files and packages the terminal controller needs. It does not use the repository's shared `requirements.txt`, which includes packages this lab has no use for, such as Playwright.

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

`job.sh` is the job to cancel. It records its start and completion in a ledger file and does the actual work in a child process. It stands in for work you would not want to run twice, such as processing an order or deploying.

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

`lab.py` reads the ledger and `/proc` directly instead of going through the API, so the cancel response and the real state can be checked separately.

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

`noca_cancel.py` starts a fresh controller for every trial and runs five scenarios 10 times each.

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

`asyncio_cancel.py` reproduces and fixes the same problem without NOCA. It is explained later.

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

Build the image and run it through the `lab` function, which collects the isolation options. `--init` adds a small init process that reaps processes whose parent is gone.

```sh
docker build -t noca-cancel-lab:0.0.1 .
lab() {
  docker run --rm --init --network none --cap-drop ALL \
    --security-opt no-new-privileges --pids-limit 512 --memory 1g "$@"
}
lab noca-cancel-lab:0.0.1 python noca_cancel.py
```

## Results: cancel, retry, timeout, and server shutdown

This is the actual output for the first and third scenarios:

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

`completed_at_too_early` means the completion time recorded by the API was earlier than the real completion. The table covers all five scenarios. Within each scenario, all 10 trials gave the same result.

| Scenario | API response | Process right after | Earlier job | Overlap with retry |
| --- | --- | --- | --- | --- |
| Cancel while running | 200, `cancelled` | Alive | Completed | - |
| Cancel while queued | 200, `cancelled` | Never started | Did not run | - |
| Retry after cancel | `cancelled` | - | Completed, and so did the retry | None |
| Retry after timeout | `failed` | Alive | Completed, and so did the retry | **Overlapped** |
| SIGTERM to the server | Server exits | Alive | Completed | - |

**A cancelled record does not tell you whether the command ran.** If you cancel a job that is still stuck behind another command, it really never runs. Yet that job also showed `running` before the cancel, and the response code and status afterwards were the same as for a job that was executing.

**Retrying after a cancel did not overlap, but it did duplicate the work.** The controller has every command share one bash process. A cancel releases only the lock on the Python side. Bash is still busy with the earlier command, so the retry waits behind it. The earlier job's output also ended up in the retry's result (`old_output_in_retry`). An agent reading that output could draw the wrong conclusion about what finished.

**After a timeout, both jobs really did run at once.** On a timeout, the controller terminates bash and starts a new one for the next command. But `job.sh`, a child of the old bash, survives. The new bash has nothing to wait for, so if the earlier job is still running, the two run concurrently. According to the source, the controller waits up to 2 seconds for the old shell's output to close before it reports the timeout. The 4-second job was still running after that, so it overlapped. When I shortened the job to 2.5 seconds, it finished within that window and none of 10 trials overlapped. The job still completed twice. The documentation also notes that terminating the shell does not guarantee that the whole process tree ends.

**The job outlived the server.** There is no API that closes just the session, so I sent SIGTERM to the server process. `job.sh` still finished its work after the server had exited. Stopping the container itself is different, because the processes inside it end too.

## The same problem in plain asyncio

This is not unique to NOCA. `run_before` in `asyncio_cancel.py` starts an external command and waits for it with `wait()`. Cancelling that task stops only the waiting. The external command keeps running.

The fixed `run_after` starts the command in a new session, which gives it its own process group. On cancellation, it signals the whole group and finishes cancelling only after confirming that the group is gone.

![When the task is cancelled, SIGTERM is sent to the process group. If every process is gone within 1 second, the cancel is complete. Otherwise SIGKILL is sent to the group, and if every process is gone within 5 seconds, the cancel is complete. If any remain, RuntimeError is raised and the job is not retried.](/assets/img/architecture/2026-12-23-noca-cancel-process-stop-en.svg)

The diagram shows what `run_after` does when it is cancelled. If the command ends normally, it returns the exit code right away.

```sh
lab noca-cancel-lab:0.0.1 python asyncio_cancel.py
```

This is the actual output, with the lines printed by `job.sh` removed and the rest reordered for reading. `alive` is the number of processes left right after the cancel finished.

```text
before                  cancelled=True took=0.0s alive=3 done_later=True
leader only             cancelled=True took=0.0s alive=2 done_later=True
group                   cancelled=True took=0.1s alive=0 done_later=False
group, ignores TERM     cancelled=True took=1.1s alive=0 done_later=False
group, cancelled twice  cancelled=True took=1.1s alive=0 done_later=False
group, setsid child     cancelled=True took=0.1s alive=3 done_later=True
```

- **`before`**: The cancel finished immediately, but three processes remained and completed the work.
- **`leader only`**: Calling `terminate()` only on the process you started leaves its children to finish the work.
- **`group`**: Every process ended, children included, and no completion was recorded.
- **`group, ignores TERM`**: A job that ignores SIGTERM was ended by SIGKILL after the 1-second grace period.
- **`group, cancelled twice`**: A second cancel during cleanup did not stop the cleanup. Without a separate cleanup task protected by `shield`, a second cancel can skip the SIGKILL step.
- **`group, setsid child`**: A child that creates a new session with `setsid` leaves the group and survives. This is the limit of signalling a group.

Covering that last case takes stronger isolation, such as giving each job its own container and removing the whole container. I did not test that setup.

Without `--init`, even `group` ended in `RuntimeError`. The children were already dead, but with no parent to reap them they stayed as zombies, so the group still appeared to exist. If you use code like this in a container, check that PID 1 reaps orphaned processes.

## In Java, `isDone()` is not enough either

`Future.cancel(true)` also only interrupts the waiting thread. It does not end a process started with `ProcessBuilder`. The fixed version responds to the interrupt by capturing the list of children first, ending all of them, and then signalling through `stopped`. Save it as `CancelDemo.java`.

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

Even in the fixed version, `isDone=true` while three processes were still alive right after `cancel(true)`. A `Future` does not wait for the cleanup code to finish. `aliveAtCancel` is counted while the other thread is already cleaning up, so it can vary between runs. **Retry only after the `stopped` signal that confirms the exit, not after `isDone()`.** Check for the same gap if you handle a `Future` directly in Spring. I did not test Spring's own async features.

The standard Java API cannot signal a process group, so this code finds descendants with `descendants()`. It can miss processes created after the list is read.

## A checklist for your own agent tools

1. **Keep the cancel request and the exit as separate states.** For example, use `cancel_requested`, `terminated`, and `unknown`, and do not record a completion time until the exit is confirmed.
2. **Retry only after confirming the exit.** If you cannot confirm it, leave the state as `unknown` and stop automatic retries.
3. **Test cancel, timeout, and server shutdown separately.** Cancel and timeout behaved differently in this lab. Look at the processes and their results, not only at the API response.
4. **Include children and jobs that ignore SIGTERM in your tests.** If you test only single-process commands, an implementation like `leader only` can pass.
5. **Give each job an idempotency key.** Confirming the exit does not undo a payment or message that already went out. Reuse the key on retry, and filter duplicates where the result is stored. [Kafka duplicate order events: a consumer idempotency lab](/en/posts/2026-12-19-kafka-idempotent-consumer/) shows one implementation.

If you use NOCA as it is, check the cancelled job's processes and results yourself before sending the next command. The documentation gives similar advice: when the shell must be stopped or replaced, use the process manager that owns the service and inspect processes on the target.

When you are done, remove the images. The containers are already gone because of `--rm`. Skip the second command if you use the Temurin image elsewhere.

```sh
docker image rm noca-cancel-lab:0.0.1
docker image rm eclipse-temurin:21-jdk-jammy
```

I did not test the PowerShell path on Windows, a controller running directly on macOS, the full setup through the NOCA CLI and a VM, or how often a real model retries after a cancel.
