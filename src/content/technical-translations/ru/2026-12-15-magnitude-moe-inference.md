---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "Локальные LLM, часть 2 · Как Magnitude распределяет MoE между памятью GPU, ОЗУ и SSD",
  "description": "Проследите размещение экспертов и предварительную загрузку на небольшом примере, затем проверьте локальный вывод в Magnitude. Узнайте условия сравнения с Ollama и ограничения потокового чтения с SSD.",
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
  "draftSha256": "217377219155b3f7c9535a5bb4d00b363b1d86e777be6524325f422e284318b6",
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

При запуске поддерживаемой разреженной модели MoE Magnitude хранит часто используемые веса в быстрой памяти и загружает нужные веса экспертов из ОЗУ или с SSD. Это вариант для модели, которая целиком не помещается на GPU, при условии, что среда выполнения успевает подать веса, нужные для каждого токена. После [введения в Ollama](/en/posts/2026-11-05-local-llm-at-home/) и [выбора модели с llmfit](/en/posts/2026-12-15-llmfit-local-model-selection/) разберём различия между размером модели и её фактическим размещением. [Репозиторий Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## Откуда берутся эксперты, выбранные маршрутизатором?

Слой смеси экспертов (Mixture of Experts, MoE) содержит несколько экспертных сетей с одинаковой ролью. Маршрутизатор рассматривает представление токена на входе в слой и выбирает подмножество экспертов для выполнения. Общее число параметров включает всех экспертов. При обработке токена используются активные эксперты и общие вычисления модели. Какие эксперты понадобятся следующему токену, зависит от входных данных и слоя.

Рассмотрим дискретный GPU. Согласно описанию многоуровневого размещения Magnitude, общие слои и чаще всего используемые эксперты остаются в видеопамяти. Следующая по частоте использования группа экспертов хранится в системной ОЗУ. Остальные веса остаются на SSD. Предварительная загрузка предвосхищает спрос, чтобы передача данных могла идти параллельно вычислениям. Веса в видеопамяти доступны сразу, а веса в ОЗУ можно передать на GPU. Промах на обоих уровнях может потребовать чтения с накопителя. На Apple Silicon CPU и GPU делят пул объединённой памяти, поэтому два физических пула системы с дискретным GPU не имеют там прямого соответствия. [Многоуровневое размещение](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![Для каждого выбранного эксперта проверить память GPU, ОЗУ и SSD по порядку, обновить кеш GPU при необходимости и вывести количество обращений по источникам](/assets/diagrams/technical/ru-2026-12-15-magnitude-moe-inference.svg)

### Воспроизведите попадания в кеш и обращения к SSD без модели

В этом примере на Python 3 в кеше GPU помещаются два блока экспертов. На каждый токен обрабатывается один заранее выбранный эксперт. В ОЗУ находится B, на SSD — A, B и C, а на GPU вначале находится A. Если нужного эксперта на GPU нет, пример записывает его источник и добавляет его в кеш GPU, при необходимости вытесняя запись, которую дольше всего не использовали. В упражнении опущены маршрутизатор, обновление кеша в ОЗУ, перекрытие передачи и вычислений и предварительная загрузка. Оно проверяет ветви программы без чтения реальных весов с SSD.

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

Вывод Python 3.13.0.

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

Последний A при первом запросе находился на GPU. Загрузка C вытеснила его. Во время вывода повторные промахи кеша могут заставить GPU ждать, если предварительная загрузка их не перекроет. Важны задержка и пропускная способность SSD, пропускная способность соединения с GPU и запас памяти. Среде выполнения также нужно рабочее пространство для активных экспертов, общих весов, буферов и состояния контекста. Эти счётчики получены в симуляции для конкретного ввода. Число реальных чтений движком с SSD и его пропускная способность здесь не измерялись.

## Проверьте поддержку среды и попробуйте небольшую модель

Magnitude CLI `0.3.33` вышел 15 декабря 2026 года (UTC). В документе о совместимости описаны Metal с macOS 15 и новее на Apple Silicon, CUDA с NVIDIA Ampere (вычислительная способность 8.0) или новее и подходящим драйвером в Linux и Windows, а также Vulkan 1.3 с дополнительными требованиями к устройствам. Mac с процессором Intel используют выполнение на CPU. Если GPU не отвечает требованиям, может быть доступно выполнение на CPU. Поддержку семейства и формата модели проверьте отдельно. [Официальный выпуск](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [Совместимость вычислительных бэкендов](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

Если CLI установлен, а локальная служба запущена, этими командами можно посмотреть обнаруженный бэкенд, устройства, поддерживаемые семейства и установленные модели. Если служба остановлена, выполните `magnitude serve` в отдельном терминале с установленным CLI. `models show` выводит оценки размещения и скорости, которые могут быть доступны ещё до загрузки модели. При записи рядом с результатами реальной генерации отмечайте их как оценки. [Справочник CLI](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

Небольшая плотная модель позволяет проверить, способен ли движок действительно генерировать токены. Эти команды загружают во временный каталог опубликованный автором файл размером около 229 MB для модели LFM2.5-350M Q4_K_M. Понадобятся оболочка POSIX, curl, shasum и jq. [Официальный GGUF и SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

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

После успешной проверки контрольной суммы добавьте временный каталог и найдите в списке идентификатор модели для этого GGUF. Если индексирование ещё идёт, проверьте список после завершения.

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

Подставьте найденный идентификатор, установите контекст 4,096 и загрузите модель. Если Magnitude ещё оптимизирует модель, дождитесь её готовности.

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

Отправьте локальный запрос на порт по умолчанию. Если служба запущена на другом порту, подставьте его в URL. [Конечные точки API Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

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

CLI и движок из выпуска запустили из временного каталога на Apple M2 с 16 GB объединённой памяти и macOS arm64. Magnitude обнаружил Metal. Запрос выдал данные о 13 токенах входного запроса и 32 сгенерированных токенах и завершился по достижении предела `length`. Это плотная модель, поэтому запрос не проверяет потоковую загрузку экспертов MoE с SSD. После упражнения можно выгрузить модель и отменить регистрацию каталога командами `magnitude models stop "$model_id"` и `magnitude models folders remove "$model_dir"`.

## Когда корректно сравнивать с Ollama

Сравнивайте скорости только тогда, когда оба движка могут запустить **один и тот же файл GGUF**. Даже с одинаковым названием модели могут различаться SHA-256 квантованного файла, токенизатор или шаблон чата, который применяет движок. Для импорта того же файла в Ollama укажите его локальный путь в `FROM` в Modelfile. В Magnitude добавьте каталог с этим же файлом. Если движки предоставляют данные, фиксируйте фактический контекст, число входных токенов, предел генерации, параметры сэмплирования, состояние чернового генератора и размещение на GPU. Если проверяется стратегия размещения, выровняйте остальные условия и внесите обе схемы размещения в результаты. [Импорт GGUF в Ollama](https://docs.ollama.com/import), [Справочник CLI Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

Поддерживайте одинаковые условия прогрева, повторного использования кеша запросов и параллельности. Каждое измерение повторяйте одинаковым способом. Для полной длительности запроса используйте одинаковые точки начала и окончания. Для времени до первого токена включите потоковую выдачу и засеките появление первого сгенерированного токена. `eval_duration` в Ollama охватывает декодирование, поэтому этот показатель нельзя напрямую сравнивать с прогнозом Magnitude или полной длительностью HTTP-запроса. Сравнивайте пропускную способность этапа только тогда, когда можете выделить один и тот же этап у обоих движков. В статье не проводилось сравнение с Ollama при одинаковых условиях и не измерялась потоковая загрузка с SSD. [API Generate в Ollama](https://docs.ollama.com/api/generate), [API Magnitude](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
