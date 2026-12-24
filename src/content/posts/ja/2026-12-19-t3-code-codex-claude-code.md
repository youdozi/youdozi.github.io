---
{
  "title": "T3 Code に Codex と Claude Code を接続する — 設定とトラブルシューティング",
  "description": "T3 Code で Codex と Claude Code の状態を確認し、同じコミットの worktree で Spring Boot の注文 API を検証。認証・パス・権限・作業場所の切り分けも扱います。",
  "language": "ja",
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
  "reviewScope": "macOS arm64 で既存の Codex ログインと T3 Code からの作業、Claude Code の未認証状態、二つの worktree の独立したテストを確認しました。",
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

T3 Code から Codex や Claude Code に作業を依頼するには、**実行環境でプロバイダーの状態を確認し、新しいスレッドでプロバイダー、モデル、worktree を選びます。** 今回は既存の ChatGPT ログインを使い、Codex が注文 API を修正しました。Claude Code はインストール済みでしたが未認証だったため、もう一方の作業は別の worktree で手動実装してテストしました。

初めて使う場合は [GitHub から T3 Code をインストールして最初のプロジェクトを開く手順](/ja/posts/2026-12-17-t3-code-github-first-project/) を参照してください。端末での動作は [T3 Code・Orca・Herdr の同一タスク比較](/ja/posts/2026-12-17-t3-code-orca-herdr-same-task/)、ブランチの初期化と Spring Boot のポート分離は [Orca の worktree 実践ガイド](/ja/posts/2026-12-17-orca-worktree-spring-boot/) で扱っています。接続後に小さな修正を任せ、diff とテストで確認する流れは [T3 Code の作業手順](/ja/posts/2026-11-12-t3-code-workflow/) で説明しています。

確認日は 2026 年 12 月 19 日です。GitHub の最新安定版の公開時刻は UTC で、[T3 Code v0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) が 12 月 12 日 12:02、[Codex CLI 0.179.0](https://github.com/openai/codex/releases/tag/rust-v0.179.0) が 12 月 17 日 22:51、[Claude Code 2.1.353](https://github.com/anthropics/claude-code/releases/tag/v2.1.353) が 12 月 18 日 20:34 でした。実測は macOS arm64 で T3 Code v0.1.16、既存の Codex CLI **0.177.4**、一時インストールした Claude Code **2.1.353**、JDK 21.0.1、Maven 3.9.12 を使いました。

![T3 Code の実行環境でプロバイダーを確認します。準備ができていればモデルを選んでスレッドを起動します。準備ができていなければ原因を記録し、別の worktree で手動再現できます。基準コミット、変更ファイル、テスト結果を確認します。](/assets/img/architecture/2026-12-19-t3-code-codex-claude-code-ja.svg)

## T3 Code のプロバイダー接続とターミナル

**Settings → Providers** で実行環境を選び、状態を確認します。リモートサーバーや WSL を使う場合は、その環境で CLI をインストールし、認証します。既存のログインは `codex login status` と `claude auth status` で確認できます。許可されたアカウントで新たにログインする必要がある場合、ウェルカム画面の **Set up** でインストールとログインに進めます。CLI なら、それぞれ `codex login` と `claude auth login` を実行します。PATH が違う場合は、**Binary path** に実行環境での絶対パスを設定します。 [インストールと環境設定](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/install.md#providers) · [Codex CLI リファレンス](https://learn.chatgpt.com/docs/cli/reference) · [Claude Code CLI リファレンス](https://code.claude.com/docs/en/cli-reference)

既存の Codex CLI を使う T3 スレッドでは、**Codex App Server** が動きます。**Connect a ChatGPT account instead** では、T3 が管理する別の Codex ランタイムを使います。Claude プロバイダーは **Claude Agent SDK** を通じて Claude Code とその CLI ログインを使います。内蔵ターミナルで `codex` や `claude` を直接起動すると、別の CLI セッションが開きます。ターミナルでログインや応答を確認した後も、T3 スレッドの接続は別途確認が必要です。 [Codex プロバイダー](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-codex.md) · [Claude プロバイダー](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md) · [Claude アダプター](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts) · [T3 ターミナル](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/terminal.md)

新しい T3 スレッドのモデル選択画面で、プロバイダーのインスタンスとそのアカウントで使えるモデルを指定します。対話型 CLI ではどちらも `/model` が使えます。実測では T3 スレッドと Codex CLI で `gpt-6.2-sol` を指定しました。Claude のカードにはモデルが表示されましたが、未認証で、`claude auth status` も `loggedIn=false`、`authMethod=none` でした。`t3 thread start` はプロジェクトでプロバイダーが無効だと返しました。ここで Claude 経由の実行を止め、アカウントや課金は変更しませんでした。 [スレッドとモデル選択](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/thread-sidebar.md) · [Claude のモデル設定](https://code.claude.com/docs/en/model-config)

## 同じコミットから注文 API の作業を二つに分ける

Git、JDK 21、Maven 3.9 が使えるシェルを用意します。初回の `mvn -B test` は Maven の依存関係をダウンロードする場合があります。基準コードは合計 49 の送料が 5 であることを確認するテストに通ります。合計 50 でも送料が 5 になるのが境界値のバグです。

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

`orders` を T3 Code のプロジェクトとして開き、同じ `base` から二つのスレッドを用意します。利用できるプロバイダーでは **New worktree** を選び、開始コミットを `base` にします。以下の `t3 thread start` も T3 のプロバイダーに依頼します。`state` は動作中の T3 サーバーの `--base-dir` です。A と B は独立して実行できます。実測では B の認証と有効化の条件がそろわなかったため、以下の手動手順で注文 API を検証しました。 [T3 CLI](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/cli.md)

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

B を手動で再現する場合は、同じ `base` から worktree を作って、そのブランチにだけ二つのファイルを追加します。MockMvc で `/orders/status` が HTTP 200 と `ready` を返すことを確認します。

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

## 変更ファイルとテスト結果を確認する

`git worktree list` で A の実際のパスを調べ、`git -C` で二つの worktree を確認します。以下は A の T3 スレッドが完了し、B を手動で実装した場合のコマンドです。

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

実測の基準コミットは `a520b47` でした。Codex の T3 スレッドで変更されたのは `Orders.java` と `FeeTest.java` のみで、テストは 2 件成功しました。B の手動 worktree で追加したのは `OrderStatus.java` と `OrderStatusTest.java` のみで、既存の送料テストを含めて 2 件成功しました。元の `main` の作業ツリーに変更はありませんでした。別途、読み取り専用の Codex CLI セッションで基準コミットを読み、合計 50 の送料は 5 という応答と、差分がないことを確認しました。Claude のモデル応答、T3 管理の ChatGPT 接続、デスクトップ、リモート環境は実測の範囲外です。

## 接続や作業が止まった箇所を切り分ける

設定を変える前に、次の四つを確認します。認証とパスは T3 サーバーが動く環境を基準にします。

- **認証。** Claude Code 2.1.353 は実行できました。`auth status` は未ログインで、T3 のカードには `Not authenticated` と表示されました。許可済みのログインを設定している場合は、T3 とシェルで `CLAUDE_CONFIG_DIR` や `CODEX_HOME` が同じか確認し、プロバイダーの状態を更新します。
- **パス。** `PATH=/usr/bin:/bin` に絞ったシェルで `command -v claude` を実行すると終了コード 1 でした。サーバーの PATH または **Binary path** を修正し、カードにバージョンが出るか確認します。
- **権限。** Codex の読み取り専用サンドボックスで一時ファイルを作ろうとすると、`Operation not permitted` と終了コード 1 が返りました。T3 ではスレッドの **Permissions** と保留中の承認を確認し、内容を確認した作業に必要な権限だけを許可します。
- **コンテキスト。** 同じコミットの別 worktree を A の予定パスと比較したところ、終了コード 1 が返りました。`git rev-parse HEAD` が同じでも `git rev-parse --show-toplevel` のパスは異なる場合があります。目的の worktree でスレッドを開き、前の会話だけにある要件は新しい依頼にも書きます。`/compact` は長い Claude スレッドを要約します。

```sh
codex login status
claude auth status | jq '{loggedIn, authMethod}'
env PATH=/usr/bin:/bin sh -c 'command -v claude'
test "$(git -C "$repo" rev-parse --show-toplevel)" = "$fee"
codex sandbox -P :read-only /usr/bin/touch "$repo/sandbox-probe"
```

[T3 の権限モード](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/permission-modes.md) · [Claude のコンテキスト管理](https://github.com/pingdotgg/t3code/blob/v0.1.16/docs/user/providers-claude.md)
