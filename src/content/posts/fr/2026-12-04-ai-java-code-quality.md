---
{
  "title": "Améliorer le code Java généré par l’IA avec Checkstyle, Qodana et SonarQube",
  "description": "Protégez le seuil de livraison gratuite par des tests, exécutez Checkstyle, PMD et Qodana dans les PR et suivez la qualité de la branche principale avec SonarQube.",
  "language": "fr",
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
  "reviewScope": "Le seuil et la régression due au changement d’opérateur ont été reproduits sous Java 21.0.1. Les commandes, licences et fonctionnalités ont été vérifiées dans la documentation officielle.",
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

Imaginons qu’une IA remanie le calcul des frais de livraison et remplace `>= 50_000` par `> 50_000`. Les deux versions peuvent compiler et passer les contrôles de style. Pourtant, une commande de 50 000 wons exactement perd le bénéfice de la livraison gratuite. Protégez la règle métier par des tests et utilisez le lint et l’analyse statique pour repérer les problèmes qui échappent facilement à la revue. Donnez à l’IA le contrôle en échec et le comportement à préserver pour circonscrire la correction.

## Attribuer un rôle à chaque outil

| Outil | Contrôle | Quand l’exécuter |
| --- | --- | --- |
| Checkstyle | Conventions Java de l’équipe, dont les imports et le nommage | En local et dans les PR |
| PMD | Règles d’analyse statique Java, par exemple les branches superflues et le code inutilisé | En local et dans les PR |
| Qodana | Signes de dégradation du code et défauts potentiels, selon des profils d’inspection JetBrains | En local et dans les PR. Examinez les nouveaux constats au regard d’une référence |
| SonarQube Community Build | État du projet, dont la maintenabilité, la duplication et la couverture, avec un seuil de qualité | Analyse de la branche principale |
| JUnit et JaCoCo | JUnit vérifie les règles métier, JaCoCo mesure le code exécuté par les tests | En local et dans les PR. SonarQube peut importer le XML de JaCoCo |

Checkstyle et PMD sont open source. Les analyseurs Qodana Community sont soumis à des conditions propres à JetBrains. SonarQube Community Build est sous LGPLv3 et ses analyseurs intégrés sont sous Sonar Source-Available License v1.0. Si les licences open source sont un prérequis, vous pouvez commencer avec Checkstyle, PMD, JUnit et JaCoCo. [Licence de Checkstyle](https://github.com/checkstyle/checkstyle/blob/master/LICENSE), [licence de PMD](https://pmd.github.io/pmd/license.html), [conditions de Qodana Community](https://www.jetbrains.com/legal/docs/agreements/qodana/community-linters/), [licences Sonar](https://www.sonarsource.com/license/)

## 1. Tester la règle métier avant de faire remanier le code par l’IA

La livraison est gratuite à partir de 50 000 wons et coûte 3 000 wons en dessous. Choisissez un montant juste avant le seuil, le seuil lui-même et un montant juste après.

| Montant de la commande | Frais de livraison attendus |
| ---: | ---: |
| 49 999 wons | 3 000 wons |
| 50 000 wons | 0 won |
| 50 001 wons | 0 won |

![La livraison coûte 0 won à partir de 50 000 wons et 3 000 wons en dessous de ce seuil](/assets/img/architecture/java-code-quality-fr.svg)

Cet exemple compare uniquement le montant de la commande. Le [remaniement du calcul des frais de livraison](/fr/posts/2026-12-02-java-shipping-refactoring/) donne un exemple avec un statut de membre et un supplément pour les zones éloignées.

Enregistrez le code dans `ShippingFeeCheck.java`. La méthode `main` compare les montants renvoyés aux trois valeurs attendues dans le tableau.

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

Les trois valeurs correspondaient aux attentes sous Java 21.0.1.

```text
All 3 shipping fees matched.
```

Une copie dans laquelle seul `>=` a été remplacé par `>` a échoué à 50 000 wons. Voici la première ligne de l’exception.

```text
Exception in thread "main" java.lang.AssertionError: orderWon=50000, expected=0, actual=3000
```

Dans un projet, utilisez les trois entrées dans un test paramétré JUnit pour préserver la même règle. La vérification ci-dessus a été exécutée dans un seul fichier Java. Elle ne couvrait pas JUnit ni la CI.

## 2. Exécuter les mêmes contrôles en local et dans les PR

Si votre projet utilise Maven Wrapper et configure Checkstyle et ses tests dans `pom.xml`, lancez ces commandes en local et dans les PR. Si Checkstyle est rattaché à la phase `verify` de Maven, `./mvnw verify` suffit. [Plugin Maven Checkstyle](https://maven.apache.org/plugins/maven-checkstyle-plugin/check-mojo.html)

```sh
./mvnw checkstyle:check
./mvnw verify
```

Si le projet contient déjà beaucoup d’avertissements, analysez d’abord `main` et enregistrez le résultat SARIF comme fichier de référence. Qodana Cloud active une référence par défaut. Indiquer explicitement un fichier remplace ce réglage. Le chemin par défaut indiqué par la documentation est `.qodana/baseline.sarif.json`.

Utilisez la même version de l’analyseur et le même profil dans les PR. Exécutez l’exemple à la racine du projet avec Qodana CLI, le JDK du projet et le fichier de référence en place. Avec une référence, `--fail-threshold 0` compte tous les constats que Qodana ne peut pas y associer. Un seul nouveau constat fait échouer l’analyse. [Référence](https://www.jetbrains.com/help/qodana/baseline.html), [options de la CLI](https://www.jetbrains.com/help/qodana/docker-image-configuration.html), [seuil de qualité](https://www.jetbrains.com/help/qodana/quality-gate.html)

```sh
qodana scan \
  --linter qodana-jvm-community \
  --within-docker false \
  --baseline .qodana/baseline.sarif.json \
  --fail-threshold 0
```

Commencez par examiner les rapports avec le seuil de qualité désactivé. Rendez le contrôle obligatoire lorsque vous savez distinguer les problèmes à corriger des faux positifs. Si PMD et Qodana relèvent le même problème, choisissez le contrôle qui en fera une condition de fusion. Vous pouvez par exemple confier les conventions à Checkstyle et examiner les duplications ou les branches superflues dans le rapport Qodana.

## 3. Suivre la qualité de la branche principale dans SonarQube

Avec Community Build, lancez le build Maven et l’analyse Sonar après la fusion dans `main`. Faites d’abord produire le XML JaCoCo par le build et configurez SonarScanner pour l’importer. Le seuil de qualité peut alors prendre en compte la couverture et la duplication sur le nouveau code. Utilisez `sonar.qualitygate.wait=true` pour que la CI attende le résultat du contrôle. Un échec à ce stade renseigne sur l’état de la branche principale après la fusion. Avant la fusion, utilisez les tests, le lint et Qodana comme indiqué plus haut. SonarQube Server propose l’analyse native des PR à partir de Developer Edition. [Analyse de la branche principale](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/analysis-overview), [couverture Java](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/test-coverage/java-test-coverage), [intégration CI de Community Build](https://docs.sonarsource.com/sonarqube-community-build/analyzing-source-code/ci-integration/overview), [analyse des PR dans Server](https://docs.sonarsource.com/sonarqube-server/2025.2/analyzing-source-code/ci-integration/overview)

## 4. Transmettre l’échec à l’IA et demander une correction ciblée

Donnez à l’IA le contrôle en échec, le diff pertinent et la règle métier à préserver. Dans le SARIF ou le journal de CI, relevez le nom du contrôle, l’emplacement dans le fichier ainsi que les valeurs attendue et obtenue.

```text
Cette PR vise à rendre le calcul des frais de livraison plus lisible.

Règles à préserver
- La livraison d’une commande de 49 999 wons coûte 3 000 wons.
- La livraison des commandes de 50 000 et 50 001 wons coûte 0 won.

Journal de l’échec et diff pertinent
[Collez le fichier et le numéro de ligne, le nom de la règle, les valeurs attendue et obtenue et le diff pertinent.]

Expliquez d’abord, preuves à l’appui, si l’échec révèle une violation de la
règle métier, un avertissement de l’analyse statique ou un point à examiner.
Modifiez uniquement le code concerné et conservez les valeurs attendues
des tests actuels et la configuration des contrôles.
Indiquez les commandes exécutées après la modification et leurs résultats réels.
Précisez quels contrôles vous n’avez pas pu exécuter et pourquoi.
```

Lors de la revue de la PR, relancez les mêmes commandes. Vérifiez que le contrôle qui avait échoué et les tests existants passent et que le diff se limite au problème traité.

Les valeurs limites et le cas d’échec ont été reproduits sous Java 21.0.1. Les réglages Maven, Qodana et SonarQube ont été comparés à la documentation officielle. La chaîne CI complète de l’exemple n’a pas été exécutée.
