---
{
  "title": "लोकल Kubernetes — minikube से डिप्लॉयमेंट, अपडेट और रोलबैक का अभ्यास",
  "description": "minikube के Docker ड्राइवर से NGINX डिप्लॉय करें, HTTP रिस्पॉन्स और Pod की इमेज जाँचें, फिर पिछले वर्ज़न पर लौटें।",
  "language": "hi",
  "translationKey": "2026-12-02-local-kubernetes-minikube",
  "routeSlug": "2026-12-02-local-kubernetes-minikube",
  "kind": "post",
  "publishedAt": "2026-12-02T16:48:21+09:00",
  "categories": [
    "tips"
  ],
  "tags": [
    "kubernetes",
    "minikube",
    "docker",
    "deployment",
    "rollback"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Docker Hub पर NGINX के दोनों टैग में Linux amd64 और arm64 की पुष्टि की गई। YAML के सिलेक्टर और पोर्ट मैपिंग जाँचे गए और kubectl 1.27.2 से क्लाइंट पर इमेज बदली गई। क्लस्टर की जाँच के लिए Docker इंजन उपलब्ध नहीं था।",
  "reviewSources": [
    "https://minikube.sigs.k8s.io/docs/start/",
    "https://minikube.sigs.k8s.io/docs/drivers/docker/",
    "https://minikube.sigs.k8s.io/docs/commands/kubectl/",
    "https://minikube.sigs.k8s.io/docs/commands/image/",
    "https://minikube.sigs.k8s.io/docs/commands/start/",
    "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    "https://kubernetes.io/docs/concepts/workloads/pods/probes/",
    "https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/",
    "https://kubernetes.io/docs/concepts/containers/images/",
    "https://hub.docker.com/_/nginx/tags"
  ]
}
---

minikube से लोकल Kubernetes क्लस्टर शुरू करें और दो NGINX Pod डिप्लॉय करें। localhost पर HTTP रिस्पॉन्स जाँचें, इमेज अपडेट करें और फिर पिछले वर्ज़न पर लौटें। हर चरण में Pod की इमेज का टैग देखें। इसी Deployment और Service से Spring Boot ऐप भी चला सकते हैं।

![Docker की जाँच, अलग प्रोफ़ाइल शुरू करना, NGINX डिप्लॉय करना, HTTP रिस्पॉन्स देखना, इमेज अपडेट करना और फिर वापस लौटना। हर डिप्लॉयमेंट चरण में Pod तैयार होने पर इमेज टैग जाँचें।](/assets/img/architecture/local-kubernetes-minikube-hi.svg)

## Docker की जाँच और अभ्यास क्लस्टर की शुरुआत

आपको minikube, चालू Docker इंजन, Bash और curl चाहिए। पहले जाँचें कि `docker version` में `Server` सेक्शन दिखता है। अगर सिर्फ़ `Client` दिखे या कनेक्शन की त्रुटि आए, तो आगे बढ़ने से पहले Docker इंजन का कनेक्शन जाँचें। [minikube इंस्टॉल करें](https://minikube.sigs.k8s.io/docs/start/) · [Docker ड्राइवर की ज़रूरतें](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

इस अभ्यास के लिए `local-web` नाम की नई प्रोफ़ाइल इस्तेमाल करें। अगर यह नाम पहले से इस्तेमाल हो रहा है, तो सभी कमांड में इसे किसी खाली नाम से बदलें। अभ्यास की कमांड बताई गई प्रोफ़ाइल के संसाधनों पर चलती हैं। `start` मौजूदा kubectl कॉन्टेक्स्ट बदल सकता है। उसे बनाए रखना हो, तो स्टार्ट कमांड में `--keep-context` जोड़ें। Bash फ़ंक्शन `k` हर कमांड इसी प्रोफ़ाइल को भेजता है। `k get nodes` में नोड की स्थिति `Ready` देखें। [minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## दो NGINX Pod डिप्लॉय करें

नीचे का कॉन्फ़िगरेशन `local-web.yaml` में सेव करें। Deployment दो Pod बनाए रखता है। रेडीनेस प्रोब कंटेनर के `http` नाम वाले पोर्ट पर `/` को HTTP रिक्वेस्ट भेजता है। Service का डिफ़ॉल्ट टाइप ClusterIP है और उसका पोर्ट 80 Pods के `http` पोर्ट से जुड़ता है। सूची का फ़िल्टर Service को उसकी `metadata.labels` से ढूँढता है। `spec.selector` उन Pods को चुनता है जिन्हें ट्रैफ़िक मिलता है। [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [रेडीनेस प्रोब](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: local-web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: local-web
  template:
    metadata:
      labels:
        app: local-web
    spec:
      containers:
        - name: nginx
          image: nginx:1.30.0-alpine
          ports:
            - name: http
              containerPort: 80
          readinessProbe:
            httpGet:
              path: /
              port: http
---
apiVersion: v1
kind: Service
metadata:
  name: local-web
  labels:
    app: local-web
spec:
  selector:
    app: local-web
  ports:
    - port: 80
      targetPort: http
```

```bash
k apply -f local-web.yaml
k rollout status deployment/local-web --timeout=120s
k get pods,svc -l app=local-web
```

रोलआउट पूरा होने पर देखें कि दोनों Pod के लिए `1/1` और Service के लिए `ClusterIP` दिख रहा है।

## localhost पर HTTP रिस्पॉन्स जाँचें

पहले टर्मिनल में Service के ज़रिए पोर्ट फ़ॉरवर्डिंग शुरू करें। जब कमांड चल रही हो, तब दूसरे टर्मिनल से `GET /` भेजें।

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

NGINX का डिफ़ॉल्ट पेज मिलने से पता चलता है कि चुना गया Pod HTTP पर जवाब देता है। Service देने पर भी फ़ॉरवर्डिंग एक ही Pod चुनती है, इसलिए इस जाँच से लोड बैलेंसिंग साबित नहीं होती। चुना गया Pod बंद हो जाए, तो फ़ॉरवर्डिंग फिर से शुरू करें। इमेज बदलने से पहले पहले टर्मिनल में Ctrl+C दबाकर फ़ॉरवर्डिंग रोकें। [kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## इमेज अपडेट करें और रोलबैक करें

पहले मौजूदा इमेज टैग देखें। नई इमेज सेट करने के बाद रोलआउट पूरा होने दें और Pods को फिर जाँचें। अगर पुराने Pod अभी बंद हो रहे हों, तो उनके सूची से हटने के बाद दोबारा जाँचें।

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

`rollout undo` से Deployment के पिछले रिविज़न पर लौटें। रोलआउट पूरा होने के बाद तैयार हुए दोनों Pod फिर जाँचें।

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

टैग का अपेक्षित क्रम `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine` है। वर्ज़न की जाँच के लिए Pods का इमेज फ़ील्ड पढ़ें। NGINX के डिफ़ॉल्ट HTML से इमेज वर्ज़न की पहचान नहीं होती।

## रोलआउट अटकने पर

अगर `rollout status` का समय खत्म हो जाए, तो Pod की स्थिति और इवेंट देखें। `ErrImagePull` या `ImagePullBackOff` दिखे, तो टैग, रजिस्ट्री से कनेक्शन और नोड आर्किटेक्चर जाँचें। अगर इमेज डाउनलोड हो गई है और Pod अभी तैयार नहीं है, तो `describe pod` में HTTP प्रोब का पाथ और पोर्ट देखें।

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Spring Boot इमेज के साथ यही अभ्यास करें

[Docker से Spring Boot डिप्लॉय करने की गाइड](/hi/posts/2026-12-01-spring-boot-docker-deploy/) में दिए Dockerfile की डायरेक्टरी से इमेज बनाएँ, फिर उसे प्रोफ़ाइल में लोड करें। इस उदाहरण में ऐप पोर्ट 8080 पर चलता है और Actuator का डिफ़ॉल्ट `/actuator/health` एंडपॉइंट चालू है। [minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [इमेज पुल नीति](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

`local-web.yaml` वाली डायरेक्टरी में वापस जाएँ। `local-web.yaml` में `spec.template.spec.containers` के मौजूदा आइटम की जगह नीचे का आइटम रखें। Service का पोर्ट 80 और `targetPort: http` वैसे ही रखें। कंटेनर में `http` नाम का पोर्ट अब 8080 है।

```yaml
- name: spring-demo
  image: spring-demo:local-1
  imagePullPolicy: IfNotPresent
  ports:
    - name: http
      containerPort: 8080
  readinessProbe:
    httpGet:
      path: /actuator/health
      port: http
```

मैनिफ़ेस्ट फिर लागू करें और रोलआउट पूरा होने दें। पहले टर्मिनल में पोर्ट फ़ॉरवर्डिंग दोबारा शुरू करें। दूसरे टर्मिनल में जाँचें कि हेल्थ रिस्पॉन्स `UP` दिखाता है और ऐप के उदाहरण URL से `spring-deploy-demo` मिलता है।

```bash
k apply -f local-web.yaml
k rollout status deployment/local-web --timeout=120s
```

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/actuator/health
curl --fail --show-error http://127.0.0.1:18080/
```

अगली बिल्ड के लिए नया `local-2` टैग इस्तेमाल करें। इमेज लोड करने के बाद मैनिफ़ेस्ट का टैग बदलें और Ctrl+C से फ़ॉरवर्डिंग रोकें। मैनिफ़ेस्ट फिर लागू करें, रोलआउट पूरा होने दें और दोनों URL दोबारा जाँचें।

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

[Docker से लोकल डिप्लॉयमेंट का अभ्यास](/hi/posts/2026-12-02-spring-docker-rehearsal/) Compose में इसी तरह इमेज बदलने का तरीका दिखाता है। प्रोडक्शन जैसे स्टेजिंग एनवायरनमेंट में प्रोडक्शन Ingress, TLS, मैनेज्ड स्टोरेज और नोड फ़ेल होने पर सिस्टम का व्यवहार जाँचें।

## अभ्यास की प्रोफ़ाइल हटाएँ

पोर्ट फ़ॉरवर्डिंग चालू हो, तो Ctrl+C से रोकें। सिर्फ़ इस अभ्यास के लिए बनाई गई प्रोफ़ाइल हटाएँ।

```bash
minikube delete -p local-web
```

## सत्यापन का दायरा

Docker Hub की आधिकारिक NGINX इमेज के दोनों टैग में Linux amd64 और arm64 की पुष्टि की गई। YAML के सिलेक्टर और पोर्ट मैपिंग जाँचे गए और kubectl 1.27.2 की `set image --local` कमांड से मैनिफ़ेस्ट का इमेज फ़ील्ड बदला गया। Docker इंजन उपलब्ध नहीं था, इसलिए क्लस्टर की शुरुआत, HTTP रिस्पॉन्स, वास्तविक Pod बदलाव और रोलबैक चलाकर नहीं जाँचे जा सके। ऊपर अनुमानित परिणाम दिए गए हैं। [आधिकारिक NGINX इमेज टैग](https://hub.docker.com/_/nginx/tags)
