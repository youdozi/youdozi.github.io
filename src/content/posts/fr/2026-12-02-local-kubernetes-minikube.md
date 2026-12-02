---
{
  "title": "Kubernetes en local — s’exercer au déploiement, à la mise à jour et au retour arrière avec minikube",
  "description": "Déployez NGINX avec le pilote Docker de minikube, vérifiez la réponse HTTP et les images des Pods, puis revenez à la version précédente.",
  "language": "fr",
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
  "reviewScope": "Les deux tags NGINX ont été vérifiés sur Docker Hub pour Linux amd64 et arm64, ainsi que les sélecteurs et la correspondance des ports dans le YAML. Le changement d’image côté client a été exécuté avec kubectl 1.27.2. Le moteur Docker était inaccessible pour les essais sur le cluster.",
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

Démarrez un cluster Kubernetes local avec minikube, puis déployez deux Pods NGINX. Vérifiez la réponse HTTP sur localhost, changez l’image, revenez à la version précédente et contrôlez les tags d’image des Pods à chaque étape. Vous pouvez aussi utiliser le même Deployment et le même Service pour lancer une application Spring Boot.

![Vérifiez Docker, démarrez un profil dédié, déployez NGINX et vérifiez HTTP. Changez ensuite l’image, puis revenez à la version précédente. À chaque déploiement, contrôlez les tags d’image dès que les Pods sont prêts.](/assets/img/architecture/local-kubernetes-minikube-fr.svg)

## Vérifier Docker et démarrer un cluster d’exercice

Il vous faut minikube, un moteur Docker en marche, Bash et curl. Vérifiez d’abord que `docker version` affiche une section `Server`. Si vous voyez seulement `Client` ou une erreur de connexion, vérifiez la connexion au moteur Docker avant de poursuivre. [Installer minikube](https://minikube.sigs.k8s.io/docs/start/) · [Prérequis du pilote Docker](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

Utilisez `local-web` comme nouveau profil pour cet exercice. Si le nom est pris, remplacez-le par un nom disponible dans toutes les commandes. Les commandes de l’exercice ciblent les ressources du profil indiqué. `start` peut modifier le contexte kubectl courant. Ajoutez `--keep-context` à la commande de démarrage pour le conserver si nécessaire. La fonction Bash `k` dirige chaque commande vers ce profil. Vérifiez que `k get nodes` affiche un nœud à l’état `Ready`. [minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## Déployer deux Pods NGINX

Enregistrez ce contenu dans `local-web.yaml`. Le Deployment maintient deux Pods et la sonde de disponibilité envoie une requête HTTP à `/` sur le port du conteneur nommé `http`. Le Service utilise le type par défaut ClusterIP et relie son port 80 au port `http` des Pods. Les `metadata.labels` du Service permettent de le retrouver avec le filtre de la liste. Le champ `spec.selector` désigne les Pods qui reçoivent le trafic. [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [Sondes de disponibilité](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

Une fois le déploiement terminé, vérifiez que les deux Pods affichent `1/1` et que le Service apparaît avec le type `ClusterIP`.

## Vérifier la réponse HTTP sur localhost

Démarrez la redirection de port via le Service dans le premier terminal. Pendant que la commande s’exécute, envoyez une requête `GET /` depuis un autre terminal.

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

La page NGINX par défaut confirme que le Pod choisi répond en HTTP. La redirection sélectionne un seul Pod, même si vous indiquez un Service. Ce test ne permet donc pas de vérifier la répartition de charge. Si le Pod choisi s’arrête, relancez la redirection. Avant de changer l’image, arrêtez-la avec Ctrl+C dans le premier terminal. [kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## Mettre à jour l’image et revenir à la version précédente

Relevez d’abord les tags d’image actuels. Après avoir indiqué la nouvelle image, attendez la fin du déploiement et examinez à nouveau les Pods. Si les anciens Pods sont encore en cours d’arrêt, vérifiez de nouveau après leur disparition de la liste.

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Utilisez `rollout undo` pour revenir à la révision précédente du Deployment. Une fois le déploiement terminé, vérifiez les deux Pods qui viennent de devenir disponibles.

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Les tags attendus sont `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine`. Consultez les champs image des Pods pour vérifier la version. Le HTML par défaut de NGINX ne permet pas d’identifier la version de l’image.

## Quand un déploiement se bloque

Si `rollout status` atteint son délai maximal, consultez l’état des Pods et les événements. Pour `ErrImagePull` ou `ImagePullBackOff`, vérifiez le tag, l’accès au registre et l’architecture du nœud. Si l’image a été récupérée et que le Pod reste indisponible, examinez le chemin et le port de la sonde HTTP signalés par `describe pod`.

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Reprendre cet exercice avec une image Spring Boot

Construisez l’image depuis le répertoire contenant le Dockerfile du [guide de déploiement de Spring Boot avec Docker](/fr/posts/2026-12-01-spring-boot-docker-deploy/), puis chargez-la dans le profil. L’exemple suppose que l’application écoute sur le port 8080 et que le point d’accès par défaut `/actuator/health` d’Actuator est activé. [minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [Politique de récupération d’images](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

Revenez dans le répertoire contenant `local-web.yaml`. Dans `local-web.yaml`, remplacez l’élément existant sous `spec.template.spec.containers` par celui-ci. Conservez le port 80 du Service et `targetPort: http`. Le port du conteneur nommé `http` correspond désormais à 8080.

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

Appliquez de nouveau le manifeste et attendez la fin du déploiement. Relancez la redirection de port dans le premier terminal. Dans le second, vérifiez que la réponse de santé indique `UP` et que l’URL de l’application d’exemple renvoie `spring-deploy-demo`.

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

Utilisez le nouveau tag `local-2` pour la prochaine construction. Après avoir chargé l’image, modifiez son tag dans le manifeste et arrêtez la redirection avec Ctrl+C. Réappliquez le manifeste, attendez la fin du déploiement et vérifiez de nouveau les deux URL.

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

La [répétition de déploiement Docker en local](/fr/posts/2026-12-02-spring-docker-rehearsal/) montre un changement d’image similaire avec Compose. Vérifiez l’Ingress de production, TLS, le stockage géré et le comportement en cas de panne d’un nœud dans un environnement de préproduction proche de la production.

## Supprimer le profil d’exercice

Si la redirection est toujours active, arrêtez-la avec Ctrl+C. Supprimez uniquement le profil créé pour cet exercice.

```bash
minikube delete -p local-web
```

## Périmètre de vérification

Les deux tags officiels NGINX sur Docker Hub proposaient Linux amd64 et arm64. Les sélecteurs et les correspondances de ports du YAML ont été vérifiés. La commande `set image --local` de kubectl 1.27.2 a modifié le champ image du manifeste. Le moteur Docker étant inaccessible, le démarrage du cluster, les réponses HTTP, le remplacement effectif des Pods et le retour arrière n’ont pas pu être testés. Les résultats ci-dessus sont ceux attendus. [Tags officiels de l’image NGINX](https://hub.docker.com/_/nginx/tags)
