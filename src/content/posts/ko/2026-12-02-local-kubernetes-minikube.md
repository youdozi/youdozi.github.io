---
{
  "title": "쿠버네티스 로컬 활용법 — minikube로 배포·업데이트·롤백 연습하기",
  "description": "minikube의 Docker 드라이버로 NGINX를 배포한 뒤 HTTP 응답과 Pod 이미지를 확인하고 이전 버전으로 롤백합니다.",
  "language": "ko",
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
  "reviewScope": "Docker Hub의 NGINX 두 태그에서 Linux amd64·arm64를 확인했습니다. YAML의 선택자와 포트 관계를 검사하고 kubectl 1.27.2로 클라이언트 측 이미지 변경을 실행했습니다. Docker 엔진에 연결할 수 없어 클러스터 실행은 검증하지 못했습니다.",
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

minikube로 로컬 Kubernetes 클러스터를 띄우고 NGINX Pod 두 개를 배포합니다. localhost에서 HTTP 응답을 확인한 뒤 이미지를 교체했다가 되돌리고, 각 단계에서 Pod에 지정된 이미지 태그를 확인합니다. 같은 Deployment와 Service로 Spring Boot 앱도 띄워 볼 수 있습니다.

![Docker 엔진 확인부터 전용 프로필 시작, NGINX 배포와 HTTP 확인, 이미지 교체 및 롤백까지의 흐름. 세 배포 단계에서 Pod가 준비되면 이미지 태그를 확인합니다.](/assets/img/architecture/local-kubernetes-minikube-ko.svg)

## Docker 엔진과 연습용 클러스터 준비

minikube, 동작하는 Docker 엔진, Bash와 curl이 필요합니다. 먼저 `docker version` 출력에 `Server`가 표시되는지 확인합니다. `Client`만 표시되거나 연결 오류가 나면 Docker 엔진 연결부터 확인합니다. [minikube 설치](https://minikube.sigs.k8s.io/docs/start/) · [Docker 드라이버 요구사항](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

`local-web`은 이 실습에서 새로 쓰는 프로필 이름입니다. 같은 이름의 프로필이 이미 있다면 다른 미사용 이름으로 모든 명령을 맞추세요. 이 실습의 명령은 지정한 프로필의 리소스를 대상으로 합니다. `start`는 kubectl의 현재 컨텍스트를 바꿀 수 있으므로, 기존 컨텍스트를 유지해야 하면 시작 명령에 `--keep-context`를 붙입니다. Bash 함수 `k`는 각 명령을 이 프로필에 전달합니다. `k get nodes`에서 노드가 `Ready`인지 확인합니다. [minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## NGINX 두 개 배포하기

다음 내용을 `local-web.yaml`로 저장합니다. Deployment는 Pod 두 개를 유지하고, 준비 상태 프로브는 이름이 `http`인 컨테이너 포트의 `/`에 HTTP 요청을 보냅니다. Service는 기본 유형인 ClusterIP를 사용하고, Service 포트 80을 Pod의 `http` 포트에 연결합니다. Service의 `metadata.labels`는 조회 필터에 쓰이고, `spec.selector`는 트래픽을 받을 Pod를 선택합니다. [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [준비 상태 프로브](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

롤아웃이 완료되면 Pod 두 개가 각각 `1/1`로 준비됐는지, Service가 `ClusterIP`로 표시되는지 확인합니다.

## localhost에서 HTTP 응답 확인하기

첫 터미널에서 Service를 통해 포트를 포워딩합니다. 명령이 실행 중일 때 다른 터미널에서 `GET /`을 보냅니다.

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

NGINX 기본 페이지가 반환되면 선택된 Pod의 HTTP 응답을 확인한 것입니다. Service를 지정해도 포워딩은 Pod 하나를 선택하므로 부하 분산을 검증하는 실험은 아닙니다. 선택된 Pod가 종료되면 포워딩을 다시 실행해야 합니다. 이미지를 바꾸기 전에 첫 터미널에서 Ctrl+C로 포워딩을 종료합니다. [kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## 이미지 바꾸고 롤백하기

먼저 현재 Pod의 이미지 태그를 확인합니다. 새 이미지를 지정한 뒤에는 롤아웃이 완료될 때까지 기다리고 다시 확인합니다. 이전 Pod가 종료 중이면 목록에서 사라진 뒤 한 번 더 확인합니다.

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

`rollout undo`로 Deployment의 이전 리비전으로 돌아갑니다. 롤아웃 완료 후 새로 준비된 Pod 두 개를 다시 확인합니다.

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

예상 태그는 `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine`입니다. 버전 확인에는 Pod의 이미지 필드를 사용합니다. NGINX 기본 HTML은 이미지 버전을 구분하는 근거가 되지 않습니다.

## 롤아웃이 멈췄을 때

`rollout status`가 시간 초과되면 Pod 상태와 이벤트를 봅니다. `ErrImagePull`이나 `ImagePullBackOff`가 보이면 태그, 레지스트리 연결, 노드 아키텍처를 확인합니다. 이미지가 내려받아졌는데 Pod가 준비되지 않으면 `describe pod`에 기록된 HTTP 프로브의 경로와 포트를 확인합니다.

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Spring Boot 이미지로 이어서 실습하기

[Spring Boot Docker 배포 가이드](/ko/posts/2026-12-01-spring-boot-docker-deploy/)의 Dockerfile이 있는 디렉터리에서 이미지를 빌드한 뒤 프로필에 적재합니다. 이 예제는 앱이 8080에서 실행되고 Actuator의 기본 `/actuator/health`가 활성화돼 있다고 가정합니다. [minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [이미지 가져오기 정책](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

`local-web.yaml`이 있는 디렉터리로 돌아옵니다. `local-web.yaml`의 `spec.template.spec.containers` 목록에서 기존 항목을 아래 항목으로 교체합니다. Service 포트 80과 `targetPort: http`는 그대로 둡니다. 이름이 `http`인 컨테이너 포트가 이제 8080을 가리킵니다.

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

매니페스트를 다시 적용해 롤아웃이 끝나면 첫 터미널에서 포워딩을 다시 시작합니다. 다른 터미널에서 헬스 응답이 `UP`인지, 앱 URL이 예제 응답인 `spring-deploy-demo`를 반환하는지 확인합니다.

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

다음 빌드에는 새 태그 `local-2`를 사용합니다. 적재 후 매니페스트의 이미지 태그를 바꾸고, Ctrl+C로 포워딩을 끈 상태에서 재적용과 롤아웃을 반복한 뒤 두 URL을 다시 확인합니다.

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

[Docker로 Linux 배포 리허설하기](/ko/posts/2026-12-02-spring-docker-rehearsal/)에서는 Compose로 비슷한 교체 절차를 연습할 수 있습니다. 운영에서 사용할 Ingress, TLS, 관리형 스토리지와 노드 장애 시 동작은 운영에 가까운 스테이징에서 검증합니다.

## 실습용 프로필 정리

포워딩을 실행 중이면 Ctrl+C로 종료하고, 실습에 만든 프로필만 삭제합니다.

```bash
minikube delete -p local-web
```

## 검증 범위

Docker Hub 공식 NGINX 이미지의 두 태그에서 Linux amd64와 arm64가 제공되는지 확인했습니다. YAML 선택자·포트 관계를 검사하고 kubectl 1.27.2에서 `set image --local`로 매니페스트의 이미지 필드가 변경되는 것을 확인했습니다. Docker 엔진에 연결되지 않아 클러스터 기동, HTTP 응답, 실제 Pod 교체와 롤백은 실행하지 못했습니다. 위 결과는 예상값입니다. [NGINX 공식 이미지 태그](https://hub.docker.com/_/nginx/tags)
