---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "zh-CN",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "用 Docker 部署 Spring Boot——从构建 JAR 到镜像回滚",
  "description": "用 Maven 构建现有 Spring Boot 应用，按镜像摘要部署到一台 Linux 主机，并在需要时回滚。",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "maven",
    "deployment",
    "rollback"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "已核对 Spring Boot、Docker 和 GitHub 官方文档。在 macOS ARM64 上验证了 Maven 打包、可执行 JAR、两个 HTTP 响应和 Compose 对镜像及端口的解析。",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html",
    "https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html",
    "https://docs.docker.com/build/building/multi-stage/",
    "https://docs.docker.com/reference/cli/docker/buildx/build/",
    "https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry",
    "https://docs.docker.com/dhi/core-concepts/digests/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://docs.docker.com/engine/network/port-publishing/"
  ]
}
---

用 Docker 部署 Spring Boot 应用时，记录构建主机推送的镜像摘要，并在服务器上按该摘要运行镜像。如果响应检查失败，可以在同一 Compose 项目中重新应用上一次确认可用的摘要，恢复之前的镜像。本文适用于使用 Java 21、Spring Boot 3.5.16 的现有 Maven 应用，以及一台安装了 Docker Engine 和 Compose 的 Linux 主机。

![Maven 验证源码并生成可执行 JAR。构建并推送镜像，记录摘要，再通过 Compose 部署。检查健康状态和应用路由。检查失败时，恢复上一个正常版本的摘要并重复检查。](/assets/img/architecture/spring-boot-docker-deploy-zh-CN.svg)

部署新镜像或恢复旧镜像时，Compose 操作和响应检查相同。

## 用 Maven 构建可执行 JAR

在现有 `pom.xml` 中声明 `spring-boot-starter-web`、`spring-boot-starter-actuator` 和 `spring-boot-maven-plugin`，并在 `<build>` 中设置 `<finalName>app</finalName>`。`spring-boot-starter-parent` 已为插件配置 `repackage`。如果使用其他父 POM，请在插件的 `<executions>` 中显式添加 `repackage` 目标。在项目根目录运行 `mvn -B verify`，Maven 会执行已配置的检查和打包，生成可执行文件 `target/app.jar`。[Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

以下最小示例可以放在 `src/main/java/example/deploy/DeployDemoApplication.java` 中。对现有应用，请使用原有入口和有代表性的路由。示例中的 `GET /` 返回 `spring-deploy-demo`，Actuator 的默认配置提供 `/actuator/health`。[Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

```java
package example.deploy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class DeployDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DeployDemoApplication.class, args);
    }

    @GetMapping("/")
    public String home() {
        return "spring-deploy-demo";
    }
}
```

## 在 Dockerfile 中分离构建和运行环境

在项目根目录放置以下 `.dockerignore`，将构建产物和 Git 元数据排除在构建上下文之外。

```text
target/
.git/
build-metadata.json
release-*.env
```

在同一目录保存 `Dockerfile`。第一阶段用 Maven 构建 JAR，运行阶段只复制这个 JAR。应用进程的 UID 和 GID 都是 `10001`。如果生产应用需要写入文件，请为这个 UID 和 GID 单独配置所需目录或卷的写权限。[Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

```dockerfile
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY src ./src
RUN mvn -B verify

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build /src/target/app.jar /app/app.jar
USER 10001:10001
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

## 推送镜像并记录摘要

在配备 Buildx 和 `jq` 的 CI 或构建主机上运行以下命令。将 `ghcr.io/example/spring-app` 替换为实际的镜像仓库路径，并使用具有写权限的凭据推送。示例中的目标 Linux 主机是 x86-64，因此使用 `linux/amd64`。如果目标是 ARM64，请使用 `linux/arm64`。推送或读取摘要失败时，这组命令会立即停止。[Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

```bash
(
  set -e
  IMAGE_REPO=ghcr.io/example/spring-app
  VERSION=1.0.0

  docker buildx build \
    --platform linux/amd64 \
    --tag "$IMAGE_REPO:$VERSION" \
    --metadata-file build-metadata.json \
    --push .

  DIGEST=$(jq -er '."containerimage.digest"' build-metadata.json)
  printf 'APP_IMAGE=%s@%s\n' "$IMAGE_REPO" "$DIGEST" > "release-$VERSION.env"
)
```

`1.0.0` 标签用于查找发布版本。部署时使用写入 `release-1.0.0.env` 的 `APP_IMAGE=registry-path@sha256:…`。保留上一次确认可用的发布文件，并确保主机仍可从仓库拉取对应镜像。 [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## 部署到 Linux 主机并检查响应

把 `compose.yaml` 和发布文件放在服务器上的同一个部署目录。如果镜像是私有的，请为服务器使用仅有读取权限的仓库凭据。构建用的写入凭据留在构建侧，应用密钥通过服务器的密钥管理机制注入。

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

在同一目录、同一个 Compose 项目中运行这些命令。`unset APP_IMAGE` 可防止 shell 变量覆盖发布文件中的值。确认 `config --images` 输出预期摘要后，使用同一发布文件拉取镜像并替换服务。逐条执行时，遇到失败就停止。[Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env pull app
  docker compose --env-file release-1.0.0.env up -d --no-build app
)
```

等待应用启动时重试健康检查。确认两个响应分别为 `{"status":"UP"}` 和 `spring-deploy-demo`。启动失败或响应与预期不符时，运行 `docker compose --env-file release-1.0.0.env logs --tail=100 app` 查看启动日志。

```bash
(
  set -e
  curl -fsS --retry 12 --retry-delay 2 --retry-max-time 30 --retry-connrefused \
    --max-time 5 http://127.0.0.1:8080/actuator/health
  printf '\n'
  curl -fsS --max-time 5 http://127.0.0.1:8080/
  printf '\n'
)
```

端口发布到主机的 `127.0.0.1:8080`。在早于 28.0.0 的 Docker Engine 中，同一二层网络上的其他主机也能访问发布到 localhost 的端口。服务对外开放时，还要通过反向代理检查一个有代表性的外部 URL。[Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## 恢复上一个可用版本的摘要

如果 `release-0.9.0.env` 是上一次确认可用的发布版本，请在同一目录和项目中运行以下命令。应用启动后，再次检查两个响应。对外服务还需重复代理路径检查。在单台主机上替换容器期间，服务可能短暂中断。

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env pull app
  docker compose --env-file release-0.9.0.env up -d --no-build app
)
```

镜像回滚后，数据库的架构和数据仍保持当前状态。部署前请确认旧版应用能在迁移后的数据库中读取和写入。如需恢复数据，请使用单独的数据库恢复流程。[Spring Boot 与 PostgreSQL 回滚实战](/zh-CN/posts/2026-11-29-spring-postgres-rollback/)

## 实际验证范围

12 月 1 日（韩国标准时间），在 macOS ARM64 上使用 Zulu Java 21.0.1、Maven 3.9.5 和 Spring Boot 3.5.16 成功执行了 `mvn -q -B verify`。示例中没有应用测试。在本地 JVM 中启动可执行文件 `target/app.jar`，确认健康检查返回 `{"status":"UP"}`，`GET /` 返回 `spring-deploy-demo`。Compose 2.20.2-desktop.1 的 `config` 正确解析了示例摘要和端口映射。当时 Docker CLI 24.0.5 无法连接引擎。镜像构建和运行、仓库推送、远程主机部署和回滚仅提供了操作步骤。
