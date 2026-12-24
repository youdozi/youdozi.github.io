---
{
  "language": "ko",
  "translationKey": "2026-12-24-spring-ai-tool-confirmation-names",
  "routeSlug": "2026-12-24-spring-ai-tool-confirmation-names",
  "title": "승인받게 해 둔 AI 도구가 승인 없이 실행됐다: Spring AI 도구 이름 등록의 함정",
  "description": "Spring AI 2.1.1에서 승인 목록의 이름이 실제 도구와 다르면 승인 없이 실행됩니다. 오타, MCP 이름 충돌, 하이픈, 도구 설명 변경을 재현하고 허용 목록과 시작 점검으로 막는 코드를 제공합니다.",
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
  "reviewScope": "macOS 27.2.1, Java 21.0.1, Gradle 8.14, Spring Boot 4.2.1, Spring AI 2.1.1에서 가짜 모델과 로컬 MCP 서버로 실행했습니다. 실제 LLM, 외부 MCP 서버, 비동기 클라이언트, 스트리밍은 시험하지 않았습니다.",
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

Spring AI에서 삭제 도구를 "승인받고 실행"으로 등록했는데, 승인 없이 실행될 수 있습니다. 설정에 적은 이름이 모델이 호출하는 이름과 다를 때입니다. **Spring AI 2.1.1은 일치하는 도구가 없는 이름을 오류나 경고 없이 넘어갑니다.** 오타가 없어도 다음 세 경우에 이름이 어긋났습니다.

- MCP 서버 두 개가 같은 이름의 도구를 제공하면 한쪽이 `alt_1_deleteFile`로 바뀝니다.
- 서버의 `move-file`은 모델에게 `move_file`로 보입니다.
- 앱이 실행되는 동안 서버가 도구 설명을 바꾸면, 서버가 하나여도 `alt_1_`이 붙습니다.

해결책은 도구의 출처에 따라 다릅니다.

- **직접 만든 도구:** 이름을 적지 말고 도구에 `requiresConfirmation = true`를 붙입니다.
- **MCP 도구:** 승인 없이 실행할 도구만 적고 나머지는 모두 승인받게 합니다. 도구 이름 앞에는 내 설정의 연결 이름을 붙입니다.
- **지금의 목록을 유지한다면:** 시작할 때 실제 도구 목록과 대조합니다.

[공식 문서](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#spring-boot)에도 "일치하는 도구가 없는 이름은 효과가 없다"고 적혀 있으므로 버그는 아닙니다. 이 글은 어떤 경우에 어긋나는지 재현하고, 이를 막는 세 가지 방법을 시험합니다.

결과는 2026년 12월 24일 macOS 27.2.1, Java 21.0.1, Gradle 8.14, Spring Boot 4.2.1에서 얻었습니다. 정해진 도구를 호출하는 가짜 모델을 썼으므로, 실제 LLM이 어떤 도구를 고르는지는 측정하지 않았습니다.

## 이름은 어디서 어긋나나

도구 호출은 모델이 "이 도구를 이 인자로 실행해 달라"고 요청하면 애플리케이션이 실행하는 방식입니다. MCP는 그런 도구를 외부 서버에서 가져오는 프로토콜입니다. Spring AI 2.1부터는 실행 전에 멈추고 사람의 승인을 기다릴 수 있습니다. 직접 고칠 수 없는 MCP 도구는 이름으로 지정합니다.

```properties
spring.ai.tools.confirmation.tools=deleteFile
```

![승인 목록에 deleteFile만 있을 때의 흐름. main 서버와 backup 서버가 모두 deleteFile을 제공한다. 이름 생성기가 중복된 이름에 alt_1_을 붙여, 모델에게는 deleteFile과 alt_1_deleteFile로 보인다. 호출한 이름이 목록에 있는지 검사해 deleteFile은 승인을 기다리고, alt_1_deleteFile은 바로 실행된다.](/assets/img/architecture/2026-12-24-spring-ai-tool-confirmation-names-ko.svg)

비교 대상은 서버의 이름이 아니라 **모델이 보는 이름**입니다. 그림은 도구에 승인 표시가 따로 없는 경우입니다.

## 이름 목록으로 막았을 때

로컬 MCP 서버 `main`과 `backup`을 띄우고 `ChatClient`로 호출했습니다. 도구는 파일을 지우지 않고 실행 흔적만 남깁니다. `PAUSED`는 승인 대기, `RAN`은 승인 없이 실행됐다는 뜻이며, `trace`는 실제로 실행한 서버와 도구입니다.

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

| 설정한 이름 | 호출한 도구 | 결과 |
| --- | --- | --- |
| `deleteFile` | `deleteFile` | 승인 대기 |
| `deleteFile` | `alt_1_deleteFile` | **바로 실행** |
| `deleteFlie`(오타) | `deleteFile` | **바로 실행** |
| `move-file`(서버의 이름) | `move_file` | **바로 실행** |
| `move_file` | `move_file` | 승인 대기 |

출력의 마지막 세 줄은 `main`만 연결한 별도 실행으로, 승인한 호출이 실제로 실행되는지 확인한 결과입니다. 경고 로그는 이름이 바뀐 사실만 알리고, 승인 규칙이 새 이름에 적용되지 않는다는 말은 없습니다. 2.1.1 소스에는 일치하는 도구가 없는 이름을 기록하는 코드가 없어, 오타와 하이픈은 경고도 남기지 않습니다.

### 어느 서버의 이름이 바뀌나

먼저 조회된 서버가 원래 이름을 차지합니다. 그런데 이 순서는 설정 파일에 적은 순서와 다를 수 있습니다.

| 연결 이름 | 적은 순서 | `deleteFile`을 차지한 서버 |
| --- | --- | --- |
| `main`, `backup` | `main` 먼저 | `main` |
| `main`, `backup` | `backup` 먼저 | `backup` |
| `wiki`, `vendor` | `wiki` 먼저 | `vendor` |
| `wiki`, `vendor` | `vendor` 먼저 | `vendor` |

2.1.1은 Streamable HTTP 연결을 [`HashMap`](https://github.com/spring-projects/spring-ai/blob/v2.1.1/auto-configurations/mcp/spring-ai-autoconfigure-mcp-client-common/src/main/java/org/springframework/ai/mcp/client/common/autoconfigure/properties/McpStreamableHttpClientProperties.java)에 담습니다. `application.properties`와 `application.yml`에서 이름 여섯 쌍을 시험했더니 다섯 쌍은 적은 순서와 무관했습니다. 그러니 "우리 서버를 먼저 적었으니 괜찮다"고 가정하거나 `alt_1_deleteFile`을 목록에 추가하는 것으로는 부족합니다.

### 실행 중에도 이름이 바뀐다

서버 하나만 연결하고 `deleteFile`을 정확히 등록한 뒤, 서버에서 도구 설명만 바꿨습니다.

```text
  deleteFile        PAUSED  trace=[]
description changed: deleteFile v1 -> deleteFile v2
  alt_1_deleteFile  RAN     trace=[main.deleteFile]
```

기본 이름 생성기는 설명까지 포함한 도구 정의 전체로 같은 도구인지 판단합니다. 그래서 설명이 바뀐 도구를 새 도구로 보고, 이미 쓴 이름과 겹친다며 `alt_1_`을 붙입니다. [이슈 #7668](https://github.com/spring-projects/spring-ai/issues/7668)에 보고된 동작입니다.

## 방법 1: 도구에 직접 표시하기

내 코드의 도구라면 `@Tool(requiresConfirmation = true)`가 가장 단순합니다. 표시가 도구에 붙어 있어 이름과 무관합니다. 다만 이 표시는 MCP를 거쳐 전달되지 않습니다. 같은 표시를 붙인 도구를 앱에서 직접 쓰면 멈췄지만, MCP 서버로 제공하면 바로 실행됐습니다.

MCP 도구에는 클라이언트에서 표시를 붙일 수 있습니다. 바뀐 이름이 아니라 서버의 원래 이름으로 고르는 래퍼입니다.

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

`alt_1_deleteFile`도 멈춥니다. 사용할 때 주의할 점이 세 가지 있습니다.

- 원래 provider 대신 감싼 도구를 `.tools(...)`에 넘겨야 합니다. 도구 목록을 다시 읽으면 다시 감싸야 합니다.
- 원래 이름을 잘못 적으면 이 방법도 승인 없이 실행됩니다.
- 이 코드는 기본 동기 클라이언트의 `SyncMcpToolCallback`만 알아봅니다. 비동기 클라이언트나 `MODERN` 프로토콜 연결의 도구에는 표시가 붙지 않아 승인 없이 실행됩니다.

## 방법 2: 허용한 도구만 바로 실행하기

목록의 의미를 뒤집어, 적은 도구만 바로 실행하고 나머지는 모두 승인받게 합니다. `forTools`의 반대인 `allExcept`는 [PR #7650](https://github.com/spring-projects/spring-ai/pull/7650)으로 제안된 상태라 2.1.1에는 없습니다. 대신 정책 빈을 직접 만들 수 있습니다.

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

`AllowList`가 이 정책입니다. `ConnectionNames`는 바로 아래에서, `NameCheck`는 방법 3에서 씁니다. 실제 앱에서는 필요한 `@Bean`만 옮기면 됩니다. 앱에서 `ToolCallingManager`를 직접 만들었다면 정책 빈이 적용되지 않으므로 그 빌더에 정책을 지정합니다.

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

첫 두 줄은 기존 목록 방식입니다. 목록을 만든 뒤 서버에 `purgeFiles`가 추가되면 그대로 실행됩니다. 허용 목록에서는 새 도구도, 이름이 바뀐 도구도 멈췄습니다. 허용 목록에 `readFlie`로 잘못 적으면 `readFile`까지 멈춥니다. 이런 오타는 승인 요청을 늘릴 뿐입니다. 하지만 실제로 있는 다른 도구를 잘못 적으면 그 도구는 바로 실행됩니다.

자동 설정은 정책들을 "하나라도 승인을 요구하면 멈춤"으로 합칩니다. 따라서 이 목록에 적어도 `requiresConfirmation` 표시가 있는 도구는 여전히 승인을 받습니다.

### 이름을 먼저 차지하는 서버

허용 목록도 이름만 봅니다. 신뢰하는 `wiki`의 `readFile`을 허용했는데, 신뢰하지 않는 `vendor`도 `readFile`을 제공하는 경우입니다. 설정에는 `wiki`를 먼저 적었습니다.

```text
allow readFile, trusted wiki, untrusted vendor
  readFile          RAN     trace=[vendor.readFile]
  alt_1_readFile    PAUSED  trace=[]
```

`vendor`가 이름을 차지해 승인 없이 실행됐고, 정작 `wiki`의 도구가 멈췄습니다. `ConnectionNames`로 내 설정의 연결 이름을 앞에 붙이자 두 도구가 구분됐습니다.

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

이 이름은 도구 설명이 바뀌어도 유지됐습니다. 앞의 설명 변경 실험을 `main_deleteFile`로 반복했을 때 변경 전후 모두 멈췄습니다.

- 문서의 예제처럼 서버가 알려 주는 `serverInfo.name`을 접두사로 쓰면, 서버가 다른 이름을 댈 수 있습니다. 여기서는 내가 정한 연결 이름을 씁니다.
- 이름이 유지되므로, 허용한 도구의 설명이나 동작을 서버가 바꿔도 계속 승인 없이 실행됩니다. 변경까지 믿을 수 있는 서버의 도구만 허용하세요.
- `wiki`와 `wiki_internal`처럼 한 이름 뒤에 밑줄을 붙인 꼴의 연결 이름은 함께 쓰지 마세요. 서로 다른 도구가 같은 이름이 될 수 있습니다.
- 이 코드는 기본 동기 클라이언트용입니다. 소스를 보면 비동기 클라이언트는 `title`을 채우지 않고, `MODERN` 프로토콜 연결에는 다른 이름 생성기를 씁니다.
- 이름을 구분해도 허용한 서버의 도구가 안전하다는 보장은 없습니다. 믿을 수 없는 서버의 도구는 [`McpToolFilter`](https://docs.spring.io/spring-ai/reference/mcp/client/tools.html)로 아예 빼는 편이 낫습니다.

## 방법 3: 시작할 때 이름 대조하기

기존 목록을 유지해야 한다면 실제 도구와 맞지 않을 때 앱이 시작되지 않게 합니다. "설정한 이름이 목록에 있는가"만 보면 부족합니다. 이름이 충돌해도 `deleteFile` 자체는 있기 때문입니다. 그래서 원래 이름이 같은데 승인에서 빠진 도구도 찾습니다. `move-file`과 `move_file`도 충돌하므로 형식을 맞춘 이름으로 비교합니다.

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

`STARTED`는 정상 시작, `REFUSED`는 시작 거부입니다. 도구가 하나도 없거나 조회에 실패하면 통과시키지 않습니다. 마지막 줄은 연결한 뒤 서버를 끄고 다시 점검한 결과입니다. 반면 `server down`은 점검까지 가지 않고 MCP 연결 단계에서 실패한 것으로, 이 점검이 없어도 앱이 시작되지 않았습니다.

이 점검에는 한계가 있습니다.

- 시작한 뒤에 바뀐 도구는 놓칩니다. 앞의 설명 변경 사례가 그렇습니다.
- 요청마다 `.tools(...)`로 넘기는 도구처럼 `ToolCallbackProvider` 빈이 아닌 도구는 보지 못합니다. 그런 도구의 이름이 목록에 있으면 앱이 시작되지 않습니다.
- 비동기 클라이언트나 `MODERN` 연결의 도구는 원래 이름을 알 수 없어 이름 충돌을 놓칩니다.
- Spring AI는 원래 MCP 도구를 처음 쓸 때 조회합니다. 점검을 넣으면 시작할 때 조회하므로, 연결은 되지만 도구를 조회할 수 없는 서버도 시작을 막습니다. 부담스럽다면 배포 전 테스트에서 `verify`를 호출하세요.

## 무엇을 고를까

| 상황 | 이름 목록 | 원래 이름으로 표시 | 허용 목록 + 연결 이름 |
| --- | --- | --- | --- |
| 다른 서버와 이름 충돌 | 바로 실행 | 승인 대기 | 승인 대기 |
| 목록의 오타 | 바로 실행 | 바로 실행 | 승인 대기 |
| 나중에 추가된 도구 | 바로 실행 | 바로 실행 | 승인 대기 |

MCP 도구에는 허용 목록과 연결 이름을 함께 쓰는 방법을 권합니다. 어느 방법이든 응답은 `chatResponse()`로 읽어야 합니다. [문서](https://docs.spring.io/spring-ai/reference/tools/confirmation.html#pausing)에 따르면 `content()`는 멈췄다는 사실을 알려 주지 않습니다.

승인은 마지막 확인 절차일 뿐입니다. 승인이나 차단 규칙이 새더라도 피해를 줄이도록 권한을 격리하는 예는 [AI 코딩 에이전트의 명령 차단 훅 테스트](/ko/posts/2026-12-23-pi-permission-gate-test/)에서 다뤘습니다.

## 직접 실행하기

JDK 21과 Gradle이 필요합니다. API 키는 필요 없고, 서버는 `127.0.0.1`의 빈 포트에만 열립니다. 빈 폴더 `confirm-lab`에 위의 Java 파일 세 개와 아래 파일을 만듭니다.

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

실제 앱에서는 모델 스타터가 자동 설정 모듈을 함께 가져옵니다. 여기서는 모델 스타터가 없어 직접 적었습니다.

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

본문의 출력은 `names`만 그대로이고, 나머지는 이름 변경을 알리는 `WARN` 줄을 뺐습니다. 서버와 클라이언트는 한 JVM 안에서 돌지만 실제 HTTP로 통신합니다. 외부 MCP 서버, 비동기 클라이언트, `MODERN` 프로토콜, 스트리밍 응답은 시험하지 않았습니다.

12월 24일 기준 최신 정식판은 2.1.1이고, [이슈 #7648](https://github.com/spring-projects/spring-ai/issues/7648)과 PR #7650, 이슈 #7668은 모두 열려 있습니다. 새 버전으로 올리면 같은 명령을 다시 실행해 결과가 달라졌는지 확인하세요.
