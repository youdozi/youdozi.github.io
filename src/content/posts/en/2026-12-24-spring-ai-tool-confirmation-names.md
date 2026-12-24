---
{
  "language": "en",
  "translationKey": "2026-12-24-spring-ai-tool-confirmation-names",
  "routeSlug": "2026-12-24-spring-ai-tool-confirmation-names",
  "title": "My AI Tool Was Set to Ask First, but Ran Without Approval: The Tool Name Trap in Spring AI",
  "description": "In Spring AI 2.1.1, a confirmation name that differs from the real tool name lets the tool run without approval. Reproduce typos, MCP name collisions, hyphens and changed descriptions, then block them with an allow list and a startup check.",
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
  "reviewScope": "Ran with a fake model and local MCP servers on macOS 27.2.1, Java 21.0.1, Gradle 8.14, Spring Boot 4.2.1 and Spring AI 2.1.1. Real LLMs, external MCP servers, the asynchronous client and streaming were not tested.",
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

You can register a delete tool in Spring AI as "ask before running" and still have it run without asking. This happens when the name in your configuration differs from the name the model calls. **Spring AI 2.1.1 accepts a name that matches no tool, with no error or warning.** Even without a typo, the names drifted apart in three cases:

- When two MCP servers offer a tool with the same name, one of them becomes `alt_1_deleteFile`.
- The model sees a server's `move-file` as `move_file`.
- If a server changes a tool's description while your app is running, the tool gets an `alt_1_` prefix, even with a single server.

The fix depends on where the tool comes from.

- **Tools you wrote:** don't list names. Put `requiresConfirmation = true` on the tool.
- **MCP tools:** list only the tools that may run without confirmation and require it for everything else. Prefix tool names with the connection name from your own configuration.
- **If you keep the current list:** compare it with the real tools at startup.

This is not a bug: the [official docs](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#spring-boot) say that "a name that matches no tool has no effect". This post reproduces the cases where names diverge and tests three ways to prevent it.

I ran everything on December 24, 2026, with macOS 27.2.1, Java 21.0.1, Gradle 8.14 and Spring Boot 4.2.1. A fake model calls a fixed tool, so I did not measure which tools a real LLM would choose.

## Where the names diverge

With tool calling, the model asks "run this tool with these arguments" and your application runs it. MCP is a protocol for getting such tools from external servers. Since version 2.1, Spring AI can pause before running a tool and wait for a person to approve. MCP tools, which you can't edit, are selected by name.

```properties
spring.ai.tools.confirmation.tools=deleteFile
```

![The flow when the confirmation list contains only deleteFile. The main and backup servers both offer deleteFile. The name generator adds alt_1_ to the duplicate, so the model sees deleteFile and alt_1_deleteFile. The called name is checked against the list: deleteFile waits for approval, and alt_1_deleteFile runs right away.](/assets/img/architecture/2026-12-24-spring-ai-tool-confirmation-names-en.svg)

The list is compared with **the name the model sees**, not the name on the server. The diagram assumes that the tools carry no confirmation flag of their own.

## Blocking with a list of names

I started two local MCP servers, `main` and `backup`, and made the calls through `ChatClient`. The tools delete nothing and only leave a trace. `PAUSED` means waiting for approval, `RAN` means it ran without approval, and `trace` shows the server and tool that actually ran.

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

| Configured name | Tool called | Result |
| --- | --- | --- |
| `deleteFile` | `deleteFile` | Waits for approval |
| `deleteFile` | `alt_1_deleteFile` | **Runs right away** |
| `deleteFlie` (typo) | `deleteFile` | **Runs right away** |
| `move-file` (the server's name) | `move_file` | **Runs right away** |
| `move_file` | `move_file` | Waits for approval |

The last three lines of output come from a separate run with only `main` connected. They confirm that an approved call really runs. The warning only reports the rename. It does not say that the confirmation rule misses the new name. Nothing in the 2.1.1 source logs a configured name that matches no tool, so the typo and the hyphen give no warning either.

### Which server gets renamed

The server that is listed first takes the plain name. That order can differ from the order in your configuration file.

| Connection names | Declared order | Server that got `deleteFile` |
| --- | --- | --- |
| `main`, `backup` | `main` first | `main` |
| `main`, `backup` | `backup` first | `backup` |
| `wiki`, `vendor` | `wiki` first | `vendor` |
| `wiki`, `vendor` | `vendor` first | `vendor` |

Version 2.1.1 keeps Streamable HTTP connections in a [`HashMap`](https://github.com/spring-projects/spring-ai/blob/v2.1.1/auto-configurations/mcp/spring-ai-autoconfigure-mcp-client-common/src/main/java/org/springframework/ai/mcp/client/common/autoconfigure/properties/McpStreamableHttpClientProperties.java). I tried six pairs of names in `application.properties` and `application.yml`, and for five of them the declared order made no difference. So it is not enough to assume "our server is listed first" or to add `alt_1_deleteFile` to the list.

### Names can change at runtime

I connected a single server, registered `deleteFile` correctly, and then changed only the tool's description on the server.

```text
  deleteFile        PAUSED  trace=[]
description changed: deleteFile v1 -> deleteFile v2
  alt_1_deleteFile  RAN     trace=[main.deleteFile]
```

The default name generator identifies a tool by its whole definition, including the description. It treats the changed tool as a new one, finds that the name is already taken, and adds `alt_1_`. This behavior is reported in [issue #7668](https://github.com/spring-projects/spring-ai/issues/7668).

## Option 1: Mark the tool itself

For tools in your own code, `@Tool(requiresConfirmation = true)` is the simplest choice. The flag belongs to the tool, so its name doesn't matter. The flag does not travel over MCP, though. A tool with the flag paused when the app used it directly, but ran right away when an MCP server offered it.

You can add the flag to MCP tools on the client. This wrapper selects a tool by its original name on the server, not by the changed name.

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

Now `alt_1_deleteFile` pauses too. Keep three things in mind.

- Pass the wrapped tools to `.tools(...)` instead of the original provider, and wrap them again whenever you read the tool list again.
- If you misspell the original name, this approach also lets the tool run without approval.
- The code recognizes only `SyncMcpToolCallback` from the default synchronous client. Tools from the asynchronous client or from `MODERN` protocol connections stay unmarked and run without approval.

## Option 2: Run only allowed tools right away

Turn the list around: only the listed tools run right away, and everything else needs approval. `allExcept`, the inverse of `forTools`, is still a proposal in [PR #7650](https://github.com/spring-projects/spring-ai/pull/7650) and is not in 2.1.1. You can define a policy bean instead.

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

`AllowList` is this policy. `ConnectionNames` is used just below, and `NameCheck` in option 3. In a real app, copy only the `@Bean` methods you need. If your app creates its own `ToolCallingManager`, the policy bean is not applied, so set the policy on that manager's builder.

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

The first two lines use the original kind of list. If the server adds `purgeFiles` after you wrote the list, it simply runs. With the allow list, both the new tool and the renamed tool paused. With the typo `readFlie` in the allow list, even `readFile` pauses. A typo like this only adds approval requests. But if you list the wrong existing tool, that tool runs right away.

Auto-configuration combines the policies so that a call pauses if any of them requires approval. A tool marked `requiresConfirmation` therefore still needs approval even if it is on this list.

### A server that takes the name first

An allow list also looks only at names. Suppose you allow `readFile` for the trusted `wiki` server, but the untrusted `vendor` server offers a `readFile` too. The configuration declares `wiki` first.

```text
allow readFile, trusted wiki, untrusted vendor
  readFile          RAN     trace=[vendor.readFile]
  alt_1_readFile    PAUSED  trace=[]
```

`vendor` took the name and ran without approval, while the `wiki` tool paused. With `ConnectionNames`, which adds the connection name from my own configuration, the two tools are distinct.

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

These names also survive a changed description. When I repeated the earlier description change with `main_deleteFile`, the call paused both before and after it.

- If you use the `serverInfo.name` reported by the server as the prefix, as the example in the docs does, a server can claim another name. This code uses the connection name that you chose.
- Because the name stays the same, an allowed tool keeps running without approval even after the server changes its description or behavior. Allow only tools from servers whose changes you trust.
- Don't combine connection names where one is another plus an underscore and more text, such as `wiki` and `wiki_internal`. Different tools could end up with the same name.
- This code is for the default synchronous client. According to the source, the asynchronous client does not fill in `title`, and `MODERN` protocol connections use a different name generator.
- Distinct names don't make the tools of an allowed server safe. It is better to exclude the tools of an untrusted server altogether with [`McpToolFilter`](https://docs.spring.io/spring-ai/reference/mcp/client/tools.html).

## Option 3: Compare names at startup

If you have to keep the existing list, stop the app from starting when the list doesn't fit the real tools. Checking only that each configured name exists is not enough, because `deleteFile` still exists after a name collision. The check therefore also looks for tools that share the original name but are not covered. `move-file` and `move_file` collide too, so it compares names after formatting them.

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

`STARTED` means a normal start, and `REFUSED` means the app refused to start. The check also refuses when there are no tools or listing them fails. For the last line, I shut the server down after connecting and ran the check again. The `server down` case, in contrast, failed while connecting to MCP, before the check. The app did not start without the check either.

The check has limits.

- It misses tools that change after startup, such as the changed description above.
- It can't see tools that are not `ToolCallbackProvider` beans, such as those passed per request with `.tools(...)`. If the list names such a tool, the app refuses to start.
- It can't tell the original names of tools from the asynchronous client or `MODERN` connections, so it misses name collisions among them.
- Spring AI normally lists MCP tools on first use. The check lists them at startup, so a server that connects but can't list its tools also stops the app. If that is too strict, call `verify` in a test before you deploy.

## Which one to choose

| Situation | List of names | Mark by original name | Allow list + connection names |
| --- | --- | --- | --- |
| Name collision with another server | Runs right away | Waits for approval | Waits for approval |
| Typo in the list | Runs right away | Runs right away | Waits for approval |
| Tool added later | Runs right away | Runs right away | Waits for approval |

For MCP tools, I recommend the allow list together with connection names. Whichever you choose, read the reply with `chatResponse()`. According to the [docs](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#pausing), `content()` gives no sign that the loop paused.

Approval is only the final check. For an example of isolating permissions so that a leaky rule does less damage, see [Testing command-blocking hooks in an AI coding agent](/en/posts/2026-12-23-pi-permission-gate-test/).

## Run it yourself

You need JDK 21 and Gradle. No API key is required, and the servers listen only on free ports of `127.0.0.1`. In an empty folder named `confirm-lab`, create the three Java files above and the files below.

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

In a real app, the model starter brings in the auto-configuration modules. There is no model starter here, so I listed them directly.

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

The output of `names` is shown in full. In the others, I left out the `WARN` lines that report a rename. The servers and the client run in one JVM but talk over real HTTP. I did not test external MCP servers, the asynchronous client, the `MODERN` protocol or streamed replies.

As of December 24, the latest stable release is 2.1.1, and [issue #7648](https://github.com/spring-projects/spring-ai/issues/7648), PR #7650 and issue #7668 are all open. When you upgrade, run the same commands again to see whether the results have changed.
