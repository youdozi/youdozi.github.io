---
{
  "title": "在本地使用 Kubernetes — 用 minikube 练习部署、更新和回滚",
  "description": "使用 minikube 的 Docker 驱动部署 NGINX，检查 HTTP 响应和 Pod 镜像，再回滚到上一版本。",
  "language": "zh-CN",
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
  "reviewScope": "已在 Docker Hub 核实两个 NGINX 标签均提供 Linux amd64 和 arm64 镜像，检查了 YAML 的选择器和端口映射，并用 kubectl 1.27.2 执行了客户端镜像变更。Docker 引擎无法连接，因此未能运行集群测试。",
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

用 minikube 启动本地 Kubernetes 集群，部署两个 NGINX Pod。先在 localhost 检查 HTTP 响应，再更新镜像并回滚，逐步核对 Pod 的镜像标签。也可以用同一个 Deployment 和 Service 运行 Spring Boot 应用。

![检查 Docker 并启动专用配置，部署 NGINX 后检查 HTTP 响应，再更新并回滚镜像。每轮部署都等到 Pod 就绪后检查镜像标签。](/assets/img/architecture/local-kubernetes-minikube-zh-CN.svg)

## 检查 Docker 并启动练习集群

你需要安装 minikube、Bash 和 curl，并确保 Docker 引擎正在运行。先确认 `docker version` 输出中有 `Server` 一节。如果只显示 `Client` 或报连接错误，先检查 Docker 引擎的连接。[安装 minikube](https://minikube.sigs.k8s.io/docs/start/) · [Docker 驱动要求](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

使用 `local-web` 作为本练习的新配置名称。如果该名称已被占用，请在所有命令中改用一个未使用的名称。练习命令针对指定配置中的资源。`start` 可能切换 kubectl 当前的上下文。需要保留原有上下文时，在启动命令中添加 `--keep-context`。Bash 函数 `k` 将命令发往这个配置。使用 `k get nodes` 确认节点状态为 `Ready`。[minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## 部署两个 NGINX Pod

将以下内容保存为 `local-web.yaml`。Deployment 维持两个 Pod，就绪探针向名为 `http` 的容器端口上的 `/` 路径发送 HTTP 请求。Service 采用默认的 ClusterIP 类型，将服务端口 80 映射到 Pod 的 `http` 端口。列表过滤通过 `metadata.labels` 找到 Service，`spec.selector` 则选择接收流量的 Pod。[Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [就绪探针](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

等部署完成，确认两个 Pod 均显示 `1/1`，Service 的类型显示为 `ClusterIP`。

## 在 localhost 检查 HTTP 响应

在第一个终端通过 Service 启动端口转发。保持该命令运行，在另一个终端发送 `GET /`。

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

收到 NGINX 默认页面，说明选中的 Pod 能响应 HTTP 请求。指定 Service 时，端口转发也只选择一个 Pod，因此无法用这个测试验证负载均衡。如果选中的 Pod 退出，请重新启动端口转发。更换镜像前，在第一个终端按 Ctrl+C 停止转发。[kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## 更新镜像并回滚

先检查当前的镜像标签。指定新镜像后，等待部署完成，再次检查 Pod。如果旧 Pod 仍在终止，等它们从列表中消失后再查一次。

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

用 `rollout undo` 返回 Deployment 的上一修订版本。等待部署完成，再检查两个新就绪的 Pod。

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

预期的标签顺序为 `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine`。检查 Pod 的镜像字段即可核对版本。NGINX 的默认 HTML 页面无法用来判定镜像版本。

## 部署卡住时

如果 `rollout status` 超时，请查看 Pod 状态和事件。看到 `ErrImagePull` 或 `ImagePullBackOff` 时，检查镜像标签、镜像仓库的连接和节点的架构。如果镜像已拉取而 Pod 仍未就绪，请用 `describe pod` 检查 HTTP 探针的路径和端口。

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## 用 Spring Boot 镜像继续练习

在 [用 Docker 部署 Spring Boot 的指南](/zh-CN/posts/2026-12-01-spring-boot-docker-deploy/) 中的 Dockerfile 所在目录构建镜像，然后将镜像加载到练习配置中。本例假设应用监听 8080 端口，并启用了 Actuator 的默认端点 `/actuator/health`。[minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [镜像拉取策略](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

回到 `local-web.yaml` 所在的目录。 将 `local-web.yaml` 的 `spec.template.spec.containers` 列表中的原条目替换为下面的内容。保留 Service 的 80 端口和 `targetPort: http`。名为 `http` 的容器端口现在指向 8080。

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

重新应用清单并等待部署完成。在第一个终端重新启动端口转发，再用另一个终端检查健康响应是否为 `UP`，以及示例应用的 URL 是否返回 `spring-deploy-demo`。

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

下一次构建使用新标签 `local-2`。加载镜像后修改清单中的镜像标签，并按 Ctrl+C 停止转发。重新应用清单，等待部署完成，再检查两个 URL。

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

[本地 Docker 部署演练](/zh-CN/posts/2026-12-02-spring-docker-rehearsal/)介绍了用 Compose 练习类似的镜像更换过程。请在接近生产环境的预发布环境中验证生产 Ingress、TLS、托管存储，以及节点故障时的表现。

## 清理练习配置

如果端口转发还在运行，先按 Ctrl+C 停止，再删除为本次练习创建的配置。

```bash
minikube delete -p local-web
```

## 验证范围

已确认 Docker Hub 的两个官方 NGINX 镜像标签均提供 Linux amd64 和 arm64 镜像，检查了 YAML 的选择器和端口映射，并用 kubectl 1.27.2 的 `set image --local` 确认清单中的镜像字段会改变。Docker 引擎无法连接，因此未实际执行集群启动、HTTP 检查、Pod 替换和回滚。上文给出的是预期结果。[NGINX 官方镜像标签](https://hub.docker.com/_/nginx/tags)
