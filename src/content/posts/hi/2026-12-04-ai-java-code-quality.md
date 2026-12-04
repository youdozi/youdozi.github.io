---
{
  "title": "AI के लिखे Java कोड की गुणवत्ता कैसे सुधारें — Checkstyle, Qodana और SonarQube के साथ",
  "description": "मुफ़्त डिलीवरी की सीमा को टेस्ट से सुरक्षित रखें, PR में Checkstyle, PMD और Qodana चलाएँ और SonarQube में मुख्य ब्रांच की गुणवत्ता देखें।",
  "language": "hi",
  "translationKey": "2026-12-04-ai-java-code-quality",
  "routeSlug": "2026-12-04-ai-java-code-quality",
  "kind": "post",
  "publishedAt": "2026-12-04T10:47:43+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Java 21.0.1 पर डिलीवरी शुल्क के सीमांत मान और तुलना ऑपरेटर बदलने से हुई विफलता दोहराई गई। कमांड, लाइसेंस और सुविधाएँ आधिकारिक दस्तावेज़ों से मिलाई गईं।",
  "reviewSources": [
    "https://github.com/checkstyle/checkstyle/blob/master/LICENSE",
    "https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html",
    "https://pmd.github.io/pmd/license.html",
    "https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/",
    "https://www.jetbrains.com/help/qodana/baseline.html",
    "https://www.jetbrains.com/help/qodana/docker-image-configuration.html",
    "https://www.jetbrains.com/help/qodana/quality-gate.html",
    "https://www.sonarsource.com/license/",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage"
  ]
}
---

मान लें कि आपने AI से डिलीवरी शुल्क की गणना को रीफ़ैक्टर करने को कहा और उसने `>= 50_000` को `> 50_000` में बदल दिया। दोनों संस्करण कंपाइल हो सकते हैं और स्टाइल की जाँच पास कर सकते हैं। फिर भी ठीक 50,000 वॉन के ऑर्डर पर मुफ़्त डिलीवरी का नियम टूट जाता है। व्यावसायिक नियम को टेस्ट से सुरक्षित रखें और समीक्षा में आसानी से छूट जाने वाली समस्याएँ ढूँढ़ने के लिए लिंट और स्थैतिक विश्लेषण का इस्तेमाल करें। AI से सुधार कराते समय उसे विफल जाँच और वह शर्त दें जिसे बनाए रखना है।

## तय करें कि कौन-सा टूल क्या जाँचेगा

| टूल | जाँच | कब चलाएँ |
| --- | --- | --- |
| Checkstyle | टीम के Java कोडिंग नियम, जैसे इंपोर्ट और नामकरण | लोकल मशीन और PR में |
| PMD | Java के चुने हुए स्थैतिक विश्लेषण नियम, जैसे अनावश्यक शाखाएँ और इस्तेमाल न होने वाला कोड | लोकल मशीन और PR में |
| Qodana | JetBrains के निरीक्षण प्रोफ़ाइल के आधार पर संदिग्ध कोड और संभावित दोष | लोकल मशीन और PR में। नई समस्याओं की तुलना बेसलाइन से करें |
| SonarQube Community Build | रखरखाव की सुगमता, दोहराव और कवरेज जैसे प्रोजेक्ट के मापदंड, साथ में क्वालिटी गेट | मुख्य ब्रांच का विश्लेषण |
| JUnit और JaCoCo | JUnit व्यावसायिक नियम जाँचता है और JaCoCo दर्ज करता है कि टेस्ट ने कौन-सा कोड चलाया | लोकल मशीन और PR में। JaCoCo का XML SonarQube में इंपोर्ट किया जा सकता है |

