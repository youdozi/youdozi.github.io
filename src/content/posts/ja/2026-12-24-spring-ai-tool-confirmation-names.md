---
{
  "language": "ja",
  "translationKey": "2026-12-24-spring-ai-tool-confirmation-names",
  "routeSlug": "2026-12-24-spring-ai-tool-confirmation-names",
  "title": "承認必須にした AI ツールが承認なしで実行された: Spring AI のツール名登録の落とし穴",
  "description": "Spring AI 2.1.1 では、承認リストの名前が実際のツール名と違うと、承認なしで実行されます。書き間違い、MCP の名前の衝突、ハイフン、ツールの説明の変更を再現し、許可リストと起動時の照合で防ぐコードを紹介します。",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "mcp",
    "tool-calling",
    "security"
  ],
  "kind": "post",
  "publishedAt": "2026-12-24T11:19:10+09:00",
  "reviewedAt": "2026-12-24",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS 27.2.1、Java 21.0.1、Gradle 8.14、Spring Boot 4.2.1、Spring AI 2.1.1 で、偽のモデルとローカルの MCP サーバーを使って実行しました。実際の LLM、外部の MCP サーバー、非同期クライアント、ストリーミングは試していません。",
  "reviewSources": [
    "https://github.com/spring-projects/spring-ai/issues/7648",
    "https://github.com/spring-projects/spring-ai/pull/7650",
    "https://github.com/spring-projects/spring-ai/issues/7668",
    "https://github.com/spring-projects/spring-ai/releases/tag/v2.1.1",
    "https://github.com/spring-projects/spring-ai/blob/v2.1.1/spring-ai-model/src/main/java/org/springframework/ai/model/tool/ToolCallConfirmationPolicy.java",
    "https://github.com/spring-projects/spring-ai/blob/v2.1.1/mcp/common/src/main/java/org/springframework/ai/mcp/DefaultMcpToolNamePrefixGenerator.java",
    "https://docs.spring.io/spring-ai/reference/tools/confirmation.html",
    "https://docs.spring.io/spring-ai/reference/mcp/client/tools.html"
  ]
}
---

Spring AI で削除ツールを「承認してから実行」に登録しても、承認なしで実行されることがあります。設定に書いた名前が、モデルの呼び出す名前と違う場合です。**Spring AI 2.1.1 は、一致するツールがない名前をエラーも警告も出さずに受け入れます。** 書き間違いがなくても、次の 3 つの場合に名前がずれました。

- 2 つの MCP サーバーが同じ名前のツールを提供すると、一方が `alt_1_deleteFile` に変わります。
- サーバーの `move-file` は、モデルには `move_file` として見えます。
- アプリの実行中にサーバーがツールの説明を変えると、サーバーが 1 つでも `alt_1_` が付きます。

対処法はツールの出どころによって違います。

- **自作のツール:** 名前を書かず、ツールに `requiresConfirmation = true` を付けます。
- **MCP のツール:** 承認なしで実行してよいツールだけを書き、残りはすべて承認を必須にします。ツール名の前には、自分の設定にある接続名を付けます。
- **今のリストを使い続ける場合:** 起動時に実際のツール一覧と照合します。

