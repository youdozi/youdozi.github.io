---
{
  "title": "Hat KI gitterbasierte Kryptografie gebrochen? Was die Anthropic-Arbeiten ändern",
  "description": "Ein Quantenalgorithmus verbessert das theoretische Laufzeitwachstum für bestimmte Gitterprobleme. Was bedeutet das für ML-KEM und ML-DSA?",
  "language": "de",
  "translationKey": "2026-12-01-anthropic-lattice-cryptography",
  "routeSlug": "2026-12-01-anthropic-lattice-cryptography",
  "kind": "post",
  "publishedAt": "2026-12-01T19:06:21+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "cryptography",
    "post-quantum",
    "anthropic"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Veröffentlichungs-Commit, Arbeit, CIRG-Einschätzung, NIST-Standards und Cloudflares Stellungnahme abgeglichen. Das zweidimensionale Python-Beispiel wurde ausgeführt.",
  "reviewSources": [
    "https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e",
    "https://github.com/anthropics/formal-math/tree/main/lattices",
    "https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf",
    "https://cirg.org/statements/1/",
    "https://csrc.nist.gov/pubs/fips/203/final",
    "https://csrc.nist.gov/pubs/fips/204/final",
    "https://blog.cloudflare.com/pq-is-still-safe/"
  ]
}
---

