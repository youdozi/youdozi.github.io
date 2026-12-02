---
{
  "title": "Kubernetes локально — практика развёртывания, обновления и отката с minikube",
  "description": "Разверните NGINX с драйвером Docker для minikube, проверьте ответ HTTP и образы подов, а затем вернитесь к предыдущей версии.",
  "language": "ru",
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
  "reviewScope": "Для обоих тегов NGINX на Docker Hub подтверждена поддержка Linux amd64 и arm64. Проверены селекторы и сопоставление портов в YAML, а также замена образа на стороне клиента в kubectl 1.27.2. Для проверки кластера движок Docker был недоступен.",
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

Запустите локальный кластер Kubernetes с minikube и разверните два пода NGINX. Проверьте ответ HTTP на localhost, обновите образ, затем выполните откат. На каждом этапе проверяйте теги образов в подах. Те же Deployment и Service можно использовать для запуска приложения Spring Boot.

![Проверьте Docker, запустите отдельный профиль, разверните NGINX и проверьте HTTP. Затем обновите образ и выполните откат. На каждом этапе развёртывания проверяйте теги образов после готовности подов.](/assets/img/architecture/local-kubernetes-minikube-ru.svg)

## Проверка Docker и запуск учебного кластера

Понадобятся minikube, работающий движок Docker, Bash и curl. Убедитесь, что `docker version` выводит раздел `Server`. Если виден только `Client` или появляется ошибка, сначала проверьте подключение к движку Docker. [Установка minikube](https://minikube.sigs.k8s.io/docs/start/) · [Требования драйвера Docker](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

Для этого упражнения используйте новый профиль `local-web`. Если имя занято, замените его во всех командах на свободное. Команды упражнения обращаются к ресурсам указанного профиля. Команда `start` может сменить текущий контекст kubectl. Чтобы сохранить его, добавьте `--keep-context` к команде запуска. Функция Bash `k` направляет команды в этот профиль. Убедитесь, что `k get nodes` показывает узел в состоянии `Ready`. [minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## Развёртывание двух подов NGINX

Сохраните следующий манифест в `local-web.yaml`. Deployment поддерживает два пода. Проба готовности отправляет запрос HTTP на путь `/` по порту контейнера с именем `http`. Service использует тип по умолчанию ClusterIP и сопоставляет свой порт 80 с портом `http` подов. Благодаря `metadata.labels` сервис попадает в список с фильтром, а `spec.selector` выбирает поды для обработки трафика. [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [Пробы готовности](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

Когда развёртывание завершится, убедитесь, что оба пода показывают `1/1`, а Service отображается с типом `ClusterIP`.

## Проверка ответа HTTP на localhost

Запустите проброс порта через Service в первом терминале. Пока команда работает, отправьте запрос `GET /` из второго терминала.

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

Стандартная страница NGINX подтверждает, что выбранный под отвечает по HTTP. Даже с указанием Service проброс выбирает один под, поэтому такая проверка не подтверждает балансировку нагрузки. Если выбранный под завершится, запустите проброс снова. Перед сменой образа остановите его клавишами Ctrl+C в первом терминале. [kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## Обновление образа и откат

Сначала посмотрите текущие теги образов. После указания нового образа дождитесь завершения развёртывания и проверьте поды снова. Если старые поды ещё завершаются, повторите проверку, когда они исчезнут из списка.

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Команда `rollout undo` возвращает Deployment к предыдущей ревизии. Дождитесь завершения развёртывания и снова проверьте два готовых пода.

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Ожидаемая последовательность тегов — `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine`. Версию проверяйте по полю образа в подах. Стандартный HTML NGINX не позволяет определить версию образа.

## Что делать, если развёртывание остановилось

Если `rollout status` превышает время ожидания, проверьте состояние подов и события. При `ErrImagePull` или `ImagePullBackOff` проверьте тег, доступ к реестру и архитектуру узла. Если образ уже загружен, а под не готов, посмотрите путь и порт пробы HTTP в выводе `describe pod`.

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Повторите упражнение с образом Spring Boot

Соберите образ из каталога с Dockerfile из [руководства по развёртыванию Spring Boot с Docker](/ru/posts/2026-12-01-spring-boot-docker-deploy/) и загрузите его в профиль. В примере приложение слушает порт 8080, а стандартная точка Actuator `/actuator/health` включена. [minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [Политика загрузки образов](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

Вернитесь в каталог с `local-web.yaml`. В `local-web.yaml` замените существующий элемент в `spec.template.spec.containers` следующим. Сохраните порт Service 80 и `targetPort: http`. Порт контейнера с именем `http` теперь соответствует 8080.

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

Повторно примените манифест и дождитесь завершения развёртывания. Снова запустите проброс порта в первом терминале. Во втором убедитесь, что проверка состояния возвращает `UP`, а URL демонстрационного приложения — `spring-deploy-demo`.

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

Для следующей сборки используйте новый тег `local-2`. Загрузите образ, измените тег в манифесте и остановите проброс клавишами Ctrl+C. Снова примените манифест, дождитесь завершения развёртывания и проверьте оба URL.

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

В [локальной репетиции развёртывания с Docker](/ru/posts/2026-12-02-spring-docker-rehearsal/) показана аналогичная смена образа с помощью Compose. Рабочий Ingress, TLS, управляемое хранилище и поведение при отказах узлов проверяйте на стенде, приближенном к рабочей среде.

## Удаление учебного профиля

Если проброс порта ещё работает, остановите его клавишами Ctrl+C. Удалите только профиль, созданный для этого упражнения.

```bash
minikube delete -p local-web
```

## Что было проверено

У обоих официальных тегов NGINX на Docker Hub подтверждена поддержка Linux amd64 и arm64. Проверены селекторы и сопоставление портов в YAML. Команда `set image --local` в kubectl 1.27.2 изменила поле образа в манифесте. Движок Docker был недоступен, поэтому запуск кластера, ответы HTTP, фактическую замену подов и откат проверить запуском не удалось. Выше указаны ожидаемые результаты. [Официальные теги образа NGINX](https://hub.docker.com/_/nginx/tags)
