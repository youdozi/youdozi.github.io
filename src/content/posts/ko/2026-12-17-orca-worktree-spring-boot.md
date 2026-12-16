---
{
  "title": "Orca Worktree 실전: Spring Boot 기능 추가와 버그 수정을 병렬로",
  "description": "같은 main에서 기능과 버그 수정 작업 트리를 만들고, 초기화 스크립트, Spring Boot 포트 충돌, 테스트, PR 순서와 안전한 정리를 재현합니다.",
  "language": "ko",
  "translationKey": "2026-12-17-orca-worktree-spring-boot",
  "routeSlug": "2026-12-17-orca-worktree-spring-boot",
  "kind": "post",
  "publishedAt": "2026-12-17T05:39:08+09:00",
  "categories": [
    "util"
  ],
  "tags": [
    "orca",
    "git-worktree",
    "spring-boot",
    "testing"
  ],
  "reviewedAt": "2026-12-17",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS의 Orca CLI 1.4.311로 임시 저장소의 작업 트리 생성·부모 연결·초기화·제거를 확인했습니다. JDK 21과 Maven 3.9.11로 테스트·포트 충돌·로컬 squash 통합·백업 복구를 검증했습니다.",
  "reviewSources": [
    "https://orca.dev/docs/model/worktrees",
    "https://orca.dev/docs/model/orca-yaml",
    "https://orca.dev/docs/cli/reference",
    "https://docs.spring.io/spring-boot/3.5/how-to/webserver.html",
    "https://git-scm.com/docs/git-worktree"
  ]
}
---

Spring Boot 기능 추가와 버그 수정을 동시에 진행하려면 **두 작업 트리를 같은 `main`에서 만들고, 앱을 서로 다른 포트에서 실행합니다.** Orca에서 두 작업을 부모와 자식으로 묶어도 Git 기준 브랜치는 따로 선택할 수 있습니다. 이 실습에서는 `/status`를 추가하는 동안 배송비 경계값을 수정하고, 어느 쪽 변경이 실행 중인지 HTTP 응답으로 확인합니다.

![같은 main에서 상태 API와 배송비 수정 작업 트리를 만든다. 두 앱이 같은 포트에 바인딩하면 두 번째가 실패한다. 다른 포트에서 두 앱을 확인하고 배송비 수정, 상태 API 순으로 통합한 뒤 정리한다.](/assets/img/architecture/orca-worktree-spring-boot-ko.svg)

그림은 기준 커밋에서 작업을 나누는 시점부터 합친 코드를 테스트하는 시점까지 보여줍니다. Orca의 작업 트리 생성·초기화·부모 연결·제거는 macOS의 CLI 1.4.311에서 확인했습니다. 앱 실행과 squash 통합은 일회용 Git 저장소에서 로컬로 검증했습니다. 예제용 원격 PR, 에이전트 실행, 컨테이너나 공유 DB는 사용하지 않았습니다. 화면에서 처음 작업 공간을 여는 과정은 [Orca 입문](/ko/posts/2026-11-12-orca-worktree-guide/), 도구 선택은 [T3 Code·Orca·Herdr 비교](/ko/posts/2026-11-16-t3code-orca-herdr/)에서 이어서 볼 수 있습니다.

## 기준 브랜치와 초기화 파일 준비

JDK 21, Maven 3.9.11, Git, Orca CLI, `jq`, `curl`이 있는 POSIX 셸을 사용합니다. 첫 Maven 빌드는 의존성을 내려받습니다. 아래 명령으로 만든 새 디렉터리에서만 실습합니다.

```sh
lab=$(mktemp -d)
repo="$lab/spring-worktree-lab"
mkdir -p "$repo/src/main/java/example" "$repo/src/test/java/example" "$repo/scripts"
git -C "$repo" init -b main
cd "$repo"
```

`pom.xml`에 Spring Boot 3.5.8을 지정합니다.

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.5.8</version>
  </parent>
  <groupId>example</groupId>
  <artifactId>worktree-lab</artifactId>
  <version>0.0.1</version>
  <properties><java.version>21</java.version></properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build><plugins><plugin>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-maven-plugin</artifactId>
  </plugin></plugins></build>
