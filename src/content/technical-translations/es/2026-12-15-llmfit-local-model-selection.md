---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "LLM locales, parte 1 · Encuentra con llmfit un modelo adecuado para tu equipo",
  "description": "Examina la CPU, la GPU y la memoria con llmfit. Cambia la cuantización y el contexto para comparar estimaciones de memoria y velocidad, y comprueba la velocidad de generación con un modelo que ya tengas.",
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
  "draftSha256": "802fd3497e38c6378572b6cf86418382bf4ba1c5132c4dcdff25d3630937a3f9",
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

llmfit te ayuda a elegir una cuantización y un tamaño de contexto adecuados para tu equipo antes de descargar un modelo. En la [introducción a Ollama](/en/posts/2026-11-05-local-llm-at-home/) usamos un solo modelo para resumir una nota. Aquí puedes comparar la memoria que requiere ese mismo modelo en dos condiciones y comprobar su velocidad real de generación si ya lo tienes en Ollama. El siguiente artículo explica [cómo distribuye Magnitude un modelo entre la memoria de la GPU, la RAM y el SSD](/en/posts/2026-12-15-magnitude-moe-inference/).

## Detecta el hardware y cambia los datos para la recomendación

Usa llmfit `v1.1.26`, publicado el 14 de diciembre de 2026 (UTC). Descarga el binario y la suma de verificación para tu sistema operativo y arquitectura, comprueba el archivo comprimido y añade al PATH el ejecutable ubicado en un directorio de usuario. El ejercicio requiere un shell POSIX y jq. La documentación oficial describe la detección de NVIDIA, AMD, Intel y otros en Linux, de Metal y memoria unificada en Apple Silicon, y de CPU, RAM y NVIDIA mediante `nvidia-smi` en Windows. Comprueba la compatibilidad del entorno de ejecución por separado de la detección de la GPU. [Versión oficial](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [Plataformas compatibles](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

Los núcleos de la CPU son relevantes para la inferencia en CPU o la descarga parcial de cálculos a la CPU. El ancho de banda de la memoria de la GPU afecta a la rapidez con que se pueden leer los pesos de cada token durante la generación. Una GPU dedicada tiene VRAM propia, separada de la RAM del sistema. La posibilidad de trasladar parte del cálculo a la CPU depende del modelo y del entorno de ejecución. En Apple Silicon, la CPU y la GPU comparten memoria física. Un informe de 16 GB de RAM y 16 GB de memoria de GPU describe un único bloque de memoria que también usan el sistema operativo y otras aplicaciones. [Puntuación y estimación](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![Flujo desde la detección de CPU, GPU y memoria hasta el ajuste del presupuesto y el contexto, la planificación de la cuantización y la medición de la decodificación si el modelo está instalado](/assets/diagrams/technical/es-2026-12-15-llmfit-local-model-selection.svg)

El primer comando muestra el hardware detectado. Calcula después las recomendaciones con los ajustes actuales, con un presupuesto de RAM del 62.5 % y con el mismo presupuesto y un límite de contexto mayor, de 16,384. En sistemas con memoria unificada, `--ram-percent` también limita la memoria de la GPU. En una GPU dedicada, `--memory-percent` fija como límite un porcentaje de la VRAM detectada. Puedes introducir valores hipotéticos con `--memory`, `--ram` y `--cpu-cores`. Estas opciones cambian los datos de entrada de la estimación. Comprueba las lecturas de hardware inesperadas antes de aplicar las recomendaciones. [Opciones de la CLI](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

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

Los dos últimos comandos modifican por separado el número de núcleos de la CPU y el presupuesto de memoria de la GPU detectada con respecto a la configuración de partida. Si sigue trabajando la misma GPU, cambiar el número de núcleos de CPU puede dejar igual la velocidad estimada. En una GPU dedicada, interpreta el límite de VRAM por separado de la RAM del sistema. Para limitar la memoria compartida en un sistema con memoria unificada, usa la opción anterior `--ram-percent`.

En un Apple M2 con 16 GB de memoria unificada y macOS arm64, la primera fila pasó de `mlx-8bit` a `mlx-4bit`. Al subir el límite de contexto, también cambiaron los candidatos preseleccionados. Esta ejecución puso a prueba el **cálculo de las recomendaciones**. `effective_context_length` es el contexto usado para estimar la memoria de esa fila, y `estimated_tps` es la estimación de tokens generados por segundo. Si `measured_tps` tiene un valor, comprueba si proviene de tu propia ejecución o de una medición de la comunidad con hardware equivalente. La puntuación total incluye la adecuación al equipo, la velocidad y la calidad, por lo que puede ordenar los modelos de manera diferente a la velocidad de generación por sí sola. [Puntuación y datos de velocidad](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## Cambia la cuantización y el contexto por separado

`fit` elige automáticamente una cuantización. Usa `plan` para mantener el modelo fijo y observar el efecto de cambiar cada ajuste. La cuantización de los pesos cambia el espacio requerido por el modelo. Un contexto más largo puede aumentar la caché KV, que guarda las claves y valores de los tokens anteriores. En este ejercicio, la caché KV se mantiene en formato FP16.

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

| Contexto | Cuantización de los pesos | Almacenamiento estimado de los pesos (GB) | Mínimo estimado para la ruta GPU (GB) | Decodificación estimada (tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

La tabla redondea la **salida de llmfit** en el mismo M2. Con un contexto mayor, los pesos ocuparon el mismo espacio de almacenamiento y aumentó la estimación de memoria para la ruta GPU. La estimación de decodificación permaneció igual para estas entradas, aunque pueden variar la velocidad de decodificación real y el tiempo para procesar un prompt largo. La ruta GPU de esta tabla usa memoria unificada. Los formatos de archivo, los búferes del entorno de ejecución y las solicitudes concurrentes pueden afectar al tamaño real de los archivos y a la memoria asignada. [Campos de salida de plan](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## Mide la velocidad de generación con un modelo instalado

Ejecuta estos comandos si hay un servidor Ollama activo con la configuración exclusivamente local de la introducción y ya está instalada la etiqueta Q4_K_M. El ejemplo se detiene antes de enviar una solicitud de inferencia si no encuentra la etiqueta exacta con esa cuantización. Usa un prompt fijo y solo modifica el contexto. Los pasos anteriores de recomendación y planificación funcionan sin un modelo instalado. [Lista de modelos locales](https://docs.ollama.com/api/tags), [API de generación y campos de tiempo](https://docs.ollama.com/api/generate)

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

`eval_duration` está en nanosegundos. La tasa calculada de tokens solo abarca la decodificación. La carga del modelo y la evaluación del prompt se contabilizan por separado. Con `keep_alive: 0` se retira el modelo de la memoria tras cada solicitud, aunque el sistema operativo puede guardar el archivo en caché. Registra las tres ejecuciones y el número de tokens generados en cada condición y verifica la ubicación y el contexto reales con `ollama ps` mientras se ejecuta una solicitud. Un prompt corto como este sirve para probar el límite configurado de contexto. Para observar el coste de las entradas largas, envía el mismo prompt largo en ambas condiciones y comprueba cuántos tokens procesó realmente el motor. La solicitud a la API y el cálculo se probaron con un servidor simulado temporal en la interfaz de bucle local. No se midió la velocidad de inferencia real de Ollama.
