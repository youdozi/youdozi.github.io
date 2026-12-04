---
{
  "title": "KI-generierten Java-Code mit Checkstyle, Qodana und SonarQube verbessern",
  "description": "Sichere die Grenze für kostenlosen Versand mit Tests ab, prüfe Pull Requests mit Checkstyle, PMD und Qodana und analysiere den Hauptbranch mit SonarQube.",
  "language": "de",
  "translationKey": "2026-12-04-ai-java-code-quality",
  "routeSlug": "2026-12-04-ai-java-code-quality",
  "kind": "post",
  "publishedAt": "2026-12-04T10:47:43+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-04",
  "reviewStatus": "source-audited",
  "reviewScope": "Grenzwerte und Regression durch den geänderten Vergleichsoperator unter Java 21.0.1 reproduziert. Befehle, Lizenzen und Funktionsumfang anhand der offiziellen Dokumentation geprüft.",
  "reviewSources": [
    "https://github.com/checkstyle/checkstyle/blob/master/LICENSE",
    "https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html",
    "https://pmd.github.io/pmd/license.html",
    "https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/",
    "https://www.jetbrains.com/help/qodana/baseline.html",
    "https://www.jetbrains.com/help/qodana/docker-image-configuration.html",
    "https://www.jetbrains.com/help/qodana/quality-gate.html",
    "https://www.sonarsource.com/license/",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview",
    "https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage"
  ]
}
---

Angenommen, eine KI überarbeitet die Berechnung der Versandkosten und ändert dabei `>= 50_000` in `> 50_000`. Beide Varianten können kompilieren und die Stilprüfung bestehen. Eine Bestellung über genau 50.000 Won ist danach jedoch nicht mehr versandkostenfrei. Sichere die Geschäftsregel mit Tests ab und nutze Linting und statische Analyse für Probleme, die im Review leicht übersehen werden. Gib der KI bei einer Korrektur die fehlgeschlagene Prüfung und die Regel mit, die erhalten bleiben muss.

## Festlegen, was welches Werkzeug prüft

| Werkzeug | Aufgabe | Einsatzzeitpunkt |
| --- | --- | --- |
| Checkstyle | Java-Konventionen des Teams, etwa für Importe und Benennung | Lokal und in PRs |
| PMD | Ausgewählte statische Java-Regeln, etwa für unnötige Verzweigungen und ungenutzten Code | Lokal und in PRs |
| Qodana | Code Smells und potenzielle Fehler anhand von JetBrains-Inspektionsprofilen | Lokal und in PRs. Neue Befunde mit einer Baseline abgleichen |
| SonarQube Community Build | Wartbarkeit, Duplikate und Abdeckung des Projekts analysieren und ein Quality Gate anwenden | Analyse des Hauptbranches |
| JUnit und JaCoCo | JUnit prüft Geschäftsregeln, JaCoCo erfasst den durch Tests ausgeführten Code | Lokal und in PRs. SonarQube kann JaCoCo-XML importieren |

