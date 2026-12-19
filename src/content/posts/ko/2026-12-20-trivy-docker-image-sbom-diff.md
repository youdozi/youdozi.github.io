---
{
  "title": "Trivy로 Docker 이미지의 CycloneDX SBOM을 만들고 패키지 비교하기",
  "description": "로컬 Docker 이미지 두 개에서 Trivy로 CycloneDX SBOM을 생성하고 jq로 추가·삭제된 패키지 버전을 확인합니다.",
  "language": "ko",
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
  "reviewScope": "공식 문서 대조. macOS ARM64에서 Docker Engine 24.0.5, Trivy 0.76.2, jq 1.7로 이미지 생성, SBOM 생성, 이름과 버전 비교를 직접 실행.",
  "reviewSources": [
    "https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2",
    "https://docs.docker.com/reference/cli/docker/image/import/"
  ]
}
---

Trivy 0.76.2에서 `trivy image --format cyclonedx`로 Docker 이미지의 소프트웨어 자재 명세서(SBOM)를 만들 수 있습니다. 이미지 두 개에서 JSON을 각각 만든 뒤 패키지 이름과 버전을 비교하면, 같은 패키지의 버전 변경도 이전 버전 삭제와 새 버전 추가로 확인할 수 있습니다. 여러 스캔을 CI의 어느 단계에 둘지는 [기존 Trivy 활용 가이드](/ko/posts/2026-12-01-trivy-security-guide/)에서 다룹니다.

![로컬 Docker 이미지 두 개에서 각각 CycloneDX JSON을 생성한다. 패키지 이름과 버전 쌍을 비교해 이전에만 있으면 삭제, 이후에만 있으면 추가로 표시한다.](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-ko.svg)

## 로컬 이미지 두 개 준비하기

Docker 엔진이 실행 중이고 `trivy`와 `jq`가 설치돼 있어야 합니다. macOS ARM64에서 Docker 엔진 24.0.5, Trivy 0.76.2, jq 1.7로 실행했고, Trivy 바이너리를 푼 아카이브의 SHA-256을 공식 배포 파일과 대조했습니다. 아래 명령은 같은 셸과 실습 디렉터리에서 이어서 실행합니다. [Trivy 0.76.2 릴리스](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
lab=$(mktemp -d "${TMPDIR:-/tmp}/trivy-sbom.XXXXXXXX")
cd "$lab"
docker version --format '{{.Server.Version}}'
trivy --version
jq --version
```

작은 JavaScript 패키지 `sbom-demo`를 직접 만들어 `node_modules` 아래에 둡니다. `docker image import`는 이 디렉터리를 담은 tar로 로컬 이미지를 만듭니다. 두 이미지의 입력 파일에서 달라지는 값은 `package.json`의 `version`뿐입니다. 런타임이나 베이스 이미지가 없는 패키지 목록 실습용 이미지입니다. [Docker 이미지 가져오기](https://docs.docker.com/reference/cli/docker/image/import/)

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

## CycloneDX SBOM 두 개 생성하기

`--image-src docker`는 Docker 엔진에서만 이미지를 찾습니다. Trivy 0.76.2에서 `--format cyclonedx`의 기본 동작은 구성 요소 목록을 만드는 것입니다. 실습에서는 보안 스캐너를 켜지 않고 메모리 캐시를 사용합니다. `--offline-scan`은 의존성 식별에 쓰이는 API 요청을 생략합니다. [Trivy SBOM 문서](https://trivy.dev/docs/v0.76/guide/supply-chain/sbom/) · [이미지 명령 옵션](https://trivy.dev/docs/v0.76/guide/references/configuration/cli/trivy_image/)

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

## 패키지 이름과 버전 비교하기

먼저 두 SBOM의 형식과 구성 요소 이름·버전을 출력합니다. 다음 jq 명령은 `.components`에서 PURL이 `pkg:npm/`으로 시작하는 항목을 골라 고유한 `[이름, 버전]` 쌍을 만듭니다. 이전 목록에만 있으면 `removed`, 새 목록에만 있으면 `added`로 표시합니다.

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

캡처에서는 위 두 명령을 `compare.sh`에 저장해 실행했습니다. 실제 출력에는 같은 패키지 이름과 두 버전이 나왔습니다.

```text
CycloneDX 1.7 | sbom-demo 1.0.0
CycloneDX 1.7 | sbom-demo 2.0.0
removed  sbom-demo  1.0.0
added  sbom-demo  2.0.0
```

![터미널에서 확인한 Trivy 0.76.2와 CycloneDX 1.7 결과. sbom-demo 1.0.0은 removed, 2.0.0은 added로 표시된다.](/assets/img/architecture/2026-12-20-trivy-docker-image-sbom-diff-terminal.png)

`removed`와 `added`는 두 SBOM의 쌍을 비교한 결과입니다. 여기서는 같은 패키지의 버전 변경입니다. 각 SBOM의 `vulnerabilities`는 빈 배열이었으며, 이 실습으로 취약점 유무를 판단할 수 없습니다. npm 외의 생태계와 의존 관계는 이 비교에서 제외했습니다. 여러 네임스페이스나 배포판을 비교할 때는 이름만으로 패키지를 구분하지 말고 PURL의 생태계·네임스페이스와 필요한 한정자를 함께 비교하세요.

두 SBOM을 보관하려면 JSON 파일을 복사한 뒤, 같은 실습 디렉터리에서 만든 이미지 두 개를 지울 수 있습니다.

```sh
image="trivy-sbom-demo:$(basename "$PWD")"
docker image rm "$image-v1" "$image-v2"
```
