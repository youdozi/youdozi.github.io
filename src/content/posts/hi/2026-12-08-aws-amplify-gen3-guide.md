---
{
  "title": "AWS Amplify Gen 3 की शुरुआत — GitHub से React ऐप डिप्लॉय करें",
  "description": "GitHub पर मौजूद React और Vite ऐप को Amplify Gen 3 से जोड़ें और बिल्ड आउटपुट, ब्राउज़र रूटिंग और Basic प्लान की सीमाएँ जाँचें।",
  "language": "hi",
  "translationKey": "2026-12-08-aws-amplify-gen3-guide",
  "routeSlug": "2026-12-08-aws-amplify-gen3-guide",
  "kind": "post",
  "publishedAt": "2026-12-08T13:08:22+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "aws",
    "deployment",
    "react",
    "vite"
  ],
  "reviewedAt": "2026-12-08",
  "reviewStatus": "source-audited",
  "reviewScope": "मैंने AWS के आधिकारिक दस्तावेज़ों से जानकारी मिलाई और Node.js 24.13.0 तथा Vite 8.4.1 से एक React उदाहरण ऐप को लोकल मशीन पर बिल्ड किया। किसी AWS खाते में कंसोल से डिप्लॉयमेंट या GitHub पर पुश से शुरू होने वाला दोबारा डिप्लॉयमेंट नहीं चलाया गया।",
  "reviewSources": [
    "https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html",
    "https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy",
    "https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa",
    "https://aws.amazon.com/amplify/pricing/",
    "https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html"
  ]
}
---

React ऐप में `npm run build` चलाने पर ब्राउज़र के लिए HTML, JavaScript और CSS फ़ाइलें बनती हैं। GitHub रिपॉज़िटरी को AWS Amplify से जोड़ने पर यह सेवा ऐप को बिल्ड और डिप्लॉय कर सकती है। शुरुआत में Vite से बना एक React ऐप जोड़ें और देखें कि `main` पर पुश किए गए बदलाव सार्वजनिक URL पर दिखते हैं या नहीं।

AWS ने 30 नवंबर 2026 को **Amplify Gen 3** की घोषणा की। इससे वेब होस्टिंग में PostgreSQL, डेटा API और उपयोगकर्ता प्रमाणीकरण जोड़ सकते हैं। इस गाइड में हम रिपॉज़िटरी की रूट डायरेक्टरी में मौजूद React और Vite ऐप का केवल फ़्रंटएंड डिप्लॉय करेंगे। [AWS की आधिकारिक घोषणा](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/)

## 1. डिप्लॉय होने वाली फ़ाइलें लोकल मशीन पर जाँचें

आपको एक AWS खाता और एक GitHub रिपॉज़िटरी चाहिए। `package.json` और `package-lock.json` को रिपॉज़िटरी की रूट डायरेक्टरी में कमिट करें और वहीं से बिल्ड चलाएँ।

![React और Vite का स्रोत कोड → लोकल और Amplify बिल्ड → dist/index.html आउटपुट → सार्वजनिक URL पर डिप्लॉय](/assets/img/architecture/amplify-gen3-deploy-hi.svg)

पहले React और Vite का स्रोत कोड लोकल मशीन पर बिल्ड करके आउटपुट जाँचें। Amplify कनेक्ट की गई `main` ब्रांच का कोड फिर से बिल्ड करता है और आउटपुट को सार्वजनिक URL पर डिप्लॉय करता है।

```bash
npm ci
npm run build
test -f dist/index.html && echo "dist/index.html"
```