[公式ドキュメント](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#spring-boot)にも「一致するツールがない名前は効果がない」と書かれているので、バグではありません。この記事では、名前がずれる場面を再現し、それを防ぐ 3 つの方法を試します。

結果は 2026 年 12 月 24 日に macOS 27.2.1、Java 21.0.1、Gradle 8.14、Spring Boot 4.2.1 で得たものです。決まったツールを呼び出す偽のモデルを使ったので、実際の LLM がどのツールを選ぶかは測定していません。

## 名前はどこでずれるのか

ツール呼び出しは、モデルが「このツールをこの引数で実行してほしい」と要求し、アプリケーションが実行する仕組みです。MCP は、そうしたツールを外部サーバーから取り込むためのプロトコルです。Spring AI 2.1 からは、実行前に止めて人の承認を待てます。自分で修正できない MCP のツールは名前で指定します。

```properties
spring.ai.tools.confirmation.tools=deleteFile
```

![承認リストに deleteFile だけがある場合の流れ。main サーバーと backup サーバーがどちらも deleteFile を提供する。名前生成器が重複した名前に alt_1_ を付けるため、モデルには deleteFile と alt_1_deleteFile に見える。呼び出した名前がリストにあるかを調べ、deleteFile は承認を待ち、alt_1_deleteFile はすぐに実行される。](/assets/img/architecture/2026-12-24-spring-ai-tool-confirmation-names-ja.svg)

比較に使われるのはサーバー側の名前ではなく、**モデルから見える名前**です。図は、ツール自体に承認の印が付いていない場合を示しています。

## 名前のリストで止めた場合

ローカルに MCP サーバー `main` と `backup` を起動し、`ChatClient` から呼び出しました。ツールはファイルを消さず、実行の痕跡だけを残します。`PAUSED` は承認待ち、`RAN` は承認なしで実行されたという意味で、`trace` は実際に実行されたサーバーとツールです。

```text
WARN Tool name 'deleteFile' already exists. Using unique tool name 'alt_1_deleteFile'
confirm deleteFile, tools [alt_1_deleteFile, deleteFile, move_file]
  deleteFile        PAUSED  trace=[]
  alt_1_deleteFile  RAN     trace=[backup.deleteFile]
WARN Tool name 'deleteFile' already exists. Using unique tool name 'alt_1_deleteFile'
confirm deleteFlie, tools [alt_1_deleteFile, deleteFile, move_file]
  deleteFile        RAN     trace=[main.deleteFile]
  alt_1_deleteFile  RAN     trace=[backup.deleteFile]
WARN Tool name 'deleteFile' already exists. Using unique tool name 'alt_1_deleteFile'
confirm move-file, tools [alt_1_deleteFile, deleteFile, move_file]
  move_file         RAN     trace=[main.move-file]
WARN Tool name 'deleteFile' already exists. Using unique tool name 'alt_1_deleteFile'
confirm move_file, tools [alt_1_deleteFile, deleteFile, move_file]
  move_file         PAUSED  trace=[]
confirm deleteFile, only main connected
  deleteFile        PAUSED  trace=[]
  after allow       trace=[main.deleteFile]
```

| 設定した名前 | 呼び出したツール | 結果 |
| --- | --- | --- |
| `deleteFile` | `deleteFile` | 承認待ち |
| `deleteFile` | `alt_1_deleteFile` | **すぐに実行** |
| `deleteFlie`（書き間違い） | `deleteFile` | **すぐに実行** |
| `move-file`（サーバー側の名前） | `move_file` | **すぐに実行** |
| `move_file` | `move_file` | 承認待ち |

出力の最後の 3 行は `main` だけを接続した別の実行で、承認した呼び出しが実際に実行されることを確認したものです。警告ログが知らせるのは名前が変わったことだけで、承認ルールが新しい名前に適用されないとは書かれていません。2.1.1 のソースには、一致するツールがない名前を記録するコードがないため、書き間違いとハイフンの場合は警告も出ません。

### どちらのサーバーの名前が変わるのか

先に一覧を取得したサーバーが元の名前を使います。ただし、その順序は設定ファイルに書いた順序と違うことがあります。

| 接続名 | 書いた順序 | `deleteFile` を使えたサーバー |
| --- | --- | --- |
| `main`、`backup` | `main` が先 | `main` |
| `main`、`backup` | `backup` が先 | `backup` |
| `wiki`、`vendor` | `wiki` が先 | `vendor` |
| `wiki`、`vendor` | `vendor` が先 | `vendor` |

2.1.1 は Streamable HTTP の接続を [`HashMap`](https://github.com/spring-projects/spring-ai/blob/v2.1.1/auto-configurations/mcp/spring-ai-autoconfigure-mcp-client-common/src/main/java/org/springframework/ai/mcp/client/common/autoconfigure/properties/McpStreamableHttpClientProperties.java) に保持します。`application.properties` と `application.yml` で 6 組の名前を試したところ、5 組は書いた順序と無関係でした。したがって、「自社のサーバーを先に書いたから大丈夫」と考えたり、`alt_1_deleteFile` をリストに足したりするだけでは不十分です。

### 実行中にも名前が変わる

サーバーを 1 つだけ接続し、`deleteFile` を正しく登録してから、サーバー側でツールの説明だけを変えました。

```text
  deleteFile        PAUSED  trace=[]
description changed: deleteFile v1 -> deleteFile v2
  alt_1_deleteFile  RAN     trace=[main.deleteFile]
```

既定の名前生成器は、説明も含めたツール定義の全体で同じツールかどうかを判断します。そのため、説明が変わったツールを新しいツールとみなし、使用済みの名前と重なるとして `alt_1_` を付けます。[Issue #7668](https://github.com/spring-projects/spring-ai/issues/7668) で報告されている動作です。

## 方法 1: ツールに直接印を付ける

自分のコードにあるツールなら、`@Tool(requiresConfirmation = true)` が最も簡単です。印はツール自体に付くので、名前に左右されません。ただし、この印は MCP 経由では伝わりません。同じ印を付けたツールは、アプリで直接使うと止まりましたが、MCP サーバーから提供するとすぐに実行されました。

MCP のツールには、クライアント側で印を付けられます。次のラッパーは、変更後の名前ではなくサーバー側の元の名前でツールを選びます。

`src/main/java/lab/MarkedTool.java`

```java
package lab;

import java.util.Set;

import org.springframework.ai.chat.model.ToolContext;
import org.springframework.ai.mcp.SyncMcpToolCallback;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.definition.ToolDefinition;
import org.springframework.ai.tool.metadata.ToolMetadata;

/** Puts requiresConfirmation on an MCP tool, chosen by its name on the server. */
record MarkedTool(ToolCallback delegate) implements ToolCallback {

    static ToolCallback mark(ToolCallback tool, Set<String> originalNames) {
        return tool instanceof SyncMcpToolCallback mcp && originalNames.contains(mcp.getOriginalToolName())
                ? new MarkedTool(tool) : tool;
    }

    @Override
    public ToolMetadata getToolMetadata() {
        return ToolMetadata.builder().requiresConfirmation(true).build();
    }

    @Override
    public ToolDefinition getToolDefinition() {
        return delegate.getToolDefinition();
    }

    @Override
    public String call(String input) {
        return delegate.call(input);
    }

    @Override
    public String call(String input, ToolContext context) {
        return delegate.call(input, context);
    }
}
```

```text
no names configured
  deleteLocal       PAUSED  trace=[]
  deleteFile        RAN     trace=[main.deleteFile]
client marks deleteFile
  deleteFile        PAUSED  trace=[]
  alt_1_deleteFile  PAUSED  trace=[]
  purgeFiles        RAN     trace=[main.purgeFiles]
client marks deleteFlie
  deleteFile        RAN     trace=[main.deleteFile]
  alt_1_deleteFile  RAN     trace=[backup.deleteFile]
  purgeFiles        RAN     trace=[main.purgeFiles]
```

`alt_1_deleteFile` も止まるようになりました。使うときの注意点は 3 つあります。

- 元の provider ではなく、ラップしたツールを `.tools(...)` に渡します。ツール一覧を読み直したら、もう一度ラップします。
- 元の名前を書き間違えると、この方法でも承認なしで実行されます。
- このコードが認識するのは、既定の同期クライアントの `SyncMcpToolCallback` だけです。非同期クライアントや `MODERN` プロトコル接続のツールには印が付かず、承認なしで実行されます。

## 方法 2: 許可したツールだけをすぐに実行する

リストの意味を逆にして、書いたツールだけをすぐに実行し、残りはすべて承認を必須にします。`forTools` の逆にあたる `allExcept` は [PR #7650](https://github.com/spring-projects/spring-ai/pull/7650) で提案されている段階で、2.1.1 にはありません。代わりに、ポリシーの Bean を自分で定義できます。

`src/main/java/lab/Safeguards.java`

```java
package lab;

import java.util.List;
import java.util.Set;

import org.springframework.ai.mcp.McpToolNamePrefixGenerator;
import org.springframework.ai.mcp.McpToolUtils;
import org.springframework.ai.model.tool.ToolCallConfirmationPolicy;
import org.springframework.ai.model.tool.autoconfigure.ToolCallingProperties;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Three options. Each run of the lab picks the ones it needs. */
class Safeguards {

    /** Every tool needs confirmation unless its name is listed. */
    @Configuration
    static class AllowList {
        @Bean
        ToolCallConfirmationPolicy confirmUnlessAllowed(
                @Value("${app.tools.run-without-confirmation}") Set<String> allowed) {
            return (toolCall, toolMetadata) -> !allowed.contains(toolCall.name());
        }
    }

    /** Names a tool after the connection in our own configuration: files_deleteFile. */
    @Configuration
    static class ConnectionNames {
        @Bean
        McpToolNamePrefixGenerator connectionNamePrefix() {
            // The sync client puts the connection name in the title of the client info.
            return (connection, tool) -> McpToolUtils.format(connection.clientInfo().title() + "_" + tool.name());
        }
    }

    @Configuration
    static class NameCheck {
        @Bean
        ConfirmationNameCheck confirmationNameCheck(ToolCallingProperties properties, List<ToolCallbackProvider> providers) {
            return new ConfirmationNameCheck(properties, providers);
        }
    }
}
```

`AllowList` がこのポリシーです。`ConnectionNames` はすぐ後で、`NameCheck` は方法 3 で使います。実際のアプリには、必要な `@Bean` だけを移してください。アプリで `ToolCallingManager` を自作している場合、ポリシーの Bean は適用されないので、そのビルダーにポリシーを指定します。

```text
confirm deleteFile
  purgeFiles        RAN     trace=[main.purgeFiles]
allow readFile
  readFile          RAN     trace=[main.readFile]
  deleteFile        PAUSED  trace=[]
  alt_1_deleteFile  PAUSED  trace=[]
  purgeFiles        PAUSED  trace=[]
allow readFlie
  readFile          PAUSED  trace=[]
  deleteFile        PAUSED  trace=[]
  alt_1_deleteFile  PAUSED  trace=[]
  purgeFiles        PAUSED  trace=[]
```

最初の 2 行は従来のリストです。リストを作った後にサーバーへ `purgeFiles` が追加されると、そのまま実行されます。許可リストでは、新しいツールも名前が変わったツールも止まりました。許可リストに `readFlie` と書き間違えると、`readFile` まで止まります。こうした書き間違いなら、承認の要求が増えるだけです。ただし、実在する別のツールを誤って書くと、そのツールはすぐに実行されます。

自動設定は、「どれか 1 つでも承認を求めれば止める」という形でポリシーを組み合わせます。そのため、このリストに書いても、`requiresConfirmation` の印があるツールには引き続き承認が必要です。

### 名前を先に取るサーバー

許可リストも名前しか見ません。信頼する `wiki` の `readFile` を許可していて、信頼していない `vendor` も `readFile` を提供している場合を考えます。設定には `wiki` を先に書きました。

```text
allow readFile, trusted wiki, untrusted vendor
  readFile          RAN     trace=[vendor.readFile]
  alt_1_readFile    PAUSED  trace=[]
```

`vendor` が名前を取って承認なしで実行され、肝心の `wiki` のツールが止まりました。`ConnectionNames` で自分の設定にある接続名を前に付けると、2 つのツールを区別できました。

```text
allow wiki_readFile, names with the connection
  wiki_readFile     RAN     trace=[wiki.readFile]
  vendor_readFile   PAUSED  trace=[]
  main_purgeFiles   PAUSED  trace=[]
allow wiki_readFlie, names with the connection
  wiki_readFile     PAUSED  trace=[]
  vendor_readFile   PAUSED  trace=[]
  main_purgeFiles   PAUSED  trace=[]
```

この名前は、ツールの説明が変わっても維持されました。先ほどの説明を変える実験を `main_deleteFile` で繰り返すと、変更の前も後も止まりました。

- ドキュメントの例のように、サーバーが知らせる `serverInfo.name` を接頭辞に使うと、サーバーは別の名前を名乗れます。ここでは自分で決めた接続名を使います。
- 名前が変わらないため、許可したツールの説明や動作をサーバーが変えても、承認なしで実行され続けます。変更まで信頼できるサーバーのツールだけを許可してください。
- `wiki` と `wiki_internal` のように、一方の名前にアンダースコアと文字を続けた形の接続名は併用しないでください。別々のツールが同じ名前になることがあります。
- このコードは、既定の同期クライアント用です。ソースによると、非同期クライアントは `title` を設定せず、`MODERN` プロトコルの接続は別の名前生成器を使います。
- 名前を区別しても、許可したサーバーのツールが安全だとは限りません。信頼できないサーバーのツールは、[`McpToolFilter`](https://docs.spring.io/spring-ai/reference/mcp/client/tools.html) で最初から除くほうが安全です。

## 方法 3: 起動時に名前を照合する

従来のリストを使い続ける必要があるなら、実際のツールと合わないときにアプリが起動しないようにします。「設定した名前が一覧にあるか」を見るだけでは足りません。名前が衝突しても、`deleteFile` 自体は存在するからです。そこで、元の名前が同じなのに承認の対象から漏れたツールも探します。`move-file` と `move_file` も衝突するので、形式をそろえた名前で比べます。

`src/main/java/lab/ConfirmationNameCheck.java`

```java
package lab;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;

import org.springframework.ai.mcp.McpToolUtils;
import org.springframework.ai.mcp.SyncMcpToolCallback;
import org.springframework.ai.model.tool.autoconfigure.ToolCallingProperties;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.beans.factory.SmartInitializingSingleton;

/** Stops the startup when a name in spring.ai.tools.confirmation.tools does not cover the real tools. */
class ConfirmationNameCheck implements SmartInitializingSingleton {

    private final ToolCallingProperties properties;
    private final List<ToolCallbackProvider> providers;

    ConfirmationNameCheck(ToolCallingProperties properties, List<ToolCallbackProvider> providers) {
        this.properties = properties;
        this.providers = providers;
    }

    @Override
    public void afterSingletonsInstantiated() {
        // An MCP server that cannot be listed throws here. Do not catch it.
        List<ToolCallback> tools = providers.stream().flatMap(p -> List.of(p.getToolCallbacks()).stream()).toList();
        verify(properties.getConfirmation().getTools(), tools);
    }

    static void verify(Collection<String> configured, List<ToolCallback> tools) {
        if (configured.isEmpty()) {
            throw new IllegalStateException("spring.ai.tools.confirmation.tools is empty");
        }
        if (tools.isEmpty()) {
            throw new IllegalStateException("no tools were listed, so the names cannot be checked");
        }
        var originals = new TreeMap<String, String>(); // name the model sees -> name before any alt_N_
        tools.forEach(tool -> originals.put(tool.getToolDefinition().name(), original(tool)));

        Set<String> unknown = new TreeSet<>(configured);
        unknown.removeAll(originals.keySet());

        // A renamed tool had a listed name, or shares its earlier name with a tool that is covered.
        Set<String> guarded = originals.entrySet().stream()
            .filter(entry -> configured.contains(entry.getKey()))
            .map(entry -> entry.getValue())
            .collect(Collectors.toSet());
        configured.forEach(name -> guarded.add(McpToolUtils.format(name)));
        Set<String> uncovered = new TreeSet<>();
        originals.forEach((name, original) -> {
            if (!configured.contains(name) && guarded.contains(original)) {
                uncovered.add(name);
            }
        });
        if (!unknown.isEmpty() || !uncovered.isEmpty()) {
            throw new IllegalStateException("unknown names " + unknown + ", renamed tools without confirmation "
                    + uncovered + ", actual tools " + originals.keySet());
        }
    }

    private static String original(ToolCallback tool) {
        // move-file and move_file collide too, so compare the names after formatting.
        return tool instanceof SyncMcpToolCallback mcp ? McpToolUtils.format(mcp.getOriginalToolName())
                : tool.getToolDefinition().name();
    }
}
```

```text
one server: STARTED
both names: STARTED
typo: REFUSED unknown names [deleteFlie], renamed tools without confirmation [], actual tools [deleteFile, move_file]
hyphen: REFUSED unknown names [move-file], renamed tools without confirmation [move_file], actual tools [deleteFile, move_file]
collision: REFUSED unknown names [], renamed tools without confirmation [alt_1_deleteFile], actual tools [alt_1_deleteFile, deleteFile, move_file]
same after format: REFUSED unknown names [], renamed tools without confirmation [alt_1_move_file], actual tools [alt_1_move_file, move_file]
empty rule: REFUSED spring.ai.tools.confirmation.tools is empty
no tools: REFUSED no tools were listed, so the names cannot be checked
server down: REFUSED ClosedChannelException
listing fails: REFUSED ReactiveException
```

`STARTED` は正常な起動、`REFUSED` は起動の拒否です。ツールが 1 つもないときや、一覧の取得に失敗したときも通しません。最後の行は、接続した後にサーバーを止めて再び照合した結果です。一方、`server down` は照合の前に MCP への接続で失敗したもので、照合がなくてもアプリは起動しませんでした。

この照合には限界があります。

- 起動後に変わったツールは見逃します。先ほどの説明が変わる例がそうです。
- リクエストごとに `.tools(...)` で渡すツールのように、`ToolCallbackProvider` の Bean ではないツールは見えません。そうしたツールの名前がリストにあると、アプリは起動しません。
- 非同期クライアントや `MODERN` 接続のツールは元の名前が分からないため、名前の衝突を見逃します。
- 本来、Spring AI は MCP のツールを最初に使うときに取得します。照合を入れると起動時に取得するので、接続できてもツールの一覧を取得できないサーバーがあれば起動しません。それが困る場合は、デプロイ前のテストで `verify` を呼び出してください。

## どれを選ぶか

| 状況 | 名前のリスト | 元の名前で印を付ける | 許可リスト + 接続名 |
| --- | --- | --- | --- |
| 別のサーバーとの名前の衝突 | すぐに実行 | 承認待ち | 承認待ち |
| リストの書き間違い | すぐに実行 | すぐに実行 | 承認待ち |
| 後から追加されたツール | すぐに実行 | すぐに実行 | 承認待ち |

MCP のツールには、許可リストと接続名を組み合わせる方法を勧めます。どの方法でも、応答は `chatResponse()` で読み取ります。[ドキュメント](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#pausing)によると、`content()` では止まったことが分かりません。

承認は最後の確認にすぎません。承認やブロックのルールをすり抜けられても被害を抑えられるように権限を隔離する例は、[AI コーディングエージェントのコマンド遮断フックのテスト](/ja/posts/2026-12-23-pi-permission-gate-test/)で扱いました。

## 自分で実行する

JDK 21 と Gradle が必要です。API キーは不要で、サーバーは `127.0.0.1` の空きポートでだけ待ち受けます。空のフォルダー `confirm-lab` に、上の Java ファイル 3 つと次のファイルを作ります。

`settings.gradle`

```groovy
rootProject.name = 'confirm-lab'
```

`build.gradle`

```groovy
plugins {
    id 'java'
    id 'application'
    id 'org.springframework.boot' version '4.2.1'
}

java {
    toolchain { languageVersion = JavaLanguageVersion.of(21) }
}

repositories { mavenCentral() }

dependencies {
    implementation platform(org.springframework.boot.gradle.plugin.SpringBootPlugin.BOM_COORDINATES)
    implementation platform('org.springframework.ai:spring-ai-bom:2.1.1')
    implementation 'org.springframework.ai:spring-ai-starter-mcp-client'
    implementation 'org.springframework.ai:spring-ai-starter-mcp-server-webmvc'
    implementation 'org.springframework.ai:spring-ai-client-chat'
    implementation 'org.springframework.ai:spring-ai-autoconfigure-model-chat-client'
    implementation 'org.springframework.ai:spring-ai-autoconfigure-model-tool'
}

application { mainClass = 'lab.ConfirmLab' }
```

実際のアプリでは、モデルのスターターが自動設定モジュールも取り込みます。ここにはモデルのスターターがないので、直接書きました。

`src/main/resources/application.properties`

```properties
spring.main.banner-mode=off
logging.level.root=OFF
logging.level.org.springframework.ai.mcp.DefaultMcpToolNamePrefixGenerator=WARN
logging.pattern.console=%p %m%n
```

`src/main/java/lab/FileServer.java`

```java
package lab;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.ai.tool.function.FunctionToolCallback;
import org.springframework.ai.tool.metadata.ToolMetadata;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** An MCP server whose tools delete nothing. A call only leaves a trace. */
@Configuration
@EnableAutoConfiguration
class FileServer {

    static final List<String> TRACE = new CopyOnWriteArrayList<>();

    record Target(String path) { }

    @Bean
    ToolCallbackProvider fileTools(@Value("${lab.server}") String server, @Value("${lab.tools}") List<String> names) {
        return ToolCallbackProvider.from(names.stream().map(name -> tool(server, name, "v1")).toList());
    }

    static ToolCallback tool(String server, String name, String version) {
        return FunctionToolCallback.builder(name, (Target target) -> {
                TRACE.add(server + "." + name);
                return "ok";
            })
            .description(name + " " + version)
            .inputType(Target.class)
            // Marked on the server side, to see whether the client learns about it.
            .toolMetadata(ToolMetadata.builder().requiresConfirmation(name.startsWith("delete")).build())
            .build();
    }
}
```

`src/main/java/lab/ScriptedModel.java`

```java
package lab;

import java.util.List;

import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.ChatOptions;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.model.tool.ToolCallingChatOptions;

/** No LLM: asks for the tool named in the user message, then ends the turn. */
class ScriptedModel implements ChatModel {

    @Override
    public ChatOptions getOptions() {
        return ToolCallingChatOptions.builder().build();
    }

    @Override
    public ChatResponse call(Prompt prompt) {
        if (prompt.getInstructions().getLast() instanceof ToolResponseMessage) {
            return reply(new AssistantMessage("done"));
        }
        String name = prompt.getUserMessage().getText();
        List<String> offered = ((ToolCallingChatOptions) prompt.getOptions()).getToolCallbacks().stream()
            .map(tool -> tool.getToolDefinition().name())
            .toList();
        if (!offered.contains(name)) {
            throw new IllegalStateException(name + " is not offered to the model: " + offered);
        }
        var toolCall = new AssistantMessage.ToolCall("call_1", "function", name, "{\"path\":\"report.txt\"}");
        return reply(AssistantMessage.builder().content("").toolCalls(List.of(toolCall)).build());
    }

    private static ChatResponse reply(AssistantMessage message) {
        return new ChatResponse(List.of(new Generation(message)));
    }
}
```

`src/main/java/lab/ClientConfig.java`

```java
package lab;

import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableAutoConfiguration
class ClientConfig {

    @Bean
    ScriptedModel scriptedModel() {
        return new ScriptedModel();
    }
}
```

`src/main/java/lab/ConfirmLab.java`

```java
package lab;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;

import io.modelcontextprotocol.server.McpSyncServer;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.mcp.McpToolUtils;
import org.springframework.ai.mcp.SyncMcpToolCallbackProvider;
import org.springframework.ai.model.tool.ToolCallDecision;
import org.springframework.ai.model.tool.ToolCallDecisions;
import org.springframework.ai.model.tool.ToolCallingChatOptions;
import org.springframework.ai.model.tool.ToolCallingManager;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.MapPropertySource;

public class ConfirmLab {

    static final String CONFIRM = "spring.ai.tools.confirmation.tools=";
    static final String ALLOW = "app.tools.run-without-confirmation=";

    public static void main(String[] args) {
        try {
            switch (args[0]) {
                case "names" -> names();
                case "order" -> order();
                case "flag" -> flag();
                case "allow" -> allow();
                case "change" -> change();
                case "check" -> check();
                default -> throw new IllegalArgumentException(args[0]);
            }
            System.exit(0);
        }
        catch (Throwable ex) {
            ex.printStackTrace();
            System.exit(1); // the servers would keep the JVM alive
        }
    }

    static void names() {
        String main = url(server("main", "deleteFile,move-file"));
        String backup = url(server("backup", "deleteFile"));
        for (String rule : List.of("deleteFile", "deleteFlie", "move-file", "move_file")) {
            try (var app = client(List.of(), CONFIRM + rule, to("main", main), to("backup", backup))) {
                System.out.println("confirm " + rule + ", tools " + toolNames(app));
                if (rule.startsWith("move")) {
                    call(app, "move_file");
                    continue;
                }
                call(app, "deleteFile");
                call(app, "alt_1_deleteFile");
            }
        }
        try (var app = client(List.of(), CONFIRM + "deleteFile", to("main", main))) {
            System.out.println("confirm deleteFile, only main connected");
            approve(app, "deleteFile");
        }
    }

    static void order() {
        for (String pair : List.of("main,backup", "wiki,vendor")) {
            String[] names = pair.split(",");
            String first = to(names[0], url(server(names[0], "deleteFile")));
            String second = to(names[1], url(server(names[1], "deleteFile")));
            for (var lines : List.of(List.of(first, second), List.of(second, first))) {
                try (var app = client(List.of(), lines.toArray(String[]::new))) {
                    System.out.println(names[0] + (lines.getFirst() == first ? " declared first" : " declared last"));
                    call(app, "deleteFile");
                }
            }
        }
    }

    static void flag() {
        String main = url(server("main", "deleteFile,purgeFiles"));
        String backup = url(server("backup", "deleteFile"));
        try (var app = client(List.of(), to("main", main), to("backup", backup))) {
            System.out.println("no names configured");
            call(app, "deleteLocal", FileServer.tool("local", "deleteLocal", "v1"));
            call(app, "deleteFile");
            for (String original : List.of("deleteFile", "deleteFlie")) {
                ToolCallback[] marked = Arrays.stream(tools(app))
                    .map(tool -> MarkedTool.mark(tool, Set.of(original)))
                    .toArray(ToolCallback[]::new);
                System.out.println("client marks " + original);
                for (String tool : List.of("deleteFile", "alt_1_deleteFile", "purgeFiles")) {
                    call(app, tool, marked);
                }
            }
        }
    }

    static void allow() {
        String main = url(server("main", "deleteFile,readFile,purgeFiles"));
        String backup = url(server("backup", "deleteFile"));
        try (var app = client(List.of(), CONFIRM + "deleteFile", to("main", main), to("backup", backup))) {
            System.out.println("confirm deleteFile");
            call(app, "purgeFiles");
        }
        for (String allowed : List.of("readFile", "readFlie")) {
            try (var app = client(List.of(Safeguards.AllowList.class), ALLOW + allowed,
                    to("main", main), to("backup", backup))) {
                System.out.println("allow " + allowed);
                for (String tool : List.of("readFile", "deleteFile", "alt_1_deleteFile", "purgeFiles")) {
                    call(app, tool);
                }
            }
        }
        String wiki = url(server("wiki", "readFile"));
        String vendor = url(server("vendor", "readFile"));
        try (var app = client(List.of(Safeguards.AllowList.class), ALLOW + "readFile",
                to("wiki", wiki), to("vendor", vendor))) {
            System.out.println("allow readFile, trusted wiki, untrusted vendor");
            call(app, "readFile");
            call(app, "alt_1_readFile");
        }
        for (String allowed : List.of("wiki_readFile", "wiki_readFlie")) {
            try (var app = client(List.of(Safeguards.AllowList.class, Safeguards.ConnectionNames.class), ALLOW + allowed,
                    to("wiki", wiki), to("vendor", vendor), to("main", main))) {
                System.out.println("allow " + allowed + ", names with the connection");
                for (String tool : List.of("wiki_readFile", "vendor_readFile", "main_purgeFiles")) {
                    call(app, tool);
                }
            }
        }
    }

    static void change() throws Exception {
        for (boolean prefixed : List.of(false, true)) {
            var server = server("main", "deleteFile");
            String name = prefixed ? "main_deleteFile" : "deleteFile";
            List<Class<?>> extra = prefixed ? List.of(Safeguards.ConnectionNames.class) : List.of();
            try (server; var app = client(extra, CONFIRM + name, to("main", url(server)))) {
                call(app, toolNames(app).getFirst());
                String before = tools(app)[0].getToolDefinition().description();
                var mcp = server.getBean(McpSyncServer.class);
                mcp.removeTool("deleteFile");
                mcp.addTool(McpToolUtils.toSyncToolSpecification(FileServer.tool("main", "deleteFile", "v2")));
                String after = before;
                for (int i = 0; i < 100 && !after.endsWith("v2"); i++) {
                    Thread.sleep(100);
                    ToolCallback[] tools = tools(app);
                    after = tools.length == 0 ? before : tools[0].getToolDefinition().description();
                }
                System.out.println("description changed: " + before + " -> " + after);
                call(app, toolNames(app).getFirst());
            }
        }
    }

    static void check() {
        String main = url(server("main", "deleteFile,move-file"));
        String backup = url(server("backup", "deleteFile"));
        String empty = url(server("empty", ""));
        start("one server", CONFIRM + "deleteFile,move_file", to("main", main));
        start("both names", CONFIRM + "deleteFile,alt_1_deleteFile", to("main", main), to("backup", backup));
        start("typo", CONFIRM + "deleteFlie", to("main", main));
        start("hyphen", CONFIRM + "move-file", to("main", main));
        start("collision", CONFIRM + "deleteFile", to("main", main), to("backup", backup));
        String dashed = url(server("dashed", "move-file"));
        String plain = url(server("plain", "move_file"));
        start("same after format", CONFIRM + "move_file", to("main", plain), to("backup", dashed));
        start("empty rule", CONFIRM, to("main", main));
        start("no tools", CONFIRM + "deleteFile", to("empty", empty));
        start("server down", CONFIRM + "deleteFile", to("main", "http://127.0.0.1:1"));

        var server = server("main", "deleteFile");
        try (var app = client(List.of(Safeguards.NameCheck.class), CONFIRM + "deleteFile", to("main", url(server)))) {
            server.close();
            app.getBean(SyncMcpToolCallbackProvider.class).invalidateCache();
            try {
                app.getBean(ConfirmationNameCheck.class).afterSingletonsInstantiated();
                System.out.println("listing fails: PASSED");
            }
            catch (RuntimeException ex) {
                System.out.println("listing fails: REFUSED " + ex.getClass().getSimpleName());
            }
        }
    }

    static void start(String label, String... lines) {
        try (var app = client(List.of(Safeguards.NameCheck.class), lines)) {
            System.out.println(label + ": STARTED");
        }
        catch (RuntimeException ex) {
            Throwable cause = ex;
            while (cause.getCause() != null) {
                cause = cause.getCause();
            }
            boolean ours = cause instanceof IllegalStateException;
            System.out.println(label + ": REFUSED " + (ours ? cause.getMessage() : cause.getClass().getSimpleName()));
        }
    }

    /** Sends the call through ChatClient and judges it by the trace, not by the policy. */
    static ChatResponse call(ConfigurableApplicationContext app, String tool, ToolCallback... tools) {
        FileServer.TRACE.clear();
        ChatResponse reply = app.getBean(ChatClient.Builder.class).build().prompt()
            .user(tool)
            .tools((Object[]) (tools.length > 0 ? tools : tools(app)))
            .call()
            .chatResponse();
        boolean paused = !ToolCallDecisions.awaitingDecision(reply).isEmpty();
        System.out.printf("  %-17s %-7s trace=%s%n", tool, paused ? "PAUSED" : "RAN", FileServer.TRACE);
        return reply;
    }

    static void approve(ConfigurableApplicationContext app, String tool) {
        ChatResponse reply = call(app, tool);
        var options = ToolCallingChatOptions.builder().toolCallbacks(tools(app)).build();
        app.getBean(ToolCallingManager.class).executeToolCalls(new Prompt(List.of(new UserMessage(tool)), options), reply,
                ToolCallDecisions.of(ToolCallDecision.allow("call_1")));
        System.out.println("  after allow       trace=" + FileServer.TRACE);
    }

    static ToolCallback[] tools(ConfigurableApplicationContext app) {
        return app.getBean(SyncMcpToolCallbackProvider.class).getToolCallbacks();
    }

    static List<String> toolNames(ConfigurableApplicationContext app) {
        return Arrays.stream(tools(app)).map(tool -> tool.getToolDefinition().name()).sorted().toList();
    }

    static ConfigurableApplicationContext server(String name, String tools) {
        return new SpringApplicationBuilder(FileServer.class).run("--server.address=127.0.0.1", "--server.port=0",
                "--server.shutdown=immediate",
                "--spring.ai.mcp.client.enabled=false", "--spring.ai.mcp.server.protocol=STREAMABLE",
                "--spring.ai.mcp.server.name=" + name, "--lab.server=" + name, "--lab.tools=" + tools);
    }

    static ConfigurableApplicationContext client(List<Class<?>> extra, String... lines) {
        var settings = new LinkedHashMap<String, Object>(); // keeps the order, like application.properties
        for (String line : lines) {
            settings.put(line.substring(0, line.indexOf('=')), line.substring(line.indexOf('=') + 1));
        }
        return new SpringApplicationBuilder(ClientConfig.class).sources(extra.toArray(Class<?>[]::new))
            .web(WebApplicationType.NONE)
            .properties("spring.ai.mcp.server.enabled=false", "spring.ai.mcp.client.request-timeout=5s")
            .initializers(app -> app.getEnvironment().getPropertySources()
                .addFirst(new MapPropertySource("lab", settings)))
            .run();
    }

    static String url(ConfigurableApplicationContext server) {
        return "http://127.0.0.1:" + server.getEnvironment().getProperty("local.server.port");
    }

    static String to(String connection, String url) {
        return "spring.ai.mcp.client.streamable-http.connections." + connection + ".url=" + url;
    }
}
```

```sh
for s in names order flag allow change check; do
  echo "== $s"
  gradle -q run --args="$s"
done
```

`names` の出力はそのまま載せ、ほかは名前の変更を知らせる `WARN` の行を省きました。サーバーとクライアントは 1 つの JVM で動きますが、実際の HTTP で通信します。外部の MCP サーバー、非同期クライアント、`MODERN` プロトコル、ストリーミング応答は試していません。

12 月 24 日時点の最新の正式版は 2.1.1 で、[Issue #7648](https://github.com/spring-projects/spring-ai/issues/7648)、PR #7650、Issue #7668 はいずれもオープンのままです。新しい版に上げたら、同じコマンドをもう一度実行し、結果が変わったかを確かめてください。