</project>
```

`src/main/java/example/Lab.java`의 `/fee`는 합계가 50을 **초과**할 때만 0을 반환합니다. 요구사항은 50 이상 무료입니다.

```java
package example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class Lab {
    public static void main(String[] args) {
        SpringApplication.run(Lab.class, args);
    }

    @GetMapping("/fee")
    public int fee(@RequestParam int total) {
        return total > 50 ? 0 : 5;
    }
}
```

`src/test/java/example/FeeTest.java`에는 먼저 49만 검사하는 테스트를 둡니다.

```java
package example;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FeeTest {
    @Test
    void belowThresholdCostsFive() {
        assertEquals(5, new Lab().fee(49));
    }
}
```

저장소 루트의 `.gitignore`에 작업 트리별 설정과 빌드 결과를 추가합니다.

```text
target/
.local/
```

`orca.yaml`로 새 작업 트리에서 초기화 스크립트를 실행합니다.

```yaml
scripts:
  setup: |
    sh scripts/init-worktree.sh
```

`scripts/init-worktree.sh`는 기존 설정이 없을 때만 루프백 주소와 `server.port=0`을 기록합니다. 각 작업 트리의 설정 파일은 따로 생기고 Git에 들어가지 않습니다. 포트 0은 서버가 시작할 때 운영체제에 빈 포트를 요청하는 설정입니다. [Orca 초기화 설정](https://orca.dev/docs/model/orca-yaml) · [Spring Boot 서버 포트](https://docs.spring.io/spring-boot/3.5/how-to/webserver.html)

```sh
#!/bin/sh
set -eu
root=$(git rev-parse --show-toplevel)
cd "$root"
mkdir -p .local
if [ ! -f .local/application.properties ]; then
    printf 'server.address=127.0.0.1\nserver.port=0\n' > .local/application.properties
fi
printf '%s\n' "$root/.local/application.properties"
```

## 자식 작업 공간도 같은 main에서 시작

파일을 먼저 커밋해야 두 작업 트리에서 같은 설정을 읽습니다. 임시 저장소에 Git 작성자 설정이 없다면 커밋 전에 이 저장소에만 `git config user.name`과 `git config user.email`을 설정합니다.

```sh
git add .
git commit -m "Seed the Spring Boot lab"
orca repo add --path "$(pwd -P)" --kind git --json
repo_selector="path:$(pwd -P)"
orca worktree create --repo "$repo_selector" --name lab-status \
  --base-branch main --no-parent --setup run --json
orca worktree create --repo "$repo_selector" --name lab-fee \
  --base-branch main --parent-worktree name:lab-status --setup run --json