Vite डिफ़ॉल्ट रूप से आउटपुट `dist` में लिखता है। अगर प्रोजेक्ट में `build.outDir` बदला है, तो आउटपुट का वास्तविक पथ इस्तेमाल करें। Amplify उसी डायरेक्टरी की फ़ाइलें डिप्लॉय करता है, इसलिए `index.html` को पहले लोकल मशीन पर ढूँढ़ने से सही पथ का पता चलता है। [ऐप बनाने और डिप्लॉय करने की AWS गाइड](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

## 2. GitHub रिपॉज़िटरी जोड़ें और ऐप डिप्लॉय करें

1. **Amplify Gen 3 कंसोल** में **Deploy from GitHub** चुनें।
2. GitHub App की इंस्टॉलेशन स्क्रीन पर **Only select repositories** चुनें और उस रिपॉज़िटरी को चुनें जिसे डिप्लॉय करना है।
3. रिपॉज़िटरी और प्रोडक्शन ब्रांच के लिए `main` चुनें, फिर **App name** भरें। अगर ऐप रिपॉज़िटरी के रूट में है, तो **Root directory** को `./` ही रहने दें।
4. पहचाने गए फ़्रेमवर्क और बिल्ड सेटिंग्स की जाँच करें। इस उदाहरण में इंस्टॉलेशन कमांड `npm ci`, बिल्ड कमांड `npm run build` और आउटपुट फ़ोल्डर `dist` है। **Create and Deploy** चुनें।
5. डिप्लॉयमेंट पूरा होने पर कंसोल में दिख रहा URL खोलकर होम पेज जाँचें। पेज पर कोई टेक्स्ट बदलें और बदलाव को `main` पर पुश करें। अगर नए डिप्लॉयमेंट में बदला हुआ टेक्स्ट दिखे, तो GitHub कनेक्शन काम कर रहा है। [GitHub से डिप्लॉय करने के चरण](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-app.html)

कॉन्फ़िगरेशन फ़ाइल के दस्तावेज़ ढूँढ़ते समय देखें कि कंसोल में कौन सा उत्पाद खुला है। **Gen 3** रिपॉज़िटरी की सेटिंग्स के लिए `amplify.jsonc` इस्तेमाल करता है। पहले से उपलब्ध **Amplify Hosting** में बिल्ड की सेटिंग्स `amplify.yml` में होती हैं। Gen 3 में आउटपुट फ़ोल्डर तय करने के लिए `deploy.output_directory` में उसका वास्तविक पथ दें। [Gen 3 और Amplify Hosting की तुलना](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html) · [Gen 3 कॉन्फ़िगरेशन संदर्भ](https://docs.aws.amazon.com/amplify/latest/userguide/yml-specification-syntax.html#config-ref-deploy)

## 3. होम पेज खुलता है, लेकिन `/settings` रीफ़्रेश करने पर 404 आता है

React Router से बनाए गए `/settings` रूट को ब्राउज़र ऐप लोड होने के बाद पहचानता है। ऐप के अंदर का लिंक खुल सकता है, लेकिन पता बार में सीधे `/settings` डालने या पेज रीफ़्रेश करने पर ब्राउज़र सर्वर से उसी पथ की माँग करता है। सर्वर पर संबंधित फ़ाइल न होने पर 404 आ सकता है।

अगर ऐप ब्राउज़र में रूटिंग करता है, तो `amplify.jsonc` के शीर्ष स्तर पर `"spa_fallback": "/index.html"` जोड़ें। नीचे `react-demo` की जगह कंसोल में दिया गया ऐप नाम लिखें।

```json
{
  "name": "react-demo",
  "deploy": {
    "install": "npm ci",
    "build": "npm run build",
    "output_directory": "dist"
  },
  "spa_fallback": "/index.html"
}
```

दोबारा डिप्लॉय करने के बाद **पता बार से सीधे `/settings` खोलें और रीफ़्रेश करें**। केवल होम पेज और ऐप के अंदर के लिंक जाँचने पर यह समस्या छूट सकती है। [AWS में SPA रूटिंग की सेटिंग](https://docs.aws.amazon.com/amplify/latest/userguide/redirects.html#redirects-example-spa)

## मुफ़्त प्लान से शुरू करने से पहले क्या जाँचें

8 दिसंबर 2026 को Gen 3 के **Basic** प्लान की कीमत **0 अमेरिकी डॉलर प्रति माह** है। बिल्ड और कंप्यूट, डेटा ट्रांसफ़र तथा CDN अनुरोधों की उपयोग सीमाएँ हैं। Basic में डेटा ट्रांसफ़र या CDN अनुरोधों की सीमा पार होने पर Amplify साइट को तब तक उपलब्ध नहीं कराता, जब तक कोटा रीसेट न हो या आप प्लान अपग्रेड न करें। S3, Route 53 और CloudWatch Logs जैसी जुड़ी सेवाओं के अलग शुल्क लग सकते हैं। निजी डेमो से आगे इसे इस्तेमाल करने से पहले मासिक कीमत के साथ यह भी जाँचें कि **सीमा तक पहुँचने का डिप्लॉयमेंट और साइट तक पहुँच पर क्या असर होगा**। [Amplify की कीमतें](https://aws.amazon.com/amplify/pricing/) · [उपयोग सीमाएँ और उन्हें पार करने का असर](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html)

---

*मैंने AWS के आधिकारिक दस्तावेज़ों से जानकारी मिलाई और Node.js 24.13.0 तथा Vite 8.4.1 से एक React उदाहरण ऐप को लोकल मशीन पर बिल्ड किया। किसी AWS खाते में कंसोल से डिप्लॉयमेंट या GitHub पर पुश से शुरू होने वाला दोबारा डिप्लॉयमेंट नहीं चलाया गया।*
