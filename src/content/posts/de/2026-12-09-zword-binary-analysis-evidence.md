---
{
  "title": "Zword auf GitHub — Worauf stützt sich die KI-Erklärung einer Binärdatei?",
  "description": "Wie sich Zwords C-ähnlicher Pseudocode und MCP-Antworten anhand der Originalbytes prüfen lassen und was die Analyse und die Benchmarks abdecken.",
  "language": "de",
  "translationKey": "2026-12-09-zword-binary-analysis-evidence",
  "routeSlug": "2026-12-09-zword-binary-analysis-evidence",
  "kind": "post",
  "publishedAt": "2026-12-09T14:39:07+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "zword",
    "binary-analysis",
    "mcp",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "Geprüft wurden die offizielle Dokumentation, der Quellcode und die Tests des MCP-Servers sowie die Benchmarkmethodik im Commit 13399e6 von sai2fast/zword. Zword wurde weder installiert noch zur Binäranalyse ausgeführt. Die Leistung wurde nicht erneut gemessen.",
  "reviewSources": [
    "https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md"
  ]
}
---

Liegt nur eine ausführbare Datei vor, könnte eine KI sagen: „Diese Funktion vergleicht zwei Werte.“ Um die Aussage zu prüfen, muss man wissen, aus welcher Instruktion der Vergleich hervorgeht und ob der Funktionsname in der Datei stand oder vom Werkzeug erschlossen wurde. **Zword** ist eine quelloffene, in Rust geschriebene Engine zur Binäranalyse, die genau solche Fragen beantworten soll. Sie bietet eine CLI für das Terminal und einen MCP-Server für KI-Agenten. Die Analyseergebnisse lassen sich mit den Originalbytes und Dateioffsets abgleichen. [Offizielles Zword-Repository](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## Von der ausführbaren Datei zum C-ähnlichen Pseudocode

Zword liest ausführbare Formate wie ELF, PE und Mach-O und ordnet Dateibytes Speicheradressen zu. Dann sucht es Funktionen und Verzweigungen und übersetzt prozessorspezifische Instruktionen in eine gemeinsame Zwischendarstellung. Daraus rekonstruiert der Decompiler Variablen, Typen und Kontrollfluss und erzeugt C-ähnlichen Pseudocode. Die Analyse der gesamten Binärdatei umfasst laut Projektdokumentation **die im gewählten Analyseprofil gefundenen Funktionen**. Unerforschte ausführbare Bereiche und unsichere Funktionsgrenzen sollen gesondert ausgewiesen werden. [Zwords Architektur](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

Angenommen, ein Team prüft den Release-Build eines selbst entwickelten kleinen Werkzeugs. Ein `if` im Pseudocode macht die Verzweigung schnell verständlich. Um ihre Stelle in der Datei zu bestimmen, sieht man sich die Instruktion und die Originalbytes an. Variablennamen und Typen können beim Kompilieren verloren gehen. Auch aus gut lesbarem Pseudocode lässt sich daher nicht schließen, dass diese Namen und Typen im Quellcode standen. Zwords Pseudocode-Spezifikation erläutert, wie etwa `unknown` und `partial` auf nicht rekonstruierte Werte oder Abläufe hinweisen. [Pseudocode-Spezifikation](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## Beobachtung und Schlussfolgerung in MCP-Antworten unterscheiden

Der Quellcode des MCP-Servers kennzeichnet Namen aus Symbol- oder Exporttabellen mit `named_by` und erschlossene Namen mit `name_inferred_from`. Tests prüfen, ob kompakte Antworten die Originalbytes als Beleg behalten. Je nach Werkzeug kann eine gekürzte Antwort mit `next_offset` oder `next_call` angeben, wo es weitergeht. Damit lassen sich bei der Prüfung einer KI-Erklärung **Angaben aus der Datei, Rekonstruktionen der Engine und Interpretationen der KI** unterscheiden. Fehlt ein Eintrag in einer `partial`-Antwort, reicht das als Beleg für sein Fehlen in der Datei nicht aus. [Implementierung des MCP-Servers](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

Das Diagramm und der Pseudocode zeigen, wie sich eine Aussage über eine vom eigenen Team gebaute Datei rein lesend prüfen lässt. Die Belege aus der Antwort werden mit den entsprechenden Bytes der Originaldatei abgeglichen. Die Zeichenketten stehen für mögliche Prüfurteile und gehören nicht zur tatsächlichen MCP-Ausgabe.

![Stützen die Originalbytes eine Aussage, gilt sie für die geprüften Bytes als belegt. Andernfalls bleibt das Urteil bei einer partial-Antwort offen. In den übrigen Fällen bleibt die Aussage ungeprüft.](/assets/img/architecture/zword-evidence-review-de.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## Was der Benchmark abdeckt

Das Repository dokumentiert einen Pseudocode-Vergleich mit einer eingefrorenen Referenz aus Ghidra 12.2 und **105 ausgewählten Funktionen aus fünf Binärdateien**. Eine Funktion wurde nach einer Zeitüberschreitung in Ghidra nicht gewertet. Metriken wie Zeilenzahl, Verschachtelungstiefe und Anzahl der Typumwandlungen erfassen Aspekte der Lesbarkeit. Das Verhalten wird gesondert geprüft. Die Eingaben und eingefrorenen Referenzausgaben liegen außerhalb des Repositorys. Für den Agentenpfad werden aufgezeichnete Werkzeugaufrufe ohne Modell abgespielt. Die Zahlen beschreiben die Ausgaben für diese Stichprobe und den Umfang der Prüfung. Wie genau ein KI-Agent tatsächlich antwortet oder wie Zword bei anderen Binärdateien abschneidet, müsste separat gemessen werden. [Benchmark-Ergebnisse](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [Vergleichsmethode und Eingaben](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

An Zword ist die Antwortstruktur bemerkenswert, weil sie zeigt, **wie weit sich eine KI-Erklärung überprüfen lässt**. Selbst bei einem kleinen, selbst gebauten Werkzeug hilft es, eine Aussage bis zu den Originalbytes zurückzuverfolgen und offene Punkte zu erkennen. So lässt sich das Urteil auf konkrete Belege stützen.

*Prüfumfang · Geprüft wurden die offizielle Dokumentation, der Quellcode und die Tests des MCP-Servers sowie die Benchmarkmethodik im Commit `13399e6` von `sai2fast/zword`. Zword wurde weder installiert noch zur Binäranalyse ausgeführt. Die Leistung wurde nicht erneut gemessen.*
