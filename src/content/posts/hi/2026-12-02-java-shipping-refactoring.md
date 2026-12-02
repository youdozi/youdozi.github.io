---
{
  "title": "Java में रीफ़ैक्टरिंग — शिपिंग शुल्क के नियम बरकरार रखते हुए कोड सरल बनाएँ",
  "description": "मूल शिपिंग शुल्क और दूरदराज़ क्षेत्र का अतिरिक्त शुल्क अलग-अलग निकालें और 50,000 वॉन की सीमा समेत 16 मामलों में दोनों तरीकों के नतीजे जाँचें।",
  "language": "hi",
  "translationKey": "2026-12-02-java-shipping-refactoring",
  "routeSlug": "2026-12-02-java-shipping-refactoring",
  "kind": "post",
  "publishedAt": "2026-12-02T15:40:02+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "रीफ़ैक्टरिंग की परिभाषा और संख्यात्मक तुलना के लिए Java विनिर्देश जाँचा। Zulu OpenJDK 21.0.1 पर दोनों मेथड के नतीजे 16 अपेक्षित मानों से मिलाए और पुष्टि की कि कॉपी में >= को > करने पर सीमा की जाँच विफल होती है।",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

रीफ़ैक्टरिंग में कोड की संरचना सुधारी जाती है और बाहर से देखा जा सकने वाला उसका व्यवहार बरकरार रहता है। इसमें लौटाए गए मान, एक्सेप्शन, डेटा सहेजने की क्रियाएँ और इवेंट का क्रम शामिल हैं। शिपिंग के इस उदाहरण में नेस्टेड शाखाओं की जगह मूल शुल्क और दूरदराज़ क्षेत्र का अतिरिक्त शुल्क अलग-अलग निकालकर जोड़े जाते हैं।

## शिपिंग शुल्क के नियम

इनपुट में पहले से सत्यापित ऑर्डर राशि `long subtotalWon` (दक्षिण कोरियाई वॉन में), सदस्यता बताने वाला `boolean member` और गंतव्य के दूरदराज़ क्षेत्र में होने की जानकारी देने वाला `boolean remoteArea` शामिल हैं।

मूल शिपिंग शुल्क 3,000 वॉन है। सदस्य की ऑर्डर राशि कम से कम 50,000 वॉन होने पर मूल शुल्क शून्य हो जाता है। दूरदराज़ क्षेत्र के लिए 4,000 वॉन का अतिरिक्त शुल्क मूल शुल्क माफ़ होने पर भी लगता है।

## नेस्टेड शाखाओं को दो गणनाओं में बाँटें

`shippingFeeBefore` मूल शुल्क माफ़ करने वाली शाखा में गंतव्य की जाँच करता है और मूल शुल्क लागू होने पर वही जाँच दोहराता है। `shippingFee` सीमा और शुल्क को कॉन्स्टेंट में रखता है और `isBaseFeeWaived` से तय करता है कि मूल शुल्क माफ़ है या नहीं। मेथड के नाम से पता चलता है कि छूट मूल शुल्क पर लागू होती है। छूट की शर्त और अतिरिक्त शुल्क की गणना अब एक-एक जगह है।

![फ़्लोचार्ट जिसमें राशि और सदस्यता से मूल शुल्क 0 या 3,000 वॉन तय होता है, गंतव्य से अतिरिक्त शुल्क 4,000 या 0 वॉन तय होता है और दोनों राशियाँ जुड़ती हैं](/assets/img/architecture/java-shipping-refactoring-hi.svg)

पहले मूल शुल्क तय होता है, फिर गंतव्य के आधार पर अतिरिक्त शुल्क तय होता है। मेथड दोनों का योग लौटाता है।

## सीमा पर नतीजे जाँचें

हर खाने में दिए गए इनपुट के लिए अपेक्षित शिपिंग शुल्क है। सभी राशियाँ दक्षिण कोरियाई वॉन में हैं।

<div style="overflow-wrap: normal">

| ऑर्डर राशि | गैर-सदस्य · सामान्य क्षेत्र | गैर-सदस्य · दूरदराज़ क्षेत्र | सदस्य · सामान्य क्षेत्र | सदस्य · दूरदराज़ क्षेत्र |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3,000 | 7,000 | 3,000 | 7,000 |
| 49,999 | 3,000 | 7,000 | 3,000 | 7,000 |
| 50,000 | 3,000 | 7,000 | 0 | 4,000 |
| 50,001 | 3,000 | 7,000 | 0 | 4,000 |

</div>

नीचे का कोड `ShippingFeeDemo.java` नाम से सहेजें और JDK 21 पर चलाएँ। तालिका के 16 मामलों में से हर एक के लिए `main` दोनों मेथड के लौटाए गए मान को अपेक्षित शुल्क से मिलाता है।

```java
public class ShippingFeeDemo {
    private static final long BASE_FEE_WAIVER_MIN_WON = 50_000L;
    private static final int BASE_SHIPPING_FEE_WON = 3_000;
    private static final int REMOTE_SURCHARGE_WON = 4_000;

    public static int shippingFeeBefore(long subtotalWon, boolean member, boolean remoteArea) {
        if (member && subtotalWon >= 50_000L) {
            if (remoteArea) {
                return 4_000;
            }
            return 0;
        }
        if (remoteArea) {
            return 3_000 + 4_000;
        }
        return 3_000;
    }

    public static int shippingFee(long subtotalWon, boolean member, boolean remoteArea) {
        int baseFee = isBaseFeeWaived(subtotalWon, member) ? 0 : BASE_SHIPPING_FEE_WON;
        int surcharge = remoteArea ? REMOTE_SURCHARGE_WON : 0;
        return baseFee + surcharge;
    }

    private static boolean isBaseFeeWaived(long subtotalWon, boolean member) {
        return member && subtotalWon >= BASE_FEE_WAIVER_MIN_WON;
    }

    public static void main(String[] args) {
        long[] subtotals = {0L, 49_999L, 50_000L, 50_001L};
        int[][] expectedFees = {
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 0, 4_000},
            {3_000, 7_000, 0, 4_000}
        };
        for (int row = 0; row < subtotals.length; row++) {
            long subtotal = subtotals[row];
            for (int column = 0; column < expectedFees[row].length; column++) {
                boolean member = column >= 2;
                boolean remoteArea = column % 2 == 1;
                int expected = expectedFees[row][column];
                int before = shippingFeeBefore(subtotal, member, remoteArea);
                int after = shippingFee(subtotal, member, remoteArea);
                if (before != expected || after != expected) {
                    throw new AssertionError(
                        "subtotalWon=%d, member=%b, remoteArea=%b, expected=%d, before=%d, after=%d"
                            .formatted(subtotal, member, remoteArea, expected, before, after)
                    );
                }
            }
        }
        System.out.println("Both methods matched all 16 expected fees.");
    }
}
```

```sh
javac --release 21 ShippingFeeDemo.java
java ShippingFeeDemo
```

Zulu OpenJDK 21.0.1 पर दोनों मेथड के नतीजे सभी 16 अपेक्षित मानों से मिले। वास्तविक आउटपुट `Both methods matched all 16 expected fees.` था। रीफ़ैक्टर किए गए कोड की कॉपी में `>=` को `>` करने पर जाँच विफल हुई। सामान्य क्षेत्र में डिलीवरी वाले सदस्य के 50,000 वॉन के ऑर्डर पर मेथड ने शून्य की जगह 3,000 वॉन लौटाए।

मौजूदा कोड में इसे लागू करते समय वही API सिग्नेचर रखें जिसका इस्तेमाल कॉल करने वाले कोड में होता है। छूट की सीमा या शुल्क नीति में बदलाव अलग से करें।

## संबंधित लेख

- [Java में Early Return — नेस्टेड if में पहले विफलता की शर्तें सँभालें](/hi/posts/2026-12-02-java-early-return/)

## स्रोत

- [Martin Fowler की रीफ़ैक्टरिंग की परिभाषा](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Java भाषा विनिर्देश में संख्यात्मक तुलना के ऑपरेटर](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
