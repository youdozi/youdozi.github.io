---
{
  "title": "필드를 하나 추가했는데 왜 API가 깨질까",
  "description": "배송 예정일, 새 주문 상태, 운송장 번호의 null 생략이 구버전 클라이언트의 JSON 파싱과 화면 동작에 미치는 영향을 살펴봅니다.",
  "language": "ko",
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
  "reviewScope": "공식 문서를 대조하고 JDK 21과 Jackson Databind 2.20.0으로 필드·enum 예외와 DTO·JSON 트리 결과를 확인했습니다. 주문 화면과 캐시는 설명용 사례입니다.",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

주문 상세 API에 배송 예정일을 추가했다. 기존 필드는 그대로이고 서버는 `200 OK`를 반환한다. 그런데 구버전 앱에서는 주문 상세 화면이 열리지 않는다. 응답에 처음 보는 필드가 들어오자 앱이 JSON을 읽는 단계에서 예외를 던졌기 때문이다.

API 호환성을 판단하려면 **새 서버의 응답을 지금 배포돼 있는 클라이언트가 어떻게 읽고 사용하는지** 봐야 한다. 같은 주문 응답에서 필드 추가, 새 상태값, `null`과 키 생략을 각각 바꿔 보자.

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## 배송 예정일을 추가했더니 주문 상세가 열리지 않는다

새 서버가 `"estimatedDeliveryDate": "2026-12-12"`를 보낸다. 구버전 Java 클라이언트의 DTO에는 `orderId`, `status`, `trackingNumber`만 있다. Jackson에서 `FAIL_ON_UNKNOWN_PROPERTIES`를 켜 두었다면, 이 새 필드 때문에 `UnrecognizedPropertyException`이 발생한다. 같은 옵션을 끈 클라이언트는 새 필드를 건너뛰고 기존 세 필드를 읽는다. [Jackson 역직렬화 옵션](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

이미 배포한 클라이언트가 알 수 없는 필드를 거부한다면, 서버에서 선택 필드를 추가하는 변경도 영향을 준다. 이 경우에는 **구버전 응답을 유지하고 새 클라이언트가 요청한 경우에만 필드를 보내거나**, 응답 형식을 확장할 수 있는 클라이언트를 먼저 배포해야 한다.

## 같은 `status` 필드에 새 값이 들어온다

이번에는 필드 목록을 그대로 두고 `status`를 `RETURN_REQUESTED`로 바꾼다. 구버전 클라이언트의 `enum`에는 `PAID`와 `SHIPPED`만 있다. 알 수 없는 **필드**를 무시하도록 설정했어도, 기본 enum 역직렬화는 새 **값**을 읽는 단계에서 `InvalidFormatException`을 던진다. [Jackson의 알 수 없는 enum 값 처리](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

새 상태를 읽도록 만드는 것과 그 상태에서 어떤 행동을 허용할지 정하는 것은 별개의 일이다. 앱이 처음 보는 상태를 받아도 주문 내역은 보여줄 수 있다. 다만 기존 `PAID`로 해석해 취소 버튼까지 열어 주면 업무 동작이 달라진다. 상태값을 확장할 계획이라면 **알 수 없는 상태를 어떻게 보여주고 어떤 조작을 제한할지**부터 클라이언트에 정의해야 한다. [Google AIP-180의 호환성 지침](https://google.aip.dev/180)

## `null`을 생략했더니 예전 운송장 번호가 남는다

`"trackingNumber": null`과 `trackingNumber`가 없는 응답을 일반적인 Java DTO의 `String` 필드로 읽으면, 이 예제에서는 둘 다 `null`이 된다. 하지만 Jackson의 `JsonNode`로 키 존재를 확인하면 명시적 `null`에는 `has("trackingNumber")`가 `true`이고, 키를 생략하면 `false`다. [Jackson `JsonNode.has` 문서](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

기존 주문 데이터를 캐시에 두고 **응답에 들어온 키만 덮어쓰는** 화면이라면 이 차이가 드러난다. `null`이 오면 저장된 운송장 번호를 비운다. 키가 빠지면 그 항목을 건드리지 않아 예전 번호가 남는다. 이런 계약이 있는 API에서 직렬화 설정을 바꿔 `null`을 일괄 생략하면, 개별 DTO 테스트는 통과해도 화면 동작이 바뀔 수 있다. [Google AIP-180의 직렬화 호환성 지침](https://google.aip.dev/180)

## Jackson 호환성 예제 실행하기

같은 주문 JSON을 구버전 DTO의 두 Jackson 설정으로 읽고, 운송장 키의 존재 여부는 JSON 트리에서도 확인한다.

![주문 응답 변경. 배송 예정일 추가 → 엄격: 예외 / 관대: 성공. RETURN_REQUESTED → 기본 enum: 예외. null / 키 생략 → DTO: 둘 다 null. JSON 트리의 has → true / false](/assets/img/architecture/api-response-compatibility-ko.svg)

JDK 21과 Jackson Databind 2.20.0이 필요하다. 의존성에 `com.fasterxml.jackson.core:jackson-databind:2.20.0`을 추가하고, 아래 코드를 `OrderCompatibility.java`로 저장해 클래스패스에 의존성을 넣고 실행한다.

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

실제 출력

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## 배포 전에는 구버전 클라이언트로 읽어 본다

서버 테스트가 새 JSON을 정확히 반환하는지 확인했다면, 다음에는 그 응답을 **현재 배포 중인 클라이언트의 DTO와 파서 설정**으로 읽어 본다. 응답을 읽는 데 성공한 뒤에는 새 상태에서 버튼이 어떻게 표시되는지, 값이 비었을 때 캐시가 어떻게 갱신되는지도 확인한다. 새 응답을 구버전 클라이언트에 넣어 보는 이 테스트가 있으면, PR의 작은 JSON 변경이 사용자 화면까지 바꾸는지 배포 전에 알 수 있다.

*검증 범위 · 주문 상세는 가상 사례다. JDK 21과 Jackson Databind 2.20.0에서 필드 추가와 새 상태값에 따른 예외, `null`과 키 생략의 DTO·JSON 트리 결과를 직접 확인했다. 화면과 캐시 동작은 이를 설명하기 위한 사례다.*

## 관련 글

- [Java는 왜 새 문법을 한꺼번에 넣지 않을까](../2026-12-08-javaone-goetz-language-design/)
- [GraphQL 입문 — 주문 상세 API에서 화면에 필요한 필드만 가져오기](../2026-12-03-graphql-order-detail/)
