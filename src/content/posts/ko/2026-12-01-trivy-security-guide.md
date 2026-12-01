---
{
  "title": "Trivy 활용법 — Dockerfile 점검부터 컨테이너 이미지 검사와 SBOM까지",
  "description": "PR에서는 소스와 설정을 점검하고, 배포 전에 최종 이미지를 검사해 취약점 보고서와 SBOM을 만듭니다.",
  "language": "ko",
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
  "reviewScope": "공식 문서를 대조하고 macOS ARM64에서 합성 Dockerfile과 공개 Alpine 이미지의 검사 및 SBOM 생성을 직접 확인했습니다. CI 예시는 셸 문법을 확인했습니다.",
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

PR에서는 소스와 설정을 검사하고, 배포 전에는 실제로 배포할 최종 이미지를 다시 검사하세요. Dockerfile을 고쳐도 완성 이미지에 포함된 패키지는 이미지에서 확인해야 합니다. 같은 이미지에서 소프트웨어 구성 명세서(SBOM)도 만들 수 있습니다.

![PR의 소스·설정을 검사해 JSON으로 저장합니다. 최종 이미지에서는 취약점과 SBOM을 각각 기록하고, CI 예시에서 HIGH·CRITICAL 탐지를 배포 판단에 사용합니다.](/assets/img/architecture/trivy-security-guide-ko.svg)

## 검사 대상에 맞는 스캐너

| `--scanners` | 대상 | 결과를 보고 할 일 |
| --- | --- | --- |
| `vuln` | OS·앱 의존성의 알려진 취약점 | 설치 버전, 수정 버전, 의존성이 들어온 경로를 확인합니다. |
| `misconfig` | Dockerfile·Kubernetes·Terraform 설정 | 문제가 있는 선언 파일을 수정합니다. |
| `secret` | 키·토큰으로 의심되는 값 | 실제 자격 증명이면 폐기·재발급하고 노출 범위를 확인합니다. |
| `license` | 패키지·파일의 라이선스 | 팀의 라이선스 정책과 대조합니다. |

기본 스캐너는 대상에 따라 다릅니다. 예를 들어 기본 형식에서 `fs`와 `image`는 `vuln`과 `secret`을 켭니다. 검사 범위를 명확히 하려면 `--scanners`를 지정하세요. 파일시스템 검사에서는 지원하는 잠금 파일 등에서 의존성을 식별합니다. [파일시스템 검사](https://trivy.dev/docs/latest/guide/target/filesystem/) · [스캐너 선택](https://trivy.dev/docs/latest/guide/configuration/others/) · [취약점 검사](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Dockerfile 설정 점검

Trivy를 설치한 뒤 비어 있는 실습 디렉터리에서 시작하세요. 아래 명령은 합성 Dockerfile의 정적 설정을 검사하므로 Docker 엔진이 필요 없습니다. 2026-12-01에 macOS ARM64에서 공식 릴리스 다운로드 파일의 SHA-256 일치를 확인한 뒤 Trivy 0.76.2를 실행했습니다. [설치 안내](https://trivy.dev/docs/latest/getting-started/installation/) · [Trivy 0.76.2 릴리스](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

`USER root`는 `DS-0002`(`HIGH`), `HEALTHCHECK` 부재는 `DS-0026`(`LOW`)로 보고됐습니다. `HIGH,CRITICAL`만 남기고 탐지 시 종료 코드 `1`을 반환하도록 설정합니다.

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

첫 번째 `echo $?`는 `1`, `USER 65532:65532`로 바꾼 뒤에는 `0`이었습니다. 마지막 전체 보고서에는 `LOW`가 남았습니다. 실제 앱에서는 이 사용자로 필요한 파일에 접근할 수 있는지, 앱이 정상 기동하는지 확인하세요.

## 2. 최종 이미지의 취약점과 SBOM 확인

공개 `alpine:3.22`를 레지스트리에서 읽어 `linux/arm64`를 검사합니다. 첫 명령은 취약점 보고서를, 두 번째는 CycloneDX SBOM을 저장합니다.

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

2026-12-01 실행에서 Alpine 3.22.8, 취약점 보고 항목 15건, CycloneDX 구성요소 17개를 확인했습니다. 15건은 보고 항목 수이며 고유 CVE 수는 별도로 세어야 합니다. 관찰한 이미지 다이제스트는 `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`입니다. 태그나 취약점 DB가 바뀌면 결과도 달라질 수 있습니다.

기본 CycloneDX 출력에는 구성요소 목록이 담깁니다. 취약점도 포함하려면 `--scanners vuln`을 명시하세요. 실제 배포 전에는 배포할 이미지의 다이제스트를 사용하고, 다중 아키텍처 이미지라면 배포 대상 아키텍처에 맞춰 검사하세요. [컨테이너 이미지](https://trivy.dev/docs/latest/guide/target/container_image/) · [CycloneDX SBOM](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [이미지 명령 옵션](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. CI에서 보고서와 배포 기준 적용

CI 적용 예시입니다. PR에서는 체크아웃한 디렉터리에서 JSON 보고서를 만들고, 배포 직전에는 실제 배포 이미지의 주소 또는 다이제스트 참조를 `IMAGE`에 넣어 검사하세요. Dockerfile·이미지·SBOM 명령은 직접 실행했으며, 아래 예시는 CI에 설치하거나 실행하지 않았습니다.

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

JSON 보고서 열람 권한을 제한하고, CI 로그에서 DB 다운로드나 레지스트리 접근 오류를 스캐너 탐지와 구분하세요. 스캔 기록에 Trivy 버전, 실행 시각, 이미지 다이제스트와 옵션을 남깁니다.

`--ignore-unfixed`는 수정 버전이 없는 취약점을 표시 결과에서 제외합니다. 이 옵션을 쓴다면 필터링하지 않은 전체 보고서를 별도로 보관하고, 남은 항목의 담당자와 재검토 시점을 정하세요. [종료 코드 설정](https://trivy.dev/docs/latest/guide/configuration/others/) · [이미지 명령 옵션](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)
