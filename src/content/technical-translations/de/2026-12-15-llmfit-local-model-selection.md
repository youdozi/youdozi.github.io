---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-12-15-llmfit-local-model-selection",
  "routeSlug": "2026-12-15-llmfit-local-model-selection",
  "kind": "post",
  "title": "Lokale LLMs, Teil 1 · Mit llmfit ein passendes Modell für den eigenen Rechner finden",
  "description": "Mit llmfit CPU, GPU und Speicher prüfen, Quantisierung und Kontext ändern und die Schätzwerte für Speicherbedarf und Geschwindigkeit vergleichen. Mit einem bereits installierten Modell lässt sich die Generierungsgeschwindigkeit messen.",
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
  "draftSha256": "9773868bdccbbdf0d9972f0a88590cfdf556e12e5e5536ac0335c5ef777c96c3",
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

Mit llmfit lässt sich vor dem Herunterladen eines Modells eine passende Quantisierung und Kontextgröße für den eigenen Rechner wählen. In der [Ollama-Einführung](/en/posts/2026-11-05-local-llm-at-home/) fasste ein einzelnes Modell eine Notiz zusammen. Hier lässt sich der Speicherbedarf desselben Modells unter zwei Bedingungen vergleichen. Ist es bereits in Ollama installiert, kann man auch seine tatsächliche Generierungsgeschwindigkeit ermitteln. Der nächste Artikel erklärt, [wie Magnitude ein Modell auf GPU-Speicher, RAM und SSD verteilt](/en/posts/2026-12-15-magnitude-moe-inference/).

## Hardware erkennen und die Eingaben für die Empfehlung ändern

Zum Einsatz kommt llmfit `v1.1.26`, veröffentlicht am 14. Dezember 2026 (UTC). Die Binärdatei und die Prüfsumme für das eigene Betriebssystem und die eigene Architektur herunterladen, das Archiv prüfen und die ausführbare Datei aus einem Benutzerverzeichnis in den PATH aufnehmen. Für die Übung sind eine POSIX-Shell und jq erforderlich. Die offizielle Doku beschreibt unter Linux die Erkennung von NVIDIA, AMD, Intel und weiteren Anbietern, auf Apple Silicon Metal und den gemeinsamen Speicher und unter Windows CPU, RAM und die Erkennung von NVIDIA über `nvidia-smi`. Ob die Laufzeit die GPU unterstützt, ist separat zu prüfen. [Offizielle Veröffentlichung](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.26), [Plattformunterstützung](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/platform-support.md)

