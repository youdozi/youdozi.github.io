---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "routeSlug": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "kind": "post",
  "title": "Astro की गुणवत्ता जाँच: सफल PR अपने आप डिप्लॉय क्यों नहीं होता?",
  "description": "Astro की जाँच और GitHub Pages पर प्रकाशन की शर्तें अलग हैं। मॉडल के 24 मामलों और छह जानबूझकर किए गए बदलावों से कमिट रेफ़, बिल्ड की सफलता और डिप्लॉय की शर्तें जाँचें।",
  "categories": [
    "blog",
    "automation"
  ],
  "tags": [
    "astro",
    "github-actions",
    "github-pages",
    "quality-gates",
    "testing"
  ],
  "sourcePath": "src/content/posts/en/2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.md",
  "sourceSha256": "89fe7ec5cdd3938796400b66e5bf593e4cc4b11e6792726be8e40044ef6ddf73",
  "draftSha256": "998634b7a051ecfab2fef69492fd775358074c868fd96c59b59b3cae077c5fb1",
  "manifestPath": ".pipeline/technical-translations/batch-141/manifest.json",
  "manifestSha256": "7460549e5e5c9450aca6cb74ee2a3a4bafcad5c1eb1220ba39542d3e1e4375d7",
  "publishedAt": "2026-11-27T11:07:35.795Z",
  "updatedAt": "2026-11-27T11:07:35.795Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 217,
    "approvedAt": "2026-11-27T11:07:35.795Z",
    "basis": "The owner authorized publication of the five Hindi editions in item 141. Translation and diagram review was performed by the translator. The editorial revision and updated hashes are submitted for review in the Pages build reuse PR."
  }
}
---

PR का बिल्ड सफल होने का अर्थ है कि उसके लिए तय जाँचें पास हुईं। इस साइट पर प्रस्तावित बदलाव को प्रोडक्शन में प्रकाशित करने के लिए `main` रेफ़, अनुमत इवेंट और उस बिल्ड की सफलता भी ज़रूरी है जिस पर डिप्लॉय निर्भर है। शर्तें पूरी करने वाले `main` पुश में साइट सफल PR रन में जाँची गई स्टैटिक फ़ाइलें दोबारा इस्तेमाल कर सकती है।

**पुराना Jekyll अभ्यास।** Jekyll सेटअप में `proof-html` और `bundler-audit` चलते थे। मौजूदा Astro सेटअप में जाँच के लिए `site-checks.yml` और Pages पर डिप्लॉय करने के लिए `site-quality-gates.yml` है। Ruby की जाँच पुराने टूल पर लागू होती है। इससे साइट बनाने वाली npm निर्भरताओं का ऑडिट नहीं होता।

## जाँच और डिप्लॉय की शर्तें

![प्रस्तावित कमिट जाँचें, main रेफ़ और इवेंट की शर्त लगाएँ और जाँचा हुआ आर्टिफ़ैक्ट डिप्लॉय करें](/assets/diagrams/technical/hi-2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.svg)

[साइट का वर्कफ़्लो](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml) साझा जाँच को `${{ github.sha }}` देता है। [दोबारा इस्तेमाल होने वाला वर्कफ़्लो](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml) उसी इनपुट रेफ़ को चेकआउट करता है। उसमें एक बिल्ड जॉब है और रिपॉज़िटरी की सामग्री केवल पढ़ने की अनुमति है। कॉल करने वाला वर्कफ़्लो चालू न करे तो Pages आर्टिफ़ैक्ट का विकल्प false रहता है। GitHub का [`workflow_call` दस्तावेज़](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) इस इंटरफ़ेस को समझाता है।

हर जाँच अलग तरह की विफलता पकड़ती है।

| जाँच | इससे क्या पता चलता है |
| --- | --- |
| Python और Node टेस्ट | सामग्री संग्रह, भाषा, प्रकाशन और रेंडरिंग के जाँचे गए नियम |
| लेखों से निकाले गए उदाहरण | दर्ज टूलचेन पर उदाहरणों के चुने गए मामलों का परिणाम |
| `npm run check` | सामग्री के नियम और Astro के टाइप व स्कीमा की जाँच |
| `npm run build` | स्टैटिक आउटपुट, आंतरिक लिंक, चित्र, एंकर और माइग्रेशन का कवरेज |

