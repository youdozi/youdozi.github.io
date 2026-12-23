---
{
  "language": "zh-CN",
  "translationKey": "2026-12-23-noca-cancel-process",
  "routeSlug": "2026-12-23-noca-cancel-process",
  "title": "显示已取消，进程却还活着：用 NOCA 终端 API 看智能体任务取消的陷阱",
  "description": "在 Docker 中对 NVIDIA NOCA v0.0.1 的终端 API 各做 10 次测试，看取消、重试和超时后进程是否残留。再用 Python asyncio 和 Java 重现问题，改成会确认进程退出的取消方式。",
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
  "reviewScope": "在 macOS 27.2.1（Apple M2）的 Docker 24.0.5 上，对 NOCA v0.0.1 终端控制器的取消、重试、超时和服务器关闭各执行 10 次，对 v0.0.2 的取消、重试和超时各执行 10 次，并在容器中运行了 Python 3.12.16 和 Java 21.0.13.1 示例。未测试 Windows、完整的 NOCA 配置和真实模型。",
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

取消了 AI 智能体正在执行的命令，也收到了 `cancelled` 响应，可以马上重试吗？我用 NVIDIA NOCA v0.0.1 的终端控制器试了 10 次，**10 次收到取消响应后，进程都还活着，并且把任务执行到了最后。** 如果立即重试，同一个任务就会完成两次。

两条命令是否同时运行，取决于走的是哪条路径。取消后的重试会等前一条命令结束再执行，而超时后的重试会与尚未结束的前一条命令同时运行。

本文在一次性容器中重现这些结果，再用 Python asyncio 和 Java 写出最小复现，最后改成会确认进程退出的取消方式。所有结果都是 2026 年 12 月 23 日在 macOS 27.2.1（Apple M2）的 Docker 24.0.5 上实际运行得到的。仅通过文档或源码确认的内容会另行说明。

## 文档已经写明的限制

NOCA 是 NVIDIA 推出的实验性研究工具，让智能体能够操作计算机。终端控制器是其中的一个服务器，通过 HTTPS API 接收并执行 shell 命令，不需要模型或虚拟机也能单独运行。

下面的结果并不是新发现的漏洞。[终端文档](https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/docs/terminal.md#timeouts-and-cancellation)说明，`DELETE /operation/{operation_id}` 只取消 Python 后台任务，不会明确终止 shell 命令，并提示在执行后续工作前另行检查进程状态。[Issue #72](https://github.com/NVIDIA/NOCA/issues/72) 报告在 Linux 上 12 次全部重现，并希望 API 响应也能体现这种区别。12 月 23 日查看时，该 issue 仍处于打开状态，维护者回复正在调查。

v0.0.2 在同一天发布，但其中的 `terminal_controller` 目录与 v0.0.1 完全相同。我在 v0.0.2 上也把后文的取消、取消后重试和超时后重试各执行了 10 次，结果相同。

## 运行前注意：不要在宿主机上执行

**终端控制器会以启动账户的权限，原样执行收到的命令。请勿在宿主机上直接运行下面的代码。** 从源码启动时默认绑定 `0.0.0.0`，其他设备也能连接。本实验遵守以下条件：

- 服务器和客户端在同一个一次性容器中运行，服务器只绑定 `127.0.0.1`。
- 以普通用户运行，镜像准备好之后断开网络。
- 不挂载宿主机目录、主目录、Docker 套接字或凭据，也不公开端口。请勿在命令中添加 `-v`、`--mount` 或 `-p`。
- 令牌和证书每次运行时在容器内重新生成，并随容器一起丢弃。

取消后重试时要验证的流程如下。

![DELETE 请求返回 200 后，API 的操作记录变为 cancelled，completed_at 也已写入。但 job.sh 作为共享 bash 的子进程没有收到任何信号，继续运行。重试同一任务会作为新操作受理，并在 shell 中排队。前一个任务记录 done 之后，重试也记录 done，同一任务完成了两次。](/assets/img/architecture/2026-12-23-noca-cancel-process-zh-CN.svg)

## 构建实验镜像

命令以 macOS 或 Linux 上的 bash、zsh 为准。新建一个空文件夹，保存以下五个文件。

`Dockerfile` 固定 v0.0.1 的提交，只安装终端控制器需要的文件和软件包。仓库公用的 `requirements.txt` 还包含 Playwright 等本实验用不到的软件包，因此没有使用。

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

`job.sh` 是要取消的任务。它把开始和完成写入账本文件，实际工作在子进程中进行，用来代表处理订单、部署等不应重复执行的任务。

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

`lab.py` 不经过 API，直接读取账本和 `/proc`，以便分别确认取消响应和实际状态。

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

`noca_cancel.py` 每次都启动新的控制器，把五种情形各测试 10 次。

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

`asyncio_cancel.py` 不依赖 NOCA，重现并修复同一个问题，具体内容后面再说明。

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

构建镜像，然后通过汇集了隔离选项的 `lab` 函数运行。`--init` 会加入一个小型 init 进程，负责回收失去父进程的已退出进程。

```sh
docker build -t noca-cancel-lab:0.0.1 .
lab() {
  docker run --rm --init --network none --cap-drop ALL \
    --security-opt no-new-privileges --pids-limit 512 --memory 1g "$@"
}
lab noca-cancel-lab:0.0.1 python noca_cancel.py
```

## 结果：取消、重试、超时与服务器关闭

以下是第一种和第三种情形的实际输出。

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

`completed_at_too_early` 表示 API 记录的完成时间早于实际完成时间。五种情形汇总如下，每种情形的 10 次结果都一致。

| 情形 | API 响应 | 响应后的进程 | 前一个任务 | 与重试重叠 |
| --- | --- | --- | --- | --- |
| 运行中取消 | 200，`cancelled` | 存活 | 执行到完成 | - |
| 排队中取消 | 200，`cancelled` | 未启动 | 没有执行 | - |
| 取消后重试 | `cancelled` | - | 完成，重试也完成 | 不重叠 |
| 超时后重试 | `failed` | 存活 | 完成，重试也完成 | **重叠** |
| 向服务器发送 SIGTERM | 服务器退出 | 存活 | 执行到完成 | - |

**只看取消记录，无法判断命令是否执行过。** 如果取消的是被前一条命令挡住、尚未启动的任务，它确实不会执行。但这个任务在取消前同样显示 `running`，取消后的响应码和状态也与正在执行的任务相同。

**取消后重试没有重叠，却造成了重复。** 控制器让所有命令共用一个 bash。取消只会释放 Python 一侧的锁，bash 仍在执行前一条命令，所以重试的命令要排在后面等待。前一个任务的输出也混进了重试结果（`old_output_in_retry`）。智能体读到这样的输出，可能会误判到底是哪个任务完成了。

**超时后重试，两个任务真的同时运行。** 超时后，控制器会终止 bash，并在执行下一条命令时启动新的 bash。但原 bash 的子进程 `job.sh` 仍然存活。新的 bash 前面没有排队的命令，因此只要前一个任务还在运行，两个任务就会同时运行。从源码看，控制器会先等待旧 shell 的输出关闭，最多 2 秒，然后才报告超时。4 秒的任务在那之后仍在运行，所以发生了重叠。把任务缩短到 2.5 秒后，它在这段时间内就结束了，10 次都没有重叠。不过任务同样完成了两次。文档也写明，终止 shell 并不保证整个进程树都会退出。

**关闭服务器后，任务仍在运行。** 由于没有只关闭会话的 API，我向服务器进程发送了 SIGTERM。服务器退出后，`job.sh` 仍然完成了任务。如果停止的是容器本身，其中的进程会一并结束，与这个结果不同。

## 只用 asyncio 重现

这个问题并非 NOCA 独有。`asyncio_cancel.py` 中的 `run_before` 启动外部命令，再用 `wait()` 等待。取消这个任务只会停止等待，外部命令照常运行。

修复后的 `run_after` 在新会话中启动命令，使其拥有独立的进程组。被取消时，它向整个进程组发送信号，确认进程组消失之后才结束取消流程。

![任务被取消时，向进程组发送 SIGTERM。如果 1 秒内全部退出，取消完成。如果仍有进程，则向进程组发送 SIGKILL，5 秒内全部退出则取消完成。如果还有进程残留，则抛出 RuntimeError，不进行重试。](/assets/img/architecture/2026-12-23-noca-cancel-process-stop-zh-CN.svg)

图中是 `run_after` 被取消时的流程。命令正常结束时，会直接返回退出码。

```sh
lab noca-cancel-lab:0.0.1 python asyncio_cancel.py
```

以下是实际输出，去掉了 `job.sh` 打印的行，并调整了顺序以便阅读。`alive` 是取消流程刚结束时剩余的进程数。

```text
before                  cancelled=True took=0.0s alive=3 done_later=True
leader only             cancelled=True took=0.0s alive=2 done_later=True
group                   cancelled=True took=0.1s alive=0 done_later=False
group, ignores TERM     cancelled=True took=1.1s alive=0 done_later=False
group, cancelled twice  cancelled=True took=1.1s alive=0 done_later=False
group, setsid child     cancelled=True took=0.1s alive=3 done_later=True
```

- **`before`**：取消立即结束，但有 3 个进程留下来完成了任务。
- **`leader only`**：只对直接启动的进程调用 `terminate()`，子进程会留下来完成任务。
- **`group`**：包括子进程在内全部退出，也没有留下完成记录。
- **`group, ignores TERM`**：忽略 SIGTERM 的任务在 1 秒宽限期后被 SIGKILL 终止。
- **`group, cancelled twice`**：清理过程中再次取消，清理仍会执行到底。如果不把清理放进单独的任务并用 `shield` 保护，第二次取消可能会跳过 SIGKILL 这一步。
- **`group, setsid child`**：子进程用 `setsid` 创建新会话后，会脱离进程组并存活下来。这是向进程组发送信号的局限。

要覆盖最后一种情况，需要更强的隔离，例如为每个任务分配单独的容器，并连同容器一起删除。本文没有测试这种配置。

不加 `--init` 运行时，`group` 也以 `RuntimeError` 结束。子进程其实已经退出，但没有父进程回收，于是成为僵尸进程，看起来进程组仍然存在。如果要在容器中使用这类代码，请确认 PID 1 会回收孤儿进程。

## 在 Java 中，`isDone()` 也不可靠

`Future.cancel(true)` 同样只是中断等待的线程，不会结束由 `ProcessBuilder` 启动的进程。修复后的版本收到中断后，先取得子进程列表，将其全部终止，再通过 `stopped` 发出通知。将代码保存为 `CancelDemo.java`。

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

即使修复之后，刚调用完 `cancel(true)` 时，也是 `isDone=true` 而 3 个进程仍然存活，因为 `Future` 不会等待清理代码结束。`aliveAtCancel` 是在另一个线程已经开始清理时统计的，每次运行可能不同。**重试应当在确认退出的 `stopped` 通知之后进行，而不是在 `isDone()` 之后。** 在 Spring 中直接使用 `Future` 时，也请检查这一差别。本文没有测试 Spring 自身的异步功能。

Java 标准 API 没有向进程组发送信号的功能，所以这里用 `descendants()` 查找后代进程。读取列表之后才创建的进程可能会被漏掉。

## 用于自己的智能体工具的检查清单

1. **把取消请求和实际退出设为不同的状态。** 例如分为 `cancel_requested`、`terminated` 和 `unknown`，在确认退出之前不记录完成时间。
2. **确认退出之后再重试。** 如果无法确认，就保留为 `unknown`，并停止自动重试。
3. **分别测试取消、超时和服务器关闭。** 在本实验中，取消与超时的结果也不相同。不要只看 API 响应，还要检查进程和产出。
4. **测试中要包含子进程和忽略 SIGTERM 的任务。** 如果只测试单进程命令，`leader only` 这样的实现也可能通过。
5. **为任务设置幂等键。** 即使确认进程已经退出，此前完成的付款或消息发送也不会撤销。重试时使用同一个键，并在保存结果的一侧过滤重复。实现示例见 [Kafka 订单事件重复处理与消费者幂等实战](/zh-CN/posts/2026-12-19-kafka-idempotent-consumer/)。

如果直接使用现有的 NOCA，请先自行确认被取消任务的进程和结果，再发送下一条命令。文档也建议，需要停止或更换 shell 时，应使用管理该服务的进程管理器，并在目标端检查进程。

实验结束后删除镜像。由于使用了 `--rm`，容器已经自动删除。如果其他地方还在使用 Temurin 镜像，请跳过第二条命令。

```sh
docker image rm noca-cancel-lab:0.0.1
docker image rm eclipse-temurin:21-jdk-jammy
```

Windows 的 PowerShell 路径、直接在 macOS 上运行的控制器、经由 NOCA CLI 和虚拟机的完整配置，以及真实模型在取消后重试的频率，本文均未验证。
