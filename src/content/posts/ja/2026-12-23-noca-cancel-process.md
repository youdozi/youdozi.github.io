---
{
  "language": "ja",
  "translationKey": "2026-12-23-noca-cancel-process",
  "routeSlug": "2026-12-23-noca-cancel-process",
  "title": "キャンセルしたのにプロセスは動いている：NOCA のターミナル API で見る、エージェント処理のキャンセルの落とし穴",
  "description": "NVIDIA NOCA v0.0.1 のターミナル API で、キャンセル・リトライ・タイムアウト後にプロセスが残るかを Docker 内で 10 回ずつ実測します。Python の asyncio と Java で再現し、終了を確認するキャンセルに直します。",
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
  "reviewScope": "macOS 27.2.1（Apple M2）の Docker 24.0.5 で、NOCA v0.0.1 のターミナルコントローラーのキャンセル・リトライ・タイムアウト・サーバー終了を 10 回ずつ、v0.0.2 のキャンセル・リトライ・タイムアウトを 10 回ずつ実行しました。Python 3.12.16 と Java 21.0.13.1 の例もコンテナで実行しました。Windows、NOCA の全体構成、実際のモデルは試していません。",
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

AI エージェントが実行したコマンドをキャンセルし、`cancelled` という応答が返ってきたら、すぐにリトライしてよいのでしょうか。NVIDIA NOCA v0.0.1 のターミナルコントローラーで 10 回試したところ、**キャンセル応答のあとも 10 回すべてでプロセスが生き残り、処理を最後まで終えました。** すぐにリトライすると、同じ処理が 2 回完了しました。

2 つのコマンドが重なって動くかどうかは、経路によって違いました。キャンセル後のリトライは先のコマンドが終わるのを待ってから実行され、タイムアウト後のリトライは、まだ終わっていない先のコマンドと同時に動きました。

この記事では、使い捨てコンテナでこの結果を再現します。続いて Python の asyncio と Java で問題を小さくし、プロセスの終了を確認するキャンセルに直します。結果は 2026 年 12 月 23 日に macOS 27.2.1（Apple M2）の Docker 24.0.5 で実際に実行したものです。ドキュメントやソースで確認しただけの内容は、その旨を書いています。

## すでにドキュメントに書かれている制限

NOCA は、エージェントにコンピューターを操作させるための、NVIDIA の実験的な研究ツールです。ターミナルコントローラーはその一部で、シェルコマンドを HTTPS API で受け取って実行するサーバーです。モデルや VM がなくても単独で動きます。

以下の結果は、新しく見つけた脆弱性ではありません。[ターミナルのドキュメント](https://github.com/NVIDIA/NOCA/blob/v0.0.1/controllers/docs/terminal.md#timeouts-and-cancellation)には、`DELETE /operation/{operation_id}` は Python のバックグラウンドタスクをキャンセルするだけで、シェルコマンドを明示的には終了しないと書かれています。後続の作業の前にプロセスの状態を別途確認するように、という案内もあります。[Issue #72](https://github.com/NVIDIA/NOCA/issues/72) は、Linux で 12 回中 12 回再現した結果を示し、この違いを API の応答にも表すよう求めています。12 月 23 日の確認時点ではオープンで、メンテナーが調査中と返信していました。

同じ日に v0.0.2 が公開されましたが、`terminal_controller` フォルダーは v0.0.1 と完全に同じでした。後述するキャンセル、キャンセル後のリトライ、タイムアウト後のリトライを v0.0.2 でも 10 回ずつ実行し、同じ結果になりました。

## 実行前の注意：ホストでは動かさない

**ターミナルコントローラーは、受け取ったコマンドを実行アカウントの権限でそのまま実行します。以下のコードをホストで直接実行しないでください。** ソースから起動した場合の既定のバインド先は `0.0.0.0` なので、ほかの端末からも接続できます。この実習は次の条件を守ります。

- サーバーとクライアントを同じ使い捨てコンテナで動かし、サーバーは `127.0.0.1` だけにバインドします。
- 一般ユーザーで実行し、イメージの準備が済んだらネットワークを切ります。
- ホストのフォルダー、ホーム、Docker ソケット、認証情報はつながず、ポートも公開しません。コマンドに `-v`、`--mount`、`-p` を追加しないでください。
- トークンと証明書は実行のたびにコンテナ内で作り、コンテナごと破棄します。

キャンセル後のリトライで確認する流れは次のとおりです。

![DELETE 要求が 200 を返すと、API の操作記録は cancelled に変わり completed_at も記録される。しかし共有 bash の子プロセスである job.sh にはシグナルが届かず、動き続ける。同じ処理をリトライすると新しい操作として受け付けられ、シェルで待機する。先の処理が done を記録したあとリトライも done を記録し、同じ処理が 2 回完了する。](/assets/img/architecture/2026-12-23-noca-cancel-process-ja.svg)

## 実習用イメージを作る

コマンドは macOS または Linux の bash・zsh を前提にしています。空のフォルダーを作り、次の 5 つのファイルを保存します。

`Dockerfile` は v0.0.1 のコミットを固定し、ターミナルコントローラーに必要なファイルとパッケージだけをインストールします。リポジトリ共通の `requirements.txt` には Playwright など、この実習に不要なパッケージも含まれるため使いません。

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

`job.sh` はキャンセル対象の処理です。開始と完了を台帳ファイルに書き、実際の仕事は子プロセスで行います。注文処理やデプロイのように、2 回実行されると困る処理の代わりです。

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

`lab.py` は API を通さず、台帳と `/proc` を直接読みます。キャンセルの応答と実際の状態を別々に確かめるためです。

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

`noca_cancel.py` は毎回新しいコントローラーを起動し、5 つの状況を 10 回ずつ試します。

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

`asyncio_cancel.py` は、NOCA を使わずに同じ問題を再現して直します。内容はあとで説明します。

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

イメージをビルドし、隔離オプションをまとめた `lab` 関数で実行します。`--init` は、親を失ったプロセスが終了したときに回収する小さな init を追加します。

```sh
docker build -t noca-cancel-lab:0.0.1 .
lab() {
  docker run --rm --init --network none --cap-drop ALL \
    --security-opt no-new-privileges --pids-limit 512 --memory 1g "$@"
}
lab noca-cancel-lab:0.0.1 python noca_cancel.py
```

## 結果：キャンセル、リトライ、タイムアウト、サーバー終了

1 番目と 3 番目の状況の実際の出力です。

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

`completed_at_too_early` は、API が記録した完了時刻が実際の完了より早かったことを示します。5 つの状況をまとめると次のようになります。どの状況でも、10 回の結果はすべて同じでした。

| 状況 | API の応答 | 応答直後のプロセス | 先の処理 | リトライとの重なり |
| --- | --- | --- | --- | --- |
| 実行中のキャンセル | 200、`cancelled` | 生存 | 最後まで完了 | - |
| 待機中のキャンセル | 200、`cancelled` | 開始していない | 実行されず | - |
| キャンセル後のリトライ | `cancelled` | - | 完了、リトライも完了 | 重ならない |
| タイムアウト後のリトライ | `failed` | 生存 | 完了、リトライも完了 | **重なる** |
| サーバーに SIGTERM | サーバー終了 | 生存 | 最後まで完了 | - |

**キャンセルの記録だけでは、実行されたかどうかは分かりません。** 前のコマンドに待たされて始まっていない処理をキャンセルすると、本当に実行されません。ところが、この処理もキャンセル前は `running` で、キャンセル後の応答コードと状態は実行中だった処理と同じでした。

**キャンセル後のリトライは、重ならなくても重複しました。** コントローラーは 1 つの bash をすべてのコマンドで共有します。キャンセルで解放されるのは Python 側のロックだけで、bash は先のコマンドを実行中です。そのため、リトライのコマンドはその後ろで待ちます。先の処理の出力もリトライの結果に混ざりました（`old_output_in_retry`）。エージェントがこの出力を読むと、何が終わったのかを誤って判断するおそれがあります。

**タイムアウト後のリトライは、本当に同時に動きました。** タイムアウトになると、コントローラーは bash を終了し、次のコマンドで新しい bash を起動します。しかし、元の bash の子である `job.sh` は生き残ります。新しい bash には待つ理由がないので、先の処理がまだ動いていれば 2 つの処理が同時に動きます。ソースによると、コントローラーは元のシェルの出力が閉じるのを最大 2 秒待ってからタイムアウトを知らせます。4 秒の処理はそのあとも動いていたため重なりました。2.5 秒に縮めた処理はその間に終わり、10 回とも重なりませんでした。それでも 2 回完了した点は同じです。シェルの終了がプロセスツリー全体の終了を保証しないことも、ドキュメントに書かれています。

**サーバーを止めても処理は残りました。** セッションだけを閉じる API はないため、サーバープロセスに SIGTERM を送りました。サーバーが終了したあとも、`job.sh` は処理を終えました。コンテナ自体を止めれば中のプロセスも一緒に終わるので、この結果とは異なります。

## asyncio だけで再現する

この問題は NOCA に限りません。`asyncio_cancel.py` の `run_before` は、外部コマンドを起動して `wait()` で待ちます。このタスクをキャンセルしても、止まるのは待つことだけで、外部コマンドは動き続けます。

直した `run_after` は、コマンドを新しいセッションで起動し、独立したプロセスグループにします。キャンセルされるとグループ全体にシグナルを送り、グループが消えたことを確認してからキャンセルを終えます。

![タスクがキャンセルされると、プロセスグループに SIGTERM を送る。1 秒以内にすべて終了すればキャンセル完了。残っていればグループに SIGKILL を送り、5 秒以内にすべて終了すればキャンセル完了。それでも残っていれば RuntimeError を発生させ、リトライしない。](/assets/img/architecture/2026-12-23-noca-cancel-process-stop-ja.svg)

図は `run_after` がキャンセルされたときの流れです。正常に終了した場合は、終了コードをすぐに返します。

```sh
lab noca-cancel-lab:0.0.1 python asyncio_cancel.py
```

実際の出力から `job.sh` が表示した行を除き、読みやすい順に並べました。`alive` は、キャンセルが終わった直後に残っていたプロセスの数です。

```text
before                  cancelled=True took=0.0s alive=3 done_later=True
leader only             cancelled=True took=0.0s alive=2 done_later=True
group                   cancelled=True took=0.1s alive=0 done_later=False
group, ignores TERM     cancelled=True took=1.1s alive=0 done_later=False
group, cancelled twice  cancelled=True took=1.1s alive=0 done_later=False
group, setsid child     cancelled=True took=0.1s alive=3 done_later=True
```

- **`before`**：キャンセルはすぐに終わりましたが、3 つのプロセスが残り、処理を終えました。
- **`leader only`**：直接起動したプロセスにだけ `terminate()` を呼ぶと、子が残って処理を終えます。
- **`group`**：子を含めてすべて終了し、完了の記録も残りませんでした。
- **`group, ignores TERM`**：SIGTERM を無視する処理は、1 秒の猶予のあと SIGKILL で終了しました。
- **`group, cancelled twice`**：後始末の途中でもう一度キャンセルしても、後始末は最後まで進みました。後始末を別のタスクに分けて `shield` で保護しないと、2 回目のキャンセルで SIGKILL の段階が飛ばされることがあります。
- **`group, setsid child`**：子が `setsid` で新しいセッションを作ると、グループを抜けて生き残ります。グループに送るシグナルの限界です。

最後のケースまで防ぐには、処理ごとにコンテナを分け、コンテナごと削除するような、より強い隔離が必要です。この構成は試していません。

`--init` を付けずに実行すると、`group` も `RuntimeError` で終わりました。子はすでに終了していましたが、回収する親がいないためゾンビとして残り、グループがまだあるように見えたからです。コンテナでこのようなコードを使う場合は、PID 1 が孤児プロセスを回収するか確認してください。

## Java では `isDone()` も当てにならない

`Future.cancel(true)` も、待っているスレッドにインタラプトをかけるだけで、`ProcessBuilder` で起動したプロセスは終了しません。直した版は、インタラプトを受けると先に子プロセスの一覧を取得し、すべて終了させてから `stopped` で知らせます。`CancelDemo.java` として保存します。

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

直したあとでも、`cancel(true)` の直後は `isDone=true` なのに 3 つのプロセスが生きていました。`Future` は後始末のコードが終わるのを待たないからです。`aliveAtCancel` は別スレッドが後始末を始めた状態で数えるため、実行のたびに変わることがあります。**リトライは `isDone()` ではなく、終了を確認した `stopped` の通知のあとに行います。** Spring で `Future` を直接扱う場合も、この違いを確認してください。Spring の非同期機能そのものは試していません。

Java の標準 API にはプロセスグループにシグナルを送る機能がないため、`descendants()` で子孫を探しました。一覧を読んだあとに生まれたプロセスは見落とすことがあります。

## 自分のエージェントツールで使うチェックリスト

1. **キャンセル要求と終了を別の状態にします。** たとえば `cancel_requested`、`terminated`、`unknown` に分け、終了を確認するまでは完了時刻を記録しません。
2. **終了を確認してからリトライします。** 確認できなければ `unknown` のままにし、自動リトライを止めます。
3. **キャンセル、タイムアウト、サーバー終了を別々にテストします。** この実習でもキャンセルとタイムアウトの結果は違いました。API の応答だけでなく、プロセスと成果物も確認してください。
4. **子プロセスと、SIGTERM を無視する処理をテストに入れます。** 単一プロセスのコマンドだけで試すと、`leader only` のような実装も通ってしまうことがあります。
5. **処理に冪等性キーを付けます。** 終了を確認しても、その前に済んだ決済やメッセージ送信は元に戻りません。リトライでも同じキーを使い、結果を保存する側で重複を取り除いてください。実装例は [Kafkaの注文イベントの重複処理とコンシューマーの冪等性](/ja/posts/2026-12-19-kafka-idempotent-consumer/) にあります。

NOCA をそのまま使う場合は、キャンセルした処理のプロセスと結果を自分で確認してから、次のコマンドを送る必要があります。ドキュメントも、シェルを止めたり入れ替えたりするときは、サービスを管理するプロセスマネージャーと対象側でのプロセス確認を使うよう案内しています。

実習が終わったらイメージを削除します。コンテナは `--rm` により削除済みです。Temurin のイメージをほかで使っている場合は、2 つ目のコマンドを省いてください。

```sh
docker image rm noca-cancel-lab:0.0.1
docker image rm eclipse-temurin:21-jdk-jammy
```

Windows の PowerShell 経路、macOS で直接動かしたコントローラー、NOCA CLI と VM を通した全体構成、実際のモデルがキャンセル後にリトライする頻度は確認していません。