Checkstyle और PMD ओपन सोर्स हैं। Qodana Community के लिंटर पर JetBrains की अलग उपयोग शर्तें लागू होती हैं। SonarQube Community Build के मूल सॉफ़्टवेयर पर LGPLv3 और उसके साथ आने वाले विश्लेषकों पर Sonar Source-Available License v1.0 लागू होता है। अगर ओपन सोर्स लाइसेंस ज़रूरी हैं, तो Checkstyle, PMD, JUnit और JaCoCo के साथ शुरुआत कर सकते हैं। [Checkstyle का लाइसेंस](https://github.com/checkstyle/checkstyle/blob/master/LICENSE), [PMD का लाइसेंस](https://pmd.github.io/pmd/license.html), [Qodana Community की शर्तें](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/), [Sonar के लाइसेंस](https://www.sonarsource.com/license/)

## 1. AI से रीफ़ैक्टर कराने से पहले व्यावसायिक नियम का टेस्ट लिखें

50,000 वॉन से शुरू होने वाले ऑर्डर पर डिलीवरी मुफ़्त है। इससे कम पर 3,000 वॉन शुल्क है। एक राशि सीमा से ठीक नीचे, एक सीमा पर और एक ठीक ऊपर चुनें।

| ऑर्डर की राशि | अपेक्षित डिलीवरी शुल्क |
| ---: | ---: |
| 49,999 वॉन | 3,000 वॉन |
| 50,000 वॉन | 0 वॉन |
| 50,001 वॉन | 0 वॉन |

![50,000 वॉन या उससे अधिक के ऑर्डर पर डिलीवरी शुल्क 0 वॉन है और उससे कम पर 3,000 वॉन है](/assets/img/architecture/java-code-quality-hi.svg)

यह उदाहरण सिर्फ़ ऑर्डर की राशि की तुलना करता है। सदस्यता और दूरदराज़ के इलाकों के अतिरिक्त शुल्क वाला उदाहरण [डिलीवरी शुल्क की गणना का रीफ़ैक्टरिंग](/hi/posts/2026-12-02-java-shipping-refactoring/) में देखें।

नीचे का कोड `ShippingFeeCheck.java` में सहेजें। `main` तालिका की तीनों राशियों के लिए लौटाए गए शुल्क की तुलना अपेक्षित शुल्क से करता है।

```java
public class ShippingFeeCheck {
    static int shippingFee(long orderWon) {
        return orderWon >= 50_000L ? 0 : 3_000;
    }

    public static void main(String[] args) {
        long[] orders = {49_999L, 50_000L, 50_001L};
        int[] expectedFees = {3_000, 0, 0};
        for (int index = 0; index < orders.length; index++) {
            int actualFee = shippingFee(orders[index]);
            if (actualFee != expectedFees[index]) {
                throw new AssertionError(
                    "orderWon=%d, expected=%d, actual=%d"
                        .formatted(orders[index], expectedFees[index], actualFee)
                );
            }
        }
        System.out.println("All 3 shipping fees matched.");
    }
}
```

```sh
java ShippingFeeCheck.java
```

Java 21.0.1 पर तीनों नतीजे अपेक्षित मानों से मिले।

```text
All 3 shipping fees matched.
```

एक कॉपी में सिर्फ़ तुलना ऑपरेटर `>=` से `>` करने पर 50,000 वॉन की जाँच विफल हुई। अपवाद संदेश की पहली पंक्ति यह है।

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

प्रोजेक्ट में यही नियम जाँचने के लिए तीनों इनपुट JUnit के पैरामीटर वाले टेस्ट में रखें। ऊपर की जाँच एक Java फ़ाइल चलाकर की गई। इसमें JUnit या CI नहीं चलाया गया।

## 2. लोकल मशीन और PR में एक जैसी जाँच चलाएँ

अगर प्रोजेक्ट में Maven Wrapper है और `pom.xml` में Checkstyle व टेस्ट कॉन्फ़िगर हैं, तो लोकल मशीन और PR में ये कमांड चलाएँ। अगर Checkstyle को Maven के `verify` चरण से जोड़ा गया है, तो `./mvnw verify` काफ़ी है। [Maven Checkstyle प्लगइन](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

अगर प्रोजेक्ट में पहले से बहुत सारी चेतावनियाँ हैं, तो पहले `main` को स्कैन करें और SARIF नतीजे को बेसलाइन फ़ाइल में सहेजें। Qodana Cloud डिफ़ॉल्ट रूप से बेसलाइन चालू करता है। कोई फ़ाइल स्पष्ट रूप से देने पर वह डिफ़ॉल्ट सेटिंग की जगह लेती है। दस्तावेज़ में बताया गया डिफ़ॉल्ट पथ `.qodana/baseline.sarif.json` है।

PR में लिंटर का वही संस्करण और वही प्रोफ़ाइल इस्तेमाल करें। Qodana CLI और प्रोजेक्ट का JDK इंस्टॉल करके और बेसलाइन फ़ाइल तैयार रखकर प्रोजेक्ट की रूट डायरेक्टरी से यह उदाहरण चलाएँ। बेसलाइन के साथ `--fail-threshold 0` उन सभी समस्याओं को गिनता है जिनका बेसलाइन में मिलान नहीं होता। एक भी नई समस्या मिलने पर स्कैन विफल होता है। [बेसलाइन](https://www.jetbrains.com/help/qodana/baseline.html), [CLI विकल्प](https://www.jetbrains.com/help/qodana/docker-image-configuration.html), [क्वालिटी गेट](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

शुरुआत में क्वालिटी गेट बंद रखकर रिपोर्ट देखें। जब आप सुधार योग्य समस्याओं और ग़लत चेतावनियों में फ़र्क कर सकें, तब जाँच अनिवार्य करें। अगर PMD और Qodana एक ही समस्या बताते हैं, तो तय करें कि मर्ज की शर्त किस जाँच से लागू होगी। उदाहरण के लिए, Checkstyle को कोडिंग नियम दें और दोहराव या अनावश्यक शाखाओं की समीक्षा Qodana रिपोर्ट में करें।

## 3. SonarQube में मुख्य ब्रांच की गुणवत्ता देखें

Community Build इस्तेमाल करते समय `main` में मर्ज होने के बाद Maven बिल्ड और Sonar विश्लेषण चलाएँ। बिल्ड में पहले JaCoCo XML रिपोर्ट बनवाएँ और SonarScanner को उसे इंपोर्ट करने के लिए कॉन्फ़िगर करें। इससे क्वालिटी गेट में नए कोड की कवरेज और दोहराव शामिल किए जा सकते हैं। CI को गेट के नतीजे का इंतज़ार कराने के लिए `sonar.qualitygate.wait=true` इस्तेमाल करें। यहाँ विफलता मर्ज के बाद मुख्य ब्रांच की स्थिति दिखाती है। मर्ज से पहले ऊपर दिए गए टेस्ट, लिंट और Qodana चलाएँ। SonarQube Server में नेटिव PR विश्लेषण Developer Edition से उपलब्ध है। [मुख्य ब्रांच का विश्लेषण](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview), [Java कवरेज](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage), [Community Build का CI इंटीग्रेशन](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview), [Server में PR विश्लेषण](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. विफलता AI को दें और सीमित सुधार माँगें

AI को विफल जाँच, संबंधित diff और बनाए रखने वाला व्यावसायिक नियम दें। SARIF या CI लॉग से जाँच का नाम, फ़ाइल में उसका स्थान और अपेक्षित व वास्तविक मान निकालें।

```text
इस PR का उद्देश्य डिलीवरी शुल्क की गणना को पढ़ने में आसान बनाना है।

जिन नियमों को बनाए रखना है
- 49,999 वॉन के ऑर्डर पर डिलीवरी शुल्क 3,000 वॉन है।
- 50,000 वॉन और 50,001 वॉन के ऑर्डर पर डिलीवरी शुल्क 0 वॉन है।

विफलता का लॉग और संबंधित diff
[फ़ाइल और पंक्ति संख्या, जाँच के नियम का नाम, अपेक्षित और वास्तविक मान और संबंधित diff यहाँ चिपकाएँ।]

पहले सबूत के साथ बताएँ कि यह व्यावसायिक नियम का उल्लंघन है, स्थैतिक
विश्लेषण की चेतावनी है या ऐसा मामला है जिसकी और जाँच चाहिए।
सिर्फ़ संबंधित कोड बदलें। मौजूदा टेस्ट के अपेक्षित मान और जाँच की सेटिंग बनाए रखें।
सुधार के बाद चलाई गई कमांड और उनके वास्तविक नतीजे लिखें।
जो जाँच नहीं चला सके, उनका नाम और कारण लिखें।
```

PR की समीक्षा में वही कमांड फिर चलाएँ। देखें कि पहले विफल हुई जाँच और मौजूदा टेस्ट पास होते हैं और diff उसी समस्या तक सीमित रहता है।

डिलीवरी शुल्क के सीमांत मान और विफलता Java 21.0.1 पर चलाकर जाँचे गए। Maven, Qodana और SonarQube की सेटिंग आधिकारिक दस्तावेज़ों से मिलाई गईं। उदाहरण की पूरी CI पाइपलाइन नहीं चलाई गई।
