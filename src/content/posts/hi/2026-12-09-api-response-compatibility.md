---
{
  "title": "एक फ़ील्ड जोड़ने से API कैसे टूट सकती है?",
  "description": "देखें कि डिलीवरी की तारीख, ऑर्डर की नई स्थिति और null वाली कुंजी हटाने का पुराने क्लाइंट की JSON पार्सिंग और स्क्रीन पर क्या असर पड़ता है।",
  "language": "hi",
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
  "reviewScope": "आधिकारिक दस्तावेज़ों से मिलान किया और JDK 21 व Jackson Databind 2.20.0 में फ़ील्ड और enum के अपवादों तथा DTO और JSON ट्री के नतीजों की जाँच की। स्क्रीन और कैश समझाने के लिए दिए गए उदाहरण हैं।",
  "reviewSources": [
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE",
    "https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-",
    "https://google.aip.dev/180"
  ]
}
---

ऑर्डर का विवरण देने वाली API में डिलीवरी की अनुमानित तारीख जोड़ दी गई। पहले के फ़ील्ड वैसे ही रहे और सर्वर ने `200 OK` लौटाया। फिर भी ऐप के पुराने वर्शन में ऑर्डर का विवरण नहीं खुला। रिस्पॉन्स में एक अनजाना फ़ील्ड आते ही ऐप ने JSON पढ़ते समय अपवाद फेंका।

API की संगतता परखने के लिए देखें कि **पहले से इस्तेमाल हो रहे क्लाइंट नए सर्वर का रिस्पॉन्स कैसे पढ़ते और इस्तेमाल करते हैं**। उसी ऑर्डर रिस्पॉन्स में एक बार में एक बदलाव आज़माएँ। पहले एक फ़ील्ड जोड़ें, फिर स्थिति का नया मान भेजें और आखिर में `null` की तुलना उस स्थिति से करें जिसमें कुंजी ही गायब है।

```json
{
  "orderId": "O-42",
  "status": "PAID",
  "trackingNumber": null
}
```

## डिलीवरी की तारीख जोड़ने पर ऑर्डर का विवरण नहीं खुलता

