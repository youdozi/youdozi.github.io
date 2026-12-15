---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "LLM locales, parte 2 · Cómo reparte Magnitude un MoE entre la memoria de GPU, la RAM y el SSD",
  "description": "Sigue la ubicación y la precarga de expertos con un ejemplo pequeño y comprueba la inferencia local en Magnitude. Conoce las condiciones para comparar con Ollama y los límites de la lectura en flujo desde el SSD.",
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
  "draftSha256": "5aa8184b07ad8f1af425152a24f6ffb1cc24bb79c3146ee122a45ab6ab7e21fa",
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

Al ejecutar un modelo MoE disperso compatible, Magnitude mantiene los pesos de uso frecuente en memoria rápida y recupera de la RAM o el SSD los pesos de los expertos que necesita. Esto ofrece una posibilidad cuando el modelo completo no cabe en la GPU, siempre que el entorno de ejecución pueda proporcionar a tiempo los pesos adecuados para cada token. Después de la [introducción a Ollama](/en/posts/2026-11-05-local-llm-at-home/) y de la [selección de modelos con llmfit](/en/posts/2026-12-15-llmfit-local-model-selection/), este artículo examina la diferencia entre el tamaño del modelo y su ubicación real. [Repositorio de Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## ¿De dónde salen los expertos que selecciona el enrutador?

Una capa de mezcla de expertos (Mixture of Experts, MoE) contiene varias redes expertas con la misma función. El enrutador examina la representación del token que entra en la capa y selecciona un subconjunto de expertos para ejecutarlos. El total de parámetros abarca todos los expertos. Para procesar un token se emplean los expertos activos y el cálculo compartido del modelo. Los expertos que necesita el siguiente token dependen de la entrada y de la capa.

Considera una GPU dedicada. En la distribución por niveles que describe Magnitude, las capas compartidas y los expertos de uso más frecuente se quedan en la VRAM. La RAM del sistema aloja a los siguientes expertos por frecuencia de uso. Los pesos restantes se quedan en el SSD. La precarga se anticipa a la demanda para que las transferencias puedan solaparse con el cálculo. Los pesos que ya están en la VRAM pueden usarse de inmediato, y los de la RAM se pueden enviar a la GPU. Si faltan en ambos niveles, puede ser necesario leer el almacenamiento. En Apple Silicon la CPU y la GPU comparten la misma memoria unificada, por lo que las dos memorias físicas de un equipo con GPU dedicada no se corresponden directamente con ese sistema. [Distribución por niveles](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![Para cada experto seleccionado, buscar en la memoria de GPU, la RAM y el SSD, actualizar la caché de GPU si hace falta y mostrar el recuento por origen](/assets/diagrams/technical/es-2026-12-15-magnitude-moe-inference.svg)

### Reproduce los aciertos de caché y el acceso al SSD sin un modelo

En este ejemplo de Python 3, la caché de la GPU tiene espacio para dos bloques de expertos. Procesa un experto preseleccionado por token. La RAM contiene B, el SSD contiene A, B y C, y la GPU empieza con A. Si falta un experto en la GPU, el ejemplo registra su origen y lo incorpora a la caché de la GPU. Si hace falta espacio, elimina la entrada que lleva más tiempo sin usarse. El ejercicio omite el enrutador, las actualizaciones de la caché en RAM, las transferencias simultáneas al cálculo y la precarga. Recorre las ramas sin leer pesos reales del SSD.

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

Esta es la salida de Python 3.13.0.

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

El último A estaba en la GPU durante la primera solicitud. La carga de C lo expulsó. Durante la inferencia, los fallos de caché repetidos pueden dejar la GPU esperando si la precarga no los cubre. Importan la latencia y el ancho de banda del SSD, el ancho de banda de la interconexión de la GPU y el margen de memoria. El entorno de ejecución también necesita espacio de trabajo para los expertos activos, los pesos compartidos, sus búferes y el estado del contexto. Estos recuentos son resultados de una simulación para una entrada concreta. No son mediciones de lecturas del SSD ni del rendimiento del motor.

## Comprueba el entorno compatible y prueba un modelo pequeño

La CLI de Magnitude `0.3.33` se publicó el 15 de diciembre de 2026 (UTC). Su documento de compatibilidad describe Metal con macOS 15 o posterior en Apple Silicon, CUDA con NVIDIA Ampere (capacidad de cómputo 8.0) o posterior y el controlador correspondiente en Linux y Windows, y Vulkan 1.3 con requisitos de dispositivo adicionales. Los Mac con Intel usan la ruta de CPU. Un equipo cuya GPU no cumpla los requisitos puede disponer de una ruta de CPU. Comprueba por separado la compatibilidad de la familia y el formato del modelo. [Versión oficial](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [Compatibilidad de los backends](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

Con la CLI instalada y el servicio local activo, usa estos comandos para consultar el backend detectado, los dispositivos, las familias compatibles y los modelos instalados. Si el servicio está detenido, ejecuta `magnitude serve` en otra terminal con la CLI instalada. `models show` muestra estimaciones de distribución y velocidad que pueden estar disponibles antes de descargar el modelo. Identifícalas como estimaciones si las registras junto a mediciones de una generación real. [Referencia de la CLI](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

Usa un modelo pequeño y denso para comprobar si el motor realmente genera tokens. Estos comandos descargan en un directorio temporal el archivo de unos 229 MB del modelo LFM2.5-350M Q4_K_M publicado por el autor del modelo. Necesitas un shell POSIX, curl, shasum y jq. [GGUF oficial y SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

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

Cuando se verifique la suma, añade el directorio temporal y busca en la lista el ID del modelo correspondiente a ese GGUF. Si el análisis sigue en curso, consulta de nuevo la lista cuando termine.

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

Sustituye el marcador por ese ID, fija el contexto en 4,096 y carga el modelo. Si Magnitude todavía lo está optimizando, espera a que esté listo.

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

Envía una solicitud local al puerto predeterminado. Si iniciaste el servicio en otro puerto, cambia el puerto de la URL. [Endpoints de la API de Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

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

La CLI y el motor publicados se ejecutaron desde un directorio temporal en un Apple M2 con 16 GB de memoria unificada y macOS arm64. Magnitude detectó Metal y la solicitud indicó 13 tokens de prompt y 32 tokens generados antes de detenerse en el límite `length`. Como el modelo es denso, esta solicitud no permite verificar la lectura en flujo desde el SSD de los expertos de un MoE. Cuando termines, puedes retirar el modelo de la memoria y quitar el registro de la carpeta con `magnitude models stop "$model_id"` y `magnitude models folders remove "$model_dir"`.

## Cuándo es válida una comparación con Ollama

Compara las velocidades únicamente cuando ambos motores puedan ejecutar **el mismo archivo GGUF**. Aunque coincida el nombre del modelo, pueden diferir el SHA-256 del archivo cuantizado, el tokenizador o la plantilla de chat que aplica el motor. Para importar el mismo archivo en Ollama, usa su ruta local en `FROM` dentro de un Modelfile. En Magnitude, añade la carpeta que contiene ese mismo archivo. Registra, cuando los motores los expongan, el contexto real, el recuento de tokens de entrada, el límite de generación, los ajustes de muestreo, el estado del generador de borradores y la ubicación en la GPU. Si pones a prueba la estrategia de distribución, iguala el resto de las condiciones e incluye ambas distribuciones en el resultado. [Importar GGUF en Ollama](https://docs.ollama.com/import), [Referencia de la CLI de Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

Mantén constantes el estado de calentamiento, la reutilización de la caché del prompt y la concurrencia. Repite todas las mediciones del mismo modo. Para medir el tiempo total de la solicitud, usa los mismos puntos de inicio y fin. Para medir el tiempo hasta el primer token, usa la respuesta en flujo y registra cuándo llega el primer token generado. `eval_duration` de Ollama abarca la decodificación, de modo que no se puede comparar directamente con una predicción de Magnitude ni con el tiempo HTTP total. Compara el rendimiento de una fase únicamente si puedes aislar esa misma fase en ambos motores. En este artículo no se hizo una comparación con Ollama en condiciones equivalentes ni se midió la lectura en flujo desde el SSD. [API Generate de Ollama](https://docs.ollama.com/api/generate), [API de Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
