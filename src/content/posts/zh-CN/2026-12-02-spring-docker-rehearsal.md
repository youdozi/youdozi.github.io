---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "zh-CN",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "用 Docker 演练 Linux 部署——从替换 Spring Boot 镜像到回滚",
  "description": "在 Docker Desktop 中按摘要替换和回滚 Spring Boot 镜像，再到独立的 Linux 虚拟机验证 systemd 启动。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "deployment",
    "rollback",
    "systemd"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS ARM64 上检查了 Compose 配置和缺少变量时的错误。Docker Engine 和 systemd 部分提供演练步骤。",
  "reviewSources": [
    "https://docs.docker.com/desktop/features/networking/",
    "https://docs.docker.com/build/building/multi-platform/",
    "https://docs.docker.com/engine/network/port-publishing/",
    "https://distribution.github.io/distribution/about/deploying/",
    "https://docs.docker.com/reference/cli/docker/image/pull/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

在 Docker Desktop 的 Linux 虚拟机中，用推送到本地镜像仓库的两个 Spring Boot 镜像摘要，在同一个 Compose 项目中演练替换和回滚。`0.9.0 → 1.0.0 → 0.9.0` 的每一步都要求 Actuator 报告 `UP`，且应用返回准确的版本号。已完成的检查限于 macOS ARM64 上的 Compose 配置。重启后能否启动应在独立 Linux 虚拟机上验证，实际 TLS 和外部服务连接则应在预发布环境中验证。请按[上一篇 Spring Boot 部署示例](/zh-CN/posts/2026-12-01-spring-boot-docker-deploy/)准备 Java 21、Maven、Actuator 和多阶段 Dockerfile。

![构建两个版本的镜像并推送到本地镜像仓库。保存推送返回的摘要，执行 Compose pull 和 up，再检查健康状态与版本。替换后用上一个摘要重复操作。](/assets/img/architecture/spring-docker-rehearsal-zh-CN.svg)

图中的前三步对两个版本分别执行。替换失败时，使用上一个已知正常的摘要重新检查。即使替换成功，最后也切回旧版本，演练恢复过程。

## 各环境的检查项

| 环境 | 检查项 |
| --- | --- |
| Docker Desktop 内的 Linux 虚拟机 | 构建 Linux 镜像、发布端口、本地仓库推送和拉取、用 Compose 替换和回滚 |
| 独立 Linux 虚拟机 | 生产环境的 CPU 架构、systemd 启动、文件所有权和权限、防火墙、代理 |
| 预发布环境 | 实际的 TLS 和域名、私有仓库权限、外部服务连通性、托管数据库 |

Docker Desktop 在 Linux 虚拟机中运行引擎，并把主机已发布端口上的流量转发到虚拟机。如果生产环境使用 x86-64，即使在 ARM64 Mac 上构建成功，也要检查 `linux/amd64` 镜像及其在目标架构上的启动。[Docker Desktop 网络](https://docs.docker.com/desktop/features/networking/) · [多平台构建](https://docs.docker.com/build/building/multi-platform/)

## 在响应中返回发布版本

替换上一篇文章的 `DeployDemoApplication` 中的 `home()`。保留原有的 `GetMapping` 导入和 Actuator 配置。

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

在 Dockerfile 的运行阶段，也就是最后一个 `FROM` 后面，加入这两行。构建时传入的值会成为容器的环境变量。

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## 将两个版本推送到本地镜像仓库

需要 Bash、Docker CLI 和 Compose、`curl` 及 `jq`。在项目根目录中按顺序运行各个命令块。先确认当前 context 指向本机 Docker Desktop，引擎可以连接，端口 `5500` 和 `18080`、仓库容器名和 Compose 项目名均未占用。此 HTTP 仓库仅用于个人测试镜像。

```bash
(
  set -e
  docker context show
  docker info --format '{{.OSType}}/{{.Architecture}}'
  docker run -d --name spring-rehearsal-registry \
    -p 127.0.0.1:5500:5000 registry:3
  curl -fsS --retry 10 --retry-delay 1 --retry-connrefused \
    --retry-max-time 15 --max-time 2 http://127.0.0.1:5500/v2/
)
```

在低于 28.0.0 的 Docker Engine 版本中，同一二层网络上的主机可能访问发布到 localhost 的端口。使用这些版本时，请在可信的隔离网络中演练。实际镜像仓库应使用 TLS 和访问控制。[Docker 端口发布](https://docs.docker.com/engine/network/port-publishing/) · [部署 CNCF Distribution 仓库](https://distribution.github.io/distribution/about/deploying/)

从推送输出中提取相应标签的摘要，检查 `sha256:` 后是否恰好有 64 位小写十六进制数字。构建、推送或摘要检查失败都会中止命令块。每个发布文件中的 `APP_IMAGE` 格式为 `repo@sha256:…`。[按摘要拉取镜像](https://docs.docker.com/reference/cli/docker/image/pull/)

```bash
(
  set -euo pipefail
  repo=127.0.0.1:5500/spring-app

  for release in 0.9.0 1.0.0; do
    tag="$repo:$release"
    docker build --build-arg "APP_RELEASE=$release" -t "$tag" .
    push_output=$(docker push "$tag")
    printf '%s\n' "$push_output"

    digest=$(printf '%s\n' "$push_output" |
      awk -v tag="$release:" '$1 == tag && $2 == "digest:" {print $3}')
    if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
      printf 'Missing or invalid push digest for %s\n' "$tag" >&2
      exit 1
    fi
    printf 'APP_IMAGE=%s@%s\n' "$repo" "$digest" > "release-$release.env"
  done
)
```

## 在同一个 Compose 项目中替换和回滚

将 `compose.yaml` 保存到项目根目录。`APP_IMAGE` 是必填项，应用端口发布到主机的 `127.0.0.1:18080`。

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

在同一目录运行以下 Bash 命令块。它清除继承的 `APP_IMAGE`，由各自的 `--env-file` 提供值，并在每次操作时用 `config --images` 输出镜像引用。只有 `pull app` 成功后才执行 `up`。如果某个命令块失败，请先调查原因，再继续执行下一块。[Compose 变量优先级](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

启动后的 30 秒内可以发起检查，每个 HTTP 请求最多等待 2 秒。`/actuator/health` 的 `status` 必须为 `UP`，而 `/` 的响应正文必须与版本字符串完全相同。`up` 或响应检查失败时会输出应用日志。如果新版本失败，脚本会尝试恢复旧版本，并以失败状态退出。

```bash
(
  set -euo pipefail
  unset APP_IMAGE
  base=http://127.0.0.1:18080

  deploy() {
    local release=$1
    local -a compose=(docker compose -p spring-rehearsal
      --env-file "release-$release.env")
    local deadline

    "${compose[@]}" config --images || return 1
    "${compose[@]}" pull app || return 1
    if ! "${compose[@]}" up -d --no-build --pull never app; then
      "${compose[@]}" logs --tail=100 app
      return 1
    fi

    deadline=$((SECONDS + 30))
    while (( SECONDS < deadline )); do
      if curl -fs --max-time 2 "$base/actuator/health" |
          jq -e '.status == "UP"' >/dev/null &&
         curl -fs --max-time 2 "$base/" |
          jq -eRs --arg release "$release" '. == $release' >/dev/null; then
        printf '%s\n' "$release"
        return 0
      fi
      sleep 1
    done
    printf 'Health or release check failed for %s\n' "$release" >&2
    "${compose[@]}" logs --tail=100 app
    return 1
  }

  deploy 0.9.0
  if ! deploy 1.0.0; then
    deploy 0.9.0
    exit 1
  fi
  deploy 0.9.0
)
```

三次检查均成功时，预计按以下顺序收到版本响应。

```text
0.9.0
1.0.0
0.9.0
```

替换单个容器时，服务可能短暂中断。回滚镜像后，数据库仍保留当前的模式和数据。请单独确认旧版应用能否在迁移后的模式中读写。[Spring Boot 与 PostgreSQL 回滚演练](/zh-CN/posts/2026-11-29-spring-postgres-rollback/)

演练结束后，移除本次创建的 Compose 项目、仓库容器及其匿名卷。保留发布文件和缓存镜像以供检查。

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## 在独立 Linux 虚拟机中用 systemctl 验证开机启动

使用运行 systemd 的独立测试虚拟机，以及 rootful Docker Engine 的 `docker.service` 和 Compose 插件。在 `/opt/spring-rehearsal` 中放置相同的 `compose.yaml`，并将最近验证过的镜像引用写入 `release-current.env`。在虚拟机里，`127.0.0.1` 指向虚拟机自身。镜像引用中的主机名、端口和仓库路径必须与虚拟机可访问的镜像仓库一致。使用该仓库提供且已验证的摘要，选择与虚拟机架构匹配的镜像。若镜像是私有的，请为执行拉取的管理员账户准备读取权限。

检查 Docker 的绝对路径。如果不是 `/usr/bin/docker`，请同时修改下面的命令和单元中的两条可执行文件路径。检查文件中保存的摘要，并预先把镜像拉取到 rootful 引擎中。

```bash
(
  set -e
  command -v docker
  cd /opt/spring-rehearsal
  sudo /usr/bin/docker compose version
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env config --images
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env pull app
)
```

将下面的内容保存为 `/etc/systemd/system/spring-rehearsal.service`。Docker 服务启动后，单元使用本地已有的镜像。开机时跳过拉取，以免等待连接仓库、身份验证和下载，因此指定摘要对应的镜像必须已在该引擎中。[systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

```ini
[Unit]
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/spring-rehearsal
ExecStart=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env up -d --no-build --pull never app
ExecStop=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env stop app

[Install]
WantedBy=multi-user.target
```

验证并注册单元。先运行下方的状态和 HTTP 检查，重启测试虚拟机后再运行一遍。

```bash
(
  set -e
  sudo systemd-analyze verify /etc/systemd/system/spring-rehearsal.service
  sudo systemctl daemon-reload
  sudo systemctl enable --now spring-rehearsal.service
)
```

```bash
sudo systemctl reboot
```

重新连接后，查看本次启动的状态和日志，然后执行 HTTP 检查。示例假定 `release-current.env` 指向已验证的 `0.9.0` 镜像。`active (exited)` 表示启动命令执行成功。应用的持续监控和健康判断需要另行完成。

```bash
sudo systemctl status spring-rehearsal.service --no-pager
sudo journalctl -b -u spring-rehearsal.service --no-pager

(
  set -euo pipefail
  expected=0.9.0
  base=http://127.0.0.1:18080
  deadline=$((SECONDS + 30))
  while (( SECONDS < deadline )); do
    if curl -fs --max-time 2 "$base/actuator/health" |
        jq -e '.status == "UP"' >/dev/null &&
       curl -fs --max-time 2 "$base/" |
        jq -eRs --arg release "$expected" '. == $release' >/dev/null; then
      printf '%s\n' "$expected"
      exit 0
    fi
    sleep 1
  done
  exit 1
)
```

## 实际检查范围

macOS ARM64 上的 Docker CLI 24.0.5 无法连接到 `desktop-linux` 引擎。Compose v2.20.2-desktop.1 解析了两个占位摘要及 `18080:8080` 端口映射，并在缺少必填的 `APP_IMAGE` 时拒绝配置。未执行镜像构建、仓库推送、容器替换和回滚、注册 systemd 单元或重启虚拟机。
