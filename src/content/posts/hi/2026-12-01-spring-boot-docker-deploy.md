---
{
  "kind": "post",
  "publishedAt": "2026-12-01T21:09:23+09:00",
  "language": "hi",
  "translationKey": "2026-12-01-spring-boot-docker-deploy",
  "routeSlug": "2026-12-01-spring-boot-docker-deploy",
  "title": "Docker से Spring Boot डिप्लॉय करें — JAR बिल्ड से इमेज रोलबैक तक",
  "description": "मौजूदा Spring Boot ऐप को Maven से बिल्ड करें, इमेज डाइजेस्ट से एक Linux होस्ट पर डिप्लॉय करें और ज़रूरत पड़ने पर पिछले संस्करण पर लौटें।",
  "categories": [
    "springboot"
  ],
  "tags": [
    "docker",
    "docker-compose",
    "maven",
    "deployment",
    "rollback"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Spring Boot, Docker और GitHub के आधिकारिक दस्तावेज़ों से मिलान किया गया। macOS ARM64 पर Maven पैकेजिंग, चलने योग्य JAR, दोनों HTTP जवाब और Compose में इमेज व पोर्ट का रिज़ॉल्यूशन जाँचा गया।",
  "reviewSources": [
    "https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html",
    "https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html",
    "https://docs.docker.com/build/building/multi-stage/",
    "https://docs.docker.com/reference/cli/docker/buildx/build/",
    "https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry",
    "https://docs.docker.com/dhi/core-concepts/digests/",
    "https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/",
    "https://docs.docker.com/reference/cli/docker/compose/up/",
    "https://docs.docker.com/engine/network/port-publishing/"
  ]
}
---

Spring Boot ऐप को Docker से डिप्लॉय करने के लिए, बिल्ड होस्ट से पुश की गई इमेज का डाइजेस्ट दर्ज करें और सर्वर पर उसी डाइजेस्ट से इमेज चलाएँ। जवाबों की जाँच विफल हो तो उसी Compose प्रोजेक्ट में पिछली काम करने वाली इमेज का डाइजेस्ट फिर लागू करें। इस गाइड के लिए Java 21 और Spring Boot 3.5.16 वाला मौजूदा Maven ऐप और Docker Engine व Compose वाला एक Linux होस्ट चाहिए।

![Maven सोर्स की जाँच करके चलने योग्य JAR बनाता है। इमेज बिल्ड करके रजिस्ट्री में पुश करें, उसका डाइजेस्ट दर्ज करें और Compose से डिप्लॉय करें। हेल्थ और ऐप का रूट जाँचें। जाँच विफल हो तो पिछले सफल डाइजेस्ट पर लौटकर दोनों जाँचें दोहराएँ।](/assets/img/architecture/spring-boot-docker-deploy-hi.svg)

नई और पिछली इमेज के लिए Compose के चरण और जवाबों की जाँच एक जैसी हैं।

## Maven से चलने योग्य JAR बनाएँ

मौजूदा `pom.xml` में `spring-boot-starter-web`, `spring-boot-starter-actuator` और `spring-boot-maven-plugin` घोषित करें। `<build>` में `<finalName>app</finalName>` सेट करें। `spring-boot-starter-parent` में प्लगइन का `repackage` पहले से कॉन्फ़िगर होता है। दूसरे पैरेंट POM के साथ प्लगइन के `<executions>` में `repackage` गोल स्पष्ट रूप से जोड़ें। प्रोजेक्ट की रूट डायरेक्टरी में `mvn -B verify` चलाने पर Maven कॉन्फ़िगर की गई जाँचें और पैकेजिंग करके चलने योग्य `target/app.jar` बनाता है। [Spring Boot Maven Plugin](https://docs.spring.io/spring-boot/3.5/maven-plugin/packaging.html)

यह छोटा उदाहरण `src/main/java/example/deploy/DeployDemoApplication.java` में रखा जा सकता है। अपने मौजूदा ऐप के लिए उसका एंट्री पॉइंट और एक प्रतिनिधि रूट इस्तेमाल करें। उदाहरण में `GET /` से `spring-deploy-demo` मिलता है और Actuator की डिफ़ॉल्ट सेटिंग से `/actuator/health` मिलता है। [Spring Boot Actuator](https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html)

```java
package example.deploy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class DeployDemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DeployDemoApplication.class, args);
    }

    @GetMapping("/")
    public String home() {
        return "spring-deploy-demo";
    }
}
```

## Dockerfile में बिल्ड और रनटाइम अलग रखें

बिल्ड की बनी फ़ाइलों और Git मेटाडेटा को बिल्ड कॉन्टेक्स्ट से बाहर रखने के लिए यह `.dockerignore` प्रोजेक्ट की रूट डायरेक्टरी में रखें।

```text
target/
.git/
build-metadata.json
release-*.env
```

उसी डायरेक्टरी में `Dockerfile` रखें। पहले स्टेज में Maven JAR बनाता है। रनटाइम स्टेज में सिर्फ़ वह JAR कॉपी होता है। ऐप UID और GID `10001` से चलता है। अगर प्रोडक्शन ऐप फ़ाइलें लिखता है, तो ज़रूरी डायरेक्टरी या वॉल्यूम पर इस UID और GID को लिखने की अनुमति दें। [Docker · Multi-stage builds](https://docs.docker.com/build/building/multi-stage/)

```dockerfile
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY src ./src
RUN mvn -B verify

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build /src/target/app.jar /app/app.jar
USER 10001:10001
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

## इमेज रजिस्ट्री में पुश करें और डाइजेस्ट दर्ज करें

कमांड को Buildx और `jq` वाले CI या बिल्ड होस्ट पर चलाएँ। `ghcr.io/example/spring-app` की जगह अपनी रजिस्ट्री का पाथ दें और पुश के लिए लिखने की अनुमति वाले क्रेडेंशियल इस्तेमाल करें। उदाहरण का लक्ष्य Linux होस्ट x86-64 है, इसलिए बिल्ड `linux/amd64` के लिए है। ARM64 होस्ट के लिए `linux/arm64` चुनें। पुश या डाइजेस्ट पढ़ने में त्रुटि आए तो कमांड ब्लॉक रुक जाता है। [Docker · buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)

```bash
(
  set -e
  IMAGE_REPO=ghcr.io/example/spring-app
  VERSION=1.0.0

  docker buildx build \
    --platform linux/amd64 \
    --tag "$IMAGE_REPO:$VERSION" \
    --metadata-file build-metadata.json \
    --push .

  DIGEST=$(jq -er '."containerimage.digest"' build-metadata.json)
  printf 'APP_IMAGE=%s@%s\n' "$IMAGE_REPO" "$DIGEST" > "release-$VERSION.env"
)
```

`1.0.0` टैग से रिलीज़ ढूँढ सकते हैं। डिप्लॉयमेंट में `release-1.0.0.env` में दर्ज `APP_IMAGE=registry-path@sha256:…` रेफ़रेंस इस्तेमाल करें। पिछली सफल रिलीज़ की फ़ाइल रखें और उसकी इमेज रजिस्ट्री में बनाए रखें, ताकि होस्ट उसे दोबारा पुल कर सके। [Docker · Image digests](https://docs.docker.com/dhi/core-concepts/digests/)

## Linux होस्ट पर डिप्लॉय करें और जवाब जाँचें

सर्वर की एक ही डिप्लॉयमेंट डायरेक्टरी में `compose.yaml` और रिलीज़ फ़ाइलें रखें। निजी इमेज के लिए सर्वर पर सिर्फ़ पढ़ने की अनुमति वाले रजिस्ट्री क्रेडेंशियल इस्तेमाल करें। लिखने वाले क्रेडेंशियल बिल्ड की तरफ़ रखें और ऐप के सीक्रेट सर्वर के सीक्रेट प्रबंधन से दें।

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped
```

कमांड एक ही डायरेक्टरी और एक ही Compose प्रोजेक्ट में चलाएँ। `unset APP_IMAGE` शेल वेरिएबल को रिलीज़ फ़ाइल पर प्राथमिकता लेने से रोकता है। जाँचें कि `config --images` अपेक्षित डाइजेस्ट दिखाता है, फिर उसी रिलीज़ फ़ाइल से इमेज पुल करके सर्विस बदलें। एक-एक कमांड चलाने पर किसी भी चरण की त्रुटि पर रुकें। [Docker Compose · Variable interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Docker Compose · up](https://docs.docker.com/reference/cli/docker/compose/up/)

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-1.0.0.env pull app
  docker compose --env-file release-1.0.0.env up -d --no-build app
)
```

ऐप शुरू होने तक हेल्थ अनुरोध दोहराएँ। जाँचें कि दोनों जवाब क्रम से `{"status":"UP"}` और `spring-deploy-demo` हैं। ऐप शुरू न हो या कोई जवाब उम्मीद के मुताबिक न हो तो `docker compose --env-file release-1.0.0.env logs --tail=100 app` से स्टार्टअप लॉग देखें।

```bash
(
  set -e
  curl -fsS --retry 12 --retry-delay 2 --retry-max-time 30 --retry-connrefused \
    --max-time 5 http://127.0.0.1:8080/actuator/health
  printf '\n'
  curl -fsS --max-time 5 http://127.0.0.1:8080/
  printf '\n'
)
```

पोर्ट होस्ट के `127.0.0.1:8080` पर प्रकाशित है। Docker Engine 28.0.0 से पुराने संस्करणों में उसी लेयर-2 नेटवर्क के दूसरे होस्ट भी localhost पर प्रकाशित पोर्ट तक पहुँच सकते हैं। सार्वजनिक सर्विस के लिए रिवर्स प्रॉक्सी से होकर किसी प्रतिनिधि बाहरी URL का जवाब भी जाँचें। [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)

## पिछले सफल डाइजेस्ट पर लौटें

अगर पिछली सफल रिलीज़ `release-0.9.0.env` में है, तो उसी डायरेक्टरी और प्रोजेक्ट में नीचे के कमांड चलाएँ। स्टार्टअप के बाद दोनों जवाब फिर जाँचें। सार्वजनिक सर्विस के लिए प्रॉक्सी वाला अनुरोध भी दोहराएँ। एक ही होस्ट पर कंटेनर बदलते समय थोड़ी देर के लिए सर्विस रुक सकती है।

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env config --images
)
```

```bash
(
  set -e
  unset APP_IMAGE
  docker compose --env-file release-0.9.0.env pull app
  docker compose --env-file release-0.9.0.env up -d --no-build app
)
```

इमेज रोलबैक के बाद डेटाबेस का स्कीमा और डेटा अपनी मौजूदा स्थिति में रहते हैं। डिप्लॉयमेंट से पहले जाँचें कि पुराना ऐप माइग्रेशन के बाद डेटाबेस में पढ़ और लिख सकता है। डेटा वापस लाने के लिए डेटाबेस की अलग रिकवरी प्रक्रिया इस्तेमाल करें। [Spring Boot और PostgreSQL में रोलबैक का अभ्यास](/hi/posts/2026-11-29-spring-postgres-rollback/)

## चलाकर क्या जाँचा गया

1 दिसंबर को कोरियाई मानक समय के अनुसार, macOS ARM64 पर Zulu Java 21.0.1, Maven 3.9.5 और Spring Boot 3.5.16 के साथ `mvn -q -B verify` सफल रहा। उदाहरण में ऐप टेस्ट नहीं थे। चलने योग्य `target/app.jar` को स्थानीय JVM पर शुरू करके हेल्थ के लिए `{"status":"UP"}` और `GET /` के लिए `spring-deploy-demo` की पुष्टि की गई। Compose 2.20.2-desktop.1 में `config` से उदाहरण का डाइजेस्ट और पोर्ट मैपिंग सही निकले। Docker CLI 24.0.5 इंजन से कनेक्ट नहीं हो सका। इमेज का बिल्ड और रन, रजिस्ट्री पुश, रिमोट डिप्लॉयमेंट और रोलबैक केवल प्रक्रिया के रूप में दिए गए हैं।
