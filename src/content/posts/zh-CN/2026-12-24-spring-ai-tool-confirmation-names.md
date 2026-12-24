---
{
  "language": "zh-CN",
  "translationKey": "2026-12-24-spring-ai-tool-confirmation-names",
  "routeSlug": "2026-12-24-spring-ai-tool-confirmation-names",
  "title": "设为需要批准的 AI 工具未经批准就执行了：Spring AI 工具名登记的陷阱",
  "description": "在 Spring AI 2.1.1 中，批准列表里的名称与实际工具名不一致时，工具会未经批准就执行。本文重现拼写错误、MCP 重名、连字符和工具描述变更，并提供用允许列表和启动核对来防范的代码。",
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
  "reviewScope": "在 macOS 27.2.1、Java 21.0.1、Gradle 8.14、Spring Boot 4.2.1、Spring AI 2.1.1 上，使用假模型和本地 MCP 服务器运行。未测试真实 LLM、外部 MCP 服务器、异步客户端和流式响应。",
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

在 Spring AI 中，即使把删除工具登记为“批准后才执行”，它仍可能未经批准就执行。原因是配置中写的名称与模型调用的名称不一致。**对于没有匹配工具的名称，Spring AI 2.1.1 既不报错也不警告。** 即使没有拼写错误，以下三种情况也会让名称对不上：

- 两个 MCP 服务器提供同名工具时，其中一个会变成 `alt_1_deleteFile`。
- 服务器上的 `move-file` 在模型看来是 `move_file`。
- 应用运行期间，如果服务器修改了工具描述，即使只有一个服务器，名称也会加上 `alt_1_`。

解决办法取决于工具的来源。

- **自己编写的工具：** 不要登记名称，而是给工具加上 `requiresConfirmation = true`。
- **MCP 工具：** 只列出无需批准即可执行的工具，其余一律要求批准，并在工具名前加上自己配置中的连接名。
- **如果要保留现有列表：** 在启动时与实际工具列表核对。

[官方文档](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#spring-boot)也写明“没有匹配工具的名称不起作用”，所以这不是 bug。本文将重现名称不一致的情形，并测试三种防范方法。

以下结果于 2026 年 12 月 24 日在 macOS 27.2.1、Java 21.0.1、Gradle 8.14、Spring Boot 4.2.1 上取得。实验使用只调用指定工具的假模型，因此没有测量真实 LLM 会选择哪个工具。

## 名称在哪里对不上

工具调用是指模型提出“请用这些参数执行这个工具”，再由应用程序执行。MCP 是从外部服务器获取这类工具的协议。从 2.1 起，Spring AI 可以在执行前暂停，等待人工批准。对于无法自行修改的 MCP 工具，则按名称指定。

```properties
spring.ai.tools.confirmation.tools=deleteFile
```

![批准列表中只有 deleteFile 时的流程。main 服务器和 backup 服务器都提供 deleteFile。名称生成器给重复的名称加上 alt_1_，所以模型看到的是 deleteFile 和 alt_1_deleteFile。随后检查调用的名称是否在列表中：deleteFile 等待批准，alt_1_deleteFile 直接执行。](/assets/img/architecture/2026-12-24-spring-ai-tool-confirmation-names-zh-CN.svg)

用来比较的不是服务器上的名称，而是**模型看到的名称**。图中假设工具本身没有批准标记。

## 用名称列表拦截的结果

我在本地启动了 `main` 和 `backup` 两个 MCP 服务器，并通过 `ChatClient` 发起调用。工具不会删除文件，只留下执行痕迹。`PAUSED` 表示等待批准，`RAN` 表示未经批准就已执行，`trace` 是实际执行的服务器和工具。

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

| 配置的名称 | 调用的工具 | 结果 |
| --- | --- | --- |
| `deleteFile` | `deleteFile` | 等待批准 |
| `deleteFile` | `alt_1_deleteFile` | **直接执行** |
| `deleteFlie`（拼写错误） | `deleteFile` | **直接执行** |
| `move-file`（服务器上的名称） | `move_file` | **直接执行** |
| `move_file` | `move_file` | 等待批准 |

输出的最后三行来自只连接 `main` 的另一次运行，用来确认批准后的调用确实会执行。警告日志只说明名称已更改，没有说明批准规则不适用于新名称。2.1.1 的源码中没有记录“名称无匹配工具”的代码，所以拼写错误和连字符的情况也不会有警告。

### 哪个服务器的工具会被改名

先被查询的服务器会占用原名称。不过，这个顺序可能与配置文件中的书写顺序不同。

| 连接名 | 书写顺序 | 占用 `deleteFile` 的服务器 |
| --- | --- | --- |
| `main`、`backup` | `main` 在前 | `main` |
| `main`、`backup` | `backup` 在前 | `backup` |
| `wiki`、`vendor` | `wiki` 在前 | `vendor` |
| `wiki`、`vendor` | `vendor` 在前 | `vendor` |

2.1.1 用 [`HashMap`](https://github.com/spring-projects/spring-ai/blob/v2.1.1/auto-configurations/mcp/spring-ai-autoconfigure-mcp-client-common/src/main/java/org/springframework/ai/mcp/client/common/autoconfigure/properties/McpStreamableHttpClientProperties.java) 保存 Streamable HTTP 连接。我在 `application.properties` 和 `application.yml` 中测试了六对名称，其中五对的结果与书写顺序无关。因此，认为“我们的服务器写在前面，所以没问题”，或只把 `alt_1_deleteFile` 加进列表，都不够可靠。

### 运行期间名称也会改变

我只连接一个服务器，正确登记 `deleteFile`，然后仅在服务器上修改工具描述。

```text
  deleteFile        PAUSED  trace=[]
description changed: deleteFile v1 -> deleteFile v2
  alt_1_deleteFile  RAN     trace=[main.deleteFile]
```

默认的名称生成器根据包含描述在内的完整工具定义，判断是否为同一个工具。因此，它把描述改变后的工具当成新工具，又发现名称已被使用，于是加上 `alt_1_`。[Issue #7668](https://github.com/spring-projects/spring-ai/issues/7668) 报告了这一行为。

## 方法 1：直接标记工具

对于自己代码中的工具，`@Tool(requiresConfirmation = true)` 最简单。标记附在工具上，与名称无关。不过，这个标记不会通过 MCP 传递。带有同样标记的工具，在应用中直接使用时会暂停，由 MCP 服务器提供时却直接执行了。

可以在客户端给 MCP 工具加上标记。下面的包装类按服务器上的原名称选择工具，而不是按改动后的名称。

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

这样 `alt_1_deleteFile` 也会暂停。使用时要注意三点。

- 要把包装后的工具传给 `.tools(...)`，而不是传入原来的 provider。重新读取工具列表后，也要重新包装。
- 如果写错原名称，这种方法同样会让工具未经批准就执行。
- 这段代码只识别默认同步客户端的 `SyncMcpToolCallback`。异步客户端或 `MODERN` 协议连接的工具不会被标记，仍会未经批准就执行。

## 方法 2：只让允许的工具直接执行

把列表的含义反过来：只有列出的工具直接执行，其余全部需要批准。与 `forTools` 相反的 `allExcept` 目前只是 [PR #7650](https://github.com/spring-projects/spring-ai/pull/7650) 中的提案，2.1.1 并没有这个方法。可以改为自己定义策略 Bean。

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

`AllowList` 就是这个策略。`ConnectionNames` 马上会用到，`NameCheck` 则用于方法 3。在实际应用中，只需复制所需的 `@Bean`。如果应用自行创建了 `ToolCallingManager`，策略 Bean 不会生效，需要在它的构建器上设置策略。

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

前两行使用原来的列表方式。如果写好列表后，服务器又新增了 `purgeFiles`，它会直接执行。使用允许列表时，新增的工具和被改名的工具都会暂停。如果在允许列表中误写成 `readFlie`，连 `readFile` 也会暂停。这类拼写错误只会增加批准请求。但如果误写成另一个实际存在的工具，那个工具就会直接执行。

自动配置合并策略的规则是“只要有一个策略要求批准就暂停”。因此，带有 `requiresConfirmation` 标记的工具，即使写进这个列表，也仍然需要批准。

### 抢先占用名称的服务器

允许列表同样只看名称。假设允许了受信任的 `wiki` 的 `readFile`，而不受信任的 `vendor` 也提供 `readFile`。配置中 `wiki` 写在前面。

```text
allow readFile, trusted wiki, untrusted vendor
  readFile          RAN     trace=[vendor.readFile]
  alt_1_readFile    PAUSED  trace=[]
```

`vendor` 占用了名称，未经批准就执行，而 `wiki` 的工具反倒暂停了。用 `ConnectionNames` 在前面加上自己配置中的连接名后，两个工具就能区分开了。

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

工具描述改变后，这个名称也保持不变。用 `main_deleteFile` 重复前面修改描述的实验，修改前后都会暂停。

- 如果像文档示例那样，用服务器自报的 `serverInfo.name` 作为前缀，服务器可以冒用其他名称。这里使用的是自己设定的连接名。
- 由于名称保持不变，即使服务器修改了已允许工具的描述或行为，它仍会未经批准就执行。请只允许来自连变更也值得信任的服务器的工具。
- 不要同时使用 `wiki` 和 `wiki_internal` 这样的连接名，即一个名称是在另一个名称后加下划线和其他文字。否则，不同的工具可能得到相同的名称。
- 这段代码适用于默认的同步客户端。从源码看，异步客户端不会设置 `title`，而 `MODERN` 协议连接使用另一种名称生成器。
- 即使名称能区分开，也不能保证已允许的服务器上的工具是安全的。对于不受信任的服务器，最好用 [`McpToolFilter`](https://docs.spring.io/spring-ai/reference/mcp/client/tools.html) 直接排除其工具。

## 方法 3：启动时核对名称

如果必须保留原来的列表，就让应用在列表与实际工具不符时拒绝启动。只检查“配置的名称是否存在”还不够，因为即使名称冲突，`deleteFile` 本身仍然存在。所以还要找出原名称相同、却没有被批准规则覆盖的工具。`move-file` 和 `move_file` 也会冲突，因此比较的是统一格式后的名称。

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

`STARTED` 表示正常启动，`REFUSED` 表示拒绝启动。一个工具都没有或查询失败时，也不会通过。最后一行是在连接后关闭服务器，再次核对的结果。而 `server down` 在核对之前，就已在连接 MCP 时失败；即使没有这项核对，应用也没有启动。

这种核对有局限。

- 会漏掉启动后才改变的工具，例如前面修改描述的情况。
- 看不到不是 `ToolCallbackProvider` Bean 的工具，例如每次请求通过 `.tools(...)` 传入的工具。如果列表中有这类工具的名称，应用会拒绝启动。
- 无法得知异步客户端或 `MODERN` 连接的工具的原名称，因此会漏掉它们的名称冲突。
- Spring AI 原本在首次使用时才查询 MCP 工具。加入核对后会在启动时查询，所以能连接但无法查询工具的服务器也会阻止应用启动。如果无法接受，可以在部署前的测试中调用 `verify`。

## 该选哪一种

| 情况 | 名称列表 | 按原名称标记 | 允许列表 + 连接名 |
| --- | --- | --- | --- |
| 与其他服务器的工具重名 | 直接执行 | 等待批准 | 等待批准 |
| 列表中有拼写错误 | 直接执行 | 直接执行 | 等待批准 |
| 后来新增的工具 | 直接执行 | 直接执行 | 等待批准 |

对于 MCP 工具，我建议同时使用允许列表和连接名。无论采用哪种方法，都要用 `chatResponse()` 读取响应。根据[文档](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#pausing)，`content()` 不会提示调用已经暂停。

批准只是最后一道确认。关于如何隔离权限，让规则出现漏洞时也能减少损失，可以参考[测试 AI 编程智能体的命令拦截钩子](/zh-CN/posts/2026-12-23-pi-permission-gate-test/)。

## 自己运行

需要 JDK 21 和 Gradle。不需要 API 密钥，服务器只监听 `127.0.0.1` 的空闲端口。在空文件夹 `confirm-lab` 中，创建上面的三个 Java 文件和下面的文件。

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

在实际应用中，模型 starter 会一并引入自动配置模块。这里没有模型 starter，所以直接列出。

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

`names` 的输出原样列出，其余输出省略了提示改名的 `WARN` 行。服务器和客户端在同一个 JVM 中运行，但通过真实的 HTTP 通信。我没有测试外部 MCP 服务器、异步客户端、`MODERN` 协议和流式响应。

截至 12 月 24 日，最新正式版是 2.1.1，[Issue #7648](https://github.com/spring-projects/spring-ai/issues/7648)、PR #7650 和 Issue #7668 均未关闭。升级到新版本后，请重新运行相同的命令，确认结果是否有变化。
