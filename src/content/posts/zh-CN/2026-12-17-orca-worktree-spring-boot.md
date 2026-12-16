---
{
  "title": "Orca 工作树实战：并行开发 Spring Boot 功能与修复缺陷",
  "description": "从同一个 main 分出功能和修复工作树，亲手验证初始化脚本、Spring Boot 端口冲突、独立测试、PR 顺序和安全清理。",
  "language": "zh-CN",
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
  "reviewScope": "在 macOS 上用 Orca CLI 1.4.311 验证临时工作树的创建、父子关系、初始化和删除。使用 JDK 21 和 Maven 3.9.11 验证测试、端口冲突、本地 squash 合并和备份恢复。",
  "reviewSources": [
    "https://orca.dev/docs/model/worktrees",
    "https://orca.dev/docs/model/orca-yaml",
    "https://orca.dev/docs/cli/reference",
    "https://docs.spring.io/spring-boot/3.5/how-to/webserver.html",
    "https://git-scm.com/docs/git-worktree"
  ]
}
---

同时开发 Spring Boot 功能和修复缺陷时，**从同一个 `main` 创建两个工作树，让应用监听不同端口。** Orca 可以把工作区组织成父子关系，每个工作树的 Git 基准分支仍可单独选择。本练习一边添加 `/status`，一边修复运费边界条件，再用 HTTP 响应确认各进程运行的是哪份代码。

![从同一个 main 提交创建状态接口和运费修复工作树。两个应用绑定同一端口时，第二个启动失败。分配不同端口后检查两个应用，依次合并运费修复和状态接口，再清理工作树。](/assets/img/architecture/orca-worktree-spring-boot-zh-CN.svg)

图中展示了从基准提交拆分任务到测试合并结果的过程。工作树的创建、初始化、父子关联和删除使用 macOS 上的 Orca CLI 1.4.311 验证。应用运行与 squash 合并在一次性本地 Git 仓库中验证。示例未使用远程 PR、编码代理、容器或共享数据库。第一次打开工作区可参考 [Orca 入门](/zh-CN/posts/2026-11-12-orca-worktree-guide/)，需要选工具时可阅读 [T3 Code、Orca 与 Herdr 对比](/zh-CN/posts/2026-11-16-t3code-orca-herdr/)。

## 准备基准分支和初始化文件

使用装有 JDK 21、Maven 3.9.11、Git、Orca CLI、`jq` 和 `curl` 的 POSIX shell。Maven 首次构建会下载依赖。请在下方命令创建的新目录中完成练习。

```sh
lab=$(mktemp -d)
repo="$lab/spring-worktree-lab"
mkdir -p "$repo/src/main/java/example" "$repo/src/test/java/example" "$repo/scripts"
git -C "$repo" init -b main
cd "$repo"
```

在 `pom.xml` 中指定 Spring Boot 3.5.8。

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

`src/main/java/example/Lab.java` 中的 `/fee` 只在订单总额**超过** 50 时返回 0。实际要求是满 50 免运费。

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

先在 `src/test/java/example/FeeTest.java` 写一项只检查 49 的测试。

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

在仓库根目录的 `.gitignore` 中加入工作树本地配置和构建输出。

```text
target/
.local/
```

通过 `orca.yaml` 在新工作树中运行初始化脚本。

```yaml
scripts:
  setup: |
    sh scripts/init-worktree.sh
```

