---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "स्थानीय LLM, भाग 1 · llmfit से अपने कंप्यूटर के लिए उपयुक्त मॉडल चुनें",
  "description": "llmfit से CPU, GPU और मेमोरी की जानकारी लें। क्वांटाइज़ेशन और संदर्भ की लंबाई बदलकर मेमोरी और गति के अनुमान की तुलना करें, फिर पहले से इंस्टॉल किए गए मॉडल पर जनरेशन की गति जाँचें।",
  "categories": [
    "util"
  ],
  "tags": [
    "llm",
    "local-ai",
    "llmfit",
    "ollama"
  ],
  "sourcePath": "src/content/posts/en/2026-12-15-llmfit-local-model-selection.md",
  "sourceSha256": "e1213fc1707e6b67c211f47e798b8ddbc35016dce2a9b8b3253d74a8a8ec44a0",
  "draftSha256": "45da3c51fceb2222805005b223b336066abbf778eb6905750f107492061b8fd4",
  "manifestPath": ".pipeline/technical-translations/batch-382/manifest.json",
  "manifestSha256": "1cd4669694c52074d64f9222693265ce9e06c63e89928365ab19df9df06afbe1",
  "publishedAt": "2026-12-15T21:40:29.409Z",
  "updatedAt": "2026-12-15T21:40:29.409Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 383,
    "approvedAt": "2026-12-15T21:40:29.409Z",
    "basis": "The owner requested all missing language editions of the published llmfit model selection and Magnitude MoE inference articles from PR #382. The delegated publication instruction covers only these two articles in Japanese, Simplified Chinese, German, French, Spanish, Russian and Hindi and their localized diagrams, pinned in PR #383."
  }
}
---

llmfit मॉडल डाउनलोड करने से पहले आपके कंप्यूटर के लिए उपयुक्त क्वांटाइज़ेशन और संदर्भ की लंबाई चुनने में मदद करता है। [Ollama के परिचय](/en/posts/2026-11-05-local-llm-at-home/) में एक मॉडल से नोट का सार निकाला गया था। यहाँ आप दो स्थितियों में उसी मॉडल की मेमोरी की ज़रूरत की तुलना कर सकते हैं। अगर वह Ollama में पहले से इंस्टॉल है, तो उसकी वास्तविक जनरेशन गति भी जाँच सकते हैं। अगले लेख में बताया गया है कि [Magnitude मॉडल को GPU मेमोरी, RAM और SSD के बीच कैसे बाँटता है](/en/posts/2026-12-15-magnitude-moe-inference/)।

## हार्डवेयर पहचानें और सुझाव के लिए इनपुट बदलें

