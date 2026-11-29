---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "hi",
  "translationKey": "2026-11-29-github-pages-live-check",
  "routeSlug": "2026-11-29-github-pages-live-check",
  "kind": "post",
  "title": "GitHub Pages पर डिप्लॉयमेंट के बाद कैसे जाँचें कि नई पोस्ट लाइव है",
  "description": "मर्ज कमिट से GitHub Pages का डिप्लॉयमेंट ढूँढें, फिर सार्वजनिक HTML में नई पोस्ट का शीर्षक और रेफ़रल लिंक जाँचें।",
  "categories": [
    "tips"
  ],
  "tags": [
    "github-pages",
    "deployment",
    "shell"
  ],
  "sourcePath": "src/content/posts/en/2026-11-29-github-pages-live-check.md",
  "sourceSha256": "cfb6072b656e432236d156f72c6d31539264e176757a550405fbe93a5b716231",
  "draftSha256": "8e7ff7de5fc6ecbc9737932665d362ffe9fea2c8faeaea8eeb07b0dc3369af81",
  "manifestPath": ".pipeline/technical-translations/batch-168/manifest.json",
  "manifestSha256": "11dcbd82e9071b6e8418c58141c3ed8960e8352c553eae9948c0c1befad5cb76",
  "publishedAt": "2026-11-29T03:25:05.646Z",
  "updatedAt": "2026-11-29T03:25:05.646Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 235,
    "approvedAt": "2026-11-29T03:25:05.646Z",
    "basis": "The owner explicitly requested publication of the approved GitHub Pages live verification draft, using the standard nine-language publishing workflow."
  }
}
---

PR का बिल्ड पास होने से पता चलता है कि साइट जनरेट की जा सकती है। यह जाँचने के लिए कि मर्ज की गई पोस्ट सार्वजनिक हो गई है, `main` का डिप्लॉयमेंट रन देखें और उस URL से नई पोस्ट सीधे प्राप्त करें जिसे पाठक खोलेंगे। शीर्षक और एक महत्वपूर्ण लिंक की जाँच से ऐसे मामले भी पकड़ में आते हैं जिनमें कोई दूसरा पेज HTTP 200 लौटाता है। [GitHub Pages के कस्टम वर्कफ़्लो का दस्तावेज़](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## मर्ज कमिट से डिप्लॉयमेंट रन ढूँढें

जब मैंने Spring Boot रोलबैक की पोस्ट प्रकाशित की, तो PR मर्ज करने के बाद GitHub Actions में मर्ज कमिट `8d2e3a9` से जुड़ा रन ढूँढा। उस रन में `build / build` और `deploy` दोनों सफल रहे। फिर मैंने कोरियाई और अंग्रेज़ी संस्करणों के सार्वजनिक URL अलग-अलग जाँचे। अगर कई रन दिखें, तो सही रन ढूँढने के लिए कमिट का इस्तेमाल करें। [डिप्लॉयमेंट का रिकॉर्ड](https://github.com/youdozi/youdozi.github.io/actions/runs/46211980470)

## सार्वजनिक HTML में शीर्षक और लिंक जाँचें

![पहले सार्वजनिक URL का HTTP स्टेटस जाँचें। फिर उसी URL से मिले HTML में शीर्षक और लिंक पढ़ें। दोनों अपेक्षित मानों से मेल खाएँ तो सफलता का संदेश दिखाई देता है।](/assets/diagrams/technical/hi-2026-11-29-github-pages-live-check.svg)

Bash में दोनों कमांड दिए गए क्रम में चलाएँ। पहली कमांड HTTP स्टेटस दिखाती है। दूसरी Python 3 की मदद से मिला हुआ HTML पढ़कर शीर्षक और लिंक जाँचती है।

पहले पोस्ट के URL का HTTP स्टेटस देखें। इस उदाहरण में `200` मिलना चाहिए।

```sh
post_url='https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/'
curl --silent --show-error --max-time 20 \
  --output /dev/null --write-out '%{http_code}\n' "$post_url"
```

फिर उसी URL से HTML लें और `<title>` और `<a href>` पढ़ें। मैंने जाँचा कि शीर्षक में “PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?” था और Gumroad लिंक का `utm_content` मान `spring-postgres-rollback-ko` था। अंग्रेज़ी संस्करण का अपेक्षित मान `spring-postgres-rollback-en` है। नीचे दी गई कमांड सिर्फ़ ब्लॉग पेज का अनुरोध करती है और बाहरी लिंक मिले हुए HTML से पढ़ती है। [जाँच में इस्तेमाल की गई सार्वजनिक पोस्ट](https://youdozi.github.io/ko/posts/2026-11-29-spring-postgres-rollback/)

```sh
set -o pipefail
curl --fail --silent --show-error --max-time 20 "$post_url" | python3 -c '
from html.parser import HTMLParser
from sys import stdin
from urllib.parse import parse_qs, urlsplit

class Post(HTMLParser):
    title = ""
    in_title = False
    expected_link = False

    def handle_starttag(self, tag, attrs):
        if tag == "title":
            self.in_title = True
        if tag == "a":
            link = urlsplit(dict(attrs).get("href") or "")
            if (link.hostname == "dozi3.gumroad.com"
                    and link.path == "/l/cldhfl"
                    and parse_qs(link.query).get("utm_content")
                    == ["spring-postgres-rollback-ko"]):
                self.expected_link = True

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, text):
        if self.in_title:
            self.title += text

post = Post()
post.feed(stdin.read())
if "PostgreSQL 스키마 변경 후 Spring Boot 앱을 롤백할 수 있을까?" not in post.title:
    raise SystemExit("Unexpected page title")
if not post.expected_link:
    raise SystemExit("Expected referral link missing")
print("Title and referral link OK")
'
```

सार्वजनिक कोरियाई संस्करण पर उदाहरण चलाने से `Title and referral link OK` दिखाई दिया। अगर डिप्लॉयमेंट सफल है, लेकिन पोस्ट का URL `404` लौटाता है, तो पहले भाषा का पथ और स्लग जाँचें। अगर `200` मिलता है लेकिन शीर्षक अलग है, तो रिस्पॉन्स बॉडी खोलकर देखें कि कौन-सी पोस्ट लौटी है।
