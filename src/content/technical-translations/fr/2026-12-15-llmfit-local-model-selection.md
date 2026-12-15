---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "LLM en local, partie 1 · Trouver avec llmfit un modèle adapté à votre ordinateur",
  "description": "Inspectez le processeur, le GPU et la mémoire avec llmfit, puis faites varier la quantification et le contexte pour comparer les estimations de mémoire et de vitesse. Mesurez la vitesse de génération avec un modèle déjà installé.",
  "categories": [
    "util"
  ],
  "tags": [
    "llm",
    "local-ai",
    "llmfit",
    "ollama"
  ],
  "sourcePath": "src/content/posts/en/2026-12-15-llmfit-local-model-selection.md",
  "sourceSha256": "e1213fc1707e6b67c211f47e798b8ddbc35016dce2a9b8b3253d74a8a8ec44a0",
  "draftSha256": "29aaa6913a7ced143439cbc25fa157bf42eb605eca5ab5f003d614560237d7d7",
  "manifestPath": ".pipeline/technical-translations/batch-382/manifest.json",
  "manifestSha256": "1cd4669694c52074d64f9222693265ce9e06c63e89928365ab19df9df06afbe1",
  "publishedAt": "2026-12-15T21:40:29.409Z",
  "updatedAt": "2026-12-15T21:40:29.409Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 383,
    "approvedAt": "2026-12-15T21:40:29.409Z",
    "basis": "The owner requested all missing language editions of the published llmfit model selection and Magnitude MoE inference articles from PR #382. The delegated publication instruction covers only these two articles in Japanese, Simplified Chinese, German, French, Spanish, Russian and Hindi and their localized diagrams, pinned in PR #383."
  }
}
---

llmfit aide à choisir une quantification et une taille de contexte adaptées à votre ordinateur avant de télécharger un modèle. Dans l’[introduction à Ollama](/en/posts/2026-11-05-local-llm-at-home/), un seul modèle servait à résumer une note. Vous pouvez ici comparer la mémoire nécessaire à ce même modèle dans deux conditions et vérifier sa vitesse de génération réelle si vous l’avez déjà installé dans Ollama. L’article suivant explique [comment Magnitude répartit un modèle entre la mémoire du GPU, la RAM et le SSD](/en/posts/2026-12-15-magnitude-moe-inference/).

## Détecter le matériel et modifier les paramètres des recommandations