git worktree list --porcelain
```

`--parent-worktree`는 Orca 사이드바의 배치를 정하고 `--base-branch`는 Git의 출발점을 정합니다. 두 작업이 독립적이라 둘 다 `main`을 사용합니다. 기능이 픽스 커밋에 실제로 의존할 때는 그 브랜치를 출발점으로 삼고, 픽스 PR을 먼저 통합한 후 기능 PR의 기준과 차이를 다시 확인합니다. [Orca 작업 트리](https://orca.dev/docs/model/worktrees) · [CLI 레퍼런스](https://orca.dev/docs/cli/reference)

```sh
status_tree=$(orca worktree show --worktree name:lab-status --json | jq -er '.result.worktree.path')
fee_tree=$(orca worktree show --worktree name:lab-fee --json | jq -er '.result.worktree.path')
status_branch=$(git -C "$status_tree" branch --show-current)
fee_branch=$(git -C "$fee_tree" branch --show-current)
test "$(git -C "$status_tree" rev-parse HEAD)" = "$(git rev-parse main)"
test "$(git -C "$fee_tree" rev-parse HEAD)" = "$(git rev-parse main)"
(
  set -e
  for tree in "$status_tree" "$fee_tree"; do
    test -f "$tree/.local/application.properties"
    git -C "$tree" check-ignore .local/application.properties
  done
)
```

실습에서 두 HEAD가 같은 최초 커밋을 가리켰고 자식 관계도 확인했습니다. 초기화 파일이 보이지 않으면 Orca의 **Setup** 터미널이 끝났는지, 선택한 기준에 `orca.yaml`과 스크립트가 있는지 확인합니다. 생성 자체가 막혔다면 먼저 Git이 기록한 경로와 브랜치를 확인합니다.

```sh
git worktree list --porcelain
git show-ref --verify refs/heads/main
git -C "$fee_tree" status --short
```

`lab-fee`를 활성 상태로 둔 채 같은 브랜치를 다시 체크아웃하는 실험에서는 Git이 `already checked out`으로 거부했습니다. 목록의 기존 작업 트리를 열거나 다른 브랜치를 사용합니다. 경로가 사라졌다면 먼저 이동 여부와 남은 변경을 확인합니다. [Git worktree 문서](https://git-scm.com/docs/git-worktree)

## 기능 테스트와 버그 재현을 나눠 실행

기능 작업 트리에 `src/main/java/example/StatusController.java`를 추가합니다.

```java
package example;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class StatusController {
    @GetMapping("/status")
    String status() {
        return "ready";
    }
}
```

`src/test/java/example/StatusTest.java`는 MockMvc로 상태 코드와 본문을 검사합니다.

```java
package example;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class StatusTest {
    @Autowired MockMvc mvc;

    @Test
    void statusIsReady() throws Exception {
        mvc.perform(get("/status"))
            .andExpect(status().isOk())
            .andExpect(content().string("ready"));
    }
}
```

```sh
(cd "$status_tree" && mvn package)
```

수정 작업 트리에서는 `src/test/java/example/FeeTest.java`를 다음 내용으로 교체해 경계값을 재현합니다.

```java
package example;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FeeTest {
    @Test
    void thresholdIsFree() {
        assertEquals(0, new Lab().fee(50));
    }

    @Test
    void belowThresholdCostsFive() {
        assertEquals(5, new Lab().fee(49));
    }
}
```

```sh
(cd "$fee_tree" && mvn test)
```

실제로 `expected: <0> but was: <5>`가 발생했습니다. 수정 작업 트리의 `Lab.java`에서 반환식을 한 줄 바꾼 뒤 다시 빌드합니다.

```java
return total >= 50 ? 0 : 5;
```

```sh
(cd "$fee_tree" && mvn package)
```

두 브랜치에서 각각 2개 테스트가 통과했습니다. 기능 브랜치는 상태 API와 49를, 수정 브랜치는 49와 50을 확인했습니다.

## 같은 포트에서 실패한 뒤 두 포트로 분리

첫 터미널에서 다음 명령으로 기능 앱을 실행합니다. 다른 터미널에서는 앞서 구한 해당 작업 트리 경로 변수를 다시 지정하거나 직접 경로를 사용합니다.

```sh
cd "$status_tree"
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

Tomcat 시작 로그에서 실제 포트를 읽습니다. 두 번째 터미널에서 수정 앱에 같은 포트를 입력합니다. 첫 앱은 계속 실행 중이어야 합니다.

```sh
cd "$fee_tree"
printf 'Status worktree port: '
read -r status_port
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties \
  --server.port="$status_port"
```

실제로 `Port 50732 was already in use`가 기록됐습니다. 수정 작업 트리에서 포트 덮어쓰기를 빼고 다시 실행하면 운영체제가 다른 포트를 배정합니다.

