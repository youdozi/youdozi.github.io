---
{
  "title": "Generate a Docker image SBOM with Trivy and compare package versions",
  "description": "Generate CycloneDX SBOMs for two local Docker images with Trivy, then use jq to see which package versions were added or removed.",
  "language": "en",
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
  "reviewScope": "Checked official documentation and ran the image import, SBOM generation, and name/version comparison on macOS ARM64 with Docker Engine 24.0.5, Trivy 0.76.2, and jq 1.7.",
  "reviewSources": [
    "https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2",
    "https://docs.docker.com/reference/cli/docker/image/import/"
  ]
}
---

With Trivy 0.76.2, `trivy image --format cyclonedx` generates a software bill of materials (SBOM) for a Docker image. Export one JSON file per image and compare package names and versions. A version change shows up as the removal of the old version and the addition of the new one. The [earlier Trivy guide](/en/posts/2026-12-01-trivy-security-guide/) covers where to run different scans in CI.

![Generate a CycloneDX JSON file for each local Docker image. Compare package name and version pairs. Mark pairs found only in the old list as removed and pairs found only in the new list as added.](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-en.svg)

## Create two local images

Start the Docker engine and install `trivy` and `jq`. I ran the lab on macOS ARM64 with Docker Engine 24.0.5, Trivy 0.76.2, and jq 1.7, and checked the Trivy archive’s SHA-256 against the published checksum. Run the blocks in the same shell and practice directory. [Trivy 0.76.2 release](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
lab=$(mktemp -d "${TMPDIR:-/tmp}/trivy-sbom.XXXXXXXX")
cd "$lab"
docker version --format '{{.Server.Version}}'
trivy --version
jq --version
```

Create a tiny JavaScript package called `sbom-demo` under `node_modules`. Use `docker image import` to turn a tar archive of those files into a local image. The only input file value that changes between versions is `version` in `package.json`. These images are inventory fixtures with no base image or runtime. [Docker image import](https://docs.docker.com/reference/cli/docker/image/import/)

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

## Generate two CycloneDX SBOMs

`--image-src docker` restricts image lookup to the Docker engine. In Trivy 0.76.2, `--format cyclonedx` generates a component inventory by default. This lab leaves security scanners disabled and uses an in-memory cache. `--offline-scan` skips API requests for dependency identification. [Trivy SBOM documentation](https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/) · [Image command reference](https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/)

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

## Compare package names and versions

The first command prints the format and the component names and versions in each SBOM. The second selects entries in `.components` with a PURL beginning with `pkg:npm/` and builds unique `[name, version]` pairs. A pair that appears only in the old list is `removed`. A pair that appears only in the new list is `added`.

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

For the capture, I ran the two commands above from `compare.sh`. The output shows the same package name with two versions.

```text
CycloneDX 1.7 | sbom-demo 1.0.0
CycloneDX 1.7 | sbom-demo 2.0.0
removed  sbom-demo  1.0.0
added  sbom-demo  2.0.0
```

![Terminal output from Trivy 0.76.2 with CycloneDX 1.7, showing sbom-demo 1.0.0 removed and 2.0.0 added.](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-terminal.png)

`removed` and `added` describe differences between pairs in the two SBOMs. Here they represent a version change for the same package. Each SBOM had an empty `vulnerabilities` array. This exercise cannot establish whether either image has vulnerabilities. The comparison omits ecosystems outside npm and dependency relationships. When comparing across namespaces or distributions, use the PURL ecosystem, namespace, and relevant qualifiers to distinguish packages with the same name.

Copy the JSON files if you want to keep the SBOMs. From the same practice directory, you can remove the two images you created.

```sh
image="trivy-sbom-demo:$(basename "$PWD")"
docker image rm "$image-v1" "$image-v2"
```
