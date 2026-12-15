---
{"updatedAt": "2026-12-15T01:15:00Z"}
---

## Welches Modell passt zum Datenfluss?

Eine Python-Webanwendung nutzt zwei Hilfsfunktionen. Die erste maskiert Text für die Ausgabe in HTML. Dafür beschreibt `barrierModel` den aufbereiteten Rückgabewert für die betreffende Abfrage. Die zweite prüft einen Weiterleitungspfad gegen eine Positivliste. Dafür beschreibt `barrierGuardModel`, in welchem Zweig das ursprüngliche Argument als geprüft gilt.

| Beispiel | Erwartetes Verhalten und Modellgrenze |
| --- | --- |
| Anzeigetext `A & B` | Die Funktion liefert `A &amp; B`. Die HTML-Ausgabe zeigt den ursprünglichen Text. Die Abfrage stoppt den Datenfluss des Rückgabewerts für den vorgesehenen HTML-Kontext. Das rohe Argument und andere Abfragearten bleiben im Blick. |
| Erlaubter Pfad `/help` | Im `true`-Zweig kann die Anwendung den ursprünglichen Pfad zur Weiterleitung verwenden. Nur dort gilt das Argument für die Weiterleitungsabfrage als geprüft. |
| Nicht erlaubter Pfad `/other` | Im `false`-Zweig muss die Anwendung die Anfrage vor der Weiterleitung abweisen. Für die Analyse bleibt das Argument in diesem Zweig unvertrauenswürdig. |

GitHubs Ankündigung vom 21. April 2026 nennt CodeQL 2.25.2 vom 15. April als damalige Mindestversion. Sie umfasst C/C++, C#, Go, Java/Kotlin, JavaScript/TypeScript, Python, Ruby und Rust. Seit 2.27.3 vom 20. Oktober unterstützen Datenerweiterungen neben YAML auch JSON. Prüfen Sie im Sprachleitfaden, welche Pfade das Argument und den Rückgabewert bezeichnen und welche Abfrageart das Modell erfasst. Im Analyselog lässt sich nachsehen, welche CLI-Version und welches Modellpaket der Job tatsächlich geladen hat. Die Beispiele zeigen erwartete Datenflüsse anhand der Dokumentation. Für diesen Beitrag wurden weder die Anwendung noch eine CodeQL-Analyse ausgeführt.

[Python-Modellierungsleitfaden](https://codeql.github.com/docs/codeql-language-guides/customizing-library-models-for-python/) · [Ankündigung vom 21. April](https://github.blog/changelog/2026-04-21-codeql-now-supports-sanitizers-and-validators-in-models-as-data/) · [CodeQL 2.25.2](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.25.2/) · [CodeQL 2.27.3](https://codeql.github.com/docs/codeql-overview/codeql-changelog/codeql-cli-2.27.3/)

[Mai-Digest zum CodeQL-Beitrag auf Koreanisch](/ko/digest/2026-05-06/#1-github-enhances-codeql-with-declarative-security-modeling-for-faster-more-flexible-analysis)
