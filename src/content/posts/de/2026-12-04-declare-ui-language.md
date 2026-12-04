---
{
  "title": "Declare und KI-generierte Oberflächen — was kann der Compiler prüfen?",
  "description": "Ein Klickzähler zeigt, wie Declare abhängige Eigenschaften aktualisiert und welche Verhaltens- und Bildprüfungen declare-verify anschließend übernimmt.",
  "language": "de",
  "translationKey": "2026-12-04-declare-ui-language",
  "routeSlug": "2026-12-04-declare-ui-language",
  "kind": "post",
  "publishedAt": "2026-12-04T15:01:23+09:00",
  "categories": [
    "ai"
  ],
  "tags": [
    "frontend",
    "typescript",
    "testing"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Für die Prüfung wurden die Sprachdokumentation, der Quellcode von Compiler und Laufzeit, das Kalenderbeispiel und die Dokumentation des Prüfwerkzeugs auf Stand von Commit 91a0be6 abgeglichen. Das Beispiel wurde nicht ausgeführt. Leistung und Barrierefreiheit wurden nicht gemessen.",
  "reviewSources": [
    "https://github.com/davidtemkin/declarelang",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts",
    "https://davidtemkin.github.io/declarelang/apps/calendar/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md",
    "https://davidtemkin.github.io/declarelang/",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md",
    "https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE"
  ]
}
---

KI kann Schaltflächen und Bildschirmansichten schnell erstellen. Welche Elemente bei einer Zustandsänderung gemeinsam aktualisiert werden, muss man trotzdem prüfen. Declare von David Temkin ist eine domänenspezifische Sprache für die Struktur von Benutzeroberflächen, ihren Zustand und davon abhängige Eigenschaften. Die Oberfläche steht in einer `.declare`-Datei. TypeScript übernimmt Ereignisbehandlung und Berechnungen. Der Compiler prüft die in der Oberfläche definierten Beziehungen. Ein separates Werkzeug steuert die laufende App und prüft ihren Zustand und ihre Darstellung. [Declare-Repository](https://github.com/davidtemkin/declarelang)

## Was ändert sich beim Klick auf die Schaltfläche?

Dieser Klickzähler basiert auf dem Beispiel aus der Sprachdokumentation. `App` ist das Wurzelelement. `count: number = 0` legt einen numerischen Zustand mit dem Startwert null an. Eckige Klammern `[...]` fassen Eigenschaften, Ereignishandler und untergeordnete Elemente zusammen. `View` ordnet Schaltfläche und Text untereinander an. Bei `onClick() { ... }` steht in den geschweiften Klammern TypeScript, das beim Klick ausgeführt wird. Bei `text = { ... }` steht dort ein Ausdruck, der `app.count` liest und daraus den Anzeigetext bildet. [Zählerbeispiel in der Sprachdokumentation](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/declare.md)

```declare
App [
    width = 400, height = 140,
    fill = darkslategray, textColor = whitesmoke,
    count: number = 0,
    col: View [
        x = center, y = center,
        layout: SimpleLayout [ axis = y, spacing = 14, align = center ],
        Button [
            label = "Eins mehr",
            onClick() { app.count = app.count + 1 }
        ],
        Text [
            text = { `Klicks: ${app.count}` }
        ]
    ]
]
```

![Der Klick löst onClick aus und erhöht count um eins. Die Laufzeit berechnet Text.text neu und zeigt den neuen Zählerstand an.](/assets/img/architecture/declare-counter-de.svg)

Beim ersten Klick steigt `count` von null auf eins. Weil `Text.text` von diesem Wert abhängt, berechnet die Laufzeit den Text neu. Erwartet wird die Anzeige „Klicks: 1“. Der Ausdruck in `text = { ... }` ist eine von der Laufzeit aufrechterhaltene Abhängigkeit, in Declare *Constraint* genannt. Auch der Aktivierungszustand einer Schaltfläche oder ein Hinweistext wird neu berechnet, wenn er denselben Wert liest und dieser sich ändert. Die Laufzeit nutzt entweder die vom Compiler vorab verknüpften Abhängigkeiten oder verfolgt, welche Werte der Ausdruck bei der Ausführung tatsächlich liest. [Quellcode des Compilers](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/compiler/src/compile.ts), [Quellcode der reaktiven Laufzeit](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/runtime/src/reactive.ts)

Der offizielle Kalender nutzt dasselbe Modell. Tages-, Wochen-, Monats- und Jahresansicht teilen sich eine Fläche, auf der man sich kontinuierlich bewegen und zoomen kann. Beim Zähler ändert der Zustand den Anzeigetext. Beim Kalender bestimmen Ziehzustand und Zoomwert die Position und den sichtbaren Ausschnitt. [Kalenderdemo](https://davidtemkin.github.io/declarelang/apps/calendar/), [Quellcode des Kalenders](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/apps/calendar/calendar.declare)

## Was ist nach dem Kompilieren zu prüfen?

`declare-verify` beginnt mit den Prüfungen, die am wenigsten Aufwand verursachen, und hält beim ersten Fehler an. Es prüft Syntax und Typen, bevor es die App startet. Mit entsprechenden Skripten kann es auch die Wirkung echter Eingaben prüfen und Bildschirmzustände vergleichen. [Dokumentation zu declare-verify](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/operational/verify.md)

| Stufe | Was geprüft wird |
| --- | --- |
| 1–3 Struktur, Namensauflösung und Analyse | Unter anderem Syntaxfehler, nicht auflösbare Namen und Typfehler |
| 4 App-Start | Ob die Startansicht erscheint, sichtbarer Text überläuft oder abgeschnitten wird oder Touch-Ziele im Touch-Modus zu klein sind |
| 5 Verhalten | Ob Klicks und Ziehbewegungen im Skript zum erwarteten Zustand führen |
| 6 Bildvergleich | Ob benannte Bildschirmzustände mit Referenzbildern übereinstimmen |

Ein erfolgreicher Start sagt noch nichts darüber aus, ob beim Verschieben eines Termins auch das gespeicherte Datum wechselt. Das prüft ein Verhaltensskript. Ansichten, die erst später erscheinen, muss das Skript gezielt öffnen. Mit dem Live-Inspector lässt sich nachvollziehen, aus welchem Ausdruck und welchen Eingaben ein Wert entsteht. Ein gefundenes Problem kann man im Prüfskript festhalten, damit es beim nächsten Auftreten auffällt. [Offizielle Declare-Website](https://davidtemkin.github.io/declarelang/)

## Für welche Projekte lohnt sich ein Versuch?

Eine kleine Einstellungsansicht oder ein interaktiver Prototyp, bei dem mehrere Eigenschaften vom selben Zustand abhängen, eignet sich als Einstieg. Wählen Sie ein Panel mit einem Zustandswechsel, Tastaturbedienung und einem Layout für schmale Bildschirme. Prüfen Sie, ob sich alle drei nach einer KI-Änderung mit demselben Skript kontrollieren lassen. Vor dem Einsatz in einer App sollten Sie Fokus und Screenreader-Verhalten im vorgesehenen Renderer prüfen. Das Projekt unterstützt DOM- und Canvas-Rendering und beschreibt WebGPU und native macOS-Anwendungen als experimentell. Für das Repository gilt die MIT-Lizenz. [Declare-Repository](https://github.com/davidtemkin/declarelang), [Leitfaden zur Barrierefreiheit](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/docs/guide/19-accessibility.md), [MIT-Lizenz](https://github.com/davidtemkin/declarelang/blob/91a0be6cc2793a9b0cd67be9be9da9e4fce46c21/LICENSE)

Auf der offiziellen Website zeigt das Projekt, wie dieselbe Aufgabenstellung für einen Ticketkauf mit Declare und React umgesetzt wurde. Die Zahlen stammen aus einem einzelnen veröffentlichten Vergleich und beziehen sich auf diese Aufgabe. Für die Bewertung im Team zählt, welche Anforderungen sich als Prüfungen formulieren lassen und welches Verhalten nach einer KI-Änderung erneut überprüft werden kann. [Offizielle Declare-Website](https://davidtemkin.github.io/declarelang/)

Für die Prüfung wurden die Sprachdokumentation, der Quellcode von Compiler und Laufzeit, das Kalenderbeispiel und die Dokumentation des Prüfwerkzeugs auf Stand von Commit 91a0be6 abgeglichen. Das Beispiel wurde nicht ausgeführt. Leistung und Barrierefreiheit wurden nicht gemessen.

Weiterlesen — [Die Qualität von KI-generiertem Java-Code verbessern](/de/posts/2026-12-04-ai-java-code-quality/)