आंतरिक लिंक जाँचने से बाहरी URL की उपलब्धता सिद्ध नहीं होती। एक उदाहरण सफल होने से प्रोडक्शन का हर व्यवहार नहीं जाँचा जाता, और सही संरचना वाले लेख में भी कोई दावा बिना आधार के हो सकता है। चालू वर्कफ़्लो npm की सभी निर्भरताओं की कमज़ोरियों का सामान्य ऑडिट भी नहीं करता।

## GitHub Pages PR के बिल्ड को कब दोबारा इस्तेमाल करता है

नया बिल्ड जाँच पास कर ले तो वर्कफ़्लो `dist` को दो Actions आर्टिफ़ैक्ट में सहेजता है। `site-build-output` में छिपी फ़ाइलों समेत साइट की बनी हुई फ़ाइलें होती हैं। `site-build-evidence` में रिपॉज़िटरी, रन का ID और कोशिश की संख्या, चेकआउट किया गया कमिट, Git ट्री ID और साइट का डाइजेस्ट दर्ज होते हैं। ऊपर का चित्र और नीचे का JavaScript उदाहरण डिप्लॉय की शर्तें दिखाते हैं। दोबारा इस्तेमाल का फ़ैसला [साझा वर्कफ़्लो](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml) और [आर्टिफ़ैक्ट जाँचने वाली स्क्रिप्ट](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py) करते हैं।

**उपयुक्त रन ढूँढना।** चेकआउट के बाद वर्कफ़्लो तभी खोजता है जब `main` पर पुश हो और Pages आर्टिफ़ैक्ट माँगा गया हो। वह चेकआउट किए गए कमिट से जुड़े PR देखता है। PR का `main` में मर्ज होना, दोनों ब्रांच का इसी रिपॉज़िटरी में होना और `merge_commit_sha` का चेकआउट के SHA से मिलना ज़रूरी है। वह `pull_request` इवेंट वाले `site-quality-gates.yml` के अधिकतम 20 सफल रन देखता है जिनका `head_sha` PR के मौजूदा `head.sha` से मिलता है। वह पहला ऐसा रन चुनता है जिसमें दोनों नामों का एक-एक आर्टिफ़ैक्ट वैध हो और जिसका सबूत अगली जाँच पास करे।

**साइट डाउनलोड करने से पहले सबूत जाँचना।** स्क्रिप्ट सबूत के आर्काइव का आकार जाँचती है और उसका SHA-256 GitHub के दिए डाइजेस्ट से मिलाती है। आर्काइव में एक ही JSON फ़ाइल होनी चाहिए और उसके आकार की भी सीमा है। स्क्रिप्ट स्कीमा, रिपॉज़िटरी, रन ID और कोशिश की संख्या, वर्कफ़्लो का पाथ, इवेंट और सफलता जाँचती है। रन और उसकी सोर्स ब्रांच की रिपॉज़िटरी भी इसी रिपॉज़िटरी की होनी चाहिए। फिर दर्ज ट्री ID को `HEAD^{tree}` से मिलाती है। यह ID Git में ट्रैक किए गए स्नैपशॉट को पहचानती है, जिसमें फ़ाइलों के पाथ, सामग्री और मोड शामिल हैं। PR ब्रांच की head SHA से रन ढूँढे जाते हैं। PR की जाँच GitHub के परीक्षण मर्ज कमिट पर चल सकती है। ट्री एक होने पर भी उसका SHA अंतिम कमिट से अलग हो सकता है। चेकआउट का कमिट SHA संदर्भ के लिए दर्ज होता है, और इस तुलना में ट्री ID इस्तेमाल होती है। इस चरण में साइट डाइजेस्ट का फ़ॉर्मैट जाँचा जाता है।

