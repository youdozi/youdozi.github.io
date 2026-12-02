---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "ko",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Docker로 Linux 배포 리허설하기 — Spring Boot 이미지 교체부터 롤백까지",
  "description": "Docker Desktop에서 Spring Boot 이미지를 다이제스트로 교체하고 되돌리는 절차를 익힙니다. 별도 Linux VM에서 systemd 부팅을 확인하는 방법도 다룹니다.",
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
  "reviewScope": "macOS ARM64에서 Compose 설정과 누락 변수 오류를 확인했습니다. Docker 엔진 실습과 systemd 부팅 검증은 절차로 제시합니다.",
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

Docker Desktop의 Linux VM에서 로컬 레지스트리에 올린 Spring Boot 이미지 두 개의 다이제스트로 같은 Compose 프로젝트의 교체와 롤백을 연습합니다. `0.9.0 → 1.0.0 → 0.9.0` 각 단계에서 Actuator가 `UP`을 보고하고 앱이 정확한 버전을 반환해야 통과입니다. 실제로 확인한 범위는 macOS ARM64의 Compose 설정입니다. 재부팅 후 시작은 별도 Linux VM에서, 실제 TLS와 외부 서비스 연결은 스테이징에서 확인합니다. Java 21, Maven, Actuator와 멀티스테이지 Dockerfile은 [앞 글의 Spring Boot 배포 예제](/ko/posts/2026-12-01-spring-boot-docker-deploy/)에서 준비합니다.

![두 릴리스 이미지를 빌드하고 로컬 레지스트리에 푸시합니다. 푸시 다이제스트를 저장하고 Compose pull과 up을 실행한 뒤 헬스와 버전을 확인합니다. 교체 뒤에는 직전 다이제스트로 같은 절차를 반복합니다.](/assets/img/architecture/spring-docker-rehearsal-ko.svg)

그림의 첫 세 단계는 두 릴리스 각각에 적용합니다. 교체에 실패하면 직전 정상 다이제스트로 같은 검사를 반복합니다. 정상 교체 뒤에도 마지막에 이전 버전으로 돌아가 복구 절차를 연습합니다.

## 환경별로 확인할 항목

| 환경 | 확인할 항목 |
| --- | --- |
| Docker Desktop 내부 Linux VM | Linux 이미지 빌드, 포트 게시, 로컬 레지스트리 푸시·풀, Compose 교체·복구 |
| 별도 Linux VM | 운영 대상의 CPU 아키텍처, systemd 부팅, 파일 소유권·권한, 방화벽, 프록시 |
| 스테이징 | 실제 TLS·도메인, 사설 레지스트리 접근 권한, 외부 서비스 연결, 관리형 DB |

