---
{
  "title": "Trivy का इस्तेमाल — Dockerfile की जाँच से लेकर कंटेनर इमेज स्कैन और SBOM तक",
  "description": "पुल रिक्वेस्ट में सोर्स कोड और कॉन्फ़िगरेशन जाँचें। डिप्लॉयमेंट से पहले अंतिम इमेज स्कैन करें और उसका SBOM बनाएँ।",
  "language": "hi",
  "translationKey": "2026-12-01-trivy-security-guide",
  "routeSlug": "2026-12-01-trivy-security-guide",
  "kind": "post",
  "publishedAt": "2026-12-01T17:42:50+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "ci-cd"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "आधिकारिक दस्तावेज़ों से मिलान किया गया। macOS ARM64 पर अभ्यास वाले Dockerfile की जाँच, सार्वजनिक Alpine इमेज का स्कैन और SBOM बनाना चलाकर देखा गया। CI उदाहरण का शेल सिंटैक्स जाँचा गया।",
  "reviewSources": [
    "https://trivy.dev/docs/latest/getting-started/installation/",
    "https://trivy.dev/docs/latest/guide/target/filesystem/",
    "https://trivy.dev/docs/latest/guide/target/container_image/",
    "https://trivy.dev/docs/latest/guide/configuration/others/",
    "https://trivy.dev/docs/latest/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/",
    "https://trivy.dev/docs/latest/guide/scanner/vulnerability/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2"
  ]
}
---

पुल रिक्वेस्ट (PR) में सोर्स कोड और कॉन्फ़िगरेशन स्कैन करें। डिप्लॉयमेंट से पहले ठीक उसी अंतिम इमेज को स्कैन करें जिसे आप डिप्लॉय करेंगे। Dockerfile में सुधार के बाद भी बनी हुई इमेज में शामिल पैकेज उसी इमेज में जाँचें। उसी इमेज से सॉफ़्टवेयर घटकों की सूची (SBOM) भी बना सकते हैं।

![PR के सोर्स कोड और कॉन्फ़िगरेशन की जाँच का नतीजा JSON रिपोर्ट में सहेजें। अंतिम इमेज की कमज़ोरियाँ और SBOM अलग-अलग दर्ज करें। CI के उदाहरण में HIGH या CRITICAL स्तर की कमज़ोरियों के आधार पर डिप्लॉयमेंट का फ़ैसला लें।](/assets/img/architecture/trivy-security-guide-hi.svg)

## लक्ष्य के अनुसार स्कैनर चुनें

| `--scanners` | जाँच का विषय | नतीजे मिलने पर क्या करें |
| --- | --- | --- |
| `vuln` | OS और ऐप की डिपेंडेंसी की ज्ञात कमज़ोरियाँ | इंस्टॉल किया गया वर्ज़न, सुधार वाला वर्ज़न और डिपेंडेंसी किस रास्ते से आई, जाँचें। |
| `misconfig` | Dockerfile, Kubernetes और Terraform का कॉन्फ़िगरेशन | जिस फ़ाइल में सेटिंग घोषित की गई है, उसे ठीक करें। |
| `secret` | संभावित कुंजियाँ या टोकन | अगर क्रेडेंशियल असली है, तो उसे रद्द कर नया जारी करें और पता करें कि वह कहाँ-कहाँ उजागर हुआ। |
| `license` | पैकेज और फ़ाइलों के लाइसेंस | टीम की लाइसेंस नीति से मिलान करें। |

