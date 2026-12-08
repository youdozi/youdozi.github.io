---
{
  "title": "Wie lässt sich KI-generierter Rust-Code überprüfen? Formale Verifikation mit Google Anneal",
  "description": "Wie Google Anneal Rust-Code mit Lean-4-Beweisen verknüpft, warum die Spezifikation geprüft werden muss und was die Alpha unterstützt.",
  "language": "de",
  "translationKey": "2026-12-09-google-anneal-formal-verification",
  "routeSlug": "2026-12-09-google-anneal-formal-verification",
  "kind": "post",
  "publishedAt": "2026-12-09T08:31:28+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "anneal",
    "formal-verification",
    "lean",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "README, Alpha-Leitfaden, Verifikationsarchitektur, Verifikationsprinzipien und Bedrohungsmodell wurden anhand des Commits 874f2bb im offiziellen Google-Repository geprüft. Die Ergebnisse zu zero() stammen aus dem offiziellen Leitfaden. Das Beispiel wurde nicht separat ausgeführt.",
  "reviewSources": [
    "https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md",
    "https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused"
  ]
}
---

Angenommen, eine KI soll eine Funktion schreiben, die zwei Zahlen entgegennimmt und die größere zurückgibt. Alle getesteten Eingaben liefern das richtige Ergebnis. Was braucht es, um zu zeigen, dass die Funktion die Anforderung für jede mögliche Eingabe erfüllt?

Mit **Anneal**, das Google als quelloffene Alpha veröffentlicht hat, lässt sich diese Frage für Rust-Code stellen. Das Werkzeug prüft mit Lean 4, ob die betreffende Funktion frei von undefiniertem Verhalten ist und die ausdrücklich formulierten Bedingungen erfüllt. KI kann beim Erstellen des Beweises helfen. Der Lean-Kernel prüft, ob er gültig ist. [Offizielles Google-Anneal-Repository](https://github.com/google/anneal/tree/874f2bbef8c60b04f6475f862fef9338689ced97)

## Was passiert, wenn sich die Funktion ändert und der Beweis gleich bleibt?

Der offizielle Leitfaden zeigt einen Beweis dafür, dass `zero()` den Wert `0` zurückgibt. Zum Beispiel gehört die folgende Rust-Funktion.

```rust
pub fn zero() -> u64 {
    0
}
```

Der Leitfaden verifiziert das Beispiel unter x86-64 Linux mit festgelegten Werkzeugversionen. Danach ändert man den Rückgabewert in `1` und prüft dieselbe Spezifikation und denselben Beweis erneut. Laut Leitfaden besteht das Original die Verifikation auf Funktionsebene, während die Änderung zu `[FAIL]` (Exitcode `1`) führt. Die zu beweisende Aussage enthält das aus dem tatsächlichen Quellcode erfasste Verhalten der Funktion. [Beispiel im offiziellen Alpha-Leitfaden](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#try-a-proof)

![Aus dem Rust-Quellcode von zero() wird MIR erfasst. Lean 4 prüft dieselbe Spezifikation und denselben Beweis. Der Rückgabewert 0 besteht die Prüfung, 1 führt zum Fehlschlag.](/assets/img/architecture/google-anneal-verification-de.svg)

Anneal erfasst **MIR**, die mittlere Zwischendarstellung des Rust-Compilers, und überträgt sie in eine für Lean geeignete Form. Auf Basis der vom Compiler interpretierten Verzweigungen und Operationen prüft es den Beweis gegen die angegebene Spezifikation. Der Kernel akzeptiert den Beweis nur, wenn er die Aussage belegt. Eine plausible Erklärung oder die Erfolgsmeldung einer KI allein genügt für die Verifikation nicht. [Verifikationsarchitektur von Anneal](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/how-anneal-earns-trust.md)

## Auch bei gültigem Beweis müssen Menschen die Spezifikation prüfen

Zurück zur Funktion für das Maximum. Lautet die Spezifikation nur **„Das Ergebnis ist eine der beiden Eingaben“**, erfüllt sie auch eine Funktion, die immer die erste Eingabe zurückgibt. Das gewünschte Verhalten erfordert zusätzlich **„Das Ergebnis ist größer als oder gleich jeder der beiden Eingaben“**. Stammen Implementierung und Spezifikation von einer KI, prüft man im Review sowohl den Beweis als auch die Frage, ob die Spezifikation die ursprüngliche Anforderung erfasst. [Schwache Spezifikationen im Bedrohungsmodell von Anneal](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/THREAT_MODEL.md)

Der Beweis hängt auch von Voraussetzungen des Verifikationswerkzeugs ab. Der Code zur MIR-Erfassung muss korrekt sein, und das in Lean verwendete Modell des Rust-Verhaltens muss zum geprüften Programm passen. Anneal hält die Komponenten, auf deren Korrektheit es angewiesen ist, und seine Annahmen im Auditprotokoll der **Trusted Computing Base (TCB)** fest. Am Ergebnis lässt sich nachvollziehen, welche Funktionen und Build-Einstellungen geprüft wurden und auf welchen Annahmen die Prüfung beruht. Laut Dokumentation ist die vollständige automatische Erfassung aller Punkte für die menschliche Prüfung noch in Arbeit. [Verifikationsprinzipien des Projekts](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/PRINCIPLES.md) · [Alpha-Leitfaden](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md)

## Mit einer kleinen Funktion anfangen

Das am 9. Dezember 2026 geprüfte Standardprofil der Alpha verifiziert eine Teilmenge von **skalarem Rust-Code ohne Zeiger unter x86-64 Linux**. Kleine Funktionen mit Ganzzahlen oder booleschen Werten sind ein Ausgangspunkt. Ein experimentelles Profil unterstützt einige Verwendungen von geliehenen Slices und rohen Zeigern. Nicht unterstützte Konstrukte werden bei der Verifikation abgelehnt. Ein unabhängiges Sicherheitsaudit der TCB steht noch aus. Das Projekt rät davon ab, Alpha-Ergebnisse als Sicherheitsgarantie für den Produktionsbetrieb zu verwenden. [Unterstützter Umfang der Alpha](https://github.com/google/anneal/blob/874f2bbef8c60b04f6475f862fef9338689ced97/docs/alpha.md#stage-0--mir-profile-v1-supported-vs-refused)

Wenn in der CI bereits Tests und statische Analysen laufen, eignet sich für einen Versuch mit Anneal eine Funktion, deren **unverzichtbare Bedingung sich in einem Satz formulieren lässt**. Hält man diese Bedingung in der Spezifikation fest und prüft den Beweis nach einer Änderung der Implementierung erneut, lässt sich im Review konkret benennen, was am KI-generierten Code geprüft wurde. [Zum Weiterlesen · Die Qualität KI-generierten Java-Codes verbessern](https://youdozi.github.io/ko/posts/2026-12-04-ai-java-code-quality/)

*Prüfumfang · README, Alpha-Leitfaden, Verifikationsarchitektur, Verifikationsprinzipien und Bedrohungsmodell wurden anhand des Commits `874f2bb` im offiziellen Google-Repository geprüft. Die Ergebnisse zu `zero()` stammen aus dem offiziellen Leitfaden. Das Beispiel wurde nicht separat ausgeführt.*
