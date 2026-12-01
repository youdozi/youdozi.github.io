---
{
  "title": "Utiliser Trivy pour vérifier un Dockerfile, analyser une image et générer une SBOM",
  "description": "Analysez le code source et la configuration dans la pull request, puis analysez l’image finale et générez sa SBOM avant le déploiement.",
  "language": "fr",
  "translationKey": "2026-12-01-trivy-security-guide",
  "routeSlug": "2026-12-01-trivy-security-guide",
  "kind": "post",
  "publishedAt": "2026-12-01T17:42:50+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "trivy",
    "docker",
    "sbom",
    "ci-cd"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "La documentation officielle a été vérifiée. L’analyse du Dockerfile de démonstration, l’analyse de l’image Alpine publique et la génération de la SBOM ont été exécutées sous macOS ARM64. La syntaxe shell de l’exemple de CI a été vérifiée.",
  "reviewSources": [
    "https://trivy.dev/docs/latest/getting-started/installation/",
    "https://trivy.dev/docs/latest/guide/target/filesystem/",
    "https://trivy.dev/docs/latest/guide/target/container_image/",
    "https://trivy.dev/docs/latest/guide/configuration/others/",
    "https://trivy.dev/docs/latest/guide/supply-chain/sbom/",
    "https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/",
    "https://trivy.dev/docs/latest/guide/scanner/vulnerability/",
    "https://github.com/aquasecurity/trivy/releases/tag/v0.76.2"
  ]
}
---

Analysez le code source et la configuration dans la pull request (PR), puis l’image exacte que vous comptez déployer. Même après une correction du Dockerfile, vérifiez les paquets dans l’image construite. Vous pouvez générer une nomenclature logicielle (SBOM) à partir de cette même image.

![Enregistrez l’analyse des sources et de la configuration de la PR dans un rapport JSON. Relevez séparément les vulnérabilités et la SBOM de l’image finale. Dans l’exemple de CI, les résultats HIGH et CRITICAL servent à décider du déploiement.](/assets/img/architecture/trivy-security-guide-fr.svg)

## Choisir les scanners selon la cible

| `--scanners` | Éléments vérifiés | Suite à donner |
| --- | --- | --- |
| `vuln` | Vulnérabilités connues des dépendances système et applicatives | Vérifier les versions installée et corrigée ainsi que le chemin par lequel la dépendance a été introduite. |
| `misconfig` | Configuration Dockerfile, Kubernetes et Terraform | Corriger le fichier déclaratif à l’origine du résultat. |
| `secret` | Clés ou jetons présumés | Si l’identifiant est réel, le révoquer, en émettre un nouveau et déterminer l’étendue de l’exposition. |
| `license` | Licences des paquets et des fichiers | Les comparer à la politique de licences de l’équipe. |

