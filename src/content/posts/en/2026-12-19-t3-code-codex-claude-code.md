---
{
  "title": "Connect Codex and Claude Code to T3 Code — setup and troubleshooting",
  "description": "Check Codex and Claude Code in T3 Code, split a Spring Boot order API exercise into two worktrees, and diagnose auth, path, permission, and context errors.",
  "language": "en",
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
  "reviewScope": "Verified the existing Codex login and a T3 Code task, Claude Code’s unauthenticated state, and independent worktree tests on macOS arm64.",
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

To run Codex or Claude Code from T3 Code, **check provider readiness on the machine that runs it, then choose the provider, model, and worktree in a new thread.** In this exercise, Codex fixed an order API using an existing ChatGPT login. Claude Code was installed but unauthenticated, so I implemented and tested its task manually in a separate worktree.

For first-time setup, see [installing T3 Code from GitHub and opening a project](/en/posts/2026-12-17-t3-code-github-first-project/). For terminal behavior across tools, see the [T3 Code, Orca and Herdr comparison](/en/posts/2026-12-17-t3-code-orca-herdr-same-task/). The [Orca worktree lab](/en/posts/2026-12-17-orca-worktree-spring-boot/) covers branch setup and separate Spring Boot ports. Once a provider is connected, the [T3 Code workflow guide](/en/posts/2026-11-12-t3-code-workflow/) walks through handing over a small fix and reviewing it with the diff and tests.

Checked on December 19, 2026. GitHub lists these latest stable releases, with publication times in UTC: [T3 Code v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16), December 12 at 12:02; [Codex CLI 0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0), December 17 at 22:51; and [Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353), December 18 at 20:34. The macOS arm64 exercise used T3 Code v0.1.16, the existing Codex CLI **0.177.4**, a temporary installation of Claude Code **2.1.353**, JDK 21.0.1, and Maven 3.9.12.

![Check provider readiness on the machine running T3 Code. Choose a model and run a thread when the provider is ready. Record the blocker and reproduce the task manually in a separate worktree when needed. Verify the shared starting commit, changed files, and test results.](/assets/img/architecture/2026-12-19-t3-code-codex-claude-code-en.svg)

## T3 Code providers and terminal sessions

In **Settings → Providers**, select the execution environment and check the provider status. For a remote server or WSL, install and authenticate the CLI there. Use `codex login status` and `claude auth status` to check existing logins. If you need to sign in with an authorized account, **Set up** on the Welcome page opens installation and sign-in. To do it in a CLI, use `codex login` or `claude auth login`, respectively. If PATH differs, set **Binary path** to the absolute path on the provider host. [Installation and environments](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md#providers) · [Codex CLI reference](https://learn.chatgpt.com/docs/cli/reference) · [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference)

A T3 thread using the existing Codex CLI drives **Codex App Server**. **Connect a ChatGPT account instead** uses a separate Codex runtime managed by T3. The Claude provider uses the **Claude Agent SDK** to run Claude Code with its CLI login. Running `codex` or `claude` in the built-in terminal opens a separate CLI session. A login or reply in that terminal alone leaves the T3 thread unverified. [Codex provider](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude provider](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md) · [Claude adapter](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts) · [T3 terminal](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

In a new T3 thread, choose the provider instance and a model available to its account. Both interactive CLIs support `/model`. I selected `gpt-6.2-sol` in the T3 thread and in the Codex CLI. The Claude card listed models but showed it was unauthenticated, matching `loggedIn=false` and `authMethod=none` from `claude auth status`. `t3 thread start` returned that the provider instance was disabled for the project. I stopped the Claude path there, with the account and billing unchanged. [Threads and model selection](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/thread-sidebar.md) · [Claude model configuration](https://code.claude.com/docs/en/model-config)

## Open two order API tasks from the same commit

Use a shell with Git, JDK 21, and Maven 3.9. The first `mvn -B test` may download Maven dependencies. The baseline passes one test for a fee of 5 at total 49 and has a boundary bug that also returns 5 at total 50.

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

Open `orders` as a T3 Code project and prepare two threads from the same `base`. For a ready provider, select **New worktree** and use `base` as the starting commit. The `t3 thread start` commands also send requests through T3 providers. Set `state` to the `--base-dir` of your running T3 server. A and B can run independently. B failed the authentication and enabled-provider checks in this exercise, so I used the manual path below to verify the order API. [T3 CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md)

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

To reproduce B manually, create a worktree from the same `base`. Add the two files only in that branch. This uses MockMvc to check that `/orders/status` returns HTTP 200 and `ready`.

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

## Verify changed files and tests

Find A’s actual path with `git worktree list` and check both worktrees using `git -C`. The following commands assume the T3 thread for A has finished and you implemented B manually.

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

The observed base was `a520b47`. The Codex T3 thread changed only `Orders.java` and `FeeTest.java`, with two passing tests. The manual B worktree added only `OrderStatus.java` and `OrderStatusTest.java`, with two passing tests including the original fee test. The original `main` checkout was clean. A separate read-only Codex CLI session read the starting commit and answered 5 at total 50, with an empty change list. Claude model replies, the T3-managed ChatGPT connection, desktop, and remote environments were outside the measured scope.

## Find where the connection or task failed

Check these four points before changing settings. Compare authentication and paths on the machine running the T3 server.

- **Authentication.** Claude Code 2.1.353 was executable. `auth status` showed that it was signed out and the T3 card showed `Not authenticated`. If you already configured an authorized login, check that T3 and the shell use the same `CLAUDE_CONFIG_DIR` or `CODEX_HOME`, then refresh provider status.
- **Path.** With `PATH=/usr/bin:/bin`, `command -v claude` exited 1. Fix the server’s PATH or **Binary path** and check for the version on the provider card.
- **Permissions.** Trying to create a temporary file in Codex’s read-only sandbox returned `Operation not permitted` and exit 1. In T3, inspect thread **Permissions** and pending approvals, then grant the permissions needed for the reviewed task.
- **Context.** Comparing a different worktree at the same commit against A’s intended path exited 1. Identical `git rev-parse HEAD` values can have different `git rev-parse --show-toplevel` paths. Open the thread in the intended worktree and restate requirements from the previous conversation. `/compact` summarizes a long Claude thread.

```sh
codex login status
claude auth status | jq '{loggedIn, authMethod}'
env PATH=/usr/bin:/bin sh -c 'command -v claude'
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$fee"
codex sandbox -P :read-only /usr/bin/touch "$repo/sandbox-probe"
```

[T3 permission modes](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/permission-modes.md) · [Claude context management](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)
