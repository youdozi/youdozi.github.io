---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-12-15-magnitude-moe-inference",
  "routeSlug": "2026-12-15-magnitude-moe-inference",
  "kind": "post",
  "title": "Lokale LLMs, Teil 2 · Wie Magnitude MoE auf GPU-Speicher, RAM und SSD verteilt",
  "description": "Ein kleines Beispiel zeigt die Platzierung von Experten und den Kontext für das Prefetching. Danach folgt ein lokaler Inferenztest in Magnitude mit den Bedingungen für einen Ollama-Vergleich und den Grenzen des SSD-Streamings.",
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
  "draftSha256": "bf8c41af0a0515016edf6c30d3ef659c584397237a613e6ae0182185e781e257",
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

Bei unterstützten dünn besetzten MoE-Modellen hält Magnitude häufig verwendete Gewichte im schnellen Speicher und lädt die benötigten Expertengewichte aus dem RAM oder von der SSD. Das kommt infrage, wenn das gesamte Modell für die GPU zu groß ist und die Laufzeit die passenden Gewichte für jedes Token rechtzeitig bereitstellen kann. Nach der [Ollama-Einführung](/en/posts/2026-11-05-local-llm-at-home/) und der [Modellauswahl mit llmfit](/en/posts/2026-12-15-llmfit-local-model-selection/) geht es hier um den Unterschied zwischen Modellgröße und tatsächlicher Platzierung. [Magnitude-Repository](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

## Woher kommen die vom Router gewählten Experten?

Eine Mixture-of-Experts-Schicht (MoE) enthält mehrere Expertennetze mit derselben Funktion. Der Router betrachtet die Repräsentation des eintreffenden Tokens und wählt eine Teilmenge der Experten zur Ausführung aus. Die Gesamtzahl der Parameter umfasst alle Experten. Zur Verarbeitung eines Tokens kommen die aktiven Experten und die gemeinsam genutzten Berechnungen des Modells zum Einsatz. Welche Experten das nächste Token benötigt, hängt von der Eingabe und der Schicht ab.

Bei einer diskreten GPU bleiben laut Magnitudes Beschreibung der mehrstufigen Platzierung die gemeinsamen Schichten und die am häufigsten verwendeten Experten im VRAM. Die nächsthäufigeren Experten liegen im System-RAM, die übrigen Gewichte auf der SSD. Prefetching greift dem Bedarf vor, damit Datentransfer und Berechnung parallel laufen können. Gewichte im VRAM sind unmittelbar verfügbar. Gewichte im RAM lassen sich an die GPU übergeben. Fehlen die Gewichte in beiden Stufen, kann ein Zugriff auf den Datenträger nötig sein. Bei Apple Silicon teilen sich CPU und GPU einen gemeinsamen Speicherpool. Die beiden physischen Speicherpools eines Systems mit diskreter GPU lassen sich daher nicht direkt übertragen. [Mehrstufige Platzierung](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/README.md)

![Für jeden gewählten Experten nacheinander GPU-Speicher, RAM und SSD prüfen, den GPU-Cache bei Bedarf aktualisieren und die Zugriffszahl je Quelle ausgeben](/assets/diagrams/technical/de-2026-12-15-magnitude-moe-inference.svg)

### Cache-Treffer und SSD-Zugriffe ohne Modell nachvollziehen

In diesem Python-3-Beispiel passen zwei Expertenblöcke in den GPU-Cache. Pro Token wird ein zuvor gewählter Experte verarbeitet. Im RAM liegt B, auf der SSD liegen A, B und C, und die GPU startet mit A. Fehlt ein Experte auf der GPU, erfasst das Beispiel die Quelle und fügt ihn zum GPU-Cache hinzu. Bei Bedarf entfernt es den am längsten nicht verwendeten Eintrag. Router, Änderungen am RAM-Cache, parallele Übertragungen und Prefetching bleiben in dieser Übung außen vor. Sie führt die Verzweigungen ohne echte Lesezugriffe auf Gewichte auf der SSD aus.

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

Das ist die Ausgabe von Python 3.13.0.

```text
A gpu A
B ram A,B
C ssd B,C
B gpu C,B
A ssd B,A
{'gpu': 2, 'ram': 1, 'ssd': 2}
```

Das abschließende A lag bei der ersten Anfrage auf der GPU. Das Laden von C verdrängte es. Bei der Inferenz können wiederholte Cache-Fehltreffer die GPU warten lassen, wenn das Prefetching sie nicht abdeckt. Relevant sind SSD-Latenz und -Bandbreite, die Bandbreite der GPU-Anbindung und freie Speicherkapazität. Die Laufzeit braucht außerdem Arbeitsspeicher für aktive Experten, gemeinsame Gewichte, Laufzeitpuffer und den Kontextzustand. Die Zahlen stammen aus einer Simulation mit einer bestimmten Eingabe. Sie messen weder SSD-Lesezugriffe noch den Durchsatz der Engine.

## Unterstützte Umgebungen prüfen und ein kleines Modell ausprobieren

Magnitude CLI `0.3.33` erschien am 15. Dezember 2026 (UTC). Das Kompatibilitätsdokument beschreibt Metal mit macOS 15 oder neuer auf Apple Silicon, CUDA mit NVIDIA Ampere (Compute Capability 8.0) oder neuer und dem passenden Treiber unter Linux und Windows sowie Vulkan 1.3 mit zusätzlichen Geräteanforderungen. Intel-Macs nutzen den CPU-Pfad. Wenn eine GPU die Anforderungen nicht erfüllt, kann ein CPU-Pfad verfügbar sein. Die Unterstützung von Modellfamilie und Format ist separat zu prüfen. [Offizielle Veröffentlichung](https://github.com/magnitudedev/magnitude/releases/tag/%40magnitudedev%2Fcli%400.3.33), [Backend-Kompatibilität](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/inference/docs/compatibility.md)

Bei installierter CLI und laufendem lokalen Dienst zeigen diese Befehle das erkannte Backend, die Geräte, unterstützte Modellfamilien und installierte Modelle. Ist der Dienst gestoppt, in einem eigenen Terminal mit der installierten CLI `magnitude serve` starten. `models show` zeigt Einschätzungen zu Platzierung und Geschwindigkeit, die bereits vor dem Download des Modells verfügbar sein können. Beim Festhalten neben Messdaten aus der tatsächlichen Generierung sind sie als Schätzwerte zu kennzeichnen. [CLI-Referenz](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

```sh
magnitude --version
magnitude hardware
magnitude devices list
magnitude models families
magnitude models list
```

Mit einem kleinen dichten Modell lässt sich prüfen, ob die Engine tatsächlich Token generiert. Die Befehle laden die ungefähr 229 MB große Datei LFM2.5-350M Q4_K_M des Modellautors in ein temporäres Verzeichnis. Voraussetzung sind eine POSIX-Shell, curl, shasum und jq. [Offizielle GGUF-Datei und SHA-256](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/blob/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_K_M.gguf)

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

Nach erfolgreicher Prüfsummenprüfung das temporäre Verzeichnis hinzufügen und in der Liste nach der Modell-ID dieser GGUF-Datei suchen. Läuft die Suche noch, die Liste nach Abschluss erneut abrufen.

```sh
magnitude models folders add "$model_dir"
magnitude models list
```

Den Platzhalter durch diese ID ersetzen, den Kontext auf 4,096 setzen und das Modell laden. Optimiert Magnitude noch, warten, bis das Modell bereit ist.

```sh
model_id='REPLACE_WITH_MODEL_ID'
magnitude models context "$model_id" 4096
magnitude models load "$model_id"
magnitude models list
```

Eine lokale Anfrage an den Standardport senden. Wurde der Dienst an einem anderen Port gestartet, den Port in der URL entsprechend ändern. [Magnitude-API-Endpunkte](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)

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

Die veröffentlichte CLI und Engine liefen aus einem temporären Verzeichnis auf einem Apple M2 mit 16 GB gemeinsamem Speicher und macOS arm64. Magnitude erkannte Metal. Die Anfrage meldete 13 Prompt-Token und 32 generierte Token und stoppte am Limit `length`. Da es sich um ein dichtes Modell handelt, kann die Anfrage das Streaming von MoE-Experten von der SSD nicht prüfen. Anschließend lassen sich das Modell mit `magnitude models stop "$model_id"` entladen und das Verzeichnis mit `magnitude models folders remove "$model_dir"` abmelden.

## Wann der Vergleich mit Ollama sinnvoll ist

Geschwindigkeiten nur vergleichen, wenn beide Engines **dieselbe GGUF-Datei** ausführen können. Trotz identischem Modellnamen können sich die SHA-256-Prüfsumme der quantisierten Datei, der Tokenizer oder die verwendete Chatvorlage unterscheiden. Für den Import in Ollama den lokalen Dateipfad unter `FROM` in einer Modelfile angeben. In Magnitude das Verzeichnis hinzufügen, in dem dieselbe Datei liegt. Soweit die Engines die Daten bereitstellen, tatsächlichen Kontext, Eingabetokenzahl, Generierungslimit, Sampling-Einstellungen, Zustand des Draft-Modells und GPU-Platzierung dokumentieren. Ist die Platzierungsstrategie Gegenstand des Tests, die übrigen Bedingungen angleichen und beide Platzierungen im Ergebnis festhalten. [GGUF in Ollama importieren](https://docs.ollama.com/import), [Magnitude-CLI-Referenz](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/reference.mdx)

Aufwärmzustand, Wiederverwendung des Prompt-Caches und Nebenläufigkeit gleich halten und jede Messung auf dieselbe Weise wiederholen. Für die Gesamtlaufzeit einer Anfrage dieselben Anfangs- und Endpunkte verwenden. Für die Zeit bis zum ersten Token die Ausgabe streamen und das erste generierte Token erfassen. Ollamas `eval_duration` umfasst das Decoding und lässt sich nicht direkt mit einer Magnitude-Prognose oder der gesamten HTTP-Laufzeit vergleichen. Den Durchsatz einer Phase nur vergleichen, wenn sich in beiden Engines dieselbe Phase isolieren lässt. Für diesen Artikel wurden weder ein Ollama-Vergleich unter gleichen Bedingungen noch eine Messung des SSD-Streamings durchgeführt. [Ollama Generate-API](https://docs.ollama.com/api/generate), [Magnitude-API](https://github.com/magnitudedev/magnitude/blob/7f57385b23d5131e70c17a400fddaa02bd1981d6/docs/api/endpoints.mdx)
