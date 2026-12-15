---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "स्थानीय LLM, भाग 2 · Magnitude MoE को GPU मेमोरी, RAM और SSD पर कैसे बाँटता है",
  "description": "एक छोटे उदाहरण से एक्सपर्ट प्लेसमेंट और प्रीफ़ेचिंग समझें, फिर Magnitude पर स्थानीय इन्फ़रेंस जाँचें। जानें कि Ollama से तुलना किन स्थितियों में सही है और SSD स्ट्रीमिंग की क्या सीमाएँ हैं।",
  "categories": [
    "util"
  ],
  "tags": [
    "llm",
    "local-ai",
    "magnitude",
    "moe",
    "ollama"
  ],
  "sourcePath": "src/content/posts/en/2026-12-15-magnitude-moe-inference.md",
  "sourceSha256": "7724bc43823f3f602ad10b1b5304f9417df70e6a7a2d88c09f5cd362b29f4050",
  "draftSha256": "3fc70aa01f518ffb34f82eade0b88ffcca32757c3e44b00dd71dbc9382b06e79",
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

समर्थित स्पार्स MoE मॉडल चलाते समय Magnitude अक्सर इस्तेमाल होने वाले वेट तेज़ मेमोरी में रखता है और ज़रूरी एक्सपर्ट वेट RAM या SSD से लाता है। जब पूरा मॉडल GPU में नहीं समाता, तो यह एक विकल्प है, बशर्ते रनटाइम हर टोकन के लिए सही वेट समय पर ला सके। [Ollama के परिचय](/en/posts/2026-11-05-local-llm-at-home/) और [llmfit से मॉडल का चयन](/en/posts/2026-12-15-llmfit-local-model-selection/) के बाद, इस लेख में मॉडल के आकार और वास्तविक प्लेसमेंट का अंतर देखते हैं। [Magnitude की रिपॉज़िटरी](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## राउटर के चुने हुए एक्सपर्ट कहाँ से आते हैं?

मिश्रित एक्सपर्ट (Mixture of Experts, MoE) लेयर में एक जैसी भूमिका वाले कई एक्सपर्ट नेटवर्क होते हैं। राउटर लेयर में आ रहे टोकन का निरूपण देखकर तय करता है कि किन एक्सपर्ट को चलाना है। कुल पैरामीटर में सभी एक्सपर्ट शामिल हैं, जबकि एक टोकन को प्रोसेस करने के लिए सक्रिय एक्सपर्ट और मॉडल की साझा गणना इस्तेमाल होती है। अगले टोकन को किन एक्सपर्ट की ज़रूरत होगी, यह इनपुट और लेयर पर निर्भर करता है।

मान लें कि GPU अलग है। Magnitude के स्तरवार प्लेसमेंट के विवरण के अनुसार साझा लेयर और सबसे ज़्यादा इस्तेमाल होने वाले एक्सपर्ट VRAM में रहते हैं। अगले सबसे ज़्यादा इस्तेमाल होने वाले एक्सपर्ट सिस्टम RAM में रखे जाते हैं। बाकी वेट SSD पर रहते हैं। प्रीफ़ेचिंग अनुमान लगाकर डेटा पहले मँगाती है ताकि ट्रांसफ़र और गणना साथ चल सकें। VRAM के वेट का तुरंत उपयोग हो सकता है और RAM में मौजूद वेट GPU को भेजे जा सकते हैं। दोनों स्तरों पर वेट न मिलने पर स्टोरेज पढ़ना पड़ सकता है। Apple Silicon पर CPU और GPU साझा मेमोरी पूल का इस्तेमाल करते हैं। इसलिए अलग GPU वाले सिस्टम के दो भौतिक मेमोरी पूल सीधे उस पर लागू नहीं होते। [स्तरवार प्लेसमेंट](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![हर चुने गए एक्सपर्ट को GPU मेमोरी, RAM और SSD में क्रम से खोजें, ज़रूरत पर GPU कैश बदलें और हर स्रोत की गिनती दिखाएँ](/assets/diagrams/technical/hi-2026-12-15-magnitude-moe-inference.svg)

### मॉडल के बिना कैश हिट और SSD एक्सेस दोहराएँ

इस Python 3 उदाहरण में GPU कैश में दो एक्सपर्ट ब्लॉक की जगह है। हर टोकन के लिए पहले से चुना गया एक एक्सपर्ट प्रोसेस होता है। RAM में B, SSD पर A, B और C हैं, और GPU पर शुरुआत में A है। GPU पर एक्सपर्ट न मिलने पर उदाहरण उसका स्रोत दर्ज करता है और उसे GPU कैश में जोड़ता है। ज़रूरत होने पर वह सबसे लंबे समय से इस्तेमाल न हुई एंट्री हटाता है। इसमें राउटर, RAM कैश के अपडेट, गणना के साथ चलने वाले ट्रांसफ़र और प्रीफ़ेचिंग शामिल नहीं हैं। यह वास्तव में SSD से वेट पढ़े बिना सभी शाखाओं को आज़माता है।

```python
from collections import Counter, OrderedDict

gpu = OrderedDict.fromkeys(["A"])
ram = {"B"}
ssd = {"A", "B", "C"}
counts = Counter()

for expert in ("A", "B", "C", "B", "A"):
    if expert in gpu:
        source = "gpu"
    elif expert in ram:
        source = "ram"
    elif expert in ssd:
        source = "ssd"
    else:
        raise KeyError(expert)

    gpu[expert] = None
    gpu.move_to_end(expert)
    if len(gpu) > 2:
        gpu.popitem(last=False)
    counts[source] += 1
    print(expert, source, ",".join(gpu))

print(dict(counts))
```

यह Python 3.13.0 का आउटपुट है।

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

आख़िरी A पहले अनुरोध में GPU पर था। C लोड करते समय उसे हटा दिया गया। इन्फ़रेंस के दौरान बार-बार कैश मिस होने पर GPU को इंतज़ार करना पड़ सकता है, अगर प्रीफ़ेचिंग उस कमी की भरपाई न कर पाए। SSD की लेटेंसी और बैंडविड्थ, GPU इंटरकनेक्ट की बैंडविड्थ और मेमोरी की उपलब्ध जगह मायने रखती है। रनटाइम को सक्रिय एक्सपर्ट, साझा वेट, रनटाइम बफ़र और संदर्भ की स्थिति के लिए भी काम करने की जगह चाहिए। ये गिनतियाँ किसी खास इनपुट पर सिमुलेशन का आउटपुट हैं। ये इंजन के वास्तविक SSD रीड या थ्रूपुट की माप नहीं हैं।

## समर्थित परिवेश की जाँच करें और छोटा मॉडल आज़माएँ

Magnitude CLI `0.3.33` 15 दिसंबर 2026 (UTC) को जारी हुआ था। इसके कम्पैटिबिलिटी दस्तावेज़ में Apple Silicon पर macOS 15 या नया और Metal, Linux और Windows पर NVIDIA Ampere (कंप्यूट क्षमता 8.0) या नया और उसके लिए उपयुक्त ड्राइवर के साथ CUDA, तथा डिवाइस की अतिरिक्त शर्तों के साथ Vulkan 1.3 का विवरण है। Intel Mac पर CPU पथ का उपयोग होता है। अगर किसी मशीन का GPU शर्तें पूरी नहीं करता, तो उस पर CPU पथ उपलब्ध हो सकता है। मॉडल फ़ैमिली और फ़ॉर्मैट का समर्थन अलग से जाँचें। [आधिकारिक रिलीज़](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [बैकएंड कम्पैटिबिलिटी](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

अगर CLI इंस्टॉल है और स्थानीय सेवा चल रही है, तो इन कमांड से पहचाना गया बैकएंड, डिवाइस, समर्थित मॉडल फ़ैमिली और इंस्टॉल किए गए मॉडल देखें। सेवा बंद हो तो अलग टर्मिनल में इंस्टॉल किए गए CLI से `magnitude serve` चलाएँ। `models show` में प्लेसमेंट और गति के आकलन दिखते हैं, जो मॉडल डाउनलोड करने से पहले भी उपलब्ध हो सकते हैं। वास्तविक जनरेशन की माप के साथ इन्हें दर्ज करते समय अनुमान के रूप में चिह्नित करें। [CLI संदर्भ](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

इंजन सच में टोकन जनरेट कर सकता है या नहीं, यह देखने के लिए छोटा डेंस मॉडल इस्तेमाल करें। ये कमांड मॉडल के लेखक की लगभग 229 MB की LFM2.5-350M Q4_K_M फ़ाइल को अस्थायी डायरेक्टरी में लाती हैं। इसके लिए POSIX शेल, curl, shasum और jq चाहिए। [आधिकारिक GGUF और SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

```sh
model_dir=$(mktemp -d)
gguf='LFM2.5-350M-Q4_K_M.gguf'
revision='657e078c94084481950a2d555a941481f715536b'
sha256='7e6f72643caafc9a68256686638c4d7916f2cec76d1df478d4c3ddcd95a6aed4'
(
  set -eu
  cd "$model_dir"
  curl -fsSL "https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/$revision/$gguf" -o "$gguf"
  printf '%s  %s\n' "$sha256" "$gguf" | shasum -a 256 -c
)
```

चेकसम सही मिलने पर अस्थायी डायरेक्टरी जोड़ें और सूची में उस GGUF की मॉडल ID ढूँढ़ें। स्कैन चल रहा हो तो उसके पूरा होने के बाद सूची फिर देखें।

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

प्लेसहोल्डर की जगह वही ID रखें, संदर्भ 4,096 पर सेट करें और मॉडल लोड करें। अगर Magnitude अभी उसे ऑप्टिमाइज़ कर रहा है, तो मॉडल के तैयार होने तक इंतज़ार करें।

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

डिफ़ॉल्ट पोर्ट पर स्थानीय अनुरोध भेजें। अगर सेवा किसी और पोर्ट पर शुरू की है, तो URL में वह पोर्ट डालें। [Magnitude API एंडपॉइंट](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

```sh
payload=$(jq -n --arg model "$model_id" '{
  model: $model, messages: [{role: "user", content: "Name three colors."}],
  max_tokens: 32, temperature: 0, stream: false
}')
curl --noproxy '*' -fsS --max-time 120 \
  http://127.0.0.1:10100/inference/v1/chat/completions \
  -H 'Content-Type: application/json' -d "$payload" |
  jq -e 'select((.choices[0].message.content // "") | length > 0) |
    {finish_reason: .choices[0].finish_reason, text: .choices[0].message.content, usage}'
```

रिलीज़ के CLI और इंजन को Apple M2, 16 GB साझा मेमोरी और macOS arm64 वाले सिस्टम पर अस्थायी डायरेक्टरी से चलाया गया। Magnitude ने Metal पहचाना। अनुरोध में 13 प्रॉम्प्ट टोकन और 32 जनरेट किए गए टोकन रिपोर्ट हुए और वह `length` की सीमा पर रुका। यह डेंस मॉडल है, इसलिए यह अनुरोध SSD से MoE एक्सपर्ट की स्ट्रीमिंग की पुष्टि नहीं कर सकता। पूरा होने पर `magnitude models stop "$model_id"` से मॉडल अनलोड और `magnitude models folders remove "$model_dir"` से फ़ोल्डर का रजिस्ट्रेशन हटा सकते हैं।

## Ollama से तुलना कब सही है

गति की तुलना तभी करें जब दोनों इंजन **एक ही GGUF फ़ाइल** चला सकते हों। मॉडल का नाम एक होने पर भी क्वांटाइज़ की गई फ़ाइल का SHA-256, टोकनाइज़र या इंजन का चैट टेम्पलेट अलग हो सकता है। उसी फ़ाइल को Ollama में इंपोर्ट करने के लिए Modelfile के `FROM` में उसका स्थानीय पथ दें। Magnitude में उसी फ़ाइल का फ़ोल्डर जोड़ें। जहाँ इंजन ये जानकारी देते हों, वहाँ वास्तविक संदर्भ, इनपुट टोकन की संख्या, जनरेशन की सीमा, सैंपलिंग सेटिंग, ड्राफ़्ट जनरेटर की स्थिति और GPU प्लेसमेंट दर्ज करें। अगर प्लेसमेंट की रणनीति जाँचना लक्ष्य है, तो बाकी स्थितियाँ एक जैसी रखें और परिणाम में दोनों प्लेसमेंट लिखें। [Ollama में GGUF इंपोर्ट करना](https://docs.ollama.com/import), [Magnitude CLI संदर्भ](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

वॉर्म-अप की स्थिति, प्रॉम्प्ट कैश के दोबारा उपयोग और समवर्ती अनुरोधों को एक जैसा रखें और हर माप उसी तरह दोहराएँ। कुल अनुरोध समय में शुरू और खत्म होने के एक जैसे बिंदु इस्तेमाल करें। पहले टोकन तक का समय मापने के लिए स्ट्रीमिंग चालू रखें और पहला जनरेट हुआ टोकन आने का समय दर्ज करें। Ollama का `eval_duration` डिकोडिंग का समय है। उसकी सीधी तुलना Magnitude के अनुमान या पूरे HTTP समय से नहीं की जा सकती। किसी चरण के थ्रूपुट की तुलना तभी करें जब दोनों इंजन में उसी चरण को अलग से माप सकें। इस लेख के लिए Ollama के साथ समान शर्तों पर तुलना या SSD स्ट्रीमिंग का मापन नहीं किया गया। [Ollama Generate API](https://docs.ollama.com/api/generate), [Magnitude API](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