डिफ़ॉल्ट स्कैनर लक्ष्य पर निर्भर करते हैं। उदाहरण के लिए, डिफ़ॉल्ट आउटपुट फ़ॉर्मैट में `fs` और `image` के लिए `vuln` और `secret` चालू रहते हैं। जाँच का दायरा साफ़ रखने के लिए `--scanners` दें। फ़ाइल सिस्टम स्कैन में Trivy समर्थित लॉकफ़ाइलों जैसे इनपुट से डिपेंडेंसी पहचानता है। [फ़ाइल सिस्टम स्कैन](https://trivy.dev/docs/latest/guide/target/filesystem/) · [स्कैनर का चुनाव](https://trivy.dev/docs/latest/guide/configuration/others/) · [कमज़ोरियों की जाँच](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Dockerfile की सेटिंग जाँचें

Trivy इंस्टॉल करें और अभ्यास के लिए खाली डायरेक्टरी से शुरू करें। नीचे के कमांड अभ्यास के लिए बनाए गए Dockerfile की स्थिर जाँच करते हैं। इसके लिए Docker इंजन की ज़रूरत नहीं है। 2026-12-01 को आधिकारिक रिलीज़ से डाउनलोड की गई फ़ाइल का SHA-256 प्रकाशित चेकसम से मिला और macOS ARM64 पर Trivy 0.76.2 चलाया गया। [इंस्टॉलेशन गाइड](https://trivy.dev/docs/latest/getting-started/installation/) · [Trivy 0.76.2 रिलीज़](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

Trivy ने `USER root` के लिए `DS-0002` (`HIGH`) और `HEALTHCHECK` के अभाव के लिए `DS-0026` (`LOW`) दिखाया। नतीजों को `HIGH,CRITICAL` तक सीमित करें और इन स्तरों पर समस्या मिलने की स्थिति में एग्ज़िट कोड `1` रखें।

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

पहले `echo $?` ने `1` दिखाया। `USER 65532:65532` करने के बाद `0` दिखा। आखिरी पूरी रिपोर्ट में `LOW` वाला नतीजा मौजूद रहा। असली ऐप में जाँचें कि यह यूज़र ज़रूरी फ़ाइलें इस्तेमाल कर सकता है और ऐप सही तरह शुरू होता है।

## 2. अंतिम इमेज स्कैन करें और SBOM बनाएँ

रजिस्ट्री से सार्वजनिक `alpine:3.22` लें और `linux/arm64` के लिए स्कैन करें। पहला कमांड कमज़ोरियों की रिपोर्ट सहेजता है और दूसरा CycloneDX SBOM।

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

2026-12-01 के स्कैन में Alpine 3.22.8, कमज़ोरियों की रिपोर्ट में 15 प्रविष्टियाँ और CycloneDX में 17 घटक मिले। 15 रिपोर्ट में दर्ज प्रविष्टियों की गिनती है। अलग-अलग CVE की गिनती अलग से करें। उस स्कैन का इमेज डाइजेस्ट `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f` था। टैग या कमज़ोरियों का डेटाबेस बदलने पर नतीजे बदल सकते हैं।

डिफ़ॉल्ट CycloneDX आउटपुट में घटकों की सूची होती है। कमज़ोरियाँ भी शामिल करने के लिए `--scanners vuln` साफ़ तौर पर दें। डिप्लॉयमेंट से पहले उस इमेज का डाइजेस्ट इस्तेमाल करें जिसे डिप्लॉय करना है। मल्टी-आर्किटेक्चर इमेज को डिप्लॉयमेंट के आर्किटेक्चर के लिए स्कैन करें। [कंटेनर इमेज](https://trivy.dev/docs/latest/guide/target/container_image/) · [CycloneDX SBOM](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [image कमांड के विकल्प](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. CI में रिपोर्ट और डिप्लॉयमेंट का मानदंड लागू करें

इस CI उदाहरण में PR का कोड चेकआउट करने के बाद उसी डायरेक्टरी से स्कैन चलाकर JSON रिपोर्ट बनाएँ। डिप्लॉयमेंट से पहले `IMAGE` में वास्तविक इमेज का URL या डाइजेस्ट रेफ़रेंस रखें। ऊपर के Dockerfile, इमेज और SBOM कमांड सीधे चलाए गए थे। नीचे का उदाहरण CI में सेट अप या चलाया नहीं गया।

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

JSON रिपोर्ट तक पहुँच सीमित रखें। CI लॉग में डेटाबेस डाउनलोड या रजिस्ट्री ऐक्सेस की त्रुटियों को स्कैन में मिली समस्याओं से अलग पहचानें। Trivy का वर्ज़न, स्कैन का समय, इमेज डाइजेस्ट और विकल्प दर्ज करें।

`--ignore-unfixed` ऐसी कमज़ोरियाँ दिखाए गए नतीजों से हटा देता है जिनका सुधार वाला वर्ज़न उपलब्ध नहीं है। इसे इस्तेमाल करते समय बिना फ़िल्टर वाली पूरी रिपोर्ट अलग रखें। बाकी प्रविष्टियों के लिए ज़िम्मेदार व्यक्ति और दोबारा समीक्षा का समय तय करें। [एग्ज़िट कोड की सेटिंग](https://trivy.dev/docs/latest/guide/configuration/others/) · [image कमांड के विकल्प](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)
