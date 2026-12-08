---
{
  "title": "フィールドを一つ追加しただけで、なぜAPIが壊れるのか",
  "description": "配送予定日や新しい注文ステータスの追加、nullの省略が、旧クライアントのJSON解析や画面の動作にどう影響するかを解説します。",
  "language": "ja",
  "translationKey": "2026-12-09-api-response-compatibility",
  "routeSlug": "2026-12-09-api-response-compatibility",
  "kind": "post",
  "publishedAt": "2026-12-09T06:37:09+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "api",
    "jackson",
    "compatibility"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "公式ドキュメントを参照し、JDK 21とJackson Databind 2.20.0でフィールドとenumに関する例外、DTOとJSONツリーの結果を確認しました。画面とキャッシュは説明用の例です。",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

注文詳細APIに配送予定日を追加した。既存のフィールドはそのままで、サーバーは`200 OK`を返す。それでも旧バージョンのアプリでは注文詳細画面が開かなくなった。未知のフィールドがレスポンスに入り、JSONの読み込み時にアプリが例外を投げたためだ。

APIの互換性を判断するには、**すでに配布されているクライアントが新しいサーバーのレスポンスをどう読み、どう使うか**を見る。同じ注文レスポンスを使い、フィールドの追加、新しいステータス値、`null`とキーの省略を一つずつ試してみよう。

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## 配送予定日を追加したら注文詳細が開かなくなった

新しいサーバーは`"estimatedDeliveryDate": "2026-12-12"`を返す。旧JavaクライアントのDTOには`orderId`、`status`、`trackingNumber`しかない。Jacksonの`FAIL_ON_UNKNOWN_PROPERTIES`が有効なら、新しいフィールドによって`UnrecognizedPropertyException`が発生する。この設定を無効にしたクライアントは新しいフィールドを読み飛ばし、既存の三つのフィールドを読み込む。[Jacksonのデシリアライズ設定](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

配布済みのクライアントが未知のフィールドを拒否するなら、レスポンスに任意のフィールドを追加するだけでも影響が出る。この場合は従来のレスポンスを維持し、**新しいクライアントが要求した場合にだけそのフィールドを返す**か、拡張された形式を扱えるクライアントを先に配布する。

## 同じ`status`フィールドに新しい値が入る

今度はフィールドの構成を変えず、`status`を`RETURN_REQUESTED`にする。旧クライアントの`enum`には`PAID`と`SHIPPED`しかない。未知の**フィールド**を無視する設定でも、既定のenumデシリアライズは新しい**値**を読むと`InvalidFormatException`を投げる。[Jacksonの未知のenum値の扱い](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

新しいステータスを読めるようにすることと、その状態でどの操作を許すかは別の判断だ。アプリは未知のステータスを受け取っても注文詳細を表示できる。ただし、これを既存の`PAID`として扱い、キャンセルボタンまで有効にすると、業務上の動作が変わる。ステータスを増やすなら、**未知のステータスをどう表示し、どの操作を制限するか**を先にクライアント側で定めておく。[Google AIP-180の互換性ガイドライン](https://google.aip.dev/180)

## `null`を省略したら古い追跡番号が残った

`"trackingNumber": null`がある場合と`trackingNumber`がない場合を、一般的なJava DTOの`String`フィールドとして読み込む。この例ではどちらも`null`になる。一方、Jacksonの`JsonNode`でキーの有無を調べると、明示的な`null`では`has("trackingNumber")`は`true`を返し、キーを省略すると`false`を返す。[Jacksonの`JsonNode.has`ドキュメント](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

注文データをキャッシュに保持し、**レスポンスに含まれるキーだけを上書きする**画面では、この違いが表に出る。`null`なら保存済みの追跡番号を消す。キーがなければその項目を更新しないため、古い番号が残る。この契約のもとでシリアライズ設定を変えて`null`を一律に省略すると、個別のDTOテストが通っても画面の動作が変わりうる。[Google AIP-180のシリアライズ互換性ガイドライン](https://google.aip.dev/180)

## Jacksonの互換性サンプルを実行する

旧バージョンのDTOと二通りのJackson設定で注文JSONを読み込み、追跡番号のキーが存在するかをJSONツリーでも確認する。

![注文レスポンスの変更. 配送予定日を追加 → 厳格: 例外 / 寛容: 成功. RETURN_REQUESTED → 既定のenum: 例外. null / キー省略 → DTO: どちらもnull. JSONツリーのhas → true / false](/assets/img/architecture/api-response-compatibility-ja.svg)

JDK 21とJackson Databind 2.20.0を使う。依存関係に`com.fasterxml.jackson.core:jackson-databind:2.20.0`を追加し、以下のコードを`OrderCompatibility.java`に保存する。依存ライブラリをクラスパスに指定して実行する。

```java
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.UnrecognizedPropertyException;

public class OrderCompatibility {
    public enum Status { PAID, SHIPPED }
    public record Order(String orderId, Status status, String trackingNumber) {}

    public static void main(String[] args) throws Exception {
        String original = """
            {
              "orderId": "O-42",
              "status": "PAID",
              "trackingNumber": null
            }
            """;
        String withDate = original.replace("null",
                "null, \"estimatedDeliveryDate\": \"2026-12-12\"");
        String newStatus = original.replace("PAID", "RETURN_REQUESTED");
        String withoutTracking = original.replace(",\n  \"trackingNumber\": null", "");

        var strict = new ObjectMapper()
                .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);
        var lenient = strict.copy()
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES);

        try {
            strict.readValue(withDate, Order.class);
            throw new AssertionError("Expected an unknown-field exception");
        } catch (UnrecognizedPropertyException e) {
            System.out.println(e.getClass().getSimpleName());
        }
        System.out.println(lenient.readValue(withDate, Order.class));

        try {
            lenient.readValue(newStatus, Order.class);
            throw new AssertionError("Expected an unknown-enum exception");
        } catch (InvalidFormatException e) {
            System.out.println(e.getClass().getSimpleName());
        }

        for (String response : new String[]{original, withoutTracking}) {
            Order order = strict.readValue(response, Order.class);
            boolean hasTracking = strict.readTree(response).has("trackingNumber");
            System.out.printf("DTO trackingNumber=%s, tree has=%s%n",
                    order.trackingNumber(), hasTracking);
        }
    }
}
```

実際の出力

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## デプロイ前に旧クライアントで読み込む

サーバーのテストで意図したJSONが返ることを確認したら、次は**現在配布されているクライアントのDTOとパーサー設定**でそのレスポンスを読む。読み込めたら、新しいステータスでボタンがどう表示されるか、値が空のときにキャッシュがどう更新されるかも確認する。新しいレスポンスを旧クライアントに渡すテストがあれば、PR内の小さなJSONの変更がユーザー画面にまで及ぶかをデプロイ前に判断できる。

*検証範囲 · 注文詳細は架空の例だ。JDK 21とJackson Databind 2.20.0で、フィールド追加と新しいステータス値による例外、`null`とキーの省略におけるDTOとJSONツリーの結果を実際に確認した。画面とキャッシュの動作は結果を説明するための例だ。*

## 関連記事

- [Javaはなぜ新しい構文を一度に導入しないのか](../2026-12-08-javaone-goetz-language-design/)
- [GraphQL入門 — 注文詳細APIで画面に必要なフィールドだけを取得する](../2026-12-03-graphql-order-detail/)
