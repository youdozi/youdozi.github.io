---
{
  "title": "Kubernetes lokal nutzen — Deployment, Update und Rollback mit minikube üben",
  "description": "NGINX mit dem Docker-Treiber von minikube bereitstellen, die HTTP-Antwort und die Pod-Images prüfen und zur vorherigen Version zurückkehren.",
  "language": "de",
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
  "reviewScope": "Beide NGINX-Tags auf Docker Hub wurden für Linux amd64 und arm64 geprüft. Die Selektoren und Portzuordnungen im YAML wurden geprüft und der clientseitige Image-Wechsel mit kubectl 1.27.2 ausgeführt. Für einen Clustertest war die Docker Engine nicht erreichbar.",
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

Starten Sie mit minikube einen lokalen Kubernetes-Cluster und stellen Sie zwei NGINX-Pods bereit. Prüfen Sie die HTTP-Antwort auf localhost, wechseln Sie das Image, machen Sie die Änderung rückgängig und kontrollieren Sie dabei die Image-Tags der Pods. Mit demselben Deployment und Service können Sie auch eine Spring-Boot-Anwendung starten.

![Docker prüfen, ein eigenes Profil starten, NGINX bereitstellen und die HTTP-Antwort prüfen. Anschließend das Image wechseln und zurücksetzen. Sobald die Pods bereit sind, in jeder Phase die Image-Tags prüfen.](/assets/img/architecture/local-kubernetes-minikube-de.svg)

## Docker prüfen und einen Übungscluster starten

Sie benötigen minikube, eine laufende Docker Engine, Bash und curl. Prüfen Sie zuerst, ob `docker version` einen Abschnitt `Server` anzeigt. Erscheint nur `Client` oder ein Verbindungsfehler, prüfen Sie zuerst die Verbindung zur Docker Engine. [minikube installieren](https://minikube.sigs.k8s.io/docs/start/) · [Voraussetzungen des Docker-Treibers](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

Verwenden Sie für diese Übung `local-web` als neues Profil. Falls der Name schon vergeben ist, ersetzen Sie ihn in allen Befehlen durch einen freien Namen. Die Übungsbefehle betreffen Ressourcen im angegebenen Profil. `start` kann den aktuellen kubectl-Kontext wechseln. Wenn Sie ihn behalten möchten, ergänzen Sie `--keep-context`. Die Bash-Funktion `k` leitet die Befehle an dieses Profil weiter. Prüfen Sie, ob `k get nodes` einen Knoten als `Ready` anzeigt. [minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## Zwei NGINX-Pods bereitstellen

Speichern Sie Folgendes als `local-web.yaml`. Das Deployment hält zwei Pods vor. Die Readiness-Probe sendet eine HTTP-Anfrage an `/` auf dem Container-Port namens `http`. Der Service verwendet den Standardtyp ClusterIP und verbindet seinen Port 80 mit dem Port `http` der Pods. Über `metadata.labels` erscheint der Service in der gefilterten Abfrage, und `spec.selector` bestimmt, welche Pods Anfragen erhalten. [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [Readiness-Probes](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

Prüfen Sie nach dem Rollout, ob beide Pods `1/1` anzeigen und der Service als `ClusterIP` erscheint.

## Die HTTP-Antwort auf localhost prüfen

Starten Sie die Portweiterleitung über den Service im ersten Terminal. Während der Befehl läuft, senden Sie `GET /` aus einem zweiten Terminal.

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

Die NGINX-Standardseite zeigt, dass der ausgewählte Pod per HTTP antwortet. Die Portweiterleitung wählt auch bei Angabe eines Service einen einzelnen Pod aus. Mit diesem Test lässt sich daher kein Lastenausgleich nachweisen. Wenn der ausgewählte Pod endet, starten Sie die Weiterleitung erneut. Beenden Sie sie vor dem Image-Wechsel mit Strg+C im ersten Terminal. [kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## Das Image wechseln und zurücksetzen

Prüfen Sie zuerst die aktuellen Image-Tags. Warten Sie nach dem Setzen des neuen Images auf das Ende des Rollouts und prüfen Sie die Pods erneut. Falls alte Pods noch beendet werden, warten Sie, bis sie aus der Liste verschwinden, und prüfen Sie erneut.

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Mit `rollout undo` kehren Sie zur vorherigen Revision des Deployments zurück. Prüfen Sie nach dem Rollout die beiden nun bereiten Pods erneut.

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Erwartet werden die Tags `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine`. Lesen Sie zur Versionsprüfung die Image-Felder der Pods aus. Am Standard-HTML von NGINX lässt sich die Image-Version nicht erkennen.

## Wenn ein Rollout hängen bleibt

Bei einem Timeout von `rollout status` prüfen Sie Pod-Status und Ereignisse. Bei `ErrImagePull` oder `ImagePullBackOff` prüfen Sie Tag, Registry-Verbindung und Knotenarchitektur. Wurde das Image geladen und der Pod ist weiterhin nicht bereit, prüfen Sie Pfad und Port der HTTP-Probe in `describe pod`.

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Den Ablauf mit einem Spring-Boot-Image wiederholen

Wechseln Sie in das Verzeichnis mit dem Dockerfile aus der [Anleitung zur Spring-Boot-Bereitstellung mit Docker](/de/posts/2026-12-01-spring-boot-docker-deploy/). Bauen Sie das Image und laden Sie es ins Profil. Das Beispiel setzt voraus, dass die Anwendung auf Port 8080 lauscht und der Actuator-Standardendpunkt `/actuator/health` aktiv ist. [minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [Image-Pull-Richtlinie](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

Wechseln Sie zurück in das Verzeichnis mit `local-web.yaml`. Ersetzen Sie in `local-web.yaml` den bestehenden Eintrag unter `spec.template.spec.containers` durch den folgenden Eintrag. Behalten Sie Service-Port 80 und `targetPort: http` bei. Der Container-Port namens `http` verweist jetzt auf 8080.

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

Wenden Sie das Manifest erneut an und warten Sie auf den Rollout. Starten Sie die Portweiterleitung erneut im ersten Terminal. Prüfen Sie im zweiten Terminal, ob der Health-Endpunkt `UP` meldet und die URL der Beispielanwendung `spring-deploy-demo` zurückgibt.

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

Verwenden Sie beim nächsten Build den neuen Tag `local-2`. Ändern Sie nach dem Laden den Image-Tag im Manifest und beenden Sie die Portweiterleitung mit Strg+C. Wenden Sie das Manifest erneut an, warten Sie auf den Rollout und prüfen Sie beide URLs.

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

Die [lokale Docker-Bereitstellungsübung](/de/posts/2026-12-02-spring-docker-rehearsal/) zeigt einen ähnlichen Image-Wechsel mit Compose. Prüfen Sie Ingress, TLS, verwalteten Speicher und das Verhalten bei Knotenausfällen in einer produktionsnahen Staging-Umgebung.

## Das Übungsprofil entfernen

Falls die Portweiterleitung noch läuft, beenden Sie sie mit Strg+C. Löschen Sie nur das eigens für diese Übung erstellte Profil.

```bash
minikube delete -p local-web
```

## Umfang der Prüfung

Beide offiziellen NGINX-Tags auf Docker Hub wiesen Linux amd64 und arm64 aus. Geprüft wurden die Selektoren und Portzuordnungen im YAML. Mit kubectl 1.27.2 und `set image --local` ließ sich das Image-Feld im Manifest ändern. Da die Docker Engine nicht erreichbar war, konnten Clusterstart, HTTP-Antworten, tatsächlicher Pod-Wechsel und Rollback nicht ausgeführt werden. Die oben genannten Ergebnisse sind Erwartungswerte. [Offizielle NGINX-Image-Tags](https://hub.docker.com/_/nginx/tags)