**डाउनलोड की गई साइट जाँचना या नया बिल्ड करना।** योग्य सबूत न मिले, या उसे खोजने या जाँचने में ऐसी त्रुटि आए जिसे स्क्रिप्ट सँभालती है, तो वर्कफ़्लो नया बिल्ड और तय जाँचें चलाता है। `main` पर मैन्युअल रन सीधे इसी रास्ते से जाता है। रन चुने जाने पर वर्कफ़्लो `site-build-output` डाउनलोड करता है, ट्री फिर से जाँचता है और क्रम में रखे फ़ाइल पाथ और उनके SHA-256 से साइट डाइजेस्ट दोबारा बनाता है। इसमें छिपी फ़ाइलें भी शामिल हैं। स्क्रिप्ट इस डाइजेस्ट को सबूत में दर्ज डाइजेस्ट से मिलाती है। स्क्रिप्ट सिंबॉलिक लिंक, रिपॉज़िटरी की मेटाडेटा फ़ाइलें, खाली साइट या `index.html` के बिना बनी साइट को अस्वीकार करती है। यहाँ डाउनलोड या जाँच विफल हो तो जॉब विफल होता है और डिप्लॉय रुक जाता है। चुना गया रास्ता सफल हो तो वर्कफ़्लो बने हुए `dist` को Pages के लिए पैकेज करता है। [स्क्रिप्ट की जाँचें](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py) रन की पात्रता, सबूत में बेमेल जानकारी और फ़ाइल हैश में बदलाव की परख करती हैं।

**PR #255 में देखा गया।** [PR रन](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259) ने GitHub के परीक्षण मर्ज कमिट को चेकआउट करके साइट बनाई और सबूत सहेजा। डिप्लॉय जॉब छोड़ दिया गया। [main पर पुश के रन](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879) ने उस PR रन को चुना, साइट डाउनलोड करके जाँची, नया बिल्ड छोड़ा और Pages डिप्लॉय जॉब पूरा किया। नीचे के रीड-ओनली कमांड के लिए प्रमाणित GitHub CLI चाहिए। पहले कॉलम में दो अलग कमिट SHA दिखे और दूसरे में एक ही ट्री ID `669e716061122e3a8c2ea50cad00816be60a2216` दिखी। कमांड इन दोनों रन का Git मेटाडेटा मिलाते हैं। आर्टिफ़ैक्ट की जाँच और डिप्लॉय का रिकॉर्ड Actions लॉग में है।

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## डिप्लॉय के चुने हुए नियमों की जाँच दोहराएँ

Node 24 के साथ इस रिपॉज़िटरी के चेकआउट में `npm ci` चलाएँ। नीचे की पूरी फ़ाइल रिपॉज़िटरी के मूल में `deploy-contract.mjs` नाम से सहेजें और यह कमांड चलाएँ।

```sh
node deploy-contract.mjs
```

स्क्रिप्ट पहले वास्तविक YAML मान जाँचती है, फिर इनपुट के 24 संयोजनों पर तय डिप्लॉय शर्त का मॉडल चलाती है। जानबूझकर बदले गए छह वर्कफ़्लो ऑब्जेक्ट में से हर एक को नियम की जाँच में विफल होना चाहिए। स्क्रिप्ट न तो डिप्लॉय करती है, न नेटवर्क कॉल करती है।

### `deploy-contract.mjs`

```javascript
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';

const read = file => YAML.parse(readFileSync(`.github/workflows/${file}`, 'utf8'));
const site = read('site-quality-gates.yml');
const checks = read('site-checks.yml');
const condition = "github.ref == 'refs/heads/main' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch')";
function verify(site, checks) {
    assert.equal(site.jobs.deploy.if, condition);
    assert.equal(site.jobs.deploy.needs, 'build');
    assert.equal(site.jobs.build.with.ref, '${{ github.sha }}');
    assert.equal(site.jobs.build.with.pages_artifact, '${{ ' + condition + ' }}');
    assert.deepEqual(Object.keys(checks.jobs), ['build']);
    assert.deepEqual(checks.permissions, { contents: 'read' });
    assert.equal(checks.on.workflow_call.inputs.pages_artifact.default, false);
    assert.equal(checks.jobs.build.steps[0].with.ref, '${{ inputs.ref }}');
    assert.ok(site.jobs.deploy.steps.some(step => step.uses === 'actions/deploy-pages@v4'));
}
verify(site, checks);

// A model of this fixed condition and successful dependency, not the Actions engine.
function allowed(ref, event, build) {
    return build === 'success' && ref === 'refs/heads/main' &&
        (event === 'push' || event === 'workflow_dispatch');
}
const expected = new Set([
    'refs/heads/main|push|success',
    'refs/heads/main|workflow_dispatch|success',
]);
let cases = 0;
for (const ref of ['refs/heads/main', 'refs/heads/develop', 'refs/heads/content/example', 'refs/pull/42/merge']) {
    for (const event of ['push', 'workflow_dispatch', 'pull_request']) {
        for (const build of ['success', 'failure']) {
            assert.equal(allowed(ref, event, build), expected.has(`${ref}|${event}|${build}`));
            cases++;
        }
    }
}

const mutations = [
    (site, checks) => { site.jobs.deploy.if = "github.event_name == 'pull_request'"; },
    (site, checks) => { site.jobs.deploy.needs = []; },
    (site, checks) => { site.jobs.build.with.ref = 'main'; },
    (site, checks) => { checks.permissions.pages = 'write'; },
    (site, checks) => { checks.on.workflow_call.inputs.pages_artifact.default = true; },
    (site, checks) => { checks.jobs.build.steps[0].with.ref = 'main'; },
];
for (const mutate of mutations) {
    const badSite = structuredClone(site), badChecks = structuredClone(checks);
    mutate(badSite, badChecks);
    assert.throws(() => verify(badSite, badChecks), assert.AssertionError);
}
console.log(`${cases} policy-model combinations and ${mutations.length} rejected workflow mutations passed.`);
```

