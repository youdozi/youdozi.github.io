---
{
  "title": "Orca Worktrees in Practice: A Spring Boot Feature and Bug Fix in Parallel",
  "description": "Start a feature and bug fix from the same main branch, then reproduce setup, a Spring Boot port collision, independent tests, PR order, and safe cleanup.",
  "language": "en",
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
  "reviewScope": "Verified worktree creation, parent linkage, setup, and removal with Orca CLI 1.4.311 on macOS. Verified tests, port collision, local squash integration, and backup recovery using JDK 21 and Maven 3.9.11.",
  "reviewSources": [
    "https://orca.dev/docs/model/worktrees",
    "https://orca.dev/docs/model/orca-yaml",
    "https://orca.dev/docs/cli/reference",
    "https://docs.spring.io/spring-boot/3.5/how-to/webserver.html",
    "https://git-scm.com/docs/git-worktree"
  ]
}
---

To add a Spring Boot feature alongside a bug fix, **create both worktrees from the same `main` and run the apps on separate ports.** Orca can nest the workspaces while you choose each Git base independently. In this exercise, you add `/status` alongside a shipping-fee boundary fix and use HTTP responses to see which changes each process is running.

![Create status API and shipping-fee worktrees from the same main commit. The second app fails if both bind the same port. Check both apps on separate ports, integrate the fee fix and then the status API, and clean up.](/assets/img/architecture/orca-worktree-spring-boot-en.svg)

The diagram goes from splitting work at the base commit to testing the integrated code. Worktree creation, setup, parent linkage, and removal were checked with Orca CLI 1.4.311 on macOS. App execution and squash integration were verified locally in a disposable Git repository. The sample used no remote PRs, coding agents, containers, or shared database. For opening a first workspace, see the [Orca introduction](/en/posts/2026-11-12-orca-worktree-guide/). For tool selection, see the [T3 Code, Orca, and Herdr comparison](/en/posts/2026-11-16-t3code-orca-herdr/).

## Prepare the base branch and setup files

Use a POSIX shell with JDK 21, Maven 3.9.11, Git, the Orca CLI, `jq`, and `curl`. The first Maven build downloads dependencies. Run the exercise in the new directory created below.

```sh
lab=$(mktemp -d)
repo="$lab/spring-worktree-lab"
mkdir -p "$repo/src/main/java/example" "$repo/src/test/java/example" "$repo/scripts"
git -C "$repo" init -b main
cd "$repo"
```

Pin Spring Boot 3.5.8 in `pom.xml`.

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

The `/fee` endpoint in `src/main/java/example/Lab.java` returns zero only when the total **exceeds** 50. The requirement is free shipping at 50 or more.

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

Start with a test in `src/test/java/example/FeeTest.java` that checks only 49.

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

In the repository’s `.gitignore`, list worktree-local configuration and build output.

```text
target/
.local/
```

Use `orca.yaml` to run the setup script in each new worktree.

```yaml
scripts:
  setup: |
    sh scripts/init-worktree.sh
```

