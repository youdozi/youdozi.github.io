---
{
  "title": "ローカルで Kubernetes を使う — minikube でデプロイ・更新・ロールバックを練習",
  "description": "minikube の Docker ドライバーで NGINX をデプロイし、HTTP レスポンスと Pod のイメージを確認してから、前のバージョンに戻します。",
  "language": "ja",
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
  "reviewScope": "Docker Hub の NGINX の両タグについて Linux amd64 と arm64 を確認しました。YAML のセレクターとポートの対応を検査し、kubectl 1.27.2 でクライアント側のイメージ変更を実行しました。Docker エンジンに接続できず、クラスターでの動作確認はできませんでした。",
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

minikube でローカルの Kubernetes クラスターを起動し、NGINX Pod を二つデプロイします。localhost で HTTP レスポンスを確認した後、イメージを更新して元に戻し、各段階で Pod のイメージタグを確認します。同じ Deployment と Service で Spring Boot アプリも起動できます。

![Docker を確認し、専用プロファイルを起動してから、NGINX のデプロイと HTTP の確認、イメージの更新とロールバックを行います。各デプロイ段階で Pod の準備ができたらイメージタグを確認します。](/assets/img/architecture/local-kubernetes-minikube-ja.svg)

## Docker を確認して練習用クラスターを起動する

minikube、動作中の Docker エンジン、Bash、curl が必要です。まず `docker version` に `Server` セクションが表示されることを確認します。`Client` しか表示されない場合や接続エラーが出る場合は、先に Docker エンジンへの接続を確認します。[minikube のインストール](https://minikube.sigs.k8s.io/docs/start/) · [Docker ドライバーの要件](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

練習には新規プロファイル名 `local-web` を使います。同名のプロファイルがある場合は、すべてのコマンドで未使用の名前に置き換えてください。練習コマンドの対象は指定したプロファイル内のリソースです。`start` は kubectl の現在のコンテキストを切り替えることがあります。現在のコンテキストを維持する場合は、起動コマンドに `--keep-context` を付けます。Bash 関数 `k` は各コマンドをこのプロファイルに送ります。`k get nodes` でノードが `Ready` か確認します。[minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## NGINX Pod を二つデプロイする

次の内容を `local-web.yaml` に保存します。Deployment は二つの Pod を維持します。readiness プローブは `http` という名前のコンテナポートの `/` に HTTP リクエストを送ります。Service は既定の ClusterIP 型を使い、Service の 80 番ポートを Pod の `http` ポートに対応づけます。Service の `metadata.labels` は一覧の絞り込みに使い、`spec.selector` はトラフィックを受け取る Pod を選びます。[Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [readiness プローブ](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

ロールアウト完了後、両方の Pod に `1/1` が表示され、Service が `ClusterIP` になっていることを確認します。

## localhost で HTTP レスポンスを確認する

最初のターミナルで Service を指定してポート転送を開始します。コマンドの実行中に、別のターミナルから `GET /` を送ります。

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

NGINX の既定ページが返れば、選択された Pod の HTTP レスポンスを確認できています。Service を指定してもポート転送が選ぶ Pod は一つなので、負荷分散の検証にはなりません。選択された Pod が停止した場合は、ポート転送を再実行します。イメージを変更する前に、最初のターミナルで Ctrl+C を押してポート転送を止めます。[kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## イメージを更新してロールバックする

先に現在のイメージタグを確認します。新しいイメージを指定したらロールアウトの完了を待ち、Pod を再確認します。古い Pod が終了中の場合は、一覧から消えてからもう一度確認します。

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

`rollout undo` で Deployment の直前のリビジョンに戻ります。ロールアウト後に準備ができた二つの Pod を確認します。

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

想定するタグは `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine` です。バージョンは Pod のイメージフィールドで確認します。NGINX の既定 HTML からイメージのバージョンは判別できません。

## ロールアウトが止まったら

`rollout status` がタイムアウトしたら、Pod の状態とイベントを確認します。`ErrImagePull` または `ImagePullBackOff` が出たら、タグ、レジストリへの接続、ノードのアーキテクチャを調べます。イメージを取得できても Pod の準備が整わないときは、`describe pod` で HTTP プローブのパスとポートを確認します。

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Spring Boot イメージで同じ手順を試す

[Docker による Spring Boot のデプロイガイド](/ja/posts/2026-12-01-spring-boot-docker-deploy/)の Dockerfile があるディレクトリでイメージをビルドし、プロファイルに読み込みます。この例はアプリが 8080 番ポートで待ち受け、Actuator の既定の `/actuator/health` が有効であることが前提です。[minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [イメージ取得ポリシー](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

`local-web.yaml` があるディレクトリに戻ります。 `local-web.yaml` の `spec.template.spec.containers` にある項目を次の項目に置き換えます。Service の 80 番ポートと `targetPort: http` はそのまま使います。コンテナの `http` ポートは 8080 番を指すようになります。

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

マニフェストを再適用してロールアウトを待ち、最初のターミナルでポート転送を再開します。別のターミナルでヘルスレスポンスが `UP` になり、アプリのサンプル URL が `spring-deploy-demo` を返すことを確認します。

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

次のビルドには新しいタグ `local-2` を使います。読み込み後にマニフェストのタグを変更し、Ctrl+C でポート転送を止めます。マニフェストを再適用してロールアウトを待ち、二つの URL をもう一度確認します。

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

[ローカル Docker デプロイのリハーサル](/ja/posts/2026-12-02-spring-docker-rehearsal/)では、Compose で同様のイメージ交換を練習できます。本番の Ingress、TLS、マネージドストレージとノード障害時の挙動は、本番に近いステージング環境で検証します。

## 練習用プロファイルを削除する

ポート転送の実行中は Ctrl+C で止め、練習用に作ったプロファイルだけを削除します。

```bash
minikube delete -p local-web
```

## 検証範囲

Docker Hub の公式 NGINX イメージの両タグで Linux amd64 と arm64 を確認しました。YAML のセレクターとポートの対応を検査し、kubectl 1.27.2 の `set image --local` がマニフェストのイメージフィールドを変更することを確認しました。Docker エンジンに接続できなかったため、クラスターの起動、HTTP レスポンス、実際の Pod の置き換えとロールバックは実行できませんでした。上記は想定される結果です。[NGINX 公式イメージのタグ](https://hub.docker.com/_/nginx/tags)