`scripts/init-worktree.sh` 只在配置文件不存在时写入回环地址和 `server.port=0`。每个工作树都有自己的配置文件，Git 会忽略它。端口 0 表示应用启动时由操作系统分配空闲端口。 [Orca 初始化配置](https://orca.dev/docs/model/orca-yaml) · [Spring Boot 服务端口](https://docs.spring.io/spring-boot/3.5/how-to/webserver.html)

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

## 子工作区也从同一个 main 开始

先提交这些文件，让两个工作树读取同一份初始化配置。如果临时仓库没有设置 Git 作者，提交前用 `git config user.name` 和 `git config user.email` 在当前仓库设置。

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

`--parent-worktree` 控制工作区在 Orca 侧边栏中的位置，`--base-branch` 决定 Git 的起点。两个任务彼此独立，所以都从 `main` 开始。如果功能确实依赖某个修复提交，就从修复分支开始。先合并修复 PR，再检查功能 PR 的目标分支和变更。 [Orca 工作树](https://orca.dev/docs/model/worktrees) · [CLI 参考](https://orca.dev/docs/cli/reference)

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

练习中，两个 HEAD 都指向同一个初始提交，Orca 也记录了父子关系。如果找不到配置文件，检查 **Setup** 终端是否已运行完毕，并确认所选基准包含 `orca.yaml` 和脚本。如果工作树创建失败，先查看 Git 记录的目录和分支。

```sh
git worktree list --porcelain
git show-ref --verify refs/heads/main
git -C "$fee_tree" status --short
```

原工作树仍存在时，尝试再次检出 `lab-fee`，Git 返回了 `already checked out`。打开列表中的现有工作树，或换用另一个分支。如果路径消失了，先确认目录是否被移动、还有没有需要保存的改动。 [Git worktree 文档](https://git-scm.com/docs/git-worktree)

## 分开测试功能与复现缺陷

在功能工作树中添加 `src/main/java/example/StatusController.java`。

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

`src/test/java/example/StatusTest.java` 使用 MockMvc 检查状态码和响应正文。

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

在修复工作树中，用下面的代码替换 `src/test/java/example/FeeTest.java`，复现边界值错误。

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

测试实际报出 `expected: <0> but was: <5>`。修改修复工作树中 `Lab.java` 的返回表达式，然后重新构建。

```java
return total >= 50 ? 0 : 5;
```

```sh
(cd "$fee_tree" && mvn package)
```

两个分支各通过 2 项测试。功能分支验证状态接口和 49，修复分支验证 49 和 50。

## 复现端口冲突，再分开运行

在第一个终端启动功能应用。换到别的终端时，重新设置前面取得的工作树路径变量，或直接输入路径。

```sh
cd "$status_tree"
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

从 Tomcat 启动日志读取实际端口。保持第一个应用运行，在第二个终端用同一个端口启动修复应用。

```sh
cd "$fee_tree"
printf 'Status worktree port: '
read -r status_port
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties \
  --server.port="$status_port"
```

日志实际记录了 `Port 50732 was already in use`。在修复工作树重新运行，去掉命令行的端口覆盖参数，操作系统就会分配另一个端口。

```sh
java -jar target/worktree-lab-0.0.1.jar \
  --spring.config.additional-location=file:./.local/application.properties
```

在单独的 shell 中输入两个日志里的端口。实验中是 50732 和 50738，每次运行的端口可能不同。

```sh
printf 'Status and fee ports, separated by a space: '
read -r status_port fee_port
curl -fsS "http://127.0.0.1:$status_port/status"
curl -fsS "http://127.0.0.1:$status_port/fee?total=50"
curl -fsS "http://127.0.0.1:$fee_port/fee?total=50"
curl -sS -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$fee_port/status"
```

实际响应依次为 `ready`、`5`、`0` 和 `404`。确认两份不同代码同时运行后，在启动各应用的终端按 Ctrl+C 停止进程。以后如果接入数据库或队列，也要为每项任务分别指定数据库名和队列名。

## 先审修复 PR，合并后再清理

两个 PR 都以 `main` 为目标。先检查运费修复涉及的两个文件和边界测试，再确认功能 PR 中只有控制器及其测试。`main...branch` 比较会显示从共同祖先开始的分支变更。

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

练习通过本地 squash 合并复现 PR 顺序。运费修复合并后，修复分支与 `main` 的文件内容相同，而 `git merge-base --is-ancestor` 显示原提交并非 `main` 的祖先。功能也合并后，`main` 上 3 项测试全部通过。在托管仓库中，合并第一个 PR 后，针对更新后的 `main` 重新检查第二个 PR 的差异和必需检查结果。

```sh
git merge --squash "$fee_branch"
git commit -m "Squash fee fix"
git diff --exit-code main "$fee_branch"
git merge --squash "$status_branch"
git commit -m "Squash status feature"
mvn test
```

清理前，检查每个工作树中已跟踪、未跟踪和被忽略的文件。下面两条限定路径的 diff 用来确认本例中合并后的文件和原改动一致。如果几个 PR 修改了同一个文件，还要查看合并记录并确认当前行为。

```sh
for tree in "$fee_tree" "$status_tree"; do
  git -C "$tree" status --short --ignored
done
git log --oneline -3 main
git diff main "$fee_branch" -- src/main/java/example/Lab.java src/test/java/example/FeeTest.java
git diff main "$status_branch" -- src/main/java/example/StatusController.java src/test/java/example/StatusTest.java
```

先保存需要保留的文件或提交。分支只保留已提交的内容，未提交的文件和重要的忽略文件需要单独复制。练习中，通过备份分支在另一个工作树中恢复了修复分支的原提交。

```sh
git branch backup/lab-fee "$fee_branch"
git worktree add "$lab/recovered-fee" backup/lab-fee
git -C "$lab/recovered-fee" log -1 --oneline
git worktree remove "$lab/recovered-fee"
```

检查两个工作树中需要保留的内容后，先删除子工作树。实测 CLI 删除了两个目录，原分支仍然存在。检查每次命令返回的 `branchDeleted` 和 `git worktree list`。如果 squash 后 `git branch -d` 拒绝删除，先确认 PR 的合并状态和需要保留的提交。

```sh
orca worktree rm --worktree "path:$fee_tree" --json
orca worktree rm --worktree "path:$status_tree" --json
git worktree list
```