`scripts/init-worktree.sh` writes a loopback address and `server.port=0` only when the file is absent. Each worktree gets its own ignored settings file. Port 0 asks the operating system to choose an available port at startup. [Orca setup configuration](https://orca.dev/docs/model/orca-yaml) · [Spring Boot server ports](https://docs.spring.io/spring-boot/3.5/how-to/webserver.html)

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

## Start the child workspace from the same main

Commit the files first so both worktrees read the same setup. If the disposable repo has no Git author configured, set `git config user.name` and `git config user.email` locally before committing.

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

`--parent-worktree` controls placement in the Orca sidebar. `--base-branch` controls the Git starting point. Both tasks use `main` because they are independent. If a feature actually depends on a fix commit, use that branch as its starting point, integrate the fix PR first, then recheck the feature PR’s base and diff. [Orca worktrees](https://orca.dev/docs/model/worktrees) · [CLI reference](https://orca.dev/docs/cli/reference)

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

In the exercise, both HEADs pointed to the same initial commit and Orca recorded the child relationship. If the settings file is missing, check whether the **Setup** terminal has finished and whether the selected base contains `orca.yaml` and the script. If creation is blocked, first check the paths and branches Git knows about.

```sh
git worktree list --porcelain
git show-ref --verify refs/heads/main
git -C "$fee_tree" status --short
```

Trying to check out `lab-fee` again while its original worktree existed produced Git’s `already checked out` error. Open the listed worktree or use another branch. If a path has disappeared, first check for a move and any changes that still need saving. [Git worktree documentation](https://git-scm.com/docs/git-worktree)

## Test the feature and reproduce the bug separately

Add `src/main/java/example/StatusController.java` in the feature worktree.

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

`src/test/java/example/StatusTest.java` uses MockMvc to check the status code and response body.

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

In the fix worktree, replace `src/test/java/example/FeeTest.java` with this version to reproduce the boundary failure.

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

The test reported `expected: <0> but was: <5>`. Change the return expression in the fix worktree’s `Lab.java` and build again.

```java
return total >= 50 ? 0 : 5;
```

```sh
(cd "$fee_tree" && mvn package)
```

Both branches passed two tests. The feature branch checked the status API and 49. The fix branch checked 49 and 50.

## Reproduce a port collision and separate the apps

Start the feature app in the first terminal. In any other terminal, reassign the worktree path variables from above or enter the paths directly.

```sh
cd "$status_tree"
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

Read the actual port from Tomcat’s startup log. Enter that same port for the fix app in a second terminal while the first app is still running.

```sh
cd "$fee_tree"
printf 'Status worktree port: '
read -r status_port
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties \
  --server.port="$status_port"
```

The log reported `Port 50732 was already in use`. Run the app again in the fix worktree with the port override removed so the operating system assigns a separate port.

```sh
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

In a separate shell, enter the two ports printed in the logs. The example used 50732 and 50738. The numbers can change on each run.

```sh
printf 'Status and fee ports, separated by a space: '
read -r status_port fee_port
curl -fsS "http://127.0.0.1:$status_port/status"
curl -fsS "http://127.0.0.1:$status_port/fee?total=50"
curl -fsS "http://127.0.0.1:$fee_port/fee?total=50"
curl -sS -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$fee_port/status"
```

The responses were `ready`, `5`, `0`, and `404` in order. After verifying both apps were running different code at the same time, stop each app with Ctrl+C in the terminal that started it. If you add a database or queue later, choose names for each task’s database and queue too.

## Review the fix PR first and clean up after integration

Target `main` with both PRs. Review the fix’s two files and boundary test first, then check that the feature PR contains only the controller and its test. The `main...branch` diff shows branch changes since the common ancestor.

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

The exercise reproduced the PR order with local squash merges. Immediately after integrating the fee fix, the files on the fix branch and `main` matched, while `git merge-base --is-ancestor` showed that the original commit was outside main’s ancestry. After integrating the feature, all three tests passed on `main`. In a hosted repo, recheck the second PR’s diff and required checks against the updated `main` after the first PR merges.

```sh
git merge --squash "$fee_branch"
git commit -m "Squash fee fix"
git diff --exit-code main "$fee_branch"
git merge --squash "$status_branch"
git commit -m "Squash status feature"
mvn test
```

Before cleanup, inspect tracked, untracked, and ignored files in each worktree. The two path-scoped diffs below confirm that the integrated files match the original changes in this example. If several PRs touch the same files, inspect the merge record and current behavior too.

```sh
for tree in "$fee_tree" "$status_tree"; do
  git -C "$tree" status --short --ignored
done
git log --oneline -3 main
git diff main "$fee_branch" -- src/main/java/example/Lab.java src/test/java/example/FeeTest.java
git diff main "$status_branch" -- src/main/java/example/StatusController.java src/test/java/example/StatusTest.java
```

Save any files or commits you need first. A branch preserves committed content only, so copy uncommitted and important ignored files separately. The exercise recovered the original fix commit into a separate worktree using a backup branch.

```sh
git branch backup/lab-fee "$fee_branch"
git worktree add "$lab/recovered-fee" backup/lab-fee
git -C "$lab/recovered-fee" log -1 --oneline
git worktree remove "$lab/recovered-fee"
```

After checking what needs saving in both worktrees, remove the child first. With the installed CLI, both directories were removed and the original branches remained. Check each command’s `branchDeleted` result and `git worktree list`. If `git branch -d` refuses after a squash, check the PR’s merge status and the commits you need to preserve first.

```sh
orca worktree rm --worktree "path:$fee_tree" --json
orca worktree rm --worktree "path:$status_tree" --json
git worktree list
```
