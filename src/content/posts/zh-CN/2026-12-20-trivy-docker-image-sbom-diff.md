---
{
  "title": "用 Trivy 生成 Docker 镜像的 CycloneDX SBOM 并比较软件包",
  "description": "用 Trivy 为两个本地 Docker 镜像生成 CycloneDX SBOM，再用 jq 查看新增和移除的软件包版本。",
  "language": "zh-CN",
  "translationKey": "2026-12-20-trivy-docker-image-sbom-diff",
  "routeSlug": "2026-12-20-trivy-docker-image-sbom-diff",
  "kind": "post",
  "publishedAt": "2026-12-20T01:00:00+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "cyclonedx"
  ],
  "reviewedAt": "2026-12-20",
  "reviewStatus": "source-audited",
  "reviewScope": "核对官方文档，在 macOS ARM64 上使用 Docker Engine 24.0.5、Trivy 0.76.2 和 jq 1.7 验证镜像导入、SBOM 生成及名称和版本比较。",
  "reviewSources": [
    "https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2",
    "https://docs.docker.com/reference/cli/docker/image/import/"
  ]
}
---

在 Trivy 0.76.2 中，使用 `trivy image --format cyclonedx` 可以为 Docker 镜像生成软件物料清单（SBOM）。每个镜像生成一份 JSON 文件，再比较软件包名称和版本。同一个包的版本变化会显示为旧版本移除、新版本新增。关于如何在 CI 各阶段安排不同的扫描，可参阅[之前的 Trivy 指南](/zh-CN/posts/2026-12-01-trivy-security-guide/)。

![为两个本地 Docker 镜像分别生成 CycloneDX JSON 文件，再比较软件包的名称和版本组合。仅在旧清单中出现的组合标为移除，仅在新清单中出现的组合标为新增。](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-zh-CN.svg)

## 创建两个本地镜像

启动 Docker 引擎并安装 `trivy` 和 `jq`。本次实验在 macOS ARM64 上运行，使用 Docker Engine 24.0.5、Trivy 0.76.2 和 jq 1.7，并用官方发布的校验值核对了 Trivy 压缩包的 SHA-256。请在同一个 Shell 和实验目录中依次执行各段命令。[Trivy 0.76.2 发行版](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
lab=$(mktemp -d "${TMPDIR:-/tmp}/trivy-sbom.XXXXXXXX")
cd "$lab"
docker version --format '{{.Server.Version}}'
trivy --version
jq --version
```

自己创建一个名为 `sbom-demo` 的小型 JavaScript 包，并将它放在 `node_modules` 中。用 `docker image import` 将包含这些文件的 tar 归档导入为本地镜像。两版镜像的输入文件只有 `package.json` 中的 `version` 值不同。这两个镜像只供清单实验使用，不含基础镜像或运行时。[Docker 镜像导入](https://docs.docker.com/reference/cli/docker/image/import/)

```sh
(
set -eu
image="trivy-sbom-demo:$(basename "$PWD")"
if docker image inspect "$image-v1" >/dev/null 2>&1 ||
   docker image inspect "$image-v2" >/dev/null 2>&1; then
  printf '%s\n' 'Choose a new practice directory.' >&2
  exit 1
fi
pkg=app/node_modules/sbom-demo
mkdir -p "rootfs/$pkg"
printf '%s\n' 'module.exports = "sbom-demo";' > "rootfs/$pkg/index.js"

for v in 1 2; do
  printf '{"name":"sbom-demo","version":"%s.0.0","main":"index.js"}\n' "$v" \
    > "rootfs/$pkg/package.json"
  COPYFILE_DISABLE=1 tar -C rootfs -cf "demo-v$v.tar" app
  docker image import "demo-v$v.tar" "$image-v$v"
done
)
```

## 生成两份 CycloneDX SBOM

`--image-src docker` 将镜像查找范围限定在 Docker 引擎。Trivy 0.76.2 使用 `--format cyclonedx` 时默认生成组件清单。本实验关闭安全扫描器，使用内存缓存。`--offline-scan` 会跳过用于识别依赖项的 API 请求。[Trivy SBOM 文档](https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/) · [镜像命令参考](https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/)

```sh
(
set -eu
image="trivy-sbom-demo:$(basename "$PWD")"
for v in 1 2; do
  trivy --cache-dir .trivy-cache image --image-src docker \
    --cache-backend memory --offline-scan --skip-version-check \
    --format cyclonedx --output "sbom-v$v.cdx.json" "$image-v$v"
done
)
```

## 比较软件包名称和版本

第一条命令打印各份 SBOM 的格式和组件名称、版本。第二条从 `.components` 中筛选出 PURL 以 `pkg:npm/` 开头的条目，并生成去重后的 `[名称, 版本]` 对。仅在旧清单中出现的组合标为 `removed`，仅在新清单中出现的组合标为 `added`。

```sh
jq -er '
  .bomFormat + " " + .specVersion + " | " +
  (.components | map(.name + " " + .version) | join(", "))
' sbom-v1.cdx.json sbom-v2.cdx.json
jq -rs '
  def pairs:
    [.components[] | select(.purl | strings | startswith("pkg:npm/"))
     | [.name, .version]] | unique;
  (.[0] | pairs) as $old | (.[1] | pairs) as $new
  | (($old - $new)[] | ["removed", .[]]),
    (($new - $old)[] | ["added", .[]])
  | join("  ")
' sbom-v1.cdx.json sbom-v2.cdx.json
```

截图中运行的 `compare.sh` 包含上面两条命令。实际输出显示同一个包的两个版本。

```text
CycloneDX 1.7 | sbom-demo 1.0.0
CycloneDX 1.7 | sbom-demo 2.0.0
removed  sbom-demo  1.0.0
added  sbom-demo  2.0.0
```

![Trivy 0.76.2 的终端输出显示 CycloneDX 1.7 清单中 sbom-demo 1.0.0 被移除，2.0.0 被新增。](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-terminal.png)

`removed` 和 `added` 表示两份 SBOM 中名称与版本组合的差异。在这里，两行对应同一个包的版本变化。两份 SBOM 的 `vulnerabilities` 都是空数组，无法据此判断镜像是否存在漏洞。此比较未涵盖 npm 以外的生态系统及依赖关系。跨命名空间或发行版比较时，应结合 PURL 的生态系统、命名空间和相关限定参数来区分同名包。

如果要保留两份 SBOM，请先复制 JSON 文件，然后在同一实验目录中删除创建的两个镜像。

```sh
image="trivy-sbom-demo:$(basename "$PWD")"
docker image rm "$image-v1" "$image-v2"
```