Anthropic hat gezeigt, dass bei bestimmten Gitterproblemen der Quantenrechenaufwand mit der Eingabegröße langsamer wächst als bisher bekannt. Nach einer ersten Einschätzung der Cryptography Incident Review Group (CIRG) würde der Algorithmus mit den heutigen Parametern von ML-KEM und ML-DSA immer noch wesentlich mehr Rechenaufwand erfordern als die besten bisher bekannten Angriffe. [Erste Einschätzung der CIRG](https://cirg.org/statements/1/)

Am 30. November 2026 um 20:54 Uhr UTC (am 1. Dezember um 05:54 Uhr in Korea) veröffentlichte Anthropic vier Arbeiten und eine Formalisierung in Lean 4. Laut Anthropic entdeckte ein unveröffentlichtes internes Claude-Forschungsmodell die Ergebnisse. KI-Modelle schrieben die Formalisierung. Die erste Arbeit beschreibt Quantenalgorithmen mit quasipolynomieller Laufzeit für bestimmte schwierige Gitterprobleme sowie für Ring-LWE und Module-LWE unter bestimmten Bedingungen. [Veröffentlichungs-Commit](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [Forschungsmaterial](https://github.com/anthropics/formal-math/tree/main/lattices) · [Erste Arbeit](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## Gitter und kleine Fehler

Ein Gitter besteht aus allen Punkten, die entstehen, wenn man linear unabhängige Pfeile (Basisvektoren) mit ganzen Zahlen multipliziert und addiert. Verschiedene Basen können dasselbe Gitter erzeugen. Links geht es zweimal nach rechts und einmal nach oben. Rechts geht es einmal diagonal nach rechts oben und dann einmal nach rechts. Beide Wege führen zu (2, 1).

![Zwei Darstellungen desselben Gitters. Links geht es zweimal nach rechts und einmal nach oben, rechts einmal diagonal nach rechts oben und einmal nach rechts. Beide Wege enden am selben roten Punkt.](/assets/img/architecture/lattice-two-bases.svg)

Mit Python 3 lassen sich die Koordinaten aus den beiden Basen und ihren jeweiligen ganzzahligen Faktoren berechnen.

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

Unter Python 3.13 ergibt sich in beiden Zeilen `(2, 1)`. In der Ebene kann man einen Zielpunkt markieren und den nächsten Gitterpunkt mit dem Auge suchen. Beim allgemeinen hochdimensionalen Problem des nächsten Gittervektors sind Abstände zum Ziel über viele Richtungen hinweg zu berücksichtigen. Die Abbildung zeigt, wie ein Gitterpunkt entsteht.

Bei Learning With Errors (LWE, Lernen mit Fehlern) beobachtet man Ergebnisse von Gleichungen mit einem geheimen Wert. Zu jedem Ergebnis kommt ein kleiner Fehler hinzu. Die Annahme lautet, dass der geheime Wert aus diesen Beobachtungen schwer zu ermitteln ist. Module-LWE nutzt dabei die algebraische Struktur von Polynomen und Moduln. Diese Struktur macht Berechnungen und Darstellungen effizienter und bietet der Kryptoanalyse Regelmäßigkeiten, die sie untersuchen kann.

## Aufgaben der beiden NIST-Standards

| Standard | Aufgabe |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | Zwei Parteien vereinbaren ein gemeinsames Geheimnis. Ein symmetrisches Verfahren nutzt es zur Verschlüsselung der Daten. |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | Erzeugt und prüft digitale Signaturen. Mit dem öffentlichen Schlüssel lässt sich prüfen, ob die Signatur zum Signaturschlüssel passt und ob die Nachricht unverändert ist. Ein separates Vertrauenssystem, etwa Zertifikate, bindet den öffentlichen Schlüssel an die Identität einer Person oder Organisation. |

## Was die erste Arbeit verändert

Eines der wichtigsten Werkzeuge der ersten Arbeit ist das Ziehen von Stichproben aus einer diskreten Gaußverteilung auf dem dualen Gitter, dem mathematischen Gegenstück zum ursprünglichen Gitter. Die glockenförmige Gewichtung macht Punkte mit größerer Entfernung vom Zentrum weniger wahrscheinlich. Claude entdeckte die mathematischen Ergebnisse. Die Arbeit analysiert die Quantenalgorithmen in einem Rechenmodell. Das öffentliche Lean-Material hilft dabei, die formulierten Sätze und Beweise zu prüfen. Für diesen Artikel wurden die öffentlichen Quellen abgeglichen. Lean-Prüfungen wurden nicht erneut ausgeführt und eine Schlüsselrekonstruktion für die Standards wurde nicht auf Quantenhardware getestet. [Erste Arbeit](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Lean-4-Material](https://github.com/anthropics/formal-math/tree/main/lattices)

Die Zeitkomplexität beschreibt, wie schnell der Rechenaufwand mit der Eingabegröße wächst. Die CIRG erläutert den Vorteil für den Fall, dass der Modulrang <var>k</var> (die Anzahl der Komponenten) fest bleibt und der Grad <var>n</var> der Polynomkomponenten über Kreisteilungsringen mit Zweierpotenzgrad wächst. Ohne in der Eingabelänge polynomielle Faktoren beträgt die Laufzeitobergrenze <var>n</var><sup>O(log <var>n</var>)</sup>. Bei höheren Sicherheitsstufen von ML-KEM und ML-DSA bleibt <var>n</var> = 256 und der Modulrang steigt. Der Rechenaufwand bei den eingesetzten Parameterwerten muss gesondert bewertet werden. Die Arbeit behandelt bestimmte Gitterprobleme und erlaubt keine Rückschlüsse auf sämtliche Gitter, RSA oder AES. [CIRG-Einschätzung und Anmerkungen](https://cirg.org/statements/1/)

## Was im Betrieb zählt

Die CIRG empfiehlt, die Migration zur Post-Quanten-Kryptografie fortzusetzen und Systeme so auszulegen, dass sich einzelne Algorithmen bei Bedarf austauschen lassen. Eine Bestandsaufnahme der Algorithmen und Parameter in TLS-Bibliotheken, Zertifikaten und Schlüsselverwaltungssystemen zeigt, welche Komponenten ein Austausch betreffen würde. Am 1. Dezember veröffentlichte auch Cloudflare seine Einschätzung, dass die Ergebnisse die Sicherheit bereits eingesetzter Systeme nicht beeinträchtigen. Für weitere Arbeiten ist entscheidend, ob sie die Angriffskosten für tatsächlich verwendete Parameter senken. [CIRG-Empfehlungen](https://cirg.org/statements/1/) · [Cloudflares Stellungnahme](https://blog.cloudflare.com/pq-is-still-safe/)

Stand der geprüften öffentlichen Quellen: 1. Dezember 2026.
