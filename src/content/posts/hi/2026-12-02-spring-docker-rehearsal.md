---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "hi",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Docker से Linux डिप्लॉयमेंट का अभ्यास — Spring Boot इमेज बदलने से रोलबैक तक",
  "description": "Docker Desktop में डाइजेस्ट से Spring Boot इमेज बदलने और रोलबैक का अभ्यास करें, फिर अलग Linux VM पर systemd से स्टार्टअप जाँचें।",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "deployment",
    "rollback",
    "systemd"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "macOS ARM64 पर Compose कॉन्फ़िगरेशन और अनिवार्य वेरिएबल न मिलने की त्रुटि जाँची गई। Docker Engine और systemd के चरण अभ्यास के निर्देश हैं।",
  "reviewSources": [
    "https://docs.docker.com/desktop/features/networking/",
    "https://docs.docker.com/build/building/multi-platform/",
    "https://docs.docker.com/engine/network/port-publishing/",
    "https://distribution.github.io/distribution/about/deploying/",
    "https://docs.docker.com/reference/cli/docker/image/pull/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html"
  ],
  "updatedAt": "2026-12-02T00:51:50Z"
}
---

Docker Desktop की Linux VM में एक ही Compose प्रोजेक्ट में Spring Boot इमेज बदलने और वापस लाने का अभ्यास करें। लोकल रजिस्ट्री में पुश की गई दो इमेज के डाइजेस्ट इस्तेमाल करें। `0.9.0 → 1.0.0 → 0.9.0` के हर चरण में Actuator को `UP` और ऐप को ठीक वही रिलीज़ लौटानी चाहिए। दर्ज जाँच macOS ARM64 पर Compose कॉन्फ़िगरेशन तक सीमित थी। रीबूट के बाद स्टार्टअप अलग Linux VM में और वास्तविक TLS व बाहरी सेवाएँ स्टेजिंग में जाँचें। Java 21, Maven, Actuator और मल्टी-स्टेज Dockerfile के लिए देखें [Spring Boot डिप्लॉयमेंट के पिछले उदाहरण](/hi/posts/2026-12-01-spring-boot-docker-deploy/)

![दो रिलीज़ की इमेज बनाकर लोकल रजिस्ट्री में पुश करें। पुश से मिले डाइजेस्ट सहेजें, Compose pull और up चलाएँ, फिर हेल्थ और वर्ज़न जाँचें। इमेज बदलने के बाद पिछले डाइजेस्ट से यही क्रम दोहराएँ।](/assets/img/architecture/spring-docker-rehearsal-hi.svg)

चित्र के पहले तीन चरण हर रिलीज़ के लिए दोहराएँ। इमेज बदलने पर समस्या आए तो पहले सही चले डाइजेस्ट से वही जाँचें दोहराएँ। बदलाव सफल हो तब भी अंत में पुराने वर्ज़न पर लौटें, ताकि रिकवरी का अभ्यास हो सके।

## हर परिवेश में क्या जाँचें

| परिवेश | जाँच के बिंदु |
| --- | --- |
| Docker Desktop के अंदर Linux VM | Linux इमेज बिल्ड, पोर्ट पब्लिशिंग, लोकल रजिस्ट्री में पुश और पुल, Compose से इमेज बदलना और रोलबैक |
| अलग Linux VM | प्रोडक्शन CPU आर्किटेक्चर, systemd स्टार्टअप, फ़ाइल स्वामित्व और अनुमतियाँ, फ़ायरवॉल, प्रॉक्सी |
| स्टेजिंग | वास्तविक TLS और डोमेन, निजी रजिस्ट्री की अनुमतियाँ, बाहरी सेवाओं से कनेक्शन, प्रबंधित डेटाबेस |

