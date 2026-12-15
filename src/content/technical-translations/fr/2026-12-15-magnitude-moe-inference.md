---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "LLM en local, partie 2 · Comment Magnitude répartit les MoE entre la mémoire GPU, la RAM et le SSD",
  "description": "Suivez le placement des experts et la lecture anticipée à partir d’un petit exemple, puis testez l’inférence locale dans Magnitude. Découvrez les conditions d’une comparaison avec Ollama et les limites de la lecture en continu depuis le SSD.",
  "categories": [
    "util"
  ],
  "tags": [
    "llm",
    "local-ai",
    "magnitude",
    "moe",
    "ollama"
  ],
  "sourcePath": "src/content/posts/en/2026-12-15-magnitude-moe-inference.md",
  "sourceSha256": "7724bc43823f3f602ad10b1b5304f9417df70e6a7a2d88c09f5cd362b29f4050",
  "draftSha256": "861998a2ea4125e2d328e3874b0e093a00f6c960447bc47b5baada58dac01f28",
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

Lorsqu’il exécute un modèle MoE clairsemé pris en charge, Magnitude garde les poids les plus utilisés en mémoire rapide et récupère les poids des experts dont il a besoin depuis la RAM ou le SSD. Cette possibilité est utile quand le modèle entier ne tient pas sur le GPU, à condition que le moteur fournisse les bons poids à temps pour chaque jeton. Après l’[introduction à Ollama](/en/posts/2026-11-05-local-llm-at-home/) et le [choix d’un modèle avec llmfit](/en/posts/2026-12-15-llmfit-local-model-selection/), cet article examine la différence entre la taille du modèle et le placement réel de ses poids. [Dépôt Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## D’où viennent les experts sélectionnés par le routeur ?

Une couche de mélange d’experts (Mixture of Experts, MoE) contient plusieurs réseaux experts qui remplissent la même fonction. Le routeur examine la représentation du jeton à l’entrée de la couche et choisit les experts à exécuter. Le nombre total de paramètres inclut tous les experts. Pour traiter un jeton, le modèle mobilise les experts actifs et ses calculs partagés. Les experts nécessaires au jeton suivant dépendent de l’entrée et de la couche.

Prenons un GPU dédié. Dans le placement à plusieurs niveaux décrit par Magnitude, les couches partagées et les experts les plus utilisés restent en VRAM. Le groupe d’experts suivant par fréquence d’utilisation se trouve dans la RAM système. Les autres poids restent sur le SSD. La lecture anticipée prépare les poids susceptibles d’être nécessaires pour que les transferts puissent se dérouler en parallèle des calculs. Les poids déjà présents en VRAM sont utilisables immédiatement et ceux en RAM peuvent être transférés au GPU. S’ils manquent dans les deux niveaux, il peut falloir lire le SSD. Sur Apple Silicon, le CPU et le GPU partagent une mémoire unifiée. Les deux espaces physiques d’un système à GPU dédié ne s’y retrouvent pas directement. [Placement à plusieurs niveaux](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![Pour chaque expert sélectionné, chercher dans la mémoire GPU, puis dans la RAM et sur le SSD, mettre à jour le cache GPU si nécessaire et afficher le compte par source](/assets/diagrams/technical/fr-2026-12-15-magnitude-moe-inference.svg)

### Reproduire les accès au cache et au SSD sans modèle

Dans cet exemple en Python 3, le cache GPU peut accueillir deux blocs d’experts. Un expert présélectionné est traité par jeton. La RAM contient B, le SSD contient A, B et C, et le GPU contient A au départ. Si un expert manque dans le GPU, le programme note sa provenance et le place dans le cache GPU. Si nécessaire, il évince l’entrée utilisée le moins récemment. L’exercice omet le routeur, les mises à jour du cache en RAM, les transferts parallèles aux calculs et la lecture anticipée. Il parcourt ces branches sans lire de poids réels depuis un SSD.

```python
from collections import Counter, OrderedDict

gpu = OrderedDict.fromkeys(["A"])
ram = {"B"}
ssd = {"A", "B", "C"}
counts = Counter()

for expert in ("A", "B", "C", "B", "A"):
    if expert in gpu:
        source = "gpu"
    elif expert in ram:
        source = "ram"
    elif expert in ssd:
        source = "ssd"
    else:
        raise KeyError(expert)

    gpu[expert] = None
    gpu.move_to_end(expert)
    if len(gpu) > 2:
        gpu.popitem(last=False)
    counts[source] += 1
    print(expert, source, ",".join(gpu))

print(dict(counts))
```

Voici le résultat obtenu avec Python 3.13.0.

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

Le dernier A se trouvait sur le GPU lors de la première requête. Le chargement de C l’a évincé. Pendant l’inférence, des défauts de cache répétés peuvent laisser le GPU en attente si la lecture anticipée ne les couvre pas. La latence et la bande passante du SSD, le débit de l’interconnexion GPU et la mémoire disponible entrent en jeu. Le moteur a aussi besoin d’espace de travail pour les experts actifs, les poids partagés, les tampons d’exécution et l’état du contexte. Ces compteurs résultent d’une simulation avec une entrée précise. Ils ne mesurent ni les lectures du SSD par le moteur ni son débit.

## Vérifier l’environnement pris en charge et essayer un petit modèle

La CLI de Magnitude `0.3.33` est sortie le 15 décembre 2026 (UTC). La documentation de compatibilité décrit Metal avec macOS 15 ou une version ultérieure sur Apple Silicon, CUDA avec NVIDIA Ampere (capacité de calcul 8.0) ou plus récent et le pilote adapté sous Linux et Windows, ainsi que Vulkan 1.3 avec des exigences matérielles supplémentaires. Les Mac Intel utilisent le CPU. Un système dont le GPU ne remplit pas les conditions peut disposer d’un mode CPU. Vérifiez séparément la prise en charge de la famille du modèle et de son format. [Version officielle](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [Compatibilité des moteurs](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

Une fois la CLI installée et le service local lancé, exécutez ces commandes pour consulter le moteur détecté, les périphériques, les familles compatibles et les modèles installés. Si le service est arrêté, lancez `magnitude serve` dans un terminal séparé depuis la CLI installée. `models show` affiche des estimations de placement et de vitesse parfois disponibles avant le téléchargement du modèle. Si vous les notez avec des mesures tirées d’une génération réelle, indiquez qu’il s’agit d’estimations. [Référence de la CLI](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

Utilisez un petit modèle dense pour vérifier que le moteur génère effectivement des jetons. Ces commandes téléchargent dans un répertoire temporaire le fichier d’environ 229 MB du modèle LFM2.5-350M Q4_K_M publié par l’auteur du modèle. Il faut un shell POSIX, curl, shasum et jq. [GGUF officiel et SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

```sh
model_dir=$(mktemp -d)
gguf='LFM2.5-350M-Q4_K_M.gguf'
revision='657e078c94084481950a2d555a941481f715536b'
sha256='7e6f72643caafc9a68256686638c4d7916f2cec76d1df478d4c3ddcd95a6aed4'
(
  set -eu
  cd "$model_dir"
  curl -fsSL "https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/$revision/$gguf" -o "$gguf"
  printf '%s  %s\n' "$sha256" "$gguf" | shasum -a 256 -c
)
```

Une fois la somme de contrôle vérifiée, ajoutez le répertoire temporaire et cherchez l’identifiant du modèle correspondant au GGUF dans la liste. Si l’analyse est encore en cours, consultez de nouveau la liste après sa fin.

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

Remplacez la valeur de substitution par cet identifiant, réglez le contexte sur 4,096 et chargez le modèle. Si Magnitude est encore en train de l’optimiser, attendez que le modèle soit prêt.

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

Envoyez une requête locale sur le port par défaut. Si vous avez lancé le service sur un autre port, remplacez le port dans l’URL. [Points d’accès à l’API Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

```sh
payload=$(jq -n --arg model "$model_id" '{
  model: $model, messages: [{role: "user", content: "Name three colors."}],
  max_tokens: 32, temperature: 0, stream: false
}')
curl --noproxy '*' -fsS --max-time 120 \
  http://127.0.0.1:10100/inference/v1/chat/completions \
  -H 'Content-Type: application/json' -d "$payload" |
  jq -e 'select((.choices[0].message.content // "") | length > 0) |
    {finish_reason: .choices[0].finish_reason, text: .choices[0].message.content, usage}'
```

La CLI et le moteur de la version publiée ont été exécutés depuis un répertoire temporaire sur un Apple M2 avec 16 GB de mémoire unifiée et macOS arm64. Magnitude a détecté Metal. La requête a signalé 13 jetons de prompt et 32 jetons générés avant de s’arrêter à la limite `length`. Comme il s’agit d’un modèle dense, la requête ne permet pas de vérifier la lecture en continu des experts MoE depuis le SSD. Une fois l’essai terminé, vous pouvez décharger le modèle avec `magnitude models stop "$model_id"` et retirer le dossier avec `magnitude models folders remove "$model_dir"`.

## Dans quelles conditions comparer avec Ollama ?

Comparez les vitesses uniquement si les deux moteurs peuvent exécuter **le même fichier GGUF**. Le nom du modèle peut être identique alors que la somme SHA-256 du fichier quantifié, le tokenizer ou le modèle de conversation appliqué par le moteur diffèrent. Pour importer le même fichier dans Ollama, donnez son chemin local dans `FROM` dans un Modelfile. Dans Magnitude, ajoutez le dossier qui contient ce même fichier. Lorsque les moteurs donnent accès à ces informations, relevez le contexte effectif, le nombre de jetons d’entrée, la limite de génération, les paramètres d’échantillonnage, l’état du générateur de brouillons et le placement sur le GPU. Si vous testez la stratégie de placement, alignez les autres conditions et consignez les deux placements dans les résultats. [Importer un GGUF dans Ollama](https://docs.ollama.com/import), [Référence de la CLI Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

Gardez le même état de préchauffage, la même réutilisation du cache de prompt et le même niveau de concurrence, et répétez les mesures de la même façon. Pour la durée totale de la requête, prenez les mêmes points de départ et d’arrivée. Pour mesurer le délai jusqu’au premier jeton, utilisez une réponse en flux continu et relevez l’arrivée du premier jeton généré. L’`eval_duration` d’Ollama couvre le décodage et ne se compare donc pas directement à une prévision de Magnitude ni à la durée HTTP totale. Comparez le débit d’une phase seulement si vous pouvez isoler cette même phase dans les deux moteurs. Cet article ne présente ni comparaison avec Ollama à conditions égales ni mesure de la lecture en continu depuis le SSD. [API de génération d’Ollama](https://docs.ollama.com/api/generate), [API Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