Les scanners activés par défaut dépendent de la cible. Par exemple, avec le format de sortie par défaut, `fs` et `image` activent `vuln` et `secret`. Précisez `--scanners` pour délimiter l’analyse. Sur le système de fichiers, Trivy identifie les dépendances à partir de fichiers pris en charge, dont les fichiers de verrouillage. [Analyse du système de fichiers](https://trivy.dev/docs/latest/guide/target/filesystem/) · [Choix des scanners](https://trivy.dev/docs/latest/guide/configuration/others/) · [Analyse des vulnérabilités](https://trivy.dev/docs/latest/guide/scanner/vulnerability/)

## 1. Vérifier la configuration du Dockerfile

Installez Trivy et partez d’un répertoire d’exercice vide. Ces commandes effectuent une analyse statique d’un Dockerfile de démonstration sans moteur Docker. Le 2026-12-01, la somme SHA-256 du fichier téléchargé depuis la version officielle a été vérifiée et Trivy 0.76.2 a été exécuté sous macOS ARM64. [Guide d’installation](https://trivy.dev/docs/latest/getting-started/installation/) · [Version Trivy 0.76.2](https://github.com/aquasecurity/trivy/releases/tag/v0.76.2)

```sh
mkdir -p trivy-demo
printf '%s\n' 'FROM alpine:3.22' 'USER root' > trivy-demo/Dockerfile
trivy fs --scanners misconfig trivy-demo
```

Trivy a signalé `DS-0002` (`HIGH`) pour `USER root` et `DS-0026` (`LOW`) pour l’absence de `HEALTHCHECK`. Filtrez sur `HIGH,CRITICAL` et définissez le code de sortie à `1` en cas de résultat de ces niveaux.

```sh
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?

printf '%s\n' 'FROM alpine:3.22' 'USER 65532:65532' > trivy-demo/Dockerfile
trivy fs --scanners misconfig --severity HIGH,CRITICAL --exit-code 1 trivy-demo
echo $?
trivy fs --scanners misconfig trivy-demo
```

Le premier `echo $?` a donné `1`, puis `0` après le passage à `USER 65532:65532`. Le dernier rapport, sans filtre, signalait toujours le résultat `LOW`. Pour une application réelle, vérifiez que cet utilisateur a accès aux fichiers nécessaires et que l’application démarre.

## 2. Analyser l’image finale et générer sa SBOM

Récupérez l’image publique `alpine:3.22` depuis le registre et analysez `linux/arm64`. La première commande enregistre un rapport de vulnérabilités. La seconde enregistre une SBOM CycloneDX.

```sh
trivy image --image-src remote --platform linux/arm64 --scanners vuln \
  --format json --output alpine-vuln.json alpine:3.22

trivy image --image-src remote --platform linux/arm64 \
  --format cyclonedx --output alpine.cdx.json alpine:3.22
```

L’exécution du 2026-12-01 a relevé Alpine 3.22.8, 15 entrées dans le rapport de vulnérabilités et 17 composants CycloneDX. Les 15 entrées sont celles du rapport. Le nombre de CVE distinctes se calcule séparément. L’empreinte d’image observée était `alpine@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f`. Les résultats peuvent changer avec le tag ou la base de vulnérabilités.

Par défaut, la sortie CycloneDX liste les composants. Pour y inclure les vulnérabilités, ajoutez explicitement `--scanners vuln`. Avant le déploiement, utilisez l’empreinte de l’image qui sera déployée. Si l’image couvre plusieurs architectures, analysez celle qui correspond à la cible. [Images de conteneurs](https://trivy.dev/docs/latest/guide/target/container_image/) · [SBOM CycloneDX](https://trivy.dev/docs/latest/guide/supply-chain/sbom/) · [Options de la commande image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)

## 3. Exploiter les rapports et le seuil de gravité en CI

Dans cet exemple de CI, lancez l’analyse de la PR depuis le répertoire du code extrait pour créer le rapport JSON. Avant le déploiement, donnez à `IMAGE` l’URL ou la référence par empreinte de l’image à déployer. Les commandes Dockerfile, image et SBOM ci-dessus ont été exécutées directement. Cet exemple n’a été ni installé ni exécuté dans une CI.

```sh
trivy fs --scanners vuln,misconfig,secret --format json --output trivy-fs.json .
trivy image --scanners vuln --severity HIGH,CRITICAL --exit-code 1 "$IMAGE"
```

Limitez l’accès au rapport JSON. Dans les journaux CI, distinguez les erreurs de téléchargement de la base ou d’accès au registre des résultats des scanners. Consignez la version de Trivy, l’heure d’analyse, l’empreinte d’image et les options.

`--ignore-unfixed` masque les vulnérabilités sans version corrigée. Si vous utilisez cette option, conservez un rapport intégral à part et prévoyez un responsable et une date de réexamen pour les éléments restants. [Configuration du code de sortie](https://trivy.dev/docs/latest/guide/configuration/others/) · [Options de la commande image](https://trivy.dev/docs/latest/references/configuration/cli/trivy_image/)