नया सर्वर `"estimatedDeliveryDate": "2026-12-12"` भेजता है। पुराने Java क्लाइंट के DTO में सिर्फ़ `orderId`, `status` और `trackingNumber` हैं। Jackson में `FAIL_ON_UNKNOWN_PROPERTIES` चालू होने पर नया फ़ील्ड `UnrecognizedPropertyException` पैदा करता है। यह विकल्प बंद हो तो क्लाइंट नए फ़ील्ड को छोड़कर पहले के तीनों फ़ील्ड पढ़ लेता है। [Jackson के डीसीरियलाइज़ेशन विकल्प](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#FAIL_ON_UNKNOWN_PROPERTIES)

अगर पहले से इस्तेमाल हो रहे क्लाइंट अनजान फ़ील्ड अस्वीकार करते हैं, तो रिस्पॉन्स में एक वैकल्पिक फ़ील्ड जोड़ने का भी असर पड़ सकता है। ऐसे में पुराना रिस्पॉन्स बनाए रखें और **नया क्लाइंट माँगे तभी वह फ़ील्ड भेजें**, या पहले ऐसे क्लाइंट जारी करें जो अतिरिक्त फ़ील्ड वाला रिस्पॉन्स पढ़ सकें।

## उसी `status` फ़ील्ड में एक नया मान आता है

इस बार फ़ील्ड वही रखें और `status` को `RETURN_REQUESTED` कर दें। पुराने क्लाइंट के `enum` में सिर्फ़ `PAID` और `SHIPPED` हैं। Jackson को अनजान **फ़ील्ड** छोड़ने के लिए कॉन्फ़िगर किया गया हो, तब भी डिफ़ॉल्ट enum डीसीरियलाइज़ेशन नया **मान** पढ़ते समय `InvalidFormatException` फेंकता है। [Jackson अनजान enum मानों को कैसे संभालता है](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/DeserializationFeature.html#READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE)

नई स्थिति पढ़ पाना और तय करना कि उस स्थिति में कौन-से काम करने दिए जाएँ, दो अलग बातें हैं। अनजान स्थिति मिलने पर भी ऐप ऑर्डर का विवरण दिखा सकता है। लेकिन अगर वह उसे `PAID` मानकर रद्द करने का बटन चालू कर दे, तो व्यवसाय के नियमों से जुड़ा व्यवहार बदल जाता है। नई स्थितियाँ जोड़ने से पहले तय करें कि **क्लाइंट अनजान स्थिति कैसे दिखाएगा और किन कार्रवाइयों पर रोक लगाएगा**। [Google AIP-180 के संगतता दिशानिर्देश](https://google.aip.dev/180)

## `null` हटाने पर पुराना ट्रैकिंग नंबर बना रहता है

सामान्य Java DTO के `String` फ़ील्ड में `"trackingNumber": null` वाला रिस्पॉन्स पढ़ें या ऐसा रिस्पॉन्स जिसमें `trackingNumber` कुंजी ही न हो। इस उदाहरण में दोनों से `null` मिलता है। लेकिन Jackson के `JsonNode` में कुंजी की मौजूदगी जाँचने पर स्पष्ट `null` के लिए `has("trackingNumber")` का नतीजा `true` होता है। कुंजी गायब हो तो नतीजा `false` होता है। [Jackson का `JsonNode.has` दस्तावेज़](https://javadoc.io/static/com.fasterxml.jackson.core/jackson-databind/2.20.0/com/fasterxml/jackson/databind/JsonNode.html#has-java.lang.String-)

यह फ़र्क तब दिखता है जब स्क्रीन ऑर्डर डेटा कैश में रखती है और **सिर्फ़ रिस्पॉन्स में मौजूद कुंजियों के मान बदलती है**। `null` आने पर सहेजा हुआ ट्रैकिंग नंबर हट जाता है। कुंजी न आए तो उस फ़ील्ड को छुआ नहीं जाता और पुराना नंबर बना रहता है। इस अनुबंध के तहत सभी `null` मानों को छोड़ने के लिए सीरियलाइज़ेशन सेटिंग बदलने पर स्क्रीन का व्यवहार बदल सकता है, भले ही अलग-अलग DTO टेस्ट पास हों। [सीरियलाइज़ेशन संगतता पर Google AIP-180 के दिशानिर्देश](https://google.aip.dev/180)

## Jackson का संगतता उदाहरण चलाएँ

पुराने DTO और Jackson की दो कॉन्फ़िगरेशन से ऑर्डर JSON पढ़ें। फिर JSON ट्री में जाँचें कि ट्रैकिंग नंबर की कुंजी मौजूद है या नहीं।

![ऑर्डर के रिस्पॉन्स में बदलाव. नई तारीख → सख्त: त्रुटि / लचीला: सफल. RETURN_REQUESTED → डिफ़ॉल्ट enum: त्रुटि. null / कुंजी नहीं → DTO: दोनों में null. JSON ट्री में has → true / false](/assets/img/architecture/api-response-compatibility-hi.svg)

JDK 21 और Jackson Databind 2.20.0 का इस्तेमाल करें। `com.fasterxml.jackson.core:jackson-databind:2.20.0` को डिपेंडेंसी में जोड़ें, नीचे का कोड `OrderCompatibility.java` के नाम से सहेजें और डिपेंडेंसी को क्लासपाथ में रखकर चलाएँ।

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

चलाने पर मिला आउटपुट

```text
UnrecognizedPropertyException
Order[orderId=O-42, status=PAID, trackingNumber=null]
InvalidFormatException
DTO trackingNumber=null, tree has=true
DTO trackingNumber=null, tree has=false
```

## डिप्लॉय करने से पहले पुराने क्लाइंट से रिस्पॉन्स पढ़ें

सर्वर टेस्ट से पुष्टि होने के बाद कि सही JSON लौट रहा है, उस रिस्पॉन्स को **अभी इस्तेमाल हो रहे क्लाइंट के DTO और पार्सर की सेटिंग** से पढ़ें। रिस्पॉन्स पढ़ लिया जाए तो यह भी जाँचें कि नई स्थिति में बटन कैसे दिखते हैं और मान खाली होने पर कैश कैसे अपडेट होता है। डिप्लॉयमेंट से पहले पुराने क्लाइंट में नया रिस्पॉन्स डालकर चलाया गया टेस्ट दिखा सकता है कि PR में JSON का छोटा-सा बदलाव यूज़र की स्क्रीन तक पहुँचेगा या नहीं।

*जाँच का दायरा · ऑर्डर का विवरण एक काल्पनिक उदाहरण है। JDK 21 और Jackson Databind 2.20.0 में नया फ़ील्ड और स्थिति का नया मान जोड़ने पर आने वाले अपवादों की जाँच की गई। यह भी जाँचा गया कि `null` और कुंजी गायब होने पर DTO और JSON ट्री क्या लौटाते हैं। स्क्रीन और कैश का व्यवहार इन नतीजों को समझाने के उदाहरण हैं।*

## संबंधित लेख

- [Java नया सिंटैक्स एक साथ क्यों नहीं जोड़ता?](../2026-12-08-javaone-goetz-language-design/)
- [GraphQL की शुरुआत — ऑर्डर स्क्रीन के लिए केवल ज़रूरी फ़ील्ड लें](../2026-12-03-graphql-order-detail/)