Docker Desktop इंजन को Linux VM में चलाता है और होस्ट के पब्लिश किए गए पोर्ट का ट्रैफ़िक VM तक पहुँचाता है। प्रोडक्शन x86-64 पर चलता हो तो ARM64 Mac पर सफल बिल्ड के बाद भी `linux/amd64` इमेज और उस आर्किटेक्चर पर उसका स्टार्टअप अलग से जाँचें। [Docker Desktop नेटवर्किंग](https://docs.docker.com/desktop/features/networking/) · [मल्टी-प्लैटफ़ॉर्म बिल्ड](https://docs.docker.com/build/building/multi-platform/)

## ऐप के जवाब में रिलीज़ वर्ज़न लौटाएँ

पिछले लेख के `DeployDemoApplication` में `home()` बदलें। मौजूदा `GetMapping` इम्पोर्ट और Actuator कॉन्फ़िगरेशन का इस्तेमाल करें।

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Dockerfile के रनटाइम स्टेज में आखिरी `FROM` के बाद ये दो लाइनें जोड़ें। बिल्ड के समय दी गई वैल्यू कंटेनर का एनवायरनमेंट वेरिएबल बनती है।

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## दो वर्ज़न लोकल रजिस्ट्री में पुश करें

Bash, Docker CLI और Compose, `curl` और `jq` चाहिए। प्रोजेक्ट के रूट से कमांड ब्लॉक क्रम से चलाएँ। सुनिश्चित करें कि मौजूदा context इसी मशीन के Docker Desktop को इंगित करता है, इंजन से संपर्क हो सकता है, और पोर्ट `5500` व `18080` के साथ रजिस्ट्री और Compose प्रोजेक्ट के नाम खाली हैं। इस HTTP रजिस्ट्री में केवल अपनी टेस्ट इमेज पुश करें।

```bash
(
  set -e
  docker context show
  docker info --format '{{.OSType}}/{{.Architecture}}'
  docker run -d --name spring-rehearsal-registry \
    -p 127.0.0.1:5500:5000 registry:3
  curl -fsS --retry 10 --retry-delay 1 --retry-connrefused \
    --retry-max-time 15 --max-time 2 http://127.0.0.1:5500/v2/
)
```

Docker Engine के 28.0.0 से पुराने वर्ज़न में उसी L2 नेटवर्क के होस्ट localhost पर पब्लिश किए गए पोर्ट तक पहुँच सकते हैं। इन वर्ज़न पर भरोसेमंद, अलग नेटवर्क में अभ्यास करें। वास्तविक रजिस्ट्री पर TLS और ऐक्सेस कंट्रोल लगाएँ। [Docker पोर्ट पब्लिशिंग](https://docs.docker.com/engine/network/port-publishing/) · [CNCF Distribution रजिस्ट्री डिप्लॉय करें](https://distribution.github.io/distribution/about/deploying/)

पुश आउटपुट से संबंधित टैग का डाइजेस्ट निकालें और जाँचें कि `sha256:` के बाद ठीक 64 लोअरकेस हेक्साडेसिमल अंक हैं। बिल्ड, पुश या डाइजेस्ट जाँच विफल होने पर ब्लॉक रुक जाता है। हर रिलीज़ फ़ाइल में `APP_IMAGE` का फ़ॉर्मैट `repo@sha256:…` है। [डाइजेस्ट से इमेज पुल करें](https://docs.docker.com/reference/cli/docker/image/pull/)

```bash
(
  set -euo pipefail
  repo=127.0.0.1:5500/spring-app

  for release in 0.9.0 1.0.0; do
    tag="$repo:$release"
    docker build --build-arg "APP_RELEASE=$release" -t "$tag" .
    push_output=$(docker push "$tag")
    printf '%s\n' "$push_output"

    digest=$(printf '%s\n' "$push_output" |
      awk -v tag="$release:" '$1 == tag && $2 == "digest:" {print $3}')
    if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
      printf 'Missing or invalid push digest for %s\n' "$tag" >&2
      exit 1
    fi
    printf 'APP_IMAGE=%s@%s\n' "$repo" "$digest" > "release-$release.env"
  done
)
```

## उसी Compose प्रोजेक्ट में इमेज बदलें और रोलबैक करें

प्रोजेक्ट के रूट में `compose.yaml` सहेजें। `APP_IMAGE` अनिवार्य है और ऐप का पोर्ट होस्ट पर `127.0.0.1:18080` पर पब्लिश होता है।

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

इस Bash ब्लॉक को उसी डायरेक्टरी में चलाएँ। यह पहले से मिला `APP_IMAGE` हटाता है, ताकि हर `--env-file` से वैल्यू ली जाए, और हर बार `config --images` से इमेज रेफ़रेंस दिखाता है। यह सफल `pull app` के बाद `up` चलाता है। किसी ब्लॉक के विफल होने पर अगले ब्लॉक से पहले कारण की जाँच करें। [Compose में वेरिएबल की प्राथमिकता](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

स्टार्टअप के बाद 30 सेकंड तक जाँच शुरू की जा सकती है। हर HTTP अनुरोध की अधिकतम अवधि दो सेकंड है। पास होने के लिए `/actuator/health` का `status` `UP` होना चाहिए और `/` की रिस्पॉन्स बॉडी वर्ज़न स्ट्रिंग से ठीक मेल खानी चाहिए। `up` या जवाब की जाँच विफल होने पर ऐप के लॉग दिखते हैं। नया वर्ज़न विफल हो तो ब्लॉक पुराने वर्ज़न को बहाल करने की कोशिश करता है और विफलता स्टेटस के साथ खत्म होता है।

```bash
(
  set -euo pipefail
  unset APP_IMAGE
  base=http://127.0.0.1:18080

  deploy() {
    local release=$1
    local -a compose=(docker compose -p spring-rehearsal
      --env-file "release-$release.env")
    local deadline

    "${compose[@]}" config --images || return 1
    "${compose[@]}" pull app || return 1
    if ! "${compose[@]}" up -d --no-build --pull never app; then
      "${compose[@]}" logs --tail=100 app
      return 1
    fi

    deadline=$((SECONDS + 30))
    while (( SECONDS < deadline )); do
      if curl -fs --max-time 2 "$base/actuator/health" |
          jq -e '.status == "UP"' >/dev/null &&
         curl -fs --max-time 2 "$base/" |
          jq -eRs --arg release "$release" '. == $release' >/dev/null; then
        printf '%s\n' "$release"
        return 0
      fi
      sleep 1
    done
    printf 'Health or release check failed for %s\n' "$release" >&2
    "${compose[@]}" logs --tail=100 app
    return 1
  }

  deploy 0.9.0
  if ! deploy 1.0.0; then
    deploy 0.9.0
    exit 1
  fi
  deploy 0.9.0
)
```

तीनों जाँचें सफल होने पर वर्ज़न जवाबों का अपेक्षित क्रम यह है।

```text
0.9.0
1.0.0
0.9.0
```

एक कंटेनर बदलते समय सेवा थोड़ी देर के लिए रुक सकती है। इमेज रोलबैक के बाद डेटाबेस का मौजूदा स्कीमा और डेटा बना रहता है। अलग से जाँचें कि पुराना ऐप माइग्रेट किए गए स्कीमा में डेटा पढ़ और लिख सकता है। [Spring Boot और PostgreSQL रोलबैक का अभ्यास](/hi/posts/2026-11-29-spring-postgres-rollback/)

अभ्यास के बाद बनाया गया Compose प्रोजेक्ट, रजिस्ट्री कंटेनर और उसके अनाम वॉल्यूम हटाएँ। जाँच के लिए रिलीज़ फ़ाइलें और कैश में मौजूद इमेज बची रहती हैं।

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## अलग Linux VM में systemctl से स्टार्टअप जाँचें

अलग systemd टेस्ट VM में rootful Docker Engine की `docker.service` और Compose प्लगइन इस्तेमाल करें। वही `compose.yaml` और आखिरी बार सत्यापित इमेज रेफ़रेंस वाली `release-current.env` फ़ाइल `/opt/spring-rehearsal` में रखें। वहाँ `127.0.0.1` का मतलब खुद VM है। इमेज रेफ़रेंस के होस्ट, पोर्ट और रिपॉज़िटरी का मेल ऐसी रजिस्ट्री से होना चाहिए, जिस तक VM पहुँच सके। उस रजिस्ट्री का सत्यापित डाइजेस्ट और VM के आर्किटेक्चर के अनुरूप इमेज लें। निजी इमेज के लिए पुल चलाने वाले एडमिन खाते को पढ़ने की अनुमति दें।

Docker का ऐब्सलूट पाथ जाँचें। अगर वह `/usr/bin/docker` से अलग हो, तो नीचे के कमांड और यूनिट के दोनों एक्ज़ीक्यूटेबल पाथ बदलें। सहेजा गया डाइजेस्ट जाँचें और इमेज को पहले से rootful इंजन में पुल करें।

```bash
(
  set -e
  command -v docker
  cd /opt/spring-rehearsal
  sudo /usr/bin/docker compose version
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env config --images
  sudo env -u APP_IMAGE /usr/bin/docker compose -p spring-rehearsal \
    --env-file release-current.env pull app
)
```

नीचे का कॉन्फ़िगरेशन `/etc/systemd/system/spring-rehearsal.service` में सहेजें। Docker सेवा शुरू होने पर यूनिट पहले से उपलब्ध लोकल इमेज चलाती है। बूट के समय रजिस्ट्री से कनेक्शन, प्रमाणीकरण और डाउनलोड का इंतज़ार टालने के लिए पुल नहीं होता। इसलिए दिए गए डाइजेस्ट की इमेज इंजन में पहले से होनी चाहिए। [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

```ini
[Unit]
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/spring-rehearsal
ExecStart=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env up -d --no-build --pull never app
ExecStop=/usr/bin/docker compose -p spring-rehearsal --env-file release-current.env stop app

[Install]
WantedBy=multi-user.target
```

यूनिट जाँचकर रजिस्टर करें। नीचे दिए गए स्टेटस और HTTP चेक टेस्ट VM रीबूट करने से पहले चलाएँ, और बूट होने के बाद दोहराएँ।

```bash
(
  set -e
  sudo systemd-analyze verify /etc/systemd/system/spring-rehearsal.service
  sudo systemctl daemon-reload
  sudo systemctl enable --now spring-rehearsal.service
)
```

```bash
sudo systemctl reboot
```

फिर से कनेक्ट होकर मौजूदा बूट का स्टेटस और जर्नल देखें और HTTP जाँचें चलाएँ। उदाहरण में `release-current.env` सत्यापित `0.9.0` इमेज को इंगित करती है। `active (exited)` का अर्थ है कि स्टार्ट कमांड सफल रही। लगातार निगरानी और ऐप की हेल्थ जाँच अलग से होती हैं।

```bash
sudo systemctl status spring-rehearsal.service --no-pager
sudo journalctl -b -u spring-rehearsal.service --no-pager

(
  set -euo pipefail
  expected=0.9.0
  base=http://127.0.0.1:18080
  deadline=$((SECONDS + 30))
  while (( SECONDS < deadline )); do
    if curl -fs --max-time 2 "$base/actuator/health" |
        jq -e '.status == "UP"' >/dev/null &&
       curl -fs --max-time 2 "$base/" |
        jq -eRs --arg release "$expected" '. == $release' >/dev/null; then
      printf '%s\n' "$expected"
      exit 0
    fi
    sleep 1
  done
  exit 1
)
```

## वास्तव में क्या जाँचा गया

macOS ARM64 पर Docker CLI 24.0.5 का `desktop-linux` इंजन से कनेक्शन नहीं बना। Compose v2.20.2-desktop.1 ने दो डमी डाइजेस्ट और `18080:8080` पोर्ट मैपिंग को रिज़ॉल्व किया और अनिवार्य `APP_IMAGE` न होने पर कॉन्फ़िगरेशन अस्वीकार किया। इमेज बिल्ड, रजिस्ट्री पुश, कंटेनर बदलना और रोलबैक, systemd यूनिट रजिस्टर करना या VM रीबूट चलाकर नहीं जाँचे गए।
