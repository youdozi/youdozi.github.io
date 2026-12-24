---
{
  "title": "在 T3 Code 中连接 Codex 和 Claude Code：从配置到故障排查",
  "description": "在 T3 Code 中检查 Codex 和 Claude Code，用同一提交的两个 worktree 验证 Spring Boot 订单 API，排查认证、路径、权限和上下文故障。",
  "language": "zh-CN",
  "translationKey": "2026-12-19-t3-code-codex-claude-code",
  "routeSlug": "2026-12-19-t3-code-codex-claude-code",
  "kind": "post",
  "publishedAt": "2026-12-19T12:07:58+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "t3-code",
    "codex",
    "claude-code",
    "git-worktree",
    "spring-boot"
  ],
  "reviewedAt": "2026-12-19",
  "reviewStatus": "source-audited",
  "reviewScope": "在 macOS arm64 上验证了已有 Codex 登录、T3 Code 任务、Claude Code 未认证状态，以及两个 worktree 的独立测试。",
  "reviewSources": [
    "https://github.com/pingdotgg/t3code/releases/tag/v0.1.16",
    "https://github.com/openai/codex/releases/tag/rust-v0.179.0",
    "https://github.com/anthropics/claude-code/releases/tag/v2.1.353",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md#providers",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/thread-sidebar.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md",
    "https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/permission-modes.md",
    "https://learn.chatgpt.com/docs/cli/reference",
    "https://code.claude.com/docs/en/cli-reference",
    "https://code.claude.com/docs/en/model-config"
  ]
}
---

要在 T3 Code 中运行 Codex 或 Claude Code，**先在实际执行环境中检查提供方状态，再为新会话选择提供方、模型和 worktree。** 本次实操中，Codex 使用已有的 ChatGPT 登录修复了订单 API。Claude Code 已安装，但没有认证，因此我在另一份 worktree 中手动实现并测试了对应任务。

首次安装可参考 [从 GitHub 安装 T3 Code 并打开第一个项目](/zh-CN/posts/2026-12-17-t3-code-github-first-project/)。想比较各工具的终端操作，可阅读 [T3 Code、Orca 和 Herdr 同任务对比](/zh-CN/posts/2026-12-17-t3-code-orca-herdr-same-task/)。有关分支初始化和 Spring Boot 端口分离，请参阅 [Orca worktree 实战](/zh-CN/posts/2026-12-17-orca-worktree-spring-boot/)。连接完成后，如何交代一个小修改，并通过 diff 和测试进行审查，可参阅 [T3 Code 工作流程](/zh-CN/posts/2026-11-12-t3-code-workflow/)。

核对日期为 2026 年 12 月 19 日。GitHub 最新稳定版及发布时间（UTC）分别为 [T3 Code v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) 12 月 12 日 12:02、[Codex CLI 0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0) 12 月 17 日 22:51、[Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) 12 月 18 日 20:34。macOS arm64 实操使用 T3 Code v0.1.16、已有的 Codex CLI **0.177.4**、临时安装的 Claude Code **2.1.353**、JDK 21.0.1 和 Maven 3.9.12。

![在运行 T3 Code 的环境中检查提供方状态。提供方就绪时选择模型并启动会话；未就绪时记录阻塞原因，可在单独的 worktree 手动复现。核对共同的基准提交、变更文件和测试结果。](/assets/img/architecture/2026-12-19-t3-code-codex-claude-code-zh-CN.svg)

## T3 Code 的提供方连接和终端会话

