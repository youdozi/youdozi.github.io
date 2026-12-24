---
{
  "title": "T3 Code에서 Codex·Claude Code 연결하기 — 설정부터 오류 해결까지",
  "description": "T3 Code의 Codex·Claude Code 연결 상태를 확인하고, Spring Boot 주문 API를 같은 커밋의 두 worktree에서 수정한 뒤 인증·경로·권한·컨텍스트 오류를 진단합니다.",
  "language": "ko",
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
  "reviewScope": "macOS arm64에서 T3 Code의 기존 Codex 로그인과 실제 작업, Claude Code 미인증 상태, 두 worktree의 독립 테스트를 확인했습니다.",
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

T3 Code에서 Codex나 Claude Code에 일을 맡기려면 **실행 환경에서 제공자 상태를 먼저 확인하고, 새 스레드에서 제공자·모델·worktree를 함께 고릅니다.** 실습에서는 기존 ChatGPT 로그인으로 Codex가 주문 API를 수정했습니다. Claude Code는 설치됐지만 인증되지 않아 해당 작업을 별도 worktree에서 직접 구현하고 테스트했습니다.

T3 Code를 처음 설치한다면 [GitHub 설치와 첫 프로젝트](/ko/posts/2026-12-17-t3-code-github-first-project/)를, 툴별 터미널 동작을 비교하려면 [T3 Code·Orca·Herdr 동일 과제 비교](/ko/posts/2026-12-17-t3-code-orca-herdr-same-task/)를 참고하세요. 브랜치 초기화와 Spring Boot 포트 분리가 필요하다면 [Orca Worktree 실전](/ko/posts/2026-12-17-orca-worktree-spring-boot/)에서 이어서 확인할 수 있습니다. 연결을 마친 뒤 작은 수정을 맡기고 diff와 테스트로 검토하는 과정은 [T3 Code 작업 흐름](/ko/posts/2026-11-12-t3-code-workflow/)에서 다룹니다.

확인일은 2026년 12월 19일입니다. GitHub의 최신 안정 릴리스 공개 시각(UTC)은 [T3 Code v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) 12월 12일 12:02, [Codex CLI 0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0) 12월 17일 22:51, [Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) 12월 18일 20:34입니다. 실측은 macOS arm64에서 T3 Code v0.1.16, 기존 Codex CLI **0.177.4**, 임시 설치한 Claude Code **2.1.353**, JDK 21.0.1과 Maven 3.9.12로 진행했습니다.

![T3 Code에서 실행 환경의 제공자 상태를 확인합니다. 준비된 제공자는 모델을 골라 작업을 보내고, 준비되지 않은 제공자의 작업은 별도 worktree에서 직접 재현할 수 있습니다. 두 worktree의 기준 커밋, 변경 파일과 테스트 결과를 확인합니다.](/assets/img/architecture/2026-12-19-t3-code-codex-claude-code-ko.svg)

## T3 Code 제공자 연결과 터미널 실행

**Settings → Providers**에서 실제 실행 환경을 고른 뒤 상태를 확인합니다. 원격 서버나 WSL을 쓴다면 그 환경에 CLI를 설치하고 인증합니다. 셸에서는 `codex login status`와 `claude auth status`로 기존 로그인을 확인할 수 있습니다. 허용된 계정으로 새 로그인이 필요한 경우 Welcome의 **Set up**이 설치와 로그인 절차를 열며, CLI에서 직접 진행하려면 각각 `codex login`과 `claude auth login`을 사용합니다. PATH가 다르면 제공자 카드의 **Binary path**에 해당 환경의 실행 파일 절대 경로를 지정합니다. [설치와 환경 설정](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md#providers) · [Codex CLI 명령](https://learn.chatgpt.com/docs/cli/reference) · [Claude Code CLI 명령](https://code.claude.com/docs/en/cli-reference)

T3 스레드에서 기존 CLI를 쓰는 Codex 제공자는 **Codex App Server**를 실행합니다. T3의 **Connect a ChatGPT account instead**는 T3가 관리하는 별도 Codex 런타임 연결입니다. Claude 제공자는 **Claude Agent SDK**를 통해 Claude Code CLI와 그 로그인을 사용합니다. 내장 터미널에서 `codex`나 `claude`를 직접 실행하면 별도의 CLI 세션이 열립니다. 터미널의 인증 상태나 응답만으로 T3 스레드의 연결까지 확인할 수는 없습니다. [Codex 제공자](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude 제공자](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md) · [Claude 어댑터](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts) · [T3 터미널](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

새 T3 스레드의 모델 선택기에서 제공자 인스턴스와 그 계정에 표시되는 모델을 고릅니다. 직접 실행한 두 CLI에서는 `/model`을 쓸 수 있습니다. 실측에서 Codex는 T3 스레드와 CLI에 `gpt-6.2-sol`을 명시했습니다. Claude 카드에는 모델이 표시됐지만 `claude auth status`의 `loggedIn=false`, `authMethod=none`과 같은 미인증 상태였고, `t3 thread start`는 해당 프로젝트에서 제공자 인스턴스가 비활성 상태라고 반환했습니다. 계정 전환이나 추가 결제 없이 여기서 Claude 경로를 멈췄습니다. [스레드와 모델 선택](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/thread-sidebar.md) · [Claude 모델 설정](https://code.claude.com/docs/en/model-config)

## 같은 커밋에서 주문 API 과제 두 개 열기

Git, JDK 21과 Maven 3.9를 사용할 수 있는 셸에서 실행합니다. `mvn -B test`의 첫 실행에는 Maven 의존성 다운로드가 필요할 수 있습니다. 기준 코드는 49에서 배송비 5를 반환하는 테스트 하나를 통과하고, 50에서도 배송비 5를 반환하는 경계값 버그가 있습니다.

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

`orders`를 T3 Code 프로젝트로 연 뒤 같은 `base`로 두 스레드를 준비합니다. 제공자가 준비됐다면 각각 **New worktree**를 선택하고 시작 커밋을 `base`로 맞춥니다. 아래 `t3 thread start`도 T3 제공자에 요청합니다. `state`는 실행 중인 T3 서버의 `--base-dir`입니다. A와 B를 독립적으로 실행할 수 있습니다. 실습에서 B는 인증과 활성화 조건을 충족하지 못해, 주문 API 검증은 그 아래의 수동 경로로 진행했습니다. [T3 CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md)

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

B를 직접 재현할 때는 다음 명령으로 같은 `base`에서 수동 worktree를 만듭니다. `/orders/status`가 HTTP 200과 `ready`를 돌려주는지 MockMvc로 검사하는 코드입니다. Claude 생성 결과를 가정하지 않고 이 브랜치에만 두 파일을 추가합니다.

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

## 변경 파일과 테스트 결과 확인

T3 화면의 상대 경로를 믿기 전에 `git worktree list`로 A의 실제 경로를 찾고 `git -C`로 두 작업 트리를 직접 검사합니다. 아래 예는 A의 T3 스레드가 끝나고 B를 직접 구현했을 때 실행합니다.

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

실측 기준 커밋은 `a520b47`이었습니다. Codex의 T3 스레드는 `Orders.java`와 `FeeTest.java`만 수정했고 테스트 2개가 통과했습니다. B의 수동 worktree에는 `OrderStatus.java`와 `OrderStatusTest.java`만 추가됐고 기존 배송비 테스트를 포함해 2개가 통과했습니다. 원래 `main`의 작업 트리는 깨끗했습니다. 별도로 Codex CLI에 기준 커밋을 읽기 전용으로 열어 50에서 반환값이 5라는 응답과 빈 변경 목록을 확인했습니다. Claude 모델 응답, T3 관리형 ChatGPT 연결, 데스크톱·원격 환경은 실측 범위 밖입니다.

## 어느 단계에서 막혔는지 확인하기

아래 네 가지는 상태를 바꾸기 전에 확인할 수 있습니다. 인증과 경로는 T3 서버가 실행되는 환경을 기준으로 비교합니다.

- **인증.** Claude Code 2.1.353 실행 파일은 확인됐고, `auth status`는 로그아웃 상태, T3 제공자 카드는 `Not authenticated`였습니다. 허용된 로그인을 이미 구성했다면 T3와 셸이 같은 `CLAUDE_CONFIG_DIR` 또는 `CODEX_HOME`을 쓰는지 확인한 후 상태를 새로 고칩니다.
- **경로.** `PATH=/usr/bin:/bin`으로 좁힌 셸에서 `command -v claude`는 종료 코드 1이었습니다. 실제 서버의 PATH 또는 **Binary path**를 고쳐 제공자 카드에 버전이 나오는지 확인합니다.
- **권한.** Codex의 읽기 전용 샌드박스에서 임시 파일을 만들려 하자 `Operation not permitted`와 종료 코드 1이 나왔습니다. T3에서는 스레드의 **Permissions**와 승인 요청을 확인하고, 검토한 작업에 필요한 권한만 허용합니다.
- **컨텍스트.** 같은 커밋의 다른 worktree를 의도한 A 경로와 비교하니 종료 코드 1이었습니다. `git rev-parse HEAD`가 같아도 `git rev-parse --show-toplevel`은 다를 수 있습니다. 스레드를 새 worktree에서 열고, 이전 대화에만 있는 요구사항은 새 스레드의 요청에도 넣습니다. 긴 Claude 스레드의 `/compact`는 대화를 요약합니다.

```sh
codex login status
claude auth status | jq '{loggedIn, authMethod}'
env PATH=/usr/bin:/bin sh -c 'command -v claude'
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$fee"
codex sandbox -P :read-only /usr/bin/touch "$repo/sandbox-probe"
```

[T3 권한 모드](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/permission-modes.md) · [Claude 컨텍스트 관리](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)