llmfit `v1.1.26` का उपयोग करें, जो 14 दिसंबर 2026 (UTC) को जारी हुआ था। अपने ऑपरेटिंग सिस्टम और आर्किटेक्चर के लिए बाइनरी और चेकसम डाउनलोड करें, आर्काइव की पुष्टि करें और अपनी यूज़र डायरेक्टरी से एक्ज़िक्यूटेबल को PATH में जोड़ें। अभ्यास के लिए POSIX शेल और jq चाहिए। आधिकारिक दस्तावेज़ में Linux पर NVIDIA, AMD, Intel वगैरह की पहचान, Apple Silicon पर Metal और साझा मेमोरी की पहचान तथा Windows पर CPU, RAM और `nvidia-smi` से NVIDIA की पहचान का विवरण है। GPU की पहचान और रनटाइम का समर्थन अलग-अलग जाँचें। [आधिकारिक रिलीज़](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [प्लैटफ़ॉर्म समर्थन](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

CPU पर इन्फ़रेंस करने या गणना का कुछ हिस्सा उस पर भेजने में CPU कोर मायने रखते हैं। GPU की मेमोरी बैंडविड्थ तय करती है कि जनरेशन के दौरान हर टोकन के वेट कितनी तेज़ी से पढ़े जा सकते हैं। अलग GPU की अपनी VRAM होती है, जो सिस्टम RAM से अलग है। कुछ गणना CPU पर भेज सकते हैं या नहीं, यह मॉडल और रनटाइम पर निर्भर है। Apple Silicon पर CPU और GPU एक ही भौतिक मेमोरी साझा करते हैं। रिपोर्ट में 16 GB RAM और 16 GB GPU मेमोरी दिखने का मतलब एक ही साझा पूल है, जिसे ऑपरेटिंग सिस्टम और अन्य ऐप भी इस्तेमाल करते हैं। [स्कोर और अनुमान](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![CPU, GPU और मेमोरी पहचानने से लेकर बजट और संदर्भ बदलने, मॉडल के क्वांटाइज़ेशन की योजना बनाने और मॉडल इंस्टॉल होने पर डिकोडिंग मापने तक का क्रम](/assets/diagrams/technical/hi-2026-12-15-llmfit-local-model-selection.svg)

पहली कमांड पहचाने गए हार्डवेयर की जानकारी देती है। फिर मौजूदा सेटिंग, 62.5% RAM बजट और उसी बजट के साथ 16,384 की बढ़ी हुई संदर्भ सीमा पर सुझाव निकालें। साझा मेमोरी वाले सिस्टम पर `--ram-percent` GPU मेमोरी को भी सीमित करता है। अलग GPU पर `--memory-percent` पहचानी गई VRAM का प्रतिशत तय करता है। `--memory`, `--ram` और `--cpu-cores` से आप काल्पनिक मान दे सकते हैं। ये विकल्प अनुमान की इनपुट बदलते हैं। अगर हार्डवेयर की कोई रीडिंग अपेक्षा से अलग हो, तो सुझाव इस्तेमाल करने से पहले उसे जाँचें। [CLI विकल्प](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

```sh
llmfit --version
llmfit system --no-dashboard --no-cluster

fit() {
  llmfit fit --no-dashboard --no-cluster --json --codes --limit 3 "$@" |
    jq -e '.models[] | {name, best_quant, runtime, run_mode, fit_level,
      effective_context_length, utilization_pct, estimated_tps, measured_tps,
      estimate_confidence}'
}
fit --max-context 4096
fit --ram-percent 62.5 --max-context 4096
fit --ram-percent 62.5 --max-context 16384
fit --cpu-cores 4 --max-context 4096
fit --memory-percent 75 --max-context 4096
```

आखिरी दो कमांड शुरुआती सेटिंग के मुकाबले CPU कोर की संख्या और पहचानी गई GPU मेमोरी का बजट अलग-अलग बदलती हैं। अगर गणना वही GPU कर रहा है, तो CPU कोर की संख्या बदलने पर गति का अनुमान पहले जैसा रह सकता है। अलग GPU की VRAM सीमा को सिस्टम RAM से अलग देखें। साझा मेमोरी वाले सिस्टम के पूल को सीमित करने के लिए ऊपर वाला `--ram-percent` इस्तेमाल करें।

Apple M2, 16 GB साझा मेमोरी और macOS arm64 वाले सिस्टम पर सबसे ऊपर की पंक्ति `mlx-8bit` से `mlx-4bit` में बदली। संदर्भ सीमा बढ़ाने पर चुने गए मॉडल भी बदल गए। इस रन में **सुझाव की गणना** जाँची गई। `effective_context_length` उस पंक्ति में मेमोरी के अनुमान के लिए इस्तेमाल की गई संदर्भ लंबाई है, और `estimated_tps` एक सेकंड में जनरेट होने वाले टोकन का अनुमान है। अगर `measured_tps` में मान है, तो जाँचें कि यह आपके रन से आया है या उसी तरह के हार्डवेयर पर समुदाय की माप से। कुल स्कोर में मॉडल के फिट, गति और गुणवत्ता का योगदान है। इसलिए उसका क्रम सिर्फ़ जनरेशन गति के क्रम से अलग हो सकता है। [स्कोर और गति के आँकड़ों के स्रोत](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## क्वांटाइज़ेशन और संदर्भ अलग-अलग बदलें

`fit` अपने आप क्वांटाइज़ेशन चुनता है। मॉडल को वही रखकर हर सेटिंग का असर देखने के लिए `plan` का उपयोग करें। वेट का क्वांटाइज़ेशन मॉडल की जगह की ज़रूरत बदलता है। संदर्भ लंबा होने पर KV कैश बढ़ सकता है, जिसमें पिछले टोकन की कुंजियाँ और मान रखे जाते हैं। इस अभ्यास में KV कैश का फ़ॉर्मैट FP16 पर रखा गया है।

```sh
model='Qwen/Qwen3-4B-Instruct-2507'
for ctx in 4096 16384; do
  for quant in Q4_K_M Q8_0; do
    llmfit plan "$model" --context "$ctx" --quant "$quant" --kv-quant fp16 \
      --no-dashboard --no-cluster --json |
      jq -e '{context, quantization, disk_size_gb,
        gpu_min_gb: (.run_paths[] | select(.path == "gpu").minimum.vram_gb),
        estimated_tps: .current.estimated_tps}'
  done
done
```

| संदर्भ | वेट का क्वांटाइज़ेशन | वेट स्टोरेज का अनुमान (GB) | GPU पथ की न्यूनतम मेमोरी का अनुमान (GB) | डिकोडिंग गति का अनुमान (tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

तालिका में उसी M2 पर **llmfit के आउटपुट** के मान राउंड करके दिखाए गए हैं। लंबे संदर्भ पर वेट का स्टोरेज उतना ही रहा और GPU पथ के लिए मेमोरी का अनुमान बढ़ा। इन इनपुट पर डिकोडिंग का अनुमान वही रहा, जबकि वास्तविक डिकोडिंग गति और लंबा प्रॉम्प्ट प्रोसेस करने का समय बदल सकते हैं। तालिका का GPU पथ साझा मेमोरी इस्तेमाल करता है। मॉडल फ़ाइल का फ़ॉर्मैट, रनटाइम बफ़र और समवर्ती अनुरोध वास्तविक फ़ाइल आकार और आवंटन पर असर डाल सकते हैं। [plan आउटपुट के फ़ील्ड](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## इंस्टॉल किए गए मॉडल पर जनरेशन गति मापें

ये कमांड तभी चलाएँ जब Ollama सर्वर परिचय वाले लेख की केवल स्थानीय सेटिंग के साथ चल रहा हो और Q4_K_M टैग पहले से इंस्टॉल हो। अगर सटीक टैग और क्वांटाइज़ेशन नहीं मिलता, तो उदाहरण इन्फ़रेंस अनुरोध भेजने से पहले रुक जाता है। इसमें एक ही प्रॉम्प्ट है और केवल संदर्भ सेटिंग बदलती है। ऊपर के सुझाव और योजना के चरण मॉडल इंस्टॉल किए बिना भी चलते हैं। [स्थानीय मॉडल की सूची](https://docs.ollama.com/api/tags), [जनरेशन API और समय के फ़ील्ड](https://docs.ollama.com/api/generate)

```sh
(
  set -eu
  base='http://127.0.0.1:11434'
  model='qwen3:4b-instruct-2507-q4_K_M'
  curl --noproxy '*' -fsS "$base/api/tags" |
    jq -e --arg model "$model" '.models[] | select(.name == $model and
      .details.quantization_level == "Q4_K_M") | {name, digest}' || exit 1

  for ctx in 4096 16384; do
    for run in 1 2 3; do
      payload=$(jq -n --arg model "$model" --argjson ctx "$ctx" '{
        model: $model, prompt: "List five steps for organizing a bookshelf.",
        stream: false, keep_alive: 0,
        options: {num_ctx: $ctx, num_predict: 128, temperature: 0}
      }')
      curl --noproxy '*' -fsS --max-time 180 "$base/api/generate" \
        -H 'Content-Type: application/json' -d "$payload" |
        jq -e --argjson ctx "$ctx" --argjson run "$run" '
          select(.done == true and .eval_count > 0 and .eval_duration > 0) |
          {ctx: $ctx, run: $run, prompt_eval_count, eval_count, load_duration,
            decode_tps: (.eval_count * 1000000000 / .eval_duration)}'
    done
  done
)
```

`eval_duration` नैनोसेकंड में है। गणना की गई टोकन दर केवल डिकोडिंग चरण की है। मॉडल लोड करना और प्रॉम्प्ट प्रोसेस करना अलग चरण हैं। `keep_alive: 0` से मॉडल हर अनुरोध के बाद अनलोड हो जाता है, हालाँकि ऑपरेटिंग सिस्टम फ़ाइल को कैश में रख सकता है। हर स्थिति के तीनों रन और जनरेट हुए टोकन की संख्या दर्ज करें। अनुरोध के दौरान `ollama ps` में वास्तविक प्लेसमेंट और संदर्भ देखें। इतना छोटा प्रॉम्प्ट कॉन्फ़िगर की गई संदर्भ सीमा को जाँचता है। लंबे इनपुट का खर्च देखने के लिए दोनों स्थितियों में एक ही लंबा प्रॉम्प्ट भेजें और देखें कि इंजन ने वास्तव में कितने टोकन प्रोसेस किए। API अनुरोध और गणना को अस्थायी लूपबैक परीक्षण सर्वर पर आज़माया गया था। Ollama की वास्तविक इन्फ़रेंस गति नहीं मापी गई।