जाँच में यह आउटपुट मिला।

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

मॉडल केवल `main` पर `push` या `workflow_dispatch` के सफल बिल्ड को अनुमति देता है। स्वयं शुरू की गई फ़ीचर ब्रांच सहित बाकी सभी संयोजन अस्वीकृत होते हैं। `pull_request` रन सामान्यतः पुल रिक्वेस्ट का मर्ज रेफ़ इस्तेमाल करता है, इसलिए उसका सफल होना इस साइट की डिप्लॉय शर्त पूरी नहीं करता। GitHub के दस्तावेज़ों में [जॉब की शर्तें](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions) और [निर्भर जॉब की सफलता के नियम](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs) दिए हैं।

मॉडल चुनी गई रेफ़ और इवेंट की शर्त तथा सफल बिल्ड की आवश्यकता जाँचता है। यह Actions एक्सप्रेशन इंटरप्रेटर नहीं है। यह सफलता और विफलता जाँचता है। इसमें रद्द किए गए रन, छोड़े गए पूर्ववर्ती जॉब, रनर शेड्यूलिंग, टोकन अनुमतियाँ, आर्टिफ़ैक्ट की उत्पत्ति या Pages डिप्लॉय का अनुकरण नहीं होता। नीति बदलने पर YAML की जाँच विफल होती है ताकि बदलाव की समीक्षा हो और पुराने मॉडल का परिणाम नई सेटिंग पर चुपचाप लागू न हो।

## प्रकाशित परिणाम की पुष्टि करें

प्रस्ताव स्वीकृत और मर्ज होने के बाद main के रन का कमिट, बिल्ड परिणाम और डिप्लॉय जॉब देखें। सफल PR रन में `deploy: skipped` अपेक्षित है। अकेले बिल्ड की सफलता प्रकाशन का प्रमाण नहीं है। Pages जॉब [Astro के Pages डिप्लॉय तरीके](https://docs.astro.build/en/guides/deploy/github/) के अनुसार जाँचा हुआ आर्टिफ़ैक्ट इस्तेमाल करता है।

डिप्लॉय जॉब सफल होने पर सार्वजनिक साइट की जाँच करें। सार्वजनिक लेख और उसके भाषा लिंक खोलें, फिर canonical URL, स्रोत की तारीखें और साइटमैप की प्रविष्टि जाँचें। IndexNow डिप्लॉय के बाद ऐसे चरणों में चलता है जिनकी विफलता सहन की जाती है। इसलिए Pages सफल होने पर भी IndexNow विफल हो सकता है। सूचना स्वीकार होना और साइटमैप में URL मिलना भी सर्च इंजन में इंडेक्स होने या इम्प्रेशन मिलने का प्रमाण नहीं है।

[प्रस्तावित सामग्री के वर्कफ़्लो का लेख](/hi/posts/2026-04-07-jekyll-github-actions-content-pipeline/) इससे पहले होने वाली Draft PR समीक्षा समझाता है। तकनीकी जाँच और प्रकाशन का निर्णय अलग ज़िम्मेदारियाँ हैं। दोनों के साथ लेख के दावों की जाँच भी ज़रूरी है।

[Pages पर प्रकाशित साइट की जाँच की गाइड](../2026-11-29-github-pages-live-check/) में सार्वजनिक साइट जाँचने के चरण दिए हैं।
