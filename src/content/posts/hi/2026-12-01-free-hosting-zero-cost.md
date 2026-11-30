---
{
  "title": "हर महीने शून्य खर्च में वेबसाइट शुरू करें — GitHub Pages, Cloudflare और मुफ़्त डेटाबेस",
  "description": "ब्लॉग के लिए स्टैटिक होस्टिंग चुनें। डेटा सहेजने वाले ऐप के लिए Workers के साथ D1 या Neon की मुफ़्त सीमाएँ देखें और बैकअप की योजना बनाएँ।",
  "language": "hi",
  "translationKey": "2026-12-01-free-hosting-zero-cost",
  "routeSlug": "2026-12-01-free-hosting-zero-cost",
  "kind": "post",
  "publishedAt": "2026-12-01T00:14:59+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "deployment",
    "hosting",
    "postgresql"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "मुफ़्त सीमाएँ आधिकारिक दस्तावेज़ों और मूल्य सूचियों से जाँची गईं। सेव की पुष्टि वाला उदाहरण स्थानीय रूप से चलाया गया।",
  "reviewSources": [
    "https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages",
    "https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits",
    "https://developers.cloudflare.com/pages/platform/limits/",
    "https://developers.cloudflare.com/d1/",
    "https://developers.cloudflare.com/workers/platform/limits/",
    "https://developers.cloudflare.com/pages/functions/pricing/",
    "https://developers.cloudflare.com/d1/platform/pricing/",
    "https://developers.cloudflare.com/d1/platform/limits/",
    "https://neon.com/docs/introduction/plans",
    "https://neon.com/pricing",
    "https://developers.cloudflare.com/workers/configuration/secrets/",
    "https://developers.cloudflare.com/d1/best-practices/import-export-data/",
    "https://developers.cloudflare.com/pages/get-started/git-integration/"
  ]
}
---

निजी ब्लॉग, दस्तावेज़ों की साइट या पोर्टफ़ोलियो के लिए **GitHub Pages या Cloudflare Pages** में से एक काफ़ी है। नोट या बुकमार्क सहेजने हैं तो **Cloudflare Pages + Workers Free + D1 Free** पर विचार करें। अगर ऐप पहले से PostgreSQL इस्तेमाल करता है, तो **Cloudflare Pages + Workers Free + Neon Free** देखें।

होस्टिंग सेवा का दिया हुआ पता इस्तेमाल करने से डोमेन खरीदने का खर्च बचता है। मुफ़्त बिल्ड की सीमा पूरी होने पर अगली तैनाती में देरी हो सकती है। API या डेटाबेस की सीमा पूरी होने पर, पहले से ऑनलाइन ऐप में भी उपयोगकर्ता का डेटा सहेजना विफल हो सकता है।

| संयोजन | पहले क्या देखें |
| --- | --- |
| GitHub Pages या Cloudflare Pages | बिल्ड की संख्या और इस्तेमाल की शर्तें |
| Cloudflare Pages + Workers Free + D1 Free | रोज़ के API अनुरोध और पढ़ी या लिखी गई पंक्तियाँ |
| Cloudflare Pages + Workers Free + Neon Free | रोज़ के API अनुरोध तथा डेटाबेस के मासिक कंप्यूट और डेटा ट्रांसफ़र का उपयोग |

**प्लान की जानकारी 1 दिसंबर 2026 को जाँची गई।** नीचे दिए उपयोग के आँकड़े गणना के उदाहरण हैं। कोई नई क्लाउड तैनाती या लोड टेस्ट नहीं किया गया।

## 1. ब्लॉग और दस्तावेज़ों के लिए स्टैटिक होस्टिंग

