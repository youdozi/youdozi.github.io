---
{
  "title": "Spring AIの4つの活用法 — ECサイトのカスタマーサポートにRAG・ツール呼び出し・セッション・ストリーミングを導入",
  "description": "ECサイトのサポートチャットで、Spring AIを使って返品ポリシーの検索、注文の照会、会話の引き継ぎ、回答のストリーミングを行います。",
  "language": "ja",
  "translationKey": "2026-12-06-spring-ai-customer-support",
  "routeSlug": "2026-12-06-spring-ai-customer-support",
  "kind": "post",
  "publishedAt": "2026-12-06T21:02:45+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "spring-ai",
    "spring-boot",
    "rag"
  ],
  "reviewedAt": "2026-12-06",
  "reviewStatus": "source-audited",
  "reviewScope": "コード断片をSpring AI 2.1の公式ドキュメントと照合しました。実際のモデル呼び出しと、PostgreSQL、注文システム、ブラウザーをつないだ統合動作は今回の検証範囲に含めていません。",
  "reviewSources": [
    "https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/",
    "https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html",
    "https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html",
    "https://docs.spring.io/spring-ai/reference/api/tools.html",
    "https://docs.spring.io/spring-ai/reference/api/session/chat-client.html",
    "https://docs.spring.io/spring-ai/reference/api/chatclient.html"
  ]
}
---

お客様から「昨日届いた商品を返品できますか？ 送料はどうなりますか？」と聞かれたとします。答えるにはショップの返品ポリシーを確認し、必要に応じて実際の注文を照会します。「送料はどうなりますか？」がどの注文についての追加質問なのかも把握する必要があります。Spring AIでは、**RAGでポリシーを検索し、ツール呼び出しで注文を照会し、セッションで会話を引き継ぎ、ストリーミングで生成中の回答を表示できます。**

実習環境は **Java 21、Spring Boot 4.2、Spring AI 2.1** です。以下は入門編で作った `ChatClient` に各機能をつなぐためのコード断片です。ベクトルストア、注文照会サービス、セッションサービスとそのストアは、アプリケーション側で別途用意していることを前提とします。[Spring AI 入門 — ChatClient でモデルから最初の応答を受け取る](/ja/posts/2026-12-06-spring-ai-chatclient/) · [Spring AI 2.1のリリース案内](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)

![RAGは質問に関連するポリシー文書を検索してから回答を生成します。ツール呼び出しは注文を照会して結果をモデルに渡します。セッションは履歴を読み込み、新しいやり取りを保存します。ストリーミングは回答を生成しながら断片ごとに届けます。](/assets/img/architecture/spring-ai-customer-support-ja.svg)

図は4つの例の独立した流れを示します。ツール呼び出しはモデルが照会を要求する場合、ストリーミングはSSEでブラウザーに配信する場合です。

## 1. RAGで返品ポリシーを検索して答える

「自己都合で返品する場合、返送料は誰が負担しますか？」に答えるには、現在適用されているポリシーが必要です。返品期限、返送料、交換条件をそれぞれ文書にしてベクトルストアに登録します。タイトルと原文へのリンクを各文書に保存しておくと、サポート画面で回答の根拠を表示できます。