Checkstyle und PMD sind Open Source. Für die Qodana Community Linters gelten eigene Bedingungen von JetBrains. SonarQube Community Build selbst steht unter LGPLv3, für die mitgelieferten Analysewerkzeuge gilt die Sonar Source-Available License v1.0. Wenn Open-Source-Lizenzen Voraussetzung sind, kannst du mit Checkstyle, PMD, JUnit und JaCoCo beginnen. [Checkstyle-Lizenz](https://github.com/checkstyle/checkstyle/blob/master/LICENSE), [PMD-Lizenz](https://pmd.github.io/pmd/license.html), [Bedingungen für Qodana Community](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/), [Sonar-Lizenzen](https://www.sonarsource.com/license/)

## 1. Die Geschäftsregel vor dem KI-Refactoring testen

Ab 50.000 Won ist der Versand kostenlos. Unterhalb dieser Grenze kostet er 3.000 Won. Wähle je einen Wert knapp unterhalb und knapp oberhalb der Grenze sowie den Grenzwert selbst.

| Bestellwert | Erwartete Versandkosten |
| ---: | ---: |
| 49.999 Won | 3.000 Won |
| 50.000 Won | 0 Won |
| 50.001 Won | 0 Won |

![Ab einem Bestellwert von 50.000 Won beträgt die Versandgebühr 0 Won, darunter 3.000 Won](/assets/img/architecture/java-code-quality-de.svg)

Dieses Beispiel vergleicht nur den Bestellwert. Eine Variante mit Mitgliedschaft und Zuschlag für abgelegene Gebiete findest du unter [Versandkostenberechnung überarbeiten](/de/posts/2026-12-02-java-shipping-refactoring/).

Speichere den folgenden Code als `ShippingFeeCheck.java`. Die Methode `main` vergleicht die berechneten Versandkosten mit den drei Erwartungswerten der Tabelle.

```java
public class ShippingFeeCheck {
    static int shippingFee(long orderWon) {
        return orderWon >= 50_000L ? 0 : 3_000;
    }

    public static void main(String[] args) {
        long[] orders = {49_999L, 50_000L, 50_001L};
        int[] expectedFees = {3_000, 0, 0};
        for (int index = 0; index < orders.length; index++) {
            int actualFee = shippingFee(orders[index]);
            if (actualFee != expectedFees[index]) {
                throw new AssertionError(
                    "orderWon=%d, expected=%d, actual=%d"
                        .formatted(orders[index], expectedFees[index], actualFee)
                );
            }
        }
        System.out.println("All 3 shipping fees matched.");
    }
}
```

```sh
java ShippingFeeCheck.java
```

Unter Java 21.0.1 stimmten alle drei Werte mit den Erwartungen überein.

```text
All 3 shipping fees matched.
```

In einer Kopie wurde allein `>=` durch `>` ersetzt. Die Prüfung schlug bei 50.000 Won fehl. Das ist die erste Zeile der Ausnahme.

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

Übernimm die drei Eingaben im Projekt in einen parametrisierten JUnit-Test, um dieselbe Geschäftsregel abzusichern. Hier lief eine einzelne Java-Datei direkt. JUnit- und CI-Läufe gehörten nicht zur Ausführung.

## 2. Dieselben Prüfungen lokal und im Pull Request ausführen

Wenn dein Projekt Maven Wrapper verwendet und Checkstyle sowie Tests in `pom.xml` konfiguriert sind, führe die folgenden Befehle lokal und in PRs aus. Ist Checkstyle an die Maven-Phase `verify` gebunden, reicht `./mvnw verify`. [Maven Checkstyle Plugin](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

Bei vielen bestehenden Warnungen analysiere zuerst `main` und speichere das SARIF-Ergebnis als Baseline-Datei. Qodana Cloud aktiviert standardmäßig eine Baseline. Eine explizit angegebene Datei überschreibt diese Einstellung. Der dokumentierte Standardpfad lautet `.qodana/baseline.sarif.json`.

Verwende in PRs dieselbe Linter-Version und dasselbe Profil. Führe das Beispiel im Projektverzeichnis aus, nachdem Qodana CLI und das Projekt-JDK installiert sind und die Baseline-Datei bereitliegt. Mit einer Baseline zählt `--fail-threshold 0` alle Befunde, die Qodana keinem Baseline-Eintrag zuordnen kann. Schon ein neuer Befund lässt die Analyse fehlschlagen. [Baseline](https://www.jetbrains.com/help/qodana/baseline.html), [CLI-Optionen](https://www.jetbrains.com/help/qodana/docker-image-configuration.html), [Quality Gate](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

Sieh dir zuerst die Berichte bei deaktiviertem Quality Gate an. Mach die Prüfung verpflichtend, sobald du berechtigte Befunde von Fehlalarmen unterscheiden kannst. Melden PMD und Qodana dasselbe Problem, lege fest, welche Prüfung es zur Bedingung für den Merge macht. Checkstyle kann zum Beispiel die Konventionen prüfen, während du Duplikate oder unnötige Verzweigungen im Qodana-Bericht beurteilst.

## 3. Die Qualität des Hauptbranches mit SonarQube verfolgen

Führe bei Community Build den Maven-Build und die Sonar-Analyse nach dem Merge in `main` aus. Erzeuge im Build zuerst den JaCoCo-XML-Bericht und konfiguriere SonarScanner für den Import. So kann das Quality Gate etwa die Abdeckung und Duplikate im neuen Code berücksichtigen. Mit `sonar.qualitygate.wait=true` wartet die CI auf das Ergebnis des Quality Gates. Ein Fehlschlag zeigt den Zustand des Hauptbranches nach dem Merge. Vor dem Merge kommen die beschriebenen Tests, Lint-Prüfungen und Qodana zum Einsatz. Die native PR-Analyse in SonarQube Server ist ab Developer Edition verfügbar. [Analyse des Hauptbranches](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview), [Java-Abdeckung](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage), [CI-Integration für Community Build](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview), [PR-Analyse in Server](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. Der KI den Fehler geben und eine gezielte Korrektur verlangen

Gib der KI die fehlgeschlagene Prüfung, den relevanten Diff und die Geschäftsregel mit, die sie einhalten soll. Entnimm dem SARIF-Bericht oder CI-Protokoll die Prüfregel, die Stelle in der Datei sowie Soll- und Istwert.

```text
Dieser PR soll die Versandkostenberechnung leichter lesbar machen.

Regeln, die erhalten bleiben müssen
- Bei einem Bestellwert von 49.999 Won kostet der Versand 3.000 Won.
- Bei 50.000 und 50.001 Won kostet der Versand 0 Won.

Fehlerprotokoll und relevanter Diff
[Datei und Zeilennummer, Prüfregel, Soll- und Istwert und relevanten Diff einfügen.]

Erkläre zuerst anhand der vorliegenden Daten, ob die Geschäftsregel verletzt
wurde, eine statische Analyse warnt oder weitere Prüfung nötig ist.
Ändere nur den betroffenen Code. Behalte die Erwartungen der vorhandenen Tests
und die Einstellungen der Prüfungen bei.
Nenne die nach der Änderung ausgeführten Befehle und ihre tatsächlichen Ergebnisse.
Gib an, welche Prüfungen du nicht ausführen konntest und warum.
```

Führe im PR-Review dieselben Befehle erneut aus. Prüfe, ob die zuvor fehlgeschlagene Prüfung und die vorhandenen Tests bestehen und ob sich der Diff auf das betroffene Problem beschränkt.

Die Grenzwerte und der Fehler wurden unter Java 21.0.1 direkt ausgeführt. Die Einstellungen für Maven, Qodana und SonarQube wurden mit der offiziellen Dokumentation abgeglichen. Die vollständige Beispielpipeline wurde nicht ausgeführt.