Astro या Hugo के बिल्ड से बने HTML, CSS और JavaScript प्रकाशित करें। नया लेख Git में कमिट करें और साइट फिर से तैनात करें। इस व्यवस्था में अलग डेटाबेस की ज़रूरत नहीं है। होस्टिंग सेवा `username.github.io` या `project.pages.dev` जैसा पता देती है। Cloudflare Pages Free की बिल्ड सेवा हर महीने 500 बिल्ड की अनुमति देती है। [GitHub Pages का परिचय](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Cloudflare Pages की सीमाएँ](https://developers.cloudflare.com/pages/platform/limits/) · [Git इंटीग्रेशन से तैनाती](https://developers.cloudflare.com/pages/get-started/git-integration/)

GitHub Pages पर ऑनलाइन कारोबार चलाने या ई-कॉमर्स साइट होस्ट करने की अनुमति नहीं है। यह रोक उन साइटों पर भी लागू है जिनका मुख्य उद्देश्य व्यावसायिक लेनदेन में मदद करना या व्यावसायिक SaaS देना है। [GitHub Pages के इस्तेमाल की सीमाएँ](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 2. Workers और D1 में नोट सहेजें

Pages स्टैटिक इंटरफ़ेस देता है। Worker सूची पढ़ने के लिए `GET /api/notes` संभालता है और `POST /api/notes` से नोट SQLite पर आधारित D1 में सहेजता है। इंटरफ़ेस ऐसा रखें कि API ठप होने पर भी खुल सके। सूची न मिलने और नोट सहेजे जाने की पुष्टि न होने पर अलग संदेश दिखाएँ। [D1 का परिचय](https://developers.cloudflare.com/d1/)

Workers Free हर खाते को एक दिन में 1,00,000 अनुरोध देता है। Pages Functions के अनुरोध भी इसी सीमा में गिने जाते हैं। सीमा आधी रात UTC पर रीसेट होती है, यानी कोरिया में सुबह 9 बजे। सीमा पार करने वाला Worker त्रुटि `1027` लौटाता है। [Workers की सीमाएँ](https://developers.cloudflare.com/workers/platform/limits/) · [Pages Functions की कीमतें](https://developers.cloudflare.com/pages/functions/pricing/)

D1 Free में हर खाते के लिए रोज़ 50 लाख पंक्तियाँ पढ़ने और 1 लाख पंक्तियाँ लिखने की सीमा है। हर डेटाबेस में 500 MB और पूरे खाते में 5 GB स्टोरेज मिलता है। पढ़ने या लिखने की दैनिक सीमा पूरी होते ही D1 क्वेरी त्रुटि लौटाती हैं। स्टोरेज की सीमा पूरी होने पर नया डेटा जोड़ने से पहले जगह खाली करें। [D1 की कीमतें](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 की सीमाएँ](https://developers.cloudflare.com/d1/platform/limits/)

अगर सूची के लिए रोज़ 1,000 अनुरोध आते हैं और हर क्वेरी औसतन 5,000 पंक्तियाँ पढ़ती है, तो एक दिन में 50 लाख पंक्तियाँ पढ़ी जाएँगी। सिर्फ़ 20 पंक्तियाँ लौटाने वाली क्वेरी भी उनसे कहीं ज़्यादा पंक्तियाँ स्कैन कर सकती है। फ़िल्टर वाले कॉलम पर इंडेक्स बनाने से पहले और बाद में उसी क्वेरी का `meta.rows_read` देखें। इंडेक्स को अपडेट रखने के लिए होने वाली अतिरिक्त लिखाई `meta.rows_written` में देखें। [D1 के उपयोग के आँकड़े](https://developers.cloudflare.com/d1/platform/pricing/)

![HTTP 201 आने पर इंटरफ़ेस सेव की पुष्टि दिखाता है। दूसरा जवाब या नेटवर्क त्रुटि आने पर सेव की पुष्टि नहीं होती।](/assets/img/architecture/free-hosting-zero-cost-hi.svg)

यह उदाहरण दिखाता है कि इंटरफ़ेस सेव अनुरोध का जवाब कैसे संभालता है। इसमें माना गया है कि API डेटाबेस में सेव कमिट होने के बाद ही HTTP 201 लौटाती है। कोड को `save-note.mjs` में सहेजें और Node.js 24 पर `node save-note.mjs` चलाएँ। उदाहरण असली API की जगह HTTP 201, HTTP 503 और नेटवर्क त्रुटि का इस्तेमाल करता है।

```javascript
async function saveNote(text, request = fetch) {
  try {
    const response = await request('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return response.status === 201 ? 'saved' : 'unconfirmed';
  } catch {
    return 'unconfirmed';
  }
}

for (const status of [201, 503]) {
  console.log(await saveNote('Read the limits', async () => new Response(null, { status })));
}
console.log(await saveNote('Read the limits', async () => {
  throw new TypeError('Network error');
}));
```

स्थानीय रन में क्रम से `saved`, `unconfirmed`, `unconfirmed` मिले।

## 3. मौजूदा PostgreSQL के लिए Workers और Neon

मौजूदा PostgreSQL माइग्रेशन, क्वेरी और PostgreSQL की खास सुविधाएँ बनाए रखनी हों, तो डेटाबेस Neon पर रखें और Workers से कनेक्ट करें। कनेक्शन स्ट्रिंग को Worker के सीक्रेट में रखें। [Workers के सीक्रेट](https://developers.cloudflare.com/workers/configuration/secrets/)

Neon Free हर प्रोजेक्ट के लिए मासिक 100 CU-hours का कंप्यूट, 1 GB PostgreSQL स्टोरेज और मासिक 5 GB सार्वजनिक नेटवर्क ट्रांसफ़र देता है। पूरे खाते में PostgreSQL स्टोरेज की सीमा 20 GB है। प्रोजेक्ट का ट्रांसफ़र कोटा Postgres, Object Storage और Neon Functions के बीच साझा होता है। 0.25 CU पर 4 घंटे चलाने से 1 CU-hour खर्च होता है। 5 मिनट तक निष्क्रिय रहने पर कंप्यूट रुक जाता है। दोबारा सक्रिय होने पर पहले अनुरोध का जवाब आने में कितना समय लगता है, यह जाँचें। अगर कंप्यूट या ट्रांसफ़र की सीमा के चलते इंस्टेंस बंद हो जाए, तो `pg_dump` का कनेक्शन भी विफल हो सकता है। [Neon के प्लान और सीमाएँ](https://neon.com/docs/introduction/plans) · [Neon की कीमतें](https://neon.com/pricing)

## तैनाती से पहले जाँचें

- सेवा का दिया पता और चुना हुआ मुफ़्त प्लान जाँचें। अलग से इस्तेमाल हो रहे डोमेन, ईमेल और स्टोरेज की कीमतें भी देखें।
- Workers अनुरोधों की संख्या के साथ D1 में पढ़ी और लिखी गई पंक्तियाँ या Neon में कंप्यूट और ट्रांसफ़र मापें। सेव की पुष्टि होने पर ही सफलता दिखाएँ।
- सीमा तक पहुँचने से पहले D1 का डेटा `wrangler d1 export` से या PostgreSQL का डेटा `pg_dump` से निर्यात करें। बैकअप अलग वातावरण में बहाल करके टेबल और चुनिंदा क्वेरी जाँचें। वास्तविक उपयोग और स्वीकार्य डाउनटाइम के आधार पर तय करें कि कब माइग्रेट करना है या सशुल्क प्लान लेना है। [D1 से निर्यात और आयात](https://developers.cloudflare.com/d1/best-practices/import-export-data/) · [Neon से निर्यात की शर्तें](https://neon.com/docs/introduction/plans)

स्टैटिक होस्टिंग से शुरू करें। आगंतुकों को डेटा सहेजने की ज़रूरत होने पर API और डेटाबेस जोड़ें।

## संबंधित लेख

- [मुफ़्त तैनाती प्लेटफ़ॉर्म की तुलना](/hi/posts/2026-11-28-free-deployment-guide/)
- [Cloudflare Workers और Neon से नोट्स ऐप बनाएँ](/hi/posts/2026-11-28-cloudflare-workers-neon-notes/)