Docker Desktop은 Linux VM에서 엔진을 실행하고 게시된 포트에 대한 요청을 호스트에서 VM으로 전달합니다. ARM64 Mac의 빌드가 성공해도 운영 대상이 x86-64라면 `linux/amd64` 이미지와 해당 아키텍처에서의 기동을 따로 확인하세요. [Docker Desktop 네트워킹](https://docs.docker.com/desktop/features/networking/) · [멀티플랫폼 빌드](https://docs.docker.com/build/building/multi-platform/)

## 응답에 릴리스 버전 넣기

앞 글의 `DeployDemoApplication`에 있는 `home()`을 바꿉니다. 기존 `GetMapping` import와 Actuator 설정을 그대로 사용합니다.

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Dockerfile의 실행 단계에서 마지막 `FROM` 뒤에 두 줄을 추가합니다. 빌드할 때 전달한 값이 컨테이너 환경 변수에 들어갑니다.

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## 로컬 레지스트리에 두 버전 푸시하기

Bash, Docker CLI 및 Compose, `curl`, `jq`가 필요합니다. 프로젝트 루트에서 명령 블록을 순서대로 실행하세요. 현재 context가 이 컴퓨터의 Docker Desktop을 가리키고, 엔진에 연결되며, 포트 `5500`과 `18080`, 레지스트리 이름과 Compose 프로젝트 이름이 비어 있는지 확인합니다. 이 HTTP 레지스트리에는 개인 실습 이미지만 올리세요.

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

Docker Engine 28.0.0 미만에서는 같은 L2 네트워크의 호스트가 localhost로 게시한 포트에 접근할 수 있습니다. 해당 버전에서는 신뢰할 수 있는 고립된 네트워크에서 실습하세요. 실제 레지스트리에는 TLS와 접근 제어를 적용합니다. [Docker 포트 게시](https://docs.docker.com/engine/network/port-publishing/) · [CNCF Distribution 레지스트리 배포](https://distribution.github.io/distribution/about/deploying/)

푸시 출력에서 해당 태그의 다이제스트를 읽고 `sha256:` 뒤에 16진수 소문자 64자리가 있는지 검사합니다. 빌드·푸시·검사에 실패하면 블록이 중단됩니다. 릴리스 파일의 `APP_IMAGE` 값은 `repo@sha256:…` 형식입니다. [다이제스트로 이미지 풀](https://docs.docker.com/reference/cli/docker/image/pull/)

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

## 같은 Compose 프로젝트에서 교체와 복구

프로젝트 루트에 `compose.yaml`을 저장합니다. `APP_IMAGE`는 필수 값이며 앱 포트는 호스트의 `127.0.0.1:18080`에 게시합니다.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

아래 Bash 블록은 같은 디렉터리에서 실행합니다. 상속된 `APP_IMAGE`를 해제해 각 `--env-file`의 값을 사용하고, 매번 `config --images`로 참조를 출력합니다. `pull app`이 성공한 이미지로만 `up`을 실행합니다. 블록이 실패하면 원인을 확인한 뒤 다음 블록으로 넘어가세요. [Compose 변수 우선순위](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

기동 후 30초 동안 검사를 시작할 수 있으며 각 HTTP 요청은 최대 2초입니다. `/actuator/health`의 `status`가 `UP`이고 `/`의 본문이 버전 문자열과 정확히 같아야 통과합니다. `up`이나 응답 검사가 실패하면 앱 로그를 확인합니다. 새 버전에서 실패하면 이전 버전 복구를 시도하고 전체 블록은 실패로 끝납니다.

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

세 번 모두 성공했을 때 버전 응답의 예상 순서입니다.

```text
0.9.0
1.0.0
0.9.0
```

컨테이너 하나를 교체하는 동안에는 잠깐 서비스가 끊길 수 있습니다. 이미지가 돌아가도 DB는 현재 스키마와 데이터를 유지합니다. 이전 앱이 변경된 스키마에서 읽고 쓸 수 있는지 별도로 확인하세요. [Spring Boot·PostgreSQL 롤백 실습](/ko/posts/2026-11-29-spring-postgres-rollback/)

실습이 끝나면 생성한 Compose 프로젝트와 레지스트리 컨테이너 및 그 익명 볼륨만 정리합니다. 검사에 쓸 릴리스 파일과 이미지 캐시는 남습니다.

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## systemctl로 별도 Linux VM의 부팅 확인하기

systemd를 쓰는 별도 실습 VM에서 rootful Docker Engine의 `docker.service`와 Compose 플러그인을 사용합니다. `/opt/spring-rehearsal`에 같은 `compose.yaml`과 마지막으로 검증한 이미지 참조를 담은 `release-current.env`를 둡니다. `127.0.0.1`은 VM 자신입니다. VM에서 접근할 수 있는 레지스트리의 호스트명·포트·저장소가 이미지 참조와 일치해야 합니다. 그 레지스트리가 제공하는 검증된 다이제스트와 VM 아키텍처에 맞는 이미지를 사용하고, 비공개 이미지의 경우 pull을 수행할 관리자 계정에 읽기 권한을 준비하세요.

Docker의 절대 경로를 확인합니다. 예제는 `/usr/bin/docker`를 사용하므로 설치 경로가 다르면 아래 명령과 유닛의 두 실행 경로를 함께 바꿉니다. 파일에 저장한 다이제스트를 확인하고 rootful 엔진에 이미지를 미리 내려받습니다.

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

다음 내용을 `/etc/systemd/system/spring-rehearsal.service`에 저장합니다. Docker 서비스가 시작된 뒤 로컬에 확보한 이미지를 실행합니다. 부팅 단계에서 레지스트리 연결, 인증, 다운로드를 기다리지 않도록 pull을 생략하므로 지정한 다이제스트가 이 엔진에 이미 있어야 합니다. [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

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

유닛을 검사하고 등록합니다. 아래 상태·HTTP 검사 블록을 먼저 실행하고, 실습 VM을 재부팅한 뒤 같은 블록을 다시 실행합니다.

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

재접속 후 현재 부팅의 상태와 저널을 읽고 HTTP를 확인하세요. 예시는 `release-current.env`가 검증한 `0.9.0` 이미지일 때입니다. `active (exited)`는 시작 명령이 성공했다는 뜻입니다. 앱의 연속 감시나 헬스 판정은 별도로 수행합니다.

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

## 실제로 확인한 범위

macOS ARM64의 Docker CLI 24.0.5는 `desktop-linux` 엔진에 연결하지 못했습니다. Compose v2.20.2-desktop.1의 설정 검사에서는 두 더미 다이제스트와 `18080:8080` 포트 매핑이 해석됐고, 필수 `APP_IMAGE` 값이 빠지면 실패했습니다. 이미지 빌드, 레지스트리 푸시, 컨테이너 교체·복구, systemd 유닛 등록, VM 재부팅은 실행하지 않았습니다.
