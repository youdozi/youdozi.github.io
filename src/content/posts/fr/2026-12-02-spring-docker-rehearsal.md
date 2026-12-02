---
{
  "kind": "post",
  "publishedAt": "2026-12-02T06:42:19+09:00",
  "language": "fr",
  "translationKey": "2026-12-02-spring-docker-rehearsal",
  "routeSlug": "2026-12-02-spring-docker-rehearsal",
  "title": "Répéter un déploiement Linux avec Docker — du remplacement de l’image Spring Boot au retour arrière",
  "description": "Remplacez une image Spring Boot par son digest dans Docker Desktop, revenez à la version précédente, puis vérifiez le démarrage systemd sur une VM Linux distincte.",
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
  "reviewScope": "Vérification de la configuration Compose et de l’erreur de variable manquante sur macOS ARM64. Les étapes Docker Engine et systemd sont fournies pour l’exercice.",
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

Dans la VM Linux de Docker Desktop, répétez le remplacement et le retour arrière d’une image Spring Boot dans le même projet Compose, à partir des digests de deux images envoyées à un registre local. La répétition réussit si Actuator indique `UP` et si l’application renvoie la version exacte à chaque étape de `0.9.0 → 1.0.0 → 0.9.0`. La vérification effectuée portait sur la configuration Compose sous macOS ARM64. Vérifiez le démarrage après redémarrage sur une VM Linux distincte, puis le TLS réel et les services externes en préproduction. Préparez Java 21, Maven, Actuator et le Dockerfile multi-étapes à partir de [l’exemple de déploiement Spring Boot précédent](/fr/posts/2026-12-01-spring-boot-docker-deploy/).

![Construire deux images de version et les pousser vers le registre local. Enregistrer les digests du push, lancer Compose pull puis up et vérifier l’état de santé et la version. Après le remplacement, répéter avec le digest précédent.](/assets/img/architecture/spring-docker-rehearsal-fr.svg)

Les trois premières étapes du schéma s’appliquent à chaque version. Si le remplacement échoue, répétez les vérifications avec le dernier digest dont le fonctionnement a été confirmé. Même après un remplacement réussi, revenez à l’ancienne version pour répéter la procédure de reprise.

## Que vérifier dans chaque environnement

| Environnement | Points à vérifier |
| --- | --- |
| VM Linux de Docker Desktop | Construction d’images Linux, publication des ports, push et pull via le registre local, remplacement et retour arrière avec Compose |
| VM Linux distincte | Architecture CPU de production, démarrage systemd, propriétaire et permissions des fichiers, pare-feu, proxy |
| Préproduction | TLS et domaine réels, droits sur le registre privé, accès aux services externes, base de données managée |

Docker Desktop exécute le moteur dans une VM Linux et lui transmet le trafic reçu sur les ports publiés de l’hôte. Si la production utilise x86-64, vérifiez l’image `linux/amd64` et son démarrage sur cette architecture, même si la construction réussit sur un Mac ARM64. [Réseau de Docker Desktop](https://docs.docker.com/desktop/features/networking/) · [Constructions multiplateformes](https://docs.docker.com/build/building/multi-platform/)

## Renvoyer la version dans la réponse

Remplacez la méthode `home()` de `DeployDemoApplication` de l’article précédent. Conservez l’import de `GetMapping` et la configuration Actuator existants.

```java
@GetMapping("/")
public String home() {
    return System.getenv("APP_RELEASE");
}
```

Ajoutez ces deux lignes à l’étape d’exécution du Dockerfile, après le dernier `FROM`. La valeur transmise à la construction devient une variable d’environnement dans le conteneur.

```dockerfile
ARG APP_RELEASE=dev
ENV APP_RELEASE=${APP_RELEASE}
```

## Pousser deux versions vers un registre local

Il vous faut Bash, la CLI Docker et Compose, `curl` et `jq`. Exécutez les blocs dans l’ordre depuis la racine du projet. Vérifiez que le contexte courant pointe vers Docker Desktop sur cette machine, que le moteur est joignable et que les ports `5500` et `18080`, le nom du registre et celui du projet Compose sont libres. Réservez ce registre HTTP à vos images de test personnelles.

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

Avant Docker Engine 28.0.0, les hôtes du même réseau de niveau 2 peuvent atteindre des ports publiés sur localhost. Avec ces versions, effectuez l’exercice dans un réseau isolé de confiance. Un vrai registre doit utiliser TLS et un contrôle d’accès. [Publication des ports Docker](https://docs.docker.com/engine/network/port-publishing/) · [Déploiement d’un registre CNCF Distribution](https://distribution.github.io/distribution/about/deploying/)

Extrayez de la sortie du push le digest du tag et vérifiez que `sha256:` est suivi de 64 caractères hexadécimaux minuscules. Le bloc s’arrête si la construction, le push ou la vérification du digest échoue. Chaque fichier de version enregistre `APP_IMAGE` sous la forme `repo@sha256:…`. [Récupérer une image par digest](https://docs.docker.com/reference/cli/docker/image/pull/)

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

## Remplacer l’image et revenir en arrière dans le même projet Compose

Enregistrez `compose.yaml` à la racine du projet. `APP_IMAGE` est obligatoire et le port de l’application est publié sur `127.0.0.1:18080` côté hôte.

```yaml
services:
  app:
    image: "${APP_IMAGE:?Set APP_IMAGE to the release digest}"
    ports:
      - "127.0.0.1:18080:8080"
```

Exécutez ce bloc Bash dans le même répertoire. Il supprime la variable `APP_IMAGE` héritée pour utiliser la valeur de chaque `--env-file` et affiche la référence avec `config --images`. Il lance `up` après la réussite de `pull app`. Si un bloc échoue, examinez la cause avant de passer au suivant. [Priorité des variables Compose](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) · [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

Après le lancement, le bloc peut commencer des vérifications pendant 30 secondes, avec un délai maximal de deux secondes par requête HTTP. Pour réussir, `/actuator/health` doit indiquer un `status` égal à `UP` et le corps de `/` doit correspondre exactement à la chaîne de version. Le bloc affiche les journaux de l’application si `up` ou le contrôle de la réponse échoue. Si la nouvelle version échoue, il tente de restaurer l’ancienne et se termine en échec.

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

Voici l’ordre attendu des versions dans les réponses si les trois vérifications réussissent.

```text
0.9.0
1.0.0
0.9.0
```

Remplacer un seul conteneur peut interrompre brièvement le service. Le retour à l’image précédente laisse le schéma et les données de la base dans leur état actuel. Vérifiez séparément que l’ancienne application sait lire et écrire avec le schéma migré. [Exercice de retour arrière avec Spring Boot et PostgreSQL](/fr/posts/2026-11-29-spring-postgres-rollback/)

Après l’exercice, supprimez le projet Compose créé, le conteneur du registre et ses volumes anonymes. Les fichiers de version et les images en cache restent disponibles pour vérification.

```bash
(
  set -e
  unset APP_IMAGE
  docker compose -p spring-rehearsal --env-file release-0.9.0.env down
  docker rm -fv spring-rehearsal-registry
)
```

## Vérifier le démarrage avec systemctl sur une VM Linux distincte

Utilisez une VM de test systemd séparée, avec le service `docker.service` de Docker Engine en mode rootful et le plug-in Compose. Placez dans `/opt/spring-rehearsal` le même `compose.yaml` et un fichier `release-current.env` contenant la dernière référence d’image vérifiée. Dans la VM, `127.0.0.1` désigne la VM elle-même. L’hôte, le port et le dépôt de l’image doivent correspondre à un registre joignable depuis cette VM. Utilisez un digest vérifié servi par ce registre et une image pour l’architecture de la VM. Pour une image privée, donnez au compte administrateur qui lance le pull un accès en lecture.

Vérifiez le chemin absolu de Docker. S’il diffère de `/usr/bin/docker`, modifiez les commandes suivantes et les deux chemins d’exécution de l’unité. Vérifiez le digest enregistré puis récupérez l’image à l’avance dans le moteur rootful.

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

Enregistrez le contenu suivant dans `/etc/systemd/system/spring-rehearsal.service`. Après le démarrage de Docker, l’unité lance l’image déjà disponible localement. Elle évite le pull au démarrage pour ne pas attendre la connexion au registre, l’authentification ou le téléchargement. L’image correspondant au digest indiqué doit donc déjà être dans ce moteur. [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html)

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

Vérifiez et enregistrez l’unité. Lancez les contrôles d’état et des réponses HTTP ci-dessous avant de redémarrer la VM de test, puis répétez-les après le démarrage.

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

Après reconnexion, consultez l’état et le journal du démarrage en cours, puis vérifiez les réponses HTTP. L’exemple suppose que `release-current.env` désigne l’image vérifiée de `0.9.0`. L’état `active (exited)` indique que la commande de démarrage a réussi. La surveillance continue de l’application et le contrôle de son état de santé s’effectuent séparément.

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

## Ce qui a été vérifié

Sur macOS ARM64, la CLI Docker 24.0.5 n’a pas pu se connecter au moteur `desktop-linux`. Compose v2.20.2-desktop.1 a résolu deux digests factices et la redirection de port `18080:8080`, et a rejeté une configuration sans la valeur obligatoire `APP_IMAGE`. La construction d’image, le push vers le registre, le remplacement et le retour arrière du conteneur, l’enregistrement de l’unité systemd et le redémarrage de la VM n’ont pas été exécutés.
