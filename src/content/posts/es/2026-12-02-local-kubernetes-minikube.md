---
{
  "title": "Kubernetes en local — practica el despliegue, la actualización y la reversión con minikube",
  "description": "Despliega NGINX con el controlador de Docker de minikube, comprueba la respuesta HTTP y las imágenes de los Pods, y vuelve a la versión anterior.",
  "language": "es",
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
  "reviewScope": "Se comprobaron las variantes para Linux amd64 y arm64 de ambas etiquetas de NGINX en Docker Hub, los selectores y la asignación de puertos del YAML, y el cambio de imagen del lado del cliente con kubectl 1.27.2. El motor de Docker no estaba disponible para probar el clúster.",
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

Inicia un clúster local de Kubernetes con minikube y despliega dos Pods de NGINX. Comprueba la respuesta HTTP en localhost, actualiza la imagen, revierte el cambio y revisa en cada etapa las etiquetas de los Pods. También puedes usar el mismo Deployment y Service para ejecutar una aplicación de Spring Boot.

![Comprueba Docker, inicia un perfil dedicado, despliega NGINX y comprueba HTTP. Después actualiza la imagen y revierte el cambio. En cada etapa del despliegue, revisa las etiquetas de imagen cuando los Pods estén listos.](/assets/img/architecture/local-kubernetes-minikube-es.svg)

## Comprueba Docker e inicia el clúster de práctica

Necesitas minikube, un motor de Docker en funcionamiento, Bash y curl. Comprueba que `docker version` muestre la sección `Server`. Si solo aparece `Client` o hay un error de conexión, revisa primero la conexión al motor de Docker. [Instalar minikube](https://minikube.sigs.k8s.io/docs/start/) · [Requisitos del controlador de Docker](https://minikube.sigs.k8s.io/docs/drivers/docker/)

```bash
docker version
```

Usa `local-web` como perfil nuevo para el ejercicio. Si ese nombre ya existe, sustitúyelo en todos los comandos por uno libre. Los comandos del ejercicio actúan sobre los recursos del perfil indicado. `start` puede cambiar el contexto actual de kubectl. Añade `--keep-context` al comando de inicio si necesitas conservarlo. La función de Bash `k` dirige cada comando a ese perfil. Comprueba que `k get nodes` muestre un nodo como `Ready`. [minikube start](https://minikube.sigs.k8s.io/docs/commands/start/) · [minikube kubectl](https://minikube.sigs.k8s.io/docs/commands/kubectl/)

```bash
minikube start -p local-web --driver=docker
k() { minikube kubectl -p local-web -- "$@"; }
k get nodes
```

## Despliega dos Pods de NGINX

Guarda este contenido como `local-web.yaml`. El Deployment mantiene dos Pods y la sonda de disponibilidad envía una petición HTTP a `/` en el puerto del contenedor llamado `http`. El Service usa el tipo predeterminado ClusterIP y asigna su puerto 80 al puerto `http` de los Pods. Las `metadata.labels` del Service permiten encontrarlo con el filtro del listado. El campo `spec.selector` elige los Pods que reciben el tráfico. [Deployment](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/) · [Sondas de disponibilidad](https://kubernetes.io/docs/concepts/workloads/pods/probes/)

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

Cuando termine el despliegue, comprueba que ambos Pods indiquen `1/1` y que el Service aparezca como `ClusterIP`.

## Comprueba la respuesta HTTP en localhost

Inicia el reenvío de puertos a través del Service en la primera terminal. Mientras se ejecuta ese comando, envía `GET /` desde una segunda terminal.

```bash
k port-forward --address 127.0.0.1 service/local-web 18080:80
```

```bash
curl --fail --show-error http://127.0.0.1:18080/
```

La página predeterminada de NGINX confirma que el Pod elegido responde por HTTP. El reenvío selecciona un único Pod incluso si indicas un Service, así que esta comprobación no demuestra el balanceo de carga. Si el Pod elegido termina, vuelve a iniciar el reenvío. Antes de cambiar la imagen, páralo con Ctrl+C en la primera terminal. [kubectl port-forward](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)

## Actualiza la imagen y revierte el cambio

Revisa primero las etiquetas actuales. Tras indicar la imagen nueva, espera a que termine el despliegue y vuelve a revisar los Pods. Si los anteriores aún están terminando, comprueba otra vez cuando desaparezcan del listado.

```bash
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

```bash
k set image deployment/local-web nginx=nginx:1.30.1-alpine
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Usa `rollout undo` para volver a la revisión anterior del Deployment. Una vez acabado el despliegue, revisa los dos Pods que acaban de quedar listos.

```bash
k rollout undo deployment/local-web
k rollout status deployment/local-web --timeout=120s
k get pods -l app=local-web -o 'custom-columns=NAME:.metadata.name,IMAGE:.spec.containers[*].image'
```

Las etiquetas esperadas son `1.30.0-alpine → 1.30.1-alpine → 1.30.0-alpine`. Lee los campos de imagen de los Pods para comprobar la versión. El HTML predeterminado de NGINX no permite identificarla.

## Cuando se atasca un despliegue

Si `rollout status` agota el tiempo de espera, revisa el estado de los Pods y los eventos. Si ves `ErrImagePull` o `ImagePullBackOff`, comprueba la etiqueta, la conexión con el registro y la arquitectura del nodo. Si se descargó la imagen y el Pod sigue sin estar listo, revisa la ruta y el puerto de la sonda HTTP que muestra `describe pod`.

```bash
k get pods -l app=local-web
k describe deployment local-web
k describe pod -l app=local-web
k get events --sort-by=.metadata.creationTimestamp
```

## Repite el proceso con una imagen de Spring Boot

Construye la imagen en el directorio que contiene el Dockerfile de la [guía de despliegue de Spring Boot con Docker](/es/posts/2026-12-01-spring-boot-docker-deploy/) y cárgala en el perfil. El ejemplo supone que la aplicación escucha en el puerto 8080 y que está habilitado el endpoint predeterminado `/actuator/health` de Actuator. [minikube image load](https://minikube.sigs.k8s.io/docs/commands/image/) · [Política de descarga de imágenes](https://kubernetes.io/docs/concepts/containers/images/)

```bash
docker build -t spring-demo:local-1 .
minikube image load -p local-web spring-demo:local-1
```

Vuelve al directorio donde está `local-web.yaml`. En `local-web.yaml`, sustituye el elemento de `spec.template.spec.containers` por el siguiente. Conserva el puerto 80 del Service y `targetPort: http`. El puerto del contenedor llamado `http` ahora apunta al 8080.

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

Vuelve a aplicar el manifiesto y espera el despliegue. Reinicia el reenvío en la primera terminal. En la segunda terminal, comprueba que la respuesta de salud indique `UP` y que la URL de ejemplo devuelva `spring-deploy-demo`.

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

Usa una etiqueta nueva, `local-2`, en la siguiente compilación. Tras cargarla, cambia la etiqueta de la imagen en el manifiesto y detén el reenvío con Ctrl+C. Aplica el manifiesto otra vez, espera el despliegue y comprueba ambas URL.

```bash
docker build -t spring-demo:local-2 .
minikube image load -p local-web spring-demo:local-2
```

El [ensayo de despliegue local con Docker](/es/posts/2026-12-02-spring-docker-rehearsal/) practica un cambio parecido con Compose. Comprueba el Ingress de producción, TLS, el almacenamiento gestionado y el comportamiento ante fallos de nodos en un entorno de preproducción similar al real.

## Elimina el perfil de práctica

Si el reenvío sigue activo, detenlo con Ctrl+C. Elimina únicamente el perfil creado para este ejercicio.

```bash
minikube delete -p local-web
```

## Alcance de la verificación

Se comprobó que las dos etiquetas oficiales de NGINX en Docker Hub incluyen Linux amd64 y arm64. Se revisaron los selectores y la asignación de puertos del YAML. Con kubectl 1.27.2, `set image --local` cambió el campo de imagen del manifiesto. Como el motor de Docker no estaba disponible, no se pudo ejecutar el inicio del clúster, las comprobaciones HTTP, la sustitución real de Pods ni la reversión. Los resultados anteriores son los esperados. [Etiquetas oficiales de la imagen NGINX](https://hub.docker.com/_/nginx/tags)