进入 **Settings → Providers**，选择实际执行环境并检查状态。使用远程服务器或 WSL 时，在对应环境中安装 CLI 并完成认证。用 `codex login status` 和 `claude auth status` 检查已有登录。如果需要使用获授权的账号登录，欢迎页面的 **Set up** 会启动安装和登录流程，也可分别运行 `codex login` 或 `claude auth login`。如果 PATH 不同，在提供方的 **Binary path** 中填写执行环境里的绝对路径。 [安装与环境设置](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md#providers) · [Codex CLI 命令参考](https://learn.chatgpt.com/docs/cli/reference) · [Claude Code CLI 命令参考](https://code.claude.com/docs/en/cli-reference)

在 T3 会话中使用已有的 Codex CLI 时，Codex 提供方会运行 **Codex App Server**。**Connect a ChatGPT account instead** 使用 T3 管理的另一套 Codex 运行时。Claude 提供方通过 **Claude Agent SDK** 运行 Claude Code 并使用其 CLI 登录。在内置终端中直接运行 `codex` 或 `claude` 会开启独立的 CLI 会话。终端登录成功或收到回复后，还要验证 T3 会话自身的连接。 [Codex 提供方](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude 提供方](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md) · [Claude 适配器](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts) · [T3 终端](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

在新 T3 会话的模型选择器中，先选提供方实例，再选该账号可用的模型。两个交互式 CLI 都支持 `/model`。实操中，T3 会话和 Codex CLI 均指定了 `gpt-6.2-sol`。Claude 卡片列出了模型，但同时显示未认证，与 `claude auth status` 的 `loggedIn=false`、`authMethod=none` 一致。`t3 thread start` 返回该项目的提供方实例处于禁用状态。Claude 路线在此停止，账号和账单设置保持原样。 [会话与模型选择](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/thread-sidebar.md) · [Claude 模型配置](https://code.claude.com/docs/en/model-config)

## 从同一提交拆出两个订单 API 任务

准备可运行 Git、JDK 21 和 Maven 3.9 的 shell。首次执行 `mvn -B test` 可能需要下载 Maven 依赖。基准代码通过一项测试，确认总额为 49 时运费为 5。总额为 50 时仍返回 5，这是要修复的边界错误。

```sh
lab=$(mktemp -d)
repo="$lab/orders"
mkdir -p "$repo/src/main/java/example" "$repo/src/test/java/example"
cd "$repo"
git init -b main

cat > 'pom.xml' <<'EOF'
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.5.16</version>
  </parent>
  <groupId>example</groupId>
  <artifactId>orders-lab</artifactId>
  <version>1.0.0</version>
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
</project>
EOF

cat > 'src/main/java/example/Orders.java' <<'EOF'
package example;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class Orders {
    public static void main(String[] args) {
        SpringApplication.run(Orders.class, args);
    }

    @GetMapping("/orders/fee")
    public int fee(@RequestParam int total) {
        return total > 50 ? 0 : 5;
    }
}
EOF

cat > 'src/test/java/example/FeeTest.java' <<'EOF'
package example;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class FeeTest {
    @Test
    void belowThresholdCostsFive() {
        assertEquals(5, new Orders().fee(49));
    }
}
EOF

cat > '.gitignore' <<'EOF'
target/
EOF

mvn -B test
git add .
git -c user.name=Lab -c user.email=lab@example.invalid commit -m baseline
base=$(git rev-parse HEAD)
```

把 `orders` 打开为 T3 Code 项目，让两个会话从同一 `base` 出发。提供方就绪时选择 **New worktree**，以 `base` 为起点。下面的 `t3 thread start` 同样会通过 T3 提供方发出请求。将 `state` 设为正在运行的 T3 服务器的 `--base-dir`。A 和 B 可以独立运行。本次 B 未满足认证与启用条件，因此采用下方的手动流程验证订单 API。 [T3 CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md)

```sh
state="$lab/t3-state"
(umask 077; T3CODE_TELEMETRY_ENABLED=false t3 serve --host 127.0.0.1 \
  --port 47378 --no-browser --base-dir "$state" "$repo" > "$lab/t3.log" 2>&1) &
curl -fsS --retry 5 --retry-connrefused -o /dev/null http://127.0.0.1:47378/

```

```sh
t3 project add --base-dir "$state" "$repo"

# A
t3 thread start --base-dir "$state" --worktree "$base" \
  --branch lab/codex-fee --provider codex --model gpt-6.2-sol --wait "$repo" \
  'In this disposable Spring Boot exercise only, fix GET /orders/fee so totals of 50 or more are free and 49 still returns 5. Update only Orders.java and FeeTest.java, adding boundary assertions for 50 and 51. Run mvn -o -B test. Do not commit, access other repositories, delegate, use external tools or network, or change configuration.'

# B
t3 thread start --base-dir "$state" --worktree "$base" \
  --branch lab/claude-status --provider claude --model claude-sonnet-5-5 --wait "$repo" \
  'In the disposable order lab add GET /orders/status, returning ready as plain text. Use a separate OrderStatus controller and test with MockMvc. Only edit those two new files. Do not commit, delegate, access other repositories or change configuration.'
```

手动复现 B 时，从同一 `base` 创建一个 worktree，只在该分支中添加两个文件。用 MockMvc 检查 `/orders/status` 返回 HTTP 200 和 `ready`。

```sh
git -C "$repo" worktree add -b lab/manual-status "$lab/manual-status" "$base"
cd "$lab/manual-status"

cat > 'src/main/java/example/OrderStatus.java' <<'EOF'
package example;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class OrderStatus {
    @GetMapping("/orders/status")
    public String status() {
        return "ready";
    }
}
EOF

cat > 'src/test/java/example/OrderStatusTest.java' <<'EOF'
package example;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class OrderStatusTest {
    @Test
    void orderStatusIsReady() throws Exception {
        MockMvcBuilders.standaloneSetup(new OrderStatus()).build()
            .perform(get("/orders/status"))
            .andExpect(status().isOk())
            .andExpect(content().string("ready"));
    }
}
EOF
```

## 核对变更文件和测试结果

用 `git worktree list` 找到 A 的实际路径，再用 `git -C` 检查两份 worktree。下面的命令适用于 A 的 T3 会话已完成、B 已手动实现的情况。

```sh
git -C "$repo" worktree list
fee=$(git -C "$repo" worktree list --porcelain | awk '
  /^worktree / { path = substr($0, 10) }
  $2 == "refs/heads/lab/codex-fee" { print path }
')
for tree in "$fee" "$lab/manual-status"; do
  git -C "$tree" rev-parse --show-toplevel HEAD
  git -C "$tree" status --short --untracked-files=all
  git -C "$tree" diff --check
done
git -C "$fee" diff -- src/main/java/example/Orders.java src/test/java/example/FeeTest.java
git -C "$repo" status --short

mvn -o -B -f "$fee/pom.xml" test & a=$!
mvn -o -B -f "$lab/manual-status/pom.xml" test & b=$!
wait "$a"; fee_exit=$?
wait "$b"; status_exit=$?
test "$fee_exit" -eq 0 && test "$status_exit" -eq 0
```

实测基准提交是 `a520b47`。Codex 的 T3 会话只修改了 `Orders.java` 和 `FeeTest.java`，两项测试均通过。B 的手动 worktree 只新增了 `OrderStatus.java` 和 `OrderStatusTest.java`，包括原运费测试在内的两项测试均通过。原 `main` 工作区干净。另开只读 Codex CLI 会话读取基准提交时，回答总额 50 的运费为 5，变更列表为空。Claude 模型回复、T3 托管的 ChatGPT 连接、桌面应用和远程环境均不在实测范围内。

## 定位连接或任务失败的环节

更改设置之前，可以先检查这四个环节。认证和路径都以运行 T3 服务器的环境为准。

- **认证。** Claude Code 2.1.353 可以执行，`auth status` 显示未登录，T3 卡片显示 `Not authenticated`。如果已经配置了获授权的登录，请检查 T3 和 shell 是否使用相同的 `CLAUDE_CONFIG_DIR` 或 `CODEX_HOME`，然后刷新提供方状态。
- **路径。** 将 PATH 限制为 `PATH=/usr/bin:/bin` 后，`command -v claude` 的退出码为 1。修正服务器的 PATH 或 **Binary path** 后，检查提供方卡片是否显示版本。
- **权限。** 在 Codex 只读沙箱中创建临时文件时，收到 `Operation not permitted`，退出码为 1。在 T3 中检查会话的 **Permissions** 和待批准请求，只授予已审查任务所需的权限。
- **上下文。** 将同一提交上的另一份 worktree 与 A 的目标路径比较时，退出码为 1。即使 `git rev-parse HEAD` 一致，`git rev-parse --show-toplevel` 也可能不同。请在目标 worktree 开启会话，并在新请求中补上仅出现在旧对话中的要求。`/compact` 可以总结较长的 Claude 会话。

```sh
codex login status
claude auth status | jq '{loggedIn, authMethod}'
env PATH=/usr/bin:/bin sh -c 'command -v claude'
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$fee"
codex sandbox -P :read-only /usr/bin/touch "$repo/sandbox-probe"
```

[T3 权限模式](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/permission-modes.md) · [Claude 上下文管理](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)