PostgreSQLを使う場合は、`spring-ai-starter-vector-store-pgvector` でベクトルストアを接続できます。PostgreSQLにpgvectorを設定し、文書の埋め込みを生成する `EmbeddingModel` を用意します。`spring-ai-vector-store-advisor` を追加し、文書を登録した `VectorStore` を `QuestionAnswerAdvisor` に渡します。このAdvisorは質問に関連する文書を検索し、モデルが回答するときに参照できるようにします。[Spring AIのRAGドキュメント](https://docs.spring.io/spring-ai/reference/api/retrieval-augmented-generation.html) · [pgvectorの設定](https://docs.spring.io/spring-ai/reference/api/vectordbs/pgvector.html)

```java
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;

var policyAdvisor = QuestionAnswerAdvisor.builder(vectorStore).build();

String answer = chatClient.prompt()
        .system("検索したポリシーに基づいて回答してください。根拠が足りない場合は確認が必要だと伝えてください。")
        .user("自己都合で返品する場合、返送料は誰が負担しますか？")
        .advisors(policyAdvisor)
        .call()
        .content();
```

まず、ポリシーに答えがある質問を送り、取得した文書と回答を原文と照合します。次に、文書に記載のない「海外から返品する場合の送料はいくらですか？」を送り、モデルが金額を作り出さないか確認します。画面に出典を表示するときは検索結果に保存された文書リンクを使います。検索結果が空のときに必ず所定の案内を返す必要があるなら、アプリケーションで検索結果を確認して処理を分岐させます。

## 2. ツール呼び出しで実際の注文状況を照会する

「注文 `A-1234` は出荷されましたか？」の答えは注文システムにあります。Spring AIの `@Tool` で照会メソッドを公開すると、ツール呼び出しに対応するモデルが照会を要求し、`ChatClient` がその実行結果をモデルに渡せます。[Spring AIのツール呼び出しドキュメント](https://docs.spring.io/spring-ai/reference/api/tools.html)

```java
import org.springframework.ai.tool.annotation.Tool;

public record OrderTools(OrderService orders, String customerId) {

    @Tool(description = "現在のお客様の注文番号で配送状況を照会する")
    public String getShippingStatus(String orderNumber) {
        return orders.findShippingStatus(customerId, orderNumber)
                .orElse("照会できる注文がありません。");
    }
}
```

```java
String answer = chatClient.prompt()
        .system("注文の照会結果に基づいて出荷済みかどうかを答えてください。")
        .user("注文A-1234は出荷されましたか？")
        .tools(new OrderTools(orderService, authenticatedCustomerId))
        .call()
        .content();
```

`OrderService` はアプリケーションの注文照会サービスです。サーバーは認証情報から `customerId` を取得し、サービスは顧客IDと注文番号の両方を条件に照会します。ログイン中の顧客自身の注文番号と別の顧客の注文番号をそれぞれ試し、前者だけで配送状況が返ることを確認します。

## 3. セッションで「送料はどうなりますか？」の文脈を引き継ぐ

お客様が最初に「自己都合で返品したいです」と伝え、次に「送料はどうなりますか？」と聞いた場合、2回目のリクエストにも前の文脈が必要です。Spring AI 2.1では `spring-ai-session-advisor` の `SessionAdvisors` を組み込むと、同じセッションで会話を続けられます。以下の `sessionService` はアプリケーションが用意するセッションサービスです。[Spring AIのセッションとChatClientの連携](https://docs.spring.io/spring-ai/reference/api/session/chat-client.html)

```java
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.advisor.SessionAdvisors;

ChatClient sessionChat = ChatClient.builder(chatModel)
        .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
        .build();

String answer = sessionChat.prompt()
        .user("送料はどうなりますか？")
        .advisors(SessionAdvisors.session(sessionId))
        .call()
        .content();
```

同じセッションIDで2つのメッセージを送り、新しいセッションで「送料はどうなりますか？」だけを送って結果を比べます。新しいセッションに前の会話が混ざっていないことを確認します。実サービスではサーバーがセッションの所有者を確認します。再起動後も会話を続ける必要があるなら永続ストアを使い、アプリを再起動したあとでも確かめます。

## 4. ストリーミングで生成中の回答を表示する

サポートチャットで回答が長くなるときは、モデルが生成したテキストを断片ごとに受け取って表示できます。`ChatClient` の `stream().content()` は `Flux<String>` を返します。たとえば、Spring WebFluxのエンドポイントがSSEで断片を送信すれば、ブラウザーは届くたびに回答へ追加できます。[ChatClientのストリーミングドキュメント](https://docs.spring.io/spring-ai/reference/api/chatclient.html)

```java
import reactor.core.publisher.Flux;

Flux<String> chunks = chatClient.prompt()
        .user("商品を返品する手順を3ステップで説明してください。")
        .stream()
        .content();
```

最初の断片が回答全体の完了より先にブラウザーに表示されることを確認します。途中で接続を切ってテキストが一部残ったときに、画面が回答を **完了** と表示しないことも確かめます。最初のテキストが表示された時刻と回答全体が完了した時刻を別々に記録すると、ストリーミングの効果を確認できます。

*コード断片をSpring AI 2.1の公式ドキュメントと照合しました。実際のモデル呼び出しと、PostgreSQL、注文システム、ブラウザーをつないだ統合動作は今回の検証範囲に含めていません。*
