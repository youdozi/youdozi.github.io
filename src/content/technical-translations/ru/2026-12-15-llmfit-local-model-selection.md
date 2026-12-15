---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "Локальные LLM, часть 1 · Как подобрать модель для своего компьютера с llmfit",
  "description": "Проверьте процессор, видеокарту и память, меняйте квантование и контекст и сравнивайте оценки памяти и скорости. Измерьте скорость генерации на уже установленной модели.",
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
  "draftSha256": "667256285c9a45c8f902a28c1bec663be8f9ae43084ec79c3210f6e30acad97f",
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

llmfit помогает подобрать квантование и размер контекста под ваш компьютер до загрузки модели. Во [введении в Ollama](/en/posts/2026-11-05-local-llm-at-home/) одна модель составляла краткое изложение заметки. Здесь можно сравнить потребление памяти той же моделью при двух наборах условий и узнать реальную скорость генерации, если модель уже установлена в Ollama. В следующей статье разбирается, [как Magnitude распределяет модель между памятью GPU, ОЗУ и SSD](/en/posts/2026-12-15-magnitude-moe-inference/).

## Определите оборудование и измените параметры рекомендации

Используйте llmfit `v1.1.26`, выпущенный 14 декабря 2026 года (UTC). Загрузите двоичный файл и контрольную сумму для своей операционной системы и архитектуры, проверьте архив и добавьте в PATH исполняемый файл из пользовательского каталога. Для упражнения нужны оболочка POSIX и jq. В официальной документации описано обнаружение NVIDIA, AMD, Intel и другого оборудования в Linux, Metal и объединённой памяти на Apple Silicon, а также CPU, ОЗУ и оборудования NVIDIA через `nvidia-smi` в Windows. Поддержку оборудования средой выполнения проверяйте отдельно от обнаружения GPU. [Официальный выпуск](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [Поддержка платформ](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

Ядра CPU важны, когда вывод выполняется на процессоре или на него переносится часть вычислений. Пропускная способность памяти GPU влияет на скорость чтения весов при генерации каждого токена. У дискретного GPU есть собственная видеопамять, отдельная от системной ОЗУ. Возможность передать часть вычислений на CPU зависит от модели и среды выполнения. На Apple Silicon процессор и GPU используют общую физическую память. Если отчёт показывает 16 GB ОЗУ и 16 GB памяти GPU, речь идёт об одном пуле, который также используют ОС и другие приложения. [Оценки и расчёт баллов](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![Обнаружение CPU, GPU и памяти, изменение бюджета и контекста, планирование квантования и замер декодирования при наличии установленной модели](/assets/diagrams/technical/ru-2026-12-15-llmfit-local-model-selection.svg)

Первая команда выводит сведения об обнаруженном оборудовании. Затем получите рекомендации с текущими настройками, с бюджетом ОЗУ 62.5% и с тем же бюджетом при увеличенном пределе контекста 16,384. В системах с объединённой памятью `--ram-percent` ограничивает и память GPU. На дискретном GPU `--memory-percent` задаёт предел в процентах от обнаруженного объёма видеопамяти. С помощью `--memory`, `--ram` и `--cpu-cores` можно задать гипотетические значения. Эти параметры меняют входные данные оценки. Если сведения об оборудовании неожиданны, проверьте их, прежде чем пользоваться рекомендациями. [Параметры CLI](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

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

Последние две команды по отдельности меняют число ядер CPU и бюджет обнаруженной памяти GPU относительно исходных настроек. При вычислениях на том же GPU изменение числа ядер CPU может не повлиять на оценку скорости. Для дискретного GPU смотрите предел видеопамяти отдельно от системной ОЗУ. Чтобы ограничить общий пул объединённой памяти, воспользуйтесь параметром `--ram-percent` из предыдущей команды.

На Apple M2 с 16 GB объединённой памяти под macOS arm64 первая строка изменилась с `mlx-8bit` на `mlx-4bit`. При повышении предела контекста изменился и список лучших кандидатов. В этом запуске проверялся **расчёт рекомендаций**. `effective_context_length` означает размер контекста, использованный для оценки памяти в этой строке, а `estimated_tps` — оценку числа токенов, генерируемых за секунду. Если `measured_tps` указан, выясните, получен он в вашем запуске или в измерениях сообщества на сопоставимом оборудовании. Итоговый балл учитывает пригодность модели, скорость и качество, поэтому порядок может отличаться от ранжирования только по скорости генерации. [Расчёт баллов и источники данных о скорости](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## Меняйте квантование и контекст независимо

`fit` подбирает квантование автоматически. Чтобы оставить модель прежней и увидеть эффект каждой настройки, воспользуйтесь `plan`. От квантования весов зависит занимаемое моделью место. Увеличение контекста может увеличить KV-кеш, в котором хранятся ключи и значения предыдущих токенов. В этом упражнении формат KV-кеша зафиксирован на FP16.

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

| Контекст | Квантование весов | Оценка объёма хранения весов (GB) | Оценка минимума для GPU (GB) | Оценка скорости декодирования (tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

В таблице приведены округлённые **результаты llmfit** на том же M2. С увеличением контекста место для хранения весов осталось прежним, а оценка памяти для выполнения на GPU выросла. Оценка скорости декодирования на этих входных данных осталась прежней, но реальная скорость декодирования и время обработки длинного запроса могут меняться. Указанный в таблице вариант выполнения на GPU использует объединённую память. На фактический размер файлов и выделение памяти влияют форматы артефактов, буферы среды выполнения и параллельные запросы. [Поля вывода plan](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## Измерьте скорость генерации с установленной моделью

Выполните эти команды, если сервер Ollama работает в локальной конфигурации из вводной статьи и модель с тегом Q4_K_M уже установлена. Если точный тег и квантование не найдутся, пример остановится до отправки запроса на вывод. Запрос к модели фиксирован, меняется лишь настройка контекста. Предыдущие шаги с рекомендациями и планированием работают без установленной модели. [Список локальных моделей](https://docs.ollama.com/api/tags), [API генерации и поля длительности](https://docs.ollama.com/api/generate)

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

`eval_duration` указывается в наносекундах. Рассчитанное число токенов в секунду относится только к декодированию. Загрузка модели и обработка запроса учитываются отдельно. При `keep_alive: 0` модель выгружается после каждого запроса, хотя ОС может оставить файл в кеше. Запишите результаты трёх запусков и число сгенерированных токенов при каждом условии, а во время запроса проверьте фактическое размещение и контекст с помощью `ollama ps`. Короткий запрос такого рода проверяет заданный предел контекста. Чтобы изучить затраты на длинный ввод, отправьте одинаковый длинный запрос в обоих случаях и проверьте число действительно обработанных движком токенов. Запрос к API и расчёт проверили на временном тестовом сервере на loopback-интерфейсе. Реальную скорость вывода в Ollama не измеряли.
