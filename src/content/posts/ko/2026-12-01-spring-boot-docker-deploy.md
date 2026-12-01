---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "ko",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Docker로 Spring Boot 배포하기 — JAR 빌드부터 이미지 롤백까지",
  "description": "기존 Spring Boot 앱을 Maven으로 빌드하고, 이미지 다이제스트로 Linux 서버 한 대에 배포하고 되돌립니다.",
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
  "reviewScope": "Spring Boot, Docker, GitHub 공식 문서를 대조했습니다. macOS ARM64에서 Maven verify, 실행 JAR과 두 HTTP 응답, Compose의 이미지·포트 해석을 확인했습니다.",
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

Spring Boot 앱을 Docker로 배포할 때는 빌드 호스트가 푸시한 이미지의 다이제스트를 기록하고 서버에서 그 다이제스트로 실행하세요. 응답 검증에 실패하면 직전 정상 다이제스트를 같은 Compose 프로젝트에 적용해 이미지를 되돌릴 수 있습니다. 이 글은 Java 21, Spring Boot 3.5.16을 사용하는 기존 Maven 앱과 Docker Engine 및 Compose가 설치된 Linux 서버 한 대를 전제로 합니다.

![소스를 Maven으로 검증해 실행 JAR을 만들고 이미지를 빌드합니다. 레지스트리에 푸시한 다이제스트로 Compose를 실행한 뒤 헬스와 앱 경로를 확인합니다. 실패하면 직전 정상 다이제스트로 돌아가 같은 검사를 반복합니다.](/assets/img/architecture/spring-boot-docker-deploy-ko.svg)

새 이미지와 이전 이미지는 같은 Compose 실행 및 응답 확인 단계를 거칩니다.

## Maven으로 실행 JAR 만들기

기존 `pom.xml`에 `spring-boot-starter-web`, `spring-boot-starter-actuator`, `spring-boot-maven-plugin`을 선언하고 `<build>` 안에 `<finalName>app</finalName>`을 지정합니다. `spring-boot-starter-parent`는 플러그인의 `repackage` 실행을 미리 설정합니다. 다른 부모 POM을 쓰면 플러그인의 `<executions>`에 `repackage` 목표를 명시적으로 추가하세요. 프로젝트 루트에서 `mvn -B verify`를 실행하면 설정된 검사와 패키징을 거쳐 실행 가능한 `target/app.jar`가 생깁니다. [Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

아래 코드는 `src/main/java/example/deploy/DeployDemoApplication.java`에 둘 수 있는 최소 예제입니다. 기존 앱에는 현재의 시작 클래스와 실제 대표 경로를 사용하세요. 예제에서 `GET /`는 `spring-deploy-demo`를 반환하고, 기본 Actuator 설정은 `/actuator/health`를 제공합니다. [Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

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

## Dockerfile에서 빌드와 실행 환경 나누기

프로젝트 루트에 다음 `.dockerignore`를 둬 생성물과 Git 메타데이터가 빌드 컨텍스트에 들어가지 않게 합니다.

```text
target/
.git/
build-metadata.json
release-*.env
```

같은 위치에 `Dockerfile`을 둡니다. 첫 단계가 Maven으로 JAR을 만들고, 실행 단계에는 그 JAR만 복사합니다. 앱은 UID와 GID `10001`로 실행됩니다. 운영 앱이 파일을 써야 한다면 필요한 디렉터리나 볼륨에 그 UID/GID의 쓰기 권한을 따로 준비하세요. [Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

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

## 레지스트리에 푸시하고 다이제스트 기록하기

Buildx와 `jq`가 있는 CI 또는 빌드 호스트에서 실행합니다. `ghcr.io/example/spring-app`을 실제 레지스트리 경로로 바꾸고, 이미지 업로드에는 쓰기 권한을 사용하세요. 예시는 대상 Linux 서버가 x86-64이므로 `linux/amd64`로 빌드합니다. ARM64 서버라면 `linux/arm64`를 지정합니다. 푸시나 다이제스트 읽기에 실패하면 명령 블록은 그 자리에서 종료합니다. [Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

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

`1.0.0` 태그는 릴리스를 찾기 위한 이름입니다. 배포에는 `release-1.0.0.env`에 기록된 `APP_IMAGE=레지스트리경로@sha256:…`를 사용합니다. 직전 정상 릴리스 파일과 해당 이미지가 레지스트리에서 계속 내려받을 수 있도록 둘 다 보존하세요. [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Linux 서버에 배포하고 응답 확인하기

서버의 같은 배포 디렉터리에 `compose.yaml`과 릴리스 파일들을 둡니다. 비공개 이미지에는 읽기 권한만 있는 서버 자격 증명을 사용합니다. 빌드 호스트의 쓰기 자격 증명은 빌드 쪽에 두고, 앱 비밀값은 서버의 비밀 관리 방식으로 주입하세요.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

아래 명령은 같은 디렉터리와 Compose 프로젝트에서 실행합니다. `unset APP_IMAGE`로 셸 변수의 우선 적용을 막습니다. `config --images`의 출력이 예정된 다이제스트인지 확인한 뒤 같은 릴리스 파일로 이미지를 내려받아 서비스를 교체합니다. 명령을 한 줄씩 실행할 경우 실패한 단계에서 멈추세요. [Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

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

앱 기동을 기다리는 동안 헬스 요청을 재시도합니다. 두 응답이 각각 `{"status":"UP"}`와 `spring-deploy-demo`인지 확인하세요. 기동이나 응답이 예상과 다르면 `docker compose --env-file release-1.0.0.env logs --tail=100 app`으로 시작 로그를 확인합니다.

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

포트는 서버의 `127.0.0.1:8080`에 게시합니다. Docker Engine 28.0.0 미만에서는 같은 L2 네트워크의 호스트도 localhost에 게시한 포트에 닿을 수 있습니다. 외부 공개가 필요한 서비스는 역방향 프록시를 거친 외부 대표 URL에서도 실제 응답을 확인하세요. [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## 직전 정상 다이제스트로 복구하기

직전 정상 릴리스가 `release-0.9.0.env`라면 같은 디렉터리와 프로젝트에서 다음 명령을 실행합니다. 기동 후 위의 두 응답과 외부 공개 시 프록시 경로를 다시 확인하세요. 단일 호스트에서 컨테이너를 교체하는 동안에는 짧은 중단이 생길 수 있습니다.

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

이미지 롤백 뒤에도 DB 스키마와 데이터는 현재 상태에 남습니다. 배포 전에 이전 앱이 마이그레이션을 마친 DB에서 읽고 쓸 수 있는지 확인하고, 데이터 복구가 필요하면 DB의 별도 복구 절차를 사용하세요. [Spring Boot·PostgreSQL 롤백 실습](/ko/posts/2026-11-29-spring-postgres-rollback/)

## 실행으로 확인한 범위

12월 1일 KST에 macOS ARM64에서 Zulu Java 21.0.1, Maven 3.9.5, Spring Boot 3.5.16으로 예제의 `mvn -q -B verify`가 성공했습니다. 예제에는 앱 테스트가 없었습니다. 실행 가능한 `target/app.jar`를 로컬 JVM에서 시작해 헬스 `{"status":"UP"}`와 `GET /`의 `spring-deploy-demo`를 확인했습니다. Compose 2.20.2-desktop.1의 `config`로 예시 다이제스트와 포트 매핑 해석도 확인했습니다. Docker CLI 24.0.5는 엔진에 연결할 수 없었습니다. 이미지 빌드·실행, 레지스트리 푸시, 원격 서버 배포·롤백은 절차로만 제시합니다.
