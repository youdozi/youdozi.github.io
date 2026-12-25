---
{
  "title": "Trivy 使用指南：从 Dockerfile 检查到容器镜像扫描与 SBOM",
  "description": "用 Trivy 检查 Dockerfile 配置、扫描容器镜像漏洞，并生成 CycloneDX SBOM。同时说明如何按目标选择扫描器，以及怎样在 CI 中根据 HIGH 和 CRITICAL 结果决定是否部署。",
  "language": "zh-CN",
  "translationKey": "2026-12-01-trivy-security-guide",
  "routeSlug": "2026-12-01-trivy-security-guide",
  "kind": "post",
  "publishedAt": "2026-12-01T17:42:50+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "ci-cd"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "核对了官方文档，并在 macOS ARM64 上实际执行了示例 Dockerfile 检查、公开 Alpine 镜像扫描和 SBOM 生成。检查了 CI 示例的 Shell 语法。",
  "reviewSources": [
    "https://trivy.dev/docs/latest/getting-started/installation/",
    "https://trivy.dev/docs/latest/guide/target/filesystem/",
    "https://trivy.dev/docs/latest/guide/target/container_image/",
    "https://trivy.dev/docs/latest/guide/configuration/others/",
    "https://trivy.dev/docs/latest/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/",
    "https://trivy.dev/docs/latest/guide/scanner/vulnerability/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2"
  ]
}
---

在拉取请求（PR）中扫描源代码和配置，部署前再扫描实际要部署的最终镜像。即使修正了 Dockerfile，仍要从构建后的镜像中检查实际包含的软件包。也可以直接为同一个镜像生成软件物料清单（SBOM）。

![扫描 PR 的源代码和配置，保存 JSON 报告。分别记录最终镜像的漏洞和 SBOM，并在 CI 示例中根据 HIGH 和 CRITICAL 发现项决定是否部署。](/assets/img/architecture/trivy-security-guide-zh-CN.svg)

## 按目标选择扫描器

| `--scanners` | 扫描内容 | 如何处理结果 |
| --- | --- | --- |
| `vuln` | 操作系统及应用依赖中的已知漏洞 | 核对已安装版本、修复版本和依赖的引入路径。 |
| `misconfig` | Dockerfile、Kubernetes 和 Terraform 配置 | 修改产生该问题的声明文件。 |
| `secret` | 疑似密钥或令牌 | 如果是真实凭据，撤销并重新签发，同时核实暴露范围。 |
| `license` | 软件包与文件的许可证 | 对照团队的许可证策略。 |

默认启用的扫描器取决于扫描目标。例如，在默认输出格式下，`fs` 和 `image` 启用 `vuln` 和 `secret`。使用 `--scanners` 明确指定检查范围。文件系统扫描会从受支持的锁文件等输入中识别依赖项。 [文件系统扫描](https://trivy.dev/docs/latest/guide/target/filesystem/) · [扫描器选择](https://trivy.dev/docs/latest/guide/configuration/others/) · [漏洞扫描](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. 检查 Dockerfile 配置

安装 Trivy 后，在空的练习目录中开始操作。下面的命令对示例 Dockerfile 做静态检查，无需 Docker 引擎。2026-12-01 核对了官方发布下载文件的 SHA-256，并在 macOS ARM64 上运行了 Trivy 0.76.2。 [安装指南](https://trivy.dev/docs/latest/getting-started/installation/) · [Trivy 0.76.2 发布](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

Trivy 对 `USER root` 报告了 `DS-0002`（`HIGH`），对缺少 `HEALTHCHECK` 报告了 `DS-0026`（`LOW`）。将结果筛选为 `HIGH,CRITICAL`，并把检测到这两个级别的问题时的退出码设为 `1`。

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

第一次 `echo $?` 输出 `1`，改为 `USER 65532:65532` 后输出 `0`。最后的完整报告仍显示 `LOW` 项。对于实际应用，要确认该用户可以访问必要文件，并且应用能正常启动。

## 2. 扫描最终镜像并生成 SBOM

从镜像仓库读取公开的 `alpine:3.22`，扫描 `linux/arm64` 平台。第一条命令保存漏洞报告，第二条命令保存 CycloneDX SBOM。

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

2026-12-01 的运行结果为 Alpine 3.22.8、15 条漏洞报告记录和 17 个 CycloneDX 组件。15 是报告条目数，唯一 CVE 的数目需另行统计。观察到的镜像摘要为 `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`。标签或漏洞数据库变化时，结果也可能改变。

默认的 CycloneDX 输出包含组件清单。如果还要包含漏洞，请显式添加 `--scanners vuln`。实际部署前应使用待部署镜像的摘要。对于多架构镜像，按部署目标架构扫描。 [容器镜像](https://trivy.dev/docs/latest/guide/target/container_image/) · [CycloneDX SBOM](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [镜像命令选项](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. 在 CI 中使用报告和部署阈值

在这个 CI 示例中，从 PR 检出目录运行扫描并生成 JSON 报告。部署前将 `IMAGE` 设为实际部署的镜像地址或摘要引用。上面的 Dockerfile、镜像和 SBOM 命令已直接运行。这里的示例未安装到 CI 中，也未在 CI 中执行。

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

限制 JSON 报告的访问权限，并在 CI 日志中区分漏洞数据库下载或镜像仓库访问错误与扫描发现项。记录 Trivy 版本、扫描时间、镜像摘要和命令选项。

`--ignore-unfixed` 会在显示结果中排除尚无修复版本的漏洞。使用该选项时，另行保留一份未经筛选的完整报告，并为待处理项指定负责人和复查时间。 [退出码配置](https://trivy.dev/docs/latest/guide/configuration/others/) · [镜像命令选项](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/) .