CPU-Kerne sind für Inferenz auf der CPU oder die Auslagerung eines Teils der Berechnungen relevant. Die Speicherbandbreite der GPU beeinflusst, wie schnell die Generierung die Gewichte für jedes Token lesen kann. Eine diskrete GPU hat eigenen VRAM, getrennt vom System-RAM. Ob sich ein Teil der Berechnungen auf die CPU verlagern lässt, hängt vom Modell und der Laufzeit ab. Bei Apple Silicon teilen sich CPU und GPU denselben physischen Speicher. Zeigt ein Bericht sowohl 16 GB RAM als auch 16 GB GPU-Speicher, ist damit ein gemeinsamer Speicherpool gemeint, den auch das Betriebssystem und andere Anwendungen nutzen. [Bewertung und Schätzung](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

![Ablauf von der Erkennung von CPU, GPU und Speicher über Budget, Kontext und Quantisierungsplanung bis zur Decoding-Messung bei installiertem Modell](/assets/diagrams/technical/de-2026-12-15-llmfit-local-model-selection.svg)

Der erste Befehl zeigt die erkannte Hardware an. Danach folgen Empfehlungen für die aktuellen Einstellungen, für ein RAM-Budget von 62.5% und für dasselbe Budget bei einem höheren Kontextlimit von 16,384. Bei gemeinsamem Speicher begrenzt `--ram-percent` auch den GPU-Speicher. Bei einer diskreten GPU legt `--memory-percent` fest, welcher Anteil des erkannten VRAM verfügbar sein soll. Mit `--memory`, `--ram` und `--cpu-cores` lassen sich hypothetische Werte einsetzen. Diese Optionen ändern die Eingaben der Schätzung. Unerwartete Hardwarewerte sollten vor der Nutzung der Empfehlungen geprüft werden. [CLI-Optionen](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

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

Die letzten beiden Befehle ändern gegenüber der Ausgangskonfiguration unabhängig voneinander die CPU-Kernzahl und das Budget des erkannten GPU-Speichers. Rechnet weiterhin dieselbe GPU, kann eine andere CPU-Kernzahl den Schätzwert für die Geschwindigkeit unverändert lassen. Bei einer diskreten GPU ist das VRAM-Limit getrennt vom System-RAM zu betrachten. Auf Systemen mit gemeinsamem Speicher begrenzt das zuvor eingeführte `--ram-percent` den gemeinsamen Pool.

Auf einem Apple M2 mit 16 GB gemeinsamem Speicher und macOS arm64 wechselte der erste Eintrag von `mlx-8bit` zu `mlx-4bit`. Mit höherem Kontextlimit änderte sich auch die Vorauswahl der Modelle. Dieser Lauf prüfte die **Berechnung der Empfehlungen**. `effective_context_length` bezeichnet den Kontext, der der Speicherschätzung in dieser Zeile zugrunde liegt. `estimated_tps` ist die geschätzte Zahl generierter Token pro Sekunde. Ist `measured_tps` belegt, sollte man die Quelle prüfen. Der Wert kann aus dem eigenen Lauf oder aus einer Community-Messung auf passender Hardware stammen. Die Gesamtwertung berücksichtigt Eignung, Geschwindigkeit und Qualität und kann Modelle daher anders reihen als die Generierungsgeschwindigkeit allein. [Bewertung und Herkunft der Geschwindigkeitsdaten](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/how-it-works.md)

## Quantisierung und Kontext unabhängig voneinander ändern

`fit` wählt die Quantisierung automatisch. Mit `plan` lässt sich dasselbe Modell beibehalten, um die Wirkung jeder Einstellung einzeln zu betrachten. Die Quantisierung der Gewichte ändert den Speicherbedarf des Modells. Ein längerer Kontext kann den KV-Cache vergrößern, in dem die Schlüssel und Werte früherer Token liegen. In dieser Übung bleibt das Format des KV-Caches bei FP16.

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

| Kontext | Gewichtsquantisierung | Geschätzter Speicherplatz für Gewichte (GB) | Geschätzter Mindestbedarf für den GPU-Pfad (GB) | Geschätztes Decoding (tok/s) |
| --- | --- | ---: | ---: | ---: |
| 4,096 | Q4_K_M | 2.33 | 3.40 | 27.3 |
| 4,096 | Q8_0 | 4.22 | 5.29 | 13.7 |
| 16,384 | Q4_K_M | 2.33 | 5.08 | 27.3 |
| 16,384 | Q8_0 | 4.22 | 6.97 | 13.7 |

Die Tabelle zeigt gerundete **llmfit-Ausgaben** desselben M2. Mit längerem Kontext blieb der Platzbedarf der Gewichte gleich, während der geschätzte Speicherbedarf für den GPU-Pfad stieg. Die Decoding-Schätzung war für diese Eingaben unverändert. Die tatsächliche Decoding-Geschwindigkeit und die Verarbeitungszeit eines langen Prompts können sich unterscheiden. Der GPU-Pfad in der Tabelle nutzt gemeinsamen Speicher. Dateiformate, Laufzeitpuffer und gleichzeitige Anfragen können die tatsächlichen Dateigrößen und Speicherzuweisungen beeinflussen. [Ausgabefelder von plan](https://github.com/AlexsJones/llmfit/blob/v1.1.26/docs/cli.md)

## Generierungsgeschwindigkeit mit einem installierten Modell messen

Die Befehle setzen voraus, dass ein Ollama-Server mit der rein lokalen Konfiguration aus der Einführung läuft und der Q4_K_M-Tag bereits installiert ist. Findet das Beispiel den exakten Tag und die Quantisierung nicht, bricht es vor der Inferenzanfrage ab. Der Prompt ist fest, nur die Kontexteinstellung ändert sich. Die Schritte zur Empfehlung und Planung funktionieren auch ohne installiertes Modell. [Lokale Modelle auflisten](https://docs.ollama.com/api/tags), [Generate-API und Zeitfelder](https://docs.ollama.com/api/generate)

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

`eval_duration` wird in Nanosekunden angegeben. Die berechnete Token-Rate gilt nur für das Decoding. Modellladen und Prompt-Auswertung sind eigene Phasen. Mit `keep_alive: 0` wird das Modell nach jeder Anfrage entladen. Das Betriebssystem kann die Datei trotzdem im Cache behalten. Je Bedingung die drei Läufe und die Anzahl der generierten Token festhalten und während einer Anfrage mit `ollama ps` die tatsächliche Platzierung und den Kontext prüfen. Ein kurzer Prompt wie hier testet das konfigurierte Kontextlimit. Für die Kosten langer Eingaben unter beiden Bedingungen denselben langen Prompt senden und die vom System tatsächlich verarbeitete Tokenzahl prüfen. API-Anfrage und Berechnung wurden mit einem temporären Loopback-Testserver erprobt. Die tatsächliche Inferenzgeschwindigkeit von Ollama wurde nicht gemessen.