Utilisez llmfit `v1.1.26`, publié le 14 décembre 2026 (UTC). Téléchargez le binaire et la somme de contrôle pour votre système et votre architecture, vérifiez l’archive et ajoutez au PATH l’exécutable placé dans un répertoire utilisateur. L’exercice nécessite un shell POSIX et jq. La documentation officielle décrit la détection de NVIDIA, AMD, Intel et d’autres matériels sous Linux, de Metal et de la mémoire unifiée sur Apple Silicon, ainsi que des CPU, de la RAM et des GPU NVIDIA via `nvidia-smi` sous Windows. Vérifiez la prise en charge par le moteur d’exécution séparément de la détection du GPU. [Version officielle](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [Plateformes prises en charge](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

Les cœurs CPU comptent pour l’inférence sur le processeur ou lorsqu’une partie du calcul lui est confiée. La bande passante mémoire du GPU influe sur la vitesse de lecture des poids nécessaires à la génération de chaque jeton. Un GPU dédié possède sa propre VRAM, distincte de la RAM système. Le transfert d’une partie du calcul vers le CPU dépend du modèle et du moteur d’exécution. Sur Apple Silicon, le CPU et le GPU partagent la mémoire physique. Si le rapport indique 16 GB de RAM et 16 GB de mémoire GPU, il s’agit d’un même espace que le système et les autres applications utilisent aussi. [Notation et estimation](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![Détecter le CPU, le GPU et la mémoire, modifier le budget et le contexte, planifier la quantification et mesurer le décodage si le modèle est installé](/assets/diagrams/technical/fr-2026-12-15-llmfit-local-model-selection.svg)

La première commande affiche le matériel détecté. Calculez ensuite les recommandations avec les paramètres actuels, puis avec un budget de RAM de 62.5 %, et enfin avec le même budget et une limite de contexte portée à 16,384. Sur un système à mémoire unifiée, `--ram-percent` limite aussi la mémoire du GPU. Avec un GPU dédié, `--memory-percent` fixe une limite en pourcentage de la VRAM détectée. Vous pouvez fournir des valeurs hypothétiques avec `--memory`, `--ram` et `--cpu-cores`. Ces options modifient les données utilisées pour l’estimation. Vérifiez toute valeur matérielle inattendue avant de vous appuyer sur les recommandations. [Options de la CLI](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

```sh
llmfit --version
llmfit system --no-dashboard --no-cluster

fit() {
  llmfit fit --no-dashboard --no-cluster --json --codes --limit 3 "$@" |
    jq -e '.models[] | {name, best_quant, runtime, run_mode, fit_level,
      effective_context_length, utilization_pct, estimated_tps, measured_tps,
      estimate_confidence}'
}
fit --max-context 4096
fit --ram-percent 62.5 --max-context 4096
fit --ram-percent 62.5 --max-context 16384
fit --cpu-cores 4 --max-context 4096
fit --memory-percent 75 --max-context 4096
```

Les deux dernières commandes font varier séparément le nombre de cœurs CPU et le budget de mémoire du GPU détecté par rapport aux paramètres de départ. Modifier le nombre de cœurs CPU peut laisser l’estimation de vitesse inchangée si le même GPU effectue le calcul. Pour un GPU dédié, considérez la limite de VRAM séparément de la RAM du système. Pour limiter la mémoire partagée d’un système à mémoire unifiée, utilisez l’option `--ram-percent` présentée plus haut.

Sur un Apple M2 avec 16 GB de mémoire unifiée sous macOS arm64, la première ligne est passée de `mlx-8bit` à `mlx-4bit`. Le relèvement de la limite de contexte a aussi changé la liste des candidats retenus. Cet essai porte sur le **calcul des recommandations**. `effective_context_length` est le contexte utilisé pour estimer la mémoire de la ligne, et `estimated_tps` estime le nombre de jetons générés par seconde. Si `measured_tps` est renseigné, vérifiez s’il provient de votre exécution ou d’un résultat communautaire sur du matériel équivalent. Le score global tient compte de l’adéquation au matériel, de la vitesse et de la qualité. Le classement peut donc différer de celui établi d’après la seule vitesse de génération. [Notation et provenance des vitesses](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## Faire varier séparément la quantification et le contexte

`fit` choisit automatiquement une quantification. Utilisez `plan` pour garder le même modèle et observer l’effet de chaque réglage. La quantification des poids modifie l’espace dont le modèle a besoin. Un contexte plus long peut agrandir le cache KV, qui conserve les clés et les valeurs des jetons précédents. Dans cet exercice, le cache KV garde le format FP16.

```sh
model='Qwen/Qwen3-4B-Instruct-2507'
for ctx in 4096 16384; do
  for quant in Q4_K_M Q8_0; do
    llmfit plan "$model" --context "$ctx" --quant "$quant" --kv-quant fp16 \
      --no-dashboard --no-cluster --json |
      jq -e '{context, quantization, disk_size_gb,
        gpu_min_gb: (.run_paths[] | select(.path == "gpu").minimum.vram_gb),
        estimated_tps: .current.estimated_tps}'
  done
done
```

| Contexte | Quantification des poids | Stockage estimé des poids (GB) | Minimum estimé pour l’exécution sur GPU (GB) | Vitesse de décodage estimée (tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

Le tableau arrondit les **résultats de llmfit** obtenus sur le même M2. Avec le contexte plus grand, l’espace occupé par les poids est resté stable et la mémoire estimée pour l’exécution sur GPU a augmenté. L’estimation du décodage est restée identique pour ces entrées, alors que la vitesse de décodage réelle et le temps de traitement d’un long prompt peuvent varier. L’exécution sur GPU présentée dans le tableau utilise la mémoire unifiée. Les formats de fichiers, les tampons du moteur et les requêtes simultanées peuvent influer sur la taille réelle des fichiers et les allocations. [Champs renvoyés par plan](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## Mesurer la vitesse de génération avec un modèle installé

Lancez ces commandes si un serveur Ollama fonctionne avec la configuration exclusivement locale de l’introduction et si le tag Q4_K_M est déjà installé. L’exemple s’arrête avant d’envoyer une requête d’inférence s’il ne trouve pas le tag et la quantification exacts. Il conserve le même prompt et ne modifie que le contexte. Les étapes précédentes de recommandation et de planification fonctionnent sans modèle installé. [Lister les modèles locaux](https://docs.ollama.com/api/tags), [API de génération et champs de durée](https://docs.ollama.com/api/generate)

```sh
(
  set -eu
  base='http://127.0.0.1:11434'
  model='qwen3:4b-instruct-2507-q4_K_M'
  curl --noproxy '*' -fsS "$base/api/tags" |
    jq -e --arg model "$model" '.models[] | select(.name == $model and
      .details.quantization_level == "Q4_K_M") | {name, digest}' || exit 1

  for ctx in 4096 16384; do
    for run in 1 2 3; do
      payload=$(jq -n --arg model "$model" --argjson ctx "$ctx" '{
        model: $model, prompt: "List five steps for organizing a bookshelf.",
        stream: false, keep_alive: 0,
        options: {num_ctx: $ctx, num_predict: 128, temperature: 0}
      }')
      curl --noproxy '*' -fsS --max-time 180 "$base/api/generate" \
        -H 'Content-Type: application/json' -d "$payload" |
        jq -e --argjson ctx "$ctx" --argjson run "$run" '
          select(.done == true and .eval_count > 0 and .eval_duration > 0) |
          {ctx: $ctx, run: $run, prompt_eval_count, eval_count, load_duration,
            decode_tps: (.eval_count * 1000000000 / .eval_duration)}'
    done
  done
)
```

`eval_duration` est exprimé en nanosecondes. Le débit calculé couvre uniquement le décodage. Le chargement du modèle et l’évaluation du prompt sont comptés séparément. Avec `keep_alive: 0`, le modèle est déchargé après chaque requête, même si le système peut garder le fichier en cache. Relevez les trois exécutions et le nombre de jetons générés dans chaque condition et vérifiez le placement et le contexte réels avec `ollama ps` pendant une requête. Un prompt court comme celui-ci permet d’éprouver la limite de contexte configurée. Pour étudier le coût d’une entrée longue, envoyez le même long prompt dans les deux conditions et relevez le nombre de jetons effectivement traités par le moteur. La requête API et le calcul ont été testés avec un serveur simulé temporaire sur l’interface de bouclage. La vitesse d’inférence réelle d’Ollama n’a pas été mesurée.
