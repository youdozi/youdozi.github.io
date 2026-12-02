---
{
  "title": "Java में Early Return — नेस्टेड if में पहले विफलता की शर्तें सँभालें",
  "description": "ऑर्डर रद्द करने के उदाहरण में गार्ड क्लॉज़ से नेस्टेड if को सरल बनाएँ और पाँच इनपुट पर विफलता की प्राथमिकता और लौटाए गए मान जाँचें।",
  "language": "hi",
  "translationKey": "2026-12-02-java-early-return",
  "routeSlug": "2026-12-02-java-early-return",
  "kind": "post",
  "publishedAt": "2026-12-02T07:54:34+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Java भाषा विनिर्देश में return स्टेटमेंट जाँचा और Zulu OpenJDK 21.0.1 पर दोनों मेथड के नतीजे पाँच अपेक्षित मानों से मिलाए।",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Java में ऑर्डर रद्द करने वाले मेथड की नेस्टिंग घटाने के लिए गार्ड क्लॉज़ लगाएँ। पहली विफलता का क्रम वही रखें: ऑर्डर नहीं मिला, भुगतान नहीं हुआ, फिर ऑर्डर भेजा जा चुका है। इसलिए भेजा हुआ दिखने वाला `PENDING` ऑर्डर भी `NOT_PAID` लौटाए। **अर्ली रिटर्न** मेथड को अंत से पहले रोकता है। **गार्ड क्लॉज़** इसका उपयोग तब करता है जब कोई शर्त अगले चरण को रोकती है। [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## नेस्टेड `if` की जगह गार्ड क्लॉज़ लगाएँ

ऑर्डर मौजूद हो, उसका भुगतान हो चुका हो और उसे अभी भेजा न गया हो, तो `canCancelBefore` सबसे अंदर वाले ब्लॉक से `ALLOWED` लौटाता है। कोई जाँच विफल हो, तो मेथड उसी स्तर से उसका कारण लौटाता है। `canCancel` उन्हीं तीन शर्तों को ऊपर से नीचे जाँचता है और विफलता का पहला कारण लौटाता है। शर्तों की संख्या तीन ही रहती है। नेस्टिंग की गहराई और कोड पढ़ने का क्रम बदलता है।

![ऑर्डर लें और क्रम से जाँचें कि वह null है, उसका भुगतान नहीं हुआ है या उसे भेज दिया गया है। जो शर्त पहले सही हो, उसके अनुसार NOT_FOUND, NOT_PAID या ALREADY_SHIPPED लौटाएँ। तीनों शर्तें गलत हों, तो ALLOWED लौटाएँ।](/assets/img/architecture/java-early-return-hi.svg)

शर्त गलत हो, तो बाएँ रास्ते से अगली जाँच पर जाएँ। `ALLOWED` तक पहुँचने के लिए तीनों गार्ड पार करने होंगे।

## विफलता की जाँच का क्रम बनाए रखें

`order == null` पहले जाँचने से, ऑर्डर न होने पर `order.status()` या `order.shipped()` कॉल नहीं होता। भुगतान की जाँच शिपमेंट से पहले रखें। डेटा में गड़बड़ी हो और `PENDING` ऑर्डर के लिए `shipped` का मान `true` हो, तब भी मूल मेथड `NOT_PAID` लौटाता है। इन दोनों जाँचों का क्रम बदलने पर `ALREADY_SHIPPED` लौटेगा। इससे लौटाए गए मान को API त्रुटि से जोड़ने वाले कॉलर का व्यवहार बदल सकता है।

## पाँच इनपुट पर दोनों मेथड जाँचें

नीचे का कोड `OrderCancellation.java` में सहेजें और Java 21 में `java OrderCancellation.java` चलाएँ। हर इनपुट के लिए `main` दोनों नतीजों की तुलना अलग-अलग उसी अपेक्षित मान से करता है। कोई भी नतीजा अलग होने पर वह `AssertionError` फेंकता है।

```java
public class OrderCancellation {
    enum Status { PENDING, PAID }

    enum Result { NOT_FOUND, NOT_PAID, ALREADY_SHIPPED, ALLOWED }

    record Order(Status status, boolean shipped) {}

    static Result canCancelBefore(Order order) {
        if (order != null) {
            if (order.status() == Status.PAID) {
                if (!order.shipped()) {
                    return Result.ALLOWED;
                }
                return Result.ALREADY_SHIPPED;
            }
            return Result.NOT_PAID;
        }
        return Result.NOT_FOUND;
    }

    static Result canCancel(Order order) {
        if (order == null) {
            return Result.NOT_FOUND;
        }
        if (order.status() != Status.PAID) {
            return Result.NOT_PAID;
        }
        if (order.shipped()) {
            return Result.ALREADY_SHIPPED;
        }
        return Result.ALLOWED;
    }

    public static void main(String[] args) {
        check(null, Result.NOT_FOUND);
        check(new Order(Status.PENDING, false), Result.NOT_PAID);
        check(new Order(Status.PENDING, true), Result.NOT_PAID);
        check(new Order(Status.PAID, true), Result.ALREADY_SHIPPED);
        check(new Order(Status.PAID, false), Result.ALLOWED);
        System.out.println("Both methods passed all 5 cases.");
    }

    private static void check(Order order, Result expected) {
        Result before = canCancelBefore(order);
        Result after = canCancel(order);
        if (before != expected || after != expected) {
            throw new AssertionError(
                "%s: expected %s, before %s, after %s"
                    .formatted(order, expected, before, after)
            );
        }
    }
}
```

| ऑर्डर इनपुट | अपेक्षित नतीजा |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

Zulu OpenJDK 21.0.1 पर दोनों मेथड के नतीजे तालिका के पाँचों अपेक्षित मानों से मिले। असल आउटपुट `Both methods passed all 5 cases.` था।

## गार्ड क्लॉज़ कब काम आते हैं

जहाँ पहली विफलता पर काम रोक सकते हैं, वहाँ गार्ड क्लॉज़ इनपुट की जाँच, खोज में नतीजा न मिलने और अमान्य अवस्था परिवर्तन को रोकने में काम आते हैं। सारी वैलिडेशन त्रुटियाँ इकट्ठा करने वाले मेथड में जल्दी लौटने से बाद की त्रुटियाँ नतीजे से छूट सकती हैं। अगर सफलता और विफलता दोनों पर एक ही ऑडिट लॉग लिखते हैं, तो जाँचें कि `return` की जगह बदलने से कोई रास्ता लॉग लिखे बिना तो नहीं निकलता।

## संबंधित लेख

- [Java Optional से खोज का नतीजा न मिलना दिखाएँ](/hi/posts/2026-11-30-java-optional/)
