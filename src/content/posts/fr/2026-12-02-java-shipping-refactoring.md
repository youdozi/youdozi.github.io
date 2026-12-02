---
{
  "title": "Refactoriser le calcul des frais de livraison en Java sans changer les règles",
  "description": "Calculez séparément les frais de base et le supplément pour zone éloignée, puis vérifiez les deux versions sur 16 cas, dont le seuil de 50 000 wons.",
  "language": "fr",
  "translationKey": "2026-12-02-java-shipping-refactoring",
  "routeSlug": "2026-12-02-java-shipping-refactoring",
  "kind": "post",
  "publishedAt": "2026-12-02T15:40:02+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "La définition du refactoring et la spécification Java des comparaisons numériques ont été vérifiées. Les résultats des deux méthodes ont été comparés aux 16 valeurs attendues sous Zulu OpenJDK 21.0.1. Une copie de la méthode modifiée avec > a échoué au seuil.",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

Refactoriser consiste à améliorer la structure du code tout en préservant son comportement observable, notamment les valeurs de retour, les exceptions, les écritures de données et l’ordre des événements. Dans cet exemple, on remplace les branches imbriquées en calculant séparément les frais de livraison de base et le supplément pour zone éloignée, puis on additionne les deux montants.

## Règles de calcul des frais de livraison

Les entrées sont le montant de la commande déjà validé `long subtotalWon` en wons sud-coréens, le statut de membre `boolean member` et l’indicateur de destination en zone éloignée `boolean remoteArea`.

Les frais de base s’élèvent à 3 000 wons. Ils sont ramenés à zéro pour les membres dont la commande atteint au moins 50 000 wons. Le supplément de 4 000 wons pour une zone éloignée s’applique même en cas d’exonération des frais de base.

## Remplacer les branches imbriquées par deux calculs

`shippingFeeBefore` vérifie si la destination est éloignée dans la branche qui exonère les frais de base et répète la même vérification quand ces frais s’appliquent. `shippingFee` définit le seuil et les montants comme constantes, puis appelle `isBaseFeeWaived` pour déterminer si les frais de base sont dus. Le nom de la méthode précise la portée de l’exonération. La condition d’exonération et le calcul du supplément sont chacun définis à un seul endroit.

![Organigramme qui fixe les frais de base à 0 ou 3 000 wons selon le montant de la commande et le statut de membre, fixe le supplément à 4 000 ou 0 wons selon la destination et additionne les deux montants](/assets/img/architecture/java-shipping-refactoring-fr.svg)

On détermine d’abord les frais de base, puis le supplément selon la destination. La méthode renvoie la somme.

## Vérifier la valeur au seuil

Chaque cellule donne les frais de livraison attendus pour les entrées correspondantes. Tous les montants sont en wons sud-coréens.

<div style="overflow-wrap: normal">

| Montant de la commande | Non-membre · zone standard | Non-membre · zone éloignée | Membre · zone standard | Membre · zone éloignée |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3 000 | 7 000 | 3 000 | 7 000 |
| 49 999 | 3 000 | 7 000 | 3 000 | 7 000 |
| 50 000 | 3 000 | 7 000 | 0 | 4 000 |
| 50 001 | 3 000 | 7 000 | 0 | 4 000 |

</div>

Enregistrez le code suivant sous `ShippingFeeDemo.java` et exécutez-le avec le JDK 21. Pour chacune des 16 entrées du tableau, `main` compare la valeur renvoyée par chaque méthode aux frais attendus.

```java
public class ShippingFeeDemo {
    private static final long BASE_FEE_WAIVER_MIN_WON = 50_000L;
    private static final int BASE_SHIPPING_FEE_WON = 3_000;
    private static final int REMOTE_SURCHARGE_WON = 4_000;

    public static int shippingFeeBefore(long subtotalWon, boolean member, boolean remoteArea) {
        if (member && subtotalWon >= 50_000L) {
            if (remoteArea) {
                return 4_000;
            }
            return 0;
        }
        if (remoteArea) {
            return 3_000 + 4_000;
        }
        return 3_000;
    }

    public static int shippingFee(long subtotalWon, boolean member, boolean remoteArea) {
        int baseFee = isBaseFeeWaived(subtotalWon, member) ? 0 : BASE_SHIPPING_FEE_WON;
        int surcharge = remoteArea ? REMOTE_SURCHARGE_WON : 0;
        return baseFee + surcharge;
    }

    private static boolean isBaseFeeWaived(long subtotalWon, boolean member) {
        return member && subtotalWon >= BASE_FEE_WAIVER_MIN_WON;
    }

    public static void main(String[] args) {
        long[] subtotals = {0L, 49_999L, 50_000L, 50_001L};
        int[][] expectedFees = {
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 3_000, 7_000},
            {3_000, 7_000, 0, 4_000},
            {3_000, 7_000, 0, 4_000}
        };
        for (int row = 0; row < subtotals.length; row++) {
            long subtotal = subtotals[row];
            for (int column = 0; column < expectedFees[row].length; column++) {
                boolean member = column >= 2;
                boolean remoteArea = column % 2 == 1;
                int expected = expectedFees[row][column];
                int before = shippingFeeBefore(subtotal, member, remoteArea);
                int after = shippingFee(subtotal, member, remoteArea);
                if (before != expected || after != expected) {
                    throw new AssertionError(
                        "subtotalWon=%d, member=%b, remoteArea=%b, expected=%d, before=%d, after=%d"
                            .formatted(subtotal, member, remoteArea, expected, before, after)
                    );
                }
            }
        }
        System.out.println("Both methods matched all 16 expected fees.");
    }
}
```

```sh
javac --release 21 ShippingFeeDemo.java
java ShippingFeeDemo
```

Sous Zulu OpenJDK 21.0.1, les deux méthodes ont donné les 16 valeurs attendues. La sortie obtenue est `Both methods matched all 16 expected fees.`. Dans une copie du code refactorisé, remplacer `>=` par `>` a fait échouer le test. La méthode a renvoyé 3 000 wons au lieu de zéro pour la commande de 50 000 wons d’un membre à destination d’une zone standard.

Dans le code existant, conservez la signature d’API utilisée par les appelants. Traitez séparément les changements de seuil ou de règles de tarification.

## À lire aussi

- [Retour anticipé en Java — Traiter les échecs avant les if imbriqués](/fr/posts/2026-12-02-java-early-return/)

## Sources

- [Définition du refactoring selon Martin Fowler](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Opérateurs de comparaison numérique dans la spécification du langage Java](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