```sh
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

별도 셸에서 각 로그에 나온 포트 두 개를 입력합니다. 실험에서는 50732와 50738이었으며 실행할 때마다 달라질 수 있습니다.

```sh
printf 'Status and fee ports, separated by a space: '
read -r status_port fee_port
curl -fsS "http://127.0.0.1:$status_port/status"
curl -fsS "http://127.0.0.1:$status_port/fee?total=50"
curl -fsS "http://127.0.0.1:$fee_port/fee?total=50"
curl -sS -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$fee_port/status"
```

실제 결과는 순서대로 `ready`, `5`, `0`, `404`였습니다. 두 작업 트리에서 서로 다른 코드가 동시에 실행된다는 것을 확인한 뒤, 두 앱을 띄운 각 터미널에서 Ctrl+C로 종료합니다. 이후에 DB나 큐를 붙이면 데이터베이스 이름과 큐 이름도 작업별로 정해야 합니다.

## 수정 PR부터 검토하고 병합 뒤 정리

수정 PR과 기능 PR의 대상은 모두 `main`입니다. 먼저 배송비 수정의 두 파일과 경계값 테스트를 검토한 다음, 기능 PR에서 컨트롤러와 테스트만 들어갔는지 확인합니다. `main...브랜치` 비교는 공통 조상 이후의 브랜치 변경을 보여줍니다.

```sh
cd "$repo"
for tree in "$fee_tree" "$status_tree"; do
  git -C "$tree" status --short
  git -C "$tree" add src
  git -C "$tree" diff --cached --check
  git -C "$tree" diff --cached
  git -C "$tree" commit -m "$(git -C "$tree" branch --show-current)"
  branch=$(git -C "$tree" branch --show-current)
  git log --oneline "main..$branch"
  git diff "main...$branch"
done
```

실습에서는 원격 PR 순서를 다음 로컬 squash로 재현했습니다. 배송비 수정만 병합한 직후에는 수정 브랜치와 `main`의 파일이 같았지만, `git merge-base --is-ancestor`로 확인하니 원래 커밋은 조상이 아니었습니다. 이어서 기능 변경을 합친 `main`에서 테스트 3개가 통과했습니다. 실제 저장소에서는 첫 PR 뒤 갱신된 `main`을 기준으로 두 번째 PR의 차이와 필수 검사를 다시 확인합니다.

```sh
git merge --squash "$fee_branch"
git commit -m "Squash fee fix"
git diff --exit-code main "$fee_branch"
git merge --squash "$status_branch"
git commit -m "Squash status feature"
mvn test
```

작업을 치우기 전 각 작업 트리의 추적 파일, 미추적 파일, 무시 파일을 확인합니다. 아래 두 경로 한정 diff는 이 예제의 합쳐진 파일이 원래 변경과 일치하는지 확인합니다. 여러 PR이 같은 파일을 바꿨다면 병합 기록과 현재 동작까지 확인합니다.

```sh
for tree in "$fee_tree" "$status_tree"; do
  git -C "$tree" status --short --ignored
done
git log --oneline -3 main
git diff main "$fee_branch" -- src/main/java/example/Lab.java src/test/java/example/FeeTest.java
git diff main "$status_branch" -- src/main/java/example/StatusController.java src/test/java/example/StatusTest.java
```

남길 파일이나 커밋이 있으면 먼저 보존합니다. 브랜치는 커밋된 내용만 보존하므로 미커밋 파일과 필요한 무시 파일은 따로 복사합니다. 실습에서는 백업 브랜치에서 수정 작업 트리의 원래 커밋을 별도 경로에 복원했습니다.

```sh
git branch backup/lab-fee "$fee_branch"
git worktree add "$lab/recovered-fee" backup/lab-fee
git -C "$lab/recovered-fee" log -1 --oneline
git worktree remove "$lab/recovered-fee"
```

두 작업 트리에서 보존이 필요한 내용을 확인한 다음 자식부터 제거합니다. 설치된 CLI에서는 두 폴더가 제거되고 원래 브랜치는 남았습니다. 각 명령이 반환한 `branchDeleted`와 `git worktree list`를 확인합니다. squash 뒤 `git branch -d`가 거부되면 먼저 PR의 병합 상태와 보존할 커밋을 확인합니다.

```sh
orca worktree rm --worktree "path:$fee_tree" --json
orca worktree rm --worktree "path:$status_tree" --json
git worktree list
```
