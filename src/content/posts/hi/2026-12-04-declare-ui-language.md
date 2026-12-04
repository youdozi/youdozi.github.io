---
{
  "title": "Declare और AI से बने इंटरफ़ेस — कंपाइलर क्या जाँच सकता है?",
  "description": "क्लिक गिनने वाले उदाहरण से समझें कि Declare आश्रित गुणों को कैसे अपडेट करता है और कंपाइलेशन के बाद declare-verify क्या जाँच सकता है।",
  "language": "hi",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "कमिट 91a0be6 पर भाषा की गाइड, कंपाइलर और रनटाइम का सोर्स कोड, कैलेंडर का उदाहरण और जाँच टूल का दस्तावेज़ मिलाकर देखे गए। उदाहरण चलाना और प्रदर्शन या सुलभता मापना इस समीक्षा में शामिल नहीं था।",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

AI जल्दी से बटन और स्क्रीन बना सकता है। फिर भी यह जाँचना पड़ता है कि स्टेट बदलने पर कौन-से हिस्से साथ में अपडेट होते हैं। David Temkin की बनाई Declare एक ऐसी भाषा है जिसमें UI की संरचना, स्टेट और उस पर निर्भर गुण लिखे जाते हैं। स्क्रीन का वर्णन `.declare` फ़ाइल में होता है। इवेंट संभालने और गणना करने के लिए TypeScript इस्तेमाल होता है। कंपाइलर UI में लिखे संबंधों की जाँच करता है। एक अलग टूल चल रहे ऐप को इनपुट देकर उसका स्टेट और स्क्रीन जाँचता है। [Declare का रिपॉज़िटरी](https://github.com/davidtemkin/declarelang)

## बटन दबाने पर क्या अपडेट होता है?

यह काउंटर भाषा की गाइड में दिए उदाहरण पर आधारित है। `App` सबसे ऊपर का UI एलिमेंट है। `count: number = 0` शून्य से शुरू होने वाला संख्यात्मक स्टेट बनाता है। वर्ग कोष्ठक `[...]` गुणों, इवेंट हैंडलरों और चाइल्ड एलिमेंट को एक साथ रखते हैं। `View` बटन और टेक्स्ट को ऊपर-नीचे रखता है। `onClick() { ... }` के कोष्ठकों में वह TypeScript है जो क्लिक पर चलता है। `text = { ... }` में वह एक्सप्रेशन है जो `app.count` पढ़कर स्क्रीन पर दिखने वाला संदेश बनाता है। [भाषा की गाइड में काउंटर का उदाहरण](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "एक और",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `क्लिक की संख्या: ${app.count}` }
        ]
    ]
]
```

![बटन दबाते ही onClick चलता है और count में एक जुड़ता है। रनटाइम Text.text की फिर से गणना करता है और स्क्रीन पर नई गिनती दिखती है।](/assets/img/architecture/declare-counter-hi.svg)

पहले क्लिक पर `count` शून्य से एक हो जाता है। `Text.text` इस मान पर निर्भर है, इसलिए रनटाइम उसकी फिर से गणना करता है। अपेक्षित संदेश है “क्लिक की संख्या: 1”। `text = { ... }` में लिखा संबंध एक *constraint* है जिसे रनटाइम बनाए रखता है। अगर किसी बटन के सक्रिय होने की शर्त या मदद का संदेश भी यही मान पढ़ता है, तो मान बदलने पर वह भी अपडेट होता है। एक तरीका कंपाइलर द्वारा पहले से जोड़ी गई निर्भरताओं का इस्तेमाल करता है। दूसरा तरीका उन मानों को ट्रैक करता है जिन्हें एक्सप्रेशन चलते समय पढ़ता है। [कंपाइलर का सोर्स कोड](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [रिएक्टिव रनटाइम का सोर्स कोड](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

आधिकारिक कैलेंडर भी यही मॉडल इस्तेमाल करता है। दिन, हफ़्ते, महीने और साल के व्यू एक ही सतह पर हैं, जिस पर लगातार स्क्रॉल और ज़ूम किया जा सकता है। काउंटर में स्टेट संदेश बदलता है। कैलेंडर में ड्रैग का स्टेट और ज़ूम का मान व्यू की जगह और दिखाई देने वाली समय-सीमा बदलते हैं। [कैलेंडर का डेमो](https://davidtemkin.github.io/declarelang/apps/calendar/), [कैलेंडर का सोर्स कोड](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## कंपाइलेशन के बाद क्या जाँचना चाहिए?

`declare-verify` कम लागत वाली जाँच पहले चलाता है और पहली विफलता पर रुक जाता है। सिंटैक्स और टाइप जाँचने के बाद यह ऐप शुरू करता है। स्क्रिप्ट देने पर यह असली इनपुट का असर और स्क्रीन की स्थितियाँ भी जाँच सकता है। [declare-verify का दस्तावेज़](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| चरण | क्या जाँचा जाता है |
| --- | --- |
| 1–3 संरचना, नामों का समाधान और विश्लेषण | सिंटैक्स की गलतियाँ, ऐसे नाम जिनकी परिभाषा नहीं मिली, टाइप की गलतियाँ आदि |
| 4 ऐप की शुरुआत | शुरुआती स्क्रीन खुलती है या नहीं, दिखाई देने वाला टेक्स्ट बाहर जाता है या कटता है, और टच मोड में टच टारगेट बहुत छोटे तो नहीं हैं |
| 5 व्यवहार | स्क्रिप्ट में क्लिक या ड्रैग करने पर अपेक्षित स्थिति आती है या नहीं |
| 6 दृश्य तुलना | चुनी हुई स्क्रीन स्थितियाँ संदर्भ इमेज से मेल खाती हैं या नहीं |

ऐप का शुरू हो जाना यह नहीं बताता कि किसी इवेंट को दूसरे दिन पर खींचने से उसकी सेव की गई तारीख भी बदलेगी। यह आवश्यकता व्यवहार की जाँच करने वाली स्क्रिप्ट में रखें। जो स्क्रीन शुरुआत में नहीं दिखती, उसे भी स्क्रिप्ट में खोलना पड़ेगा। लाइव Inspector से पता लगाया जा सकता है कि कोई मान किस एक्सप्रेशन और इनपुट से आया। मिली समस्या को जाँच स्क्रिप्ट में शामिल करें ताकि उसके दोबारा आने का पता चल सके। [Declare की आधिकारिक साइट](https://davidtemkin.github.io/declarelang/)

## Declare को किस तरह के प्रोजेक्ट में आज़माएँ?

शुरुआत के लिए ऐसा छोटा सेटिंग्स पैनल या इंटरैक्टिव प्रोटोटाइप चुनें जिसके कई UI गुण एक ही स्टेट पर निर्भर हों। पैनल में स्टेट बदलने की क्रिया, कीबोर्ड से संचालन और छोटी स्क्रीन का लेआउट रखें। देखें कि AI के बदलाव के बाद एक ही स्क्रिप्ट से तीनों की जाँच हो पाती है या नहीं। ऐप में Declare अपनाने से पहले चुने गए रेंडरर पर फ़ोकस और स्क्रीन रीडर का व्यवहार भी जाँचें। प्रोजेक्ट DOM और Canvas रेंडरिंग देता है और WebGPU और नेटिव macOS को प्रयोगात्मक बताता है। रिपॉज़िटरी MIT लाइसेंस के तहत है। [Declare का रिपॉज़िटरी](https://github.com/davidtemkin/declarelang), [सुलभता की गाइड](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [MIT लाइसेंस](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

आधिकारिक साइट पर टिकट खरीदने की समान आवश्यकताओं को Declare और React में लागू करने का उदाहरण है। प्रोजेक्ट ने एक ही तुलना प्रकाशित की है, इसलिए आँकड़ों को उसी काम के परिणाम के रूप में पढ़ें। टीम में Declare का आकलन करते समय देखें कि किन आवश्यकताओं को जाँच में बदला जा सका और AI के बदलाव के बाद कौन-से व्यवहार फिर से जाँचे जा सके। [Declare की आधिकारिक साइट](https://davidtemkin.github.io/declarelang/)

कमिट 91a0be6 पर भाषा की गाइड, कंपाइलर और रनटाइम का सोर्स कोड, कैलेंडर का उदाहरण और जाँच टूल का दस्तावेज़ मिलाकर देखे गए। उदाहरण चलाना और प्रदर्शन या सुलभता मापना इस समीक्षा में शामिल नहीं था।

इसे भी पढ़ें — [AI से बने Java कोड की गुणवत्ता सुधारना](/hi/posts/2026-12-04-ai-java-code-quality/)
