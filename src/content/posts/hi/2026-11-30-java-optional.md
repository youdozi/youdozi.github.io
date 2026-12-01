---
{
  "title": "Java Optional में नतीजा न मिलने पर orElse या orElseGet चुनें",
  "description": "सफल खोज में नतीजा न मिलने पर Java Optional इस्तेमाल करें, खोज की त्रुटियाँ आगे पहुँचाएँ और खरीदार के उदाहरण से orElse और orElseGet की तुलना करें।",
  "language": "hi",
  "translationKey": "2026-11-30-java-optional",
  "routeSlug": "2026-11-30-java-optional",
  "kind": "post",
  "publishedAt": "2026-11-30T14:00:59+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "optional"
  ],
  "reviewSources": [
    "https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier)"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Oracle Java 8 और 25 की API से अनुबंध और मेथड के वर्शन मिलाए। उदाहरण Zulu OpenJDK 21.0.1 पर चलाया।",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

जब खोज सफल हो सकती है और फिर भी कोई मेल न मिले, तो `Optional` लौटाएँ। इस उदाहरण में खरीदार का नाम `Optional<String>` के रूप में लौटता है। पहले से तैयार डिफ़ॉल्ट मान के लिए `orElse` इस्तेमाल करें। डिफ़ॉल्ट मान की गणना सिर्फ़ खाली नतीजे पर करनी हो, तो `orElseGet` इस्तेमाल करें। खोज या सत्यापन विफल होने पर एक्सेप्शन या स्पष्ट त्रुटि वाला नतीजा दें और हमेशा `Optional` का एक इंस्टेंस लौटाएँ। [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## बनाना: `empty`, `of` और `ofNullable`

जब पता हो कि परिणाम नहीं है, तब `Optional.empty()` इस्तेमाल करें। जहाँ मान होना ज़रूरी है, वहाँ `Optional.of(value)` इस्तेमाल करें। `of(null)` तुरंत `NullPointerException` देता है। जहाँ किसी पुराने इंटरफ़ेस से `null` आ सकता है, वहीं `ofNullable(value)` से उसे लपेटें। नीचे की खोज में अनजान ID का मामला ऐसा ही है।

## जाँचना और मान निकालना: `isPresent`, `isEmpty` और `get`

मान मौजूद हो तो `isPresent()` का परिणाम सत्य होता है। Java 11 का `isEmpty()` इसका उलटा बताता है। एक ही इंस्टेंस पर `isPresent()` की जाँच के बाद `get()` चलाना काम करता है। साधारण रूपांतरण या वैकल्पिक मान के लिए `map` और `orElseGet` से इरादा सीधे पता चलता है। अगर हर शाखा में कई काम हैं, तो उसी स्थानीय वैरिएबल को जाँचकर उससे मान निकालने वाली स्पष्ट शाखा पढ़ने में आसान हो सकती है। खाली इंस्टेंस पर सीधे `get()` चलाने से `NoSuchElementException` आता है।

## रूपांतरण: `filter`, `map` और `flatMap`

`filter` शर्त पूरी करने वाला मान रखता है। जैसे, `filter(name -> !name.trim().isEmpty())` उन नामों को हटाता है जो सिरों की खाली जगह हटाने पर खाली हो जाते हैं। `map(String::trim)` मान बदलता है। रूपांतरण का परिणाम `null` हो तो खाली `Optional` मिलता है। अगर अगली खोज पहले से `Optional` लौटाती है, तो `flatMap` से एक `Optional` के अंदर दूसरा रखने से बचें। ऐसी खोज को परिणाम न मिलने पर `Optional.empty()` लौटाना चाहिए। `flatMap` के कॉलबैक से `null` आने पर `NullPointerException` उठता है। इनपुट खाली हो तो तीनों में कोई कॉलबैक नहीं चलता, फिर भी तीनों मेथड में कॉलबैक खुद `null` नहीं हो सकता। कॉलबैक का अपवाद कॉल करने वाले तक पहुँचता है, इसलिए `Optional` हर NPE नहीं रोक सकता।

## कार्रवाई चुनना: `ifPresent` और `ifPresentOrElse`

नाम मिलने पर ही उसे दिखाना हो तो `ifPresent` इस्तेमाल करें। नाम न होने पर भी अलग कार्रवाई करनी हो तो Java 9 का `ifPresentOrElse` इस्तेमाल करें। यह केवल चुनी गई शाखा का कॉलबैक चलाता है। लॉग लिखना या सूचना भेजना जैसे प्रभाव इन मेथड या स्पष्ट शाखा में `map` के अंदर की तुलना में आसानी से दिखते हैं। लंबी चेन में कारोबारी नियम छिपने लगे, तो अलग मेथड या स्थानीय वैरिएबल से चरणों को नाम दें।

## विकल्प चुनना: `or`, `orElse` और `orElseGet`

Java 9 का `or` तब उपयोगी है जब दूसरे स्रोत में खोज जैसा विकल्प भी `Optional` लौटाता हो। मूल परिणाम खाली होने पर सप्लायर चलता है। सप्लायर या उसका परिणाम `null` हो तो `NullPointerException` आता है। पहले से तय डिफ़ॉल्ट मान के लिए `orElse("Guest")` इस्तेमाल कर सकते हैं। `orElse(guest("eager"))` में Java कॉल के पहले आर्ग्युमेंट का मूल्यांकन करता है, इसलिए खरीदार मिल जाए तब भी `guest` चलता है। `orElseGet(() -> guest("lazy"))` में लैम्ब्डा का कोड तभी चलता है जब मान नहीं मिलता। हालाँकि `orElseGet(makeSupplier())` में सप्लायर बनाने वाला `makeSupplier()` सामान्य आर्ग्युमेंट की तरह पहले ही चलता है। `orElse(null)` मान्य है। पुराने इंटरफ़ेस की स्पष्ट सीमा के बाहर इससे अगले कॉलर को फिर `null` संभालना पड़ता है।

## मान अनिवार्य करना: `orElseThrow` के दो ओवरलोड

अगर मौजूदा काम के लिए मान न मिलना त्रुटि है, तो Java 10 का `orElseThrow()`, `get()` की तरह `NoSuchElementException` देता है और कॉल की जगह पर विफलता साफ़ दिखाता है। Java 8 का `orElseThrow(supplier)` उस काम के लिए उपयुक्त अपवाद बनाने देता है। सप्लायर मान न मिलने पर ही चलता है। उस स्थिति में सप्लायर या उसका परिणाम `null` होने पर `NullPointerException` आता है।

## खोज परिणाम जोड़ना: `stream`

Java 9 का `stream()` एक एलिमेंट वाली या खाली क्रमिक स्ट्रीम देता है। कई खोजों के परिणाम `Stream<Optional<T>>` हों, तो `flatMap(Optional::stream)` मौजूद मानों को उनके मूल क्रम में जोड़ता है।

## ऑब्जेक्ट का व्यवहार: `equals`, `hashCode` और `toString`

दो खाली इंस्टेंस बराबर होते हैं। दोनों में मान हो तो बराबरी मानों के `equals` से तय होती है। हैश मान का हैश होता है या खाली होने पर `0`। `Optional` मान-आधारित क्लास है। अनुपस्थिति या बराबरी जाँचने के लिए `==` और सिंक्रनाइज़ेशन के लिए इंस्टेंस को लॉक बनाने से बचें। `toString()` डिबगिंग के लिए है और उसका फ़ॉर्मैट तय नहीं है। उसे भंडारण या पार्सिंग का आधार न बनाएँ।

## खरीदार की खोज चलाकर देखें

![ID 7 या 8 की खोज करें। नाम मिले तो लौटाएँ, वरना guest को कॉल करके Guest लौटाएँ।](/assets/img/architecture/2026-11-30-java-optional-hi.svg)

चित्र उदाहरण में `orElseGet` के दो रास्ते दिखाता है। ID 7 में नाम सीधे इस्तेमाल होता है। `guest` सिर्फ़ ID 8 में चलता है। कोड में `orElse` से तुलना और बाकी मेथड के उदाहरण भी हैं।

नीचे के कोड को `OptionalDemo.java` के रूप में सहेजें। पूरे उदाहरण के लिए JDK 11 या उसके बाद का वर्शन चाहिए।

```java
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class OptionalDemo {
    static Optional<String> findBuyer(int id) {
        String name = id == 7 ? "Mina" : null;
        return Optional.ofNullable(name);
    }

    static String guest(String label) {
        System.out.println("fallback: " + label);
        return "Guest";
    }

    public static void main(String[] args) {
        Optional<String> buyer = findBuyer(7);
        Optional<String> missing = findBuyer(8);

        System.out.println("eager: " + buyer.orElse(guest("eager")));
        System.out.println("lazy: " +
                buyer.orElseGet(() -> guest("lazy")));
        System.out.println("missing: " +
                missing.orElseGet(() -> guest("missing")));

        System.out.println("map null is empty: " +
                buyer.map(name -> null).isEmpty());
        try {
            buyer.flatMap(name -> null);
        } catch (NullPointerException e) {
            System.out.println("flatMap: NullPointerException");
        }
        try {
            missing.get();
        } catch (NoSuchElementException e) {
            System.out.println("get: NoSuchElementException");
        }
        try {
            missing.orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("orElseThrow: NoSuchElementException");
        }
        try {
            missing.orElseThrow(() -> new IllegalStateException("buyer 8"));
        } catch (IllegalStateException e) {
            System.out.println("custom: " + e.getMessage());
        }

        String names = Stream.of(buyer, missing)
                .flatMap(Optional::stream)
                .collect(Collectors.joining(", "));
        System.out.println("stream: " + names);
    }
}
```

```sh
javac -version
java -version
javac --release 11 OptionalDemo.java
java OptionalDemo
```

यह Zulu OpenJDK 21.0.1 पर मिला वास्तविक आउटपुट है। उसी JDK के `javac --release` से अलग-अलग कंपाइल करके Java 8, 9, 10 और 11 की API उपलब्धता की सीमाएँ जाँची गईं। अपवाद के सप्लायर वाले ओवरलोड का एक अलग छोटा उदाहरण Java 8 पर भी कंपाइल करके चलाया गया।

```text
fallback: eager
eager: Mina
lazy: Mina
fallback: missing
missing: Guest
map null is empty: true
flatMap: NullPointerException
get: NoSuchElementException
orElseThrow: NoSuchElementException
custom: buyer 8
stream: Mina
```

ID 7 के लिए `Mina` मिलने के बावजूद `fallback: eager` छपता है। उसी ID पर `orElseGet`, `guest` को कॉल किए बिना `lazy: Mina` छापता है। सिर्फ़ ID 8 पर `orElseGet` से `fallback: missing` छपता है और `Guest` लौटता है।

## मेथड की सूची

कोष्ठक में वह Java वर्शन है जिसमें मेथड जोड़ा गया। फ़ैक्टरी मेथड के लिए आखिरी कॉलम परिणाम या `null` इनपुट का व्यवहार बताता है।

| मेथड | उपयोग और मान न होने पर व्यवहार |
| --- | --- |
| `empty()` (8) | खाली परिणाम लौटाता है। |
| `of(value)` (8) | अनिवार्य मान को लपेटता है। `null` पर NPE। |
| `ofNullable(value)` (8) | `null` हो सकने वाले मान को लपेटता है। `null` पर खाली। |
| `isPresent()` (8) | मान की मौजूदगी जाँचता है। खाली होने पर असत्य। |
| `isEmpty()` (11) | मान की अनुपस्थिति जाँचता है। खाली होने पर सत्य। |
| `get()` (8) | मान निकालता है। खाली होने पर `NoSuchElementException`। |
| `filter(predicate)` (8) | शर्त पूरी करने वाला मान रखता है। खाली इनपुट से खाली परिणाम। |
| `map(mapper)` (8) | मान बदलता है। खाली इनपुट या `null` परिणाम पर खाली। |
| `flatMap(mapper)` (8) | `Optional` लौटाने वाली खोज जोड़ता है। खाली इनपुट से खाली परिणाम। |
| `ifPresent(action)` (8) | मान मिलने पर कार्रवाई करता है। खाली होने पर कुछ नहीं करता। |
| `ifPresentOrElse(…)` (9) | दो में से एक कार्रवाई करता है। खाली होने पर उसी मामले की कार्रवाई। |
| `or(supplier)` (9) | वैकल्पिक `Optional` चुनता है। खाली होने पर सप्लायर चलता है। |
| `orElse(value)` (8) | वैकल्पिक मान चुनता है। खाली होने पर दिया हुआ आर्ग्युमेंट लौटाता है। |
| `orElseGet(supplier)` (8) | वैकल्पिक मान निकालता है। खाली होने पर सप्लायर चलता है। |
| `orElseThrow()` (10) | मान की माँग करता है। खाली होने पर `NoSuchElementException`। |
| `orElseThrow(supplier)` (8) | मान की माँग करता है। खाली होने पर सप्लायर का बनाया अपवाद उठाता है। |
| `stream()` (9) | क्रमिक स्ट्रीम देता है। खाली होने पर कोई एलिमेंट नहीं। |
| `equals(other)` (8) | सामग्री की तुलना करता है। खाली इंस्टेंस दूसरे खाली `Optional` के बराबर है। |
| `hashCode()` (8) | सामग्री का हैश देता है। खाली होने पर `0`। |
| `toString()` (8) | डिबगिंग स्ट्रिंग बनाता है। खाली होने पर अनुपस्थिति दिखाता है। |

## लौटाए जाने वाले परिणाम का अनुबंध

ऑर्डर की खोज सफल हो और खरीदार का कोई ऑर्डर न हो, तो खाली लिस्ट काफ़ी है। `Optional<List<T>>` तब इस्तेमाल करें जब लिस्ट का न मिलना और शून्य एलिमेंट वाली लिस्ट मिलना अलग बातें हों। जैसे, खरीदार न हो तो खाली `Optional` लौटाएँ। खरीदार हो लेकिन ऑर्डर न हो, तो खाली लिस्ट वाला `Optional` लौटाएँ।

JDK में `Optional` मुख्य रूप से रिटर्न टाइप के लिए बनाया गया है। फ़ील्ड और पैरामीटर के टाइप में भी अनुपस्थिति दिखाई जा सकती है, लेकिन इनपुट को लपेटने की ज़रूरत होती है और कॉलर अब भी `null` रेफ़रेंस भेज सकता है। DTO और एंटिटी में देखें कि सीरियलाइज़र या ORM छोड़े गए फ़ील्ड, स्पष्ट `null` और मान को कैसे पढ़ता और लिखता है। API में छोड़े हुए फ़ील्ड और `null` का अर्थ अलग हो तो ऐसा मॉडल रखें जो दोनों स्थितियाँ बनाए रखे।

## संदर्भ

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
