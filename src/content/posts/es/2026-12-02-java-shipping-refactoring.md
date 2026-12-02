---
{
  "title": "Refactorización en Java — Simplificar el código sin cambiar las reglas de envío",
  "description": "Calcula por separado la tarifa base y el recargo por zona remota, y comprueba ambas versiones con 16 casos que incluyen el umbral de 50 000 wones.",
  "language": "es",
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
  "reviewScope": "Se consultaron la definición de refactorización y la especificación de las comparaciones numéricas de Java. Se compararon ambos métodos con 16 valores esperados en Zulu OpenJDK 21.0.1 y se comprobó que la prueba del umbral falla al sustituir >= por > en una copia.",
  "reviewSources": [
    "https://martinfowler.com/bliki/DefinitionOfRefactoring.html",
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1"
  ]
}
---

Refactorizar consiste en mejorar la estructura del código preservando su comportamiento observable, incluidos los valores devueltos, las excepciones, la escritura de datos y el orden de los eventos. En este ejemplo de envío, sustituimos las ramas anidadas por dos cálculos separados, uno para la tarifa base y otro para el recargo por zona remota, y sumamos sus resultados.

## Reglas de envío

Las entradas son el importe del pedido ya validado, `long subtotalWon` en wones surcoreanos, la condición de miembro, `boolean member`, y si el destino está en una zona remota, `boolean remoteArea`.

La tarifa base de envío es de 3000 wones. Los miembros con pedidos de al menos 50 000 wones quedan exentos de esta tarifa. El recargo de 4000 wones por zona remota se aplica aunque la tarifa base sea cero.

## Convertir las ramas anidadas en dos cálculos

`shippingFeeBefore` comprueba si la zona es remota dentro de la rama de exención y repite la comprobación cuando se aplica la tarifa base. `shippingFee` declara el umbral y las tarifas como constantes y usa `isBaseFeeWaived` para determinar si se aplica la exención. El nombre del método identifica la tarifa base como el objeto de la exención. La condición de exención y el cálculo del recargo quedan cada uno en un solo lugar.

![Diagrama que elige una tarifa base de 0 o 3000 wones a partir del importe y la condición de miembro, elige un recargo de 4000 o 0 wones según el destino y suma los dos importes](/assets/img/architecture/java-shipping-refactoring-es.svg)

Primero se determina la tarifa base, después el recargo según el destino y, por último, se devuelve la suma.

## Comprobar el umbral

Cada celda contiene el coste de envío esperado para sus entradas. Todos los importes se expresan en wones surcoreanos.

<div style="overflow-wrap: normal">

| Importe del pedido | No miembro · zona estándar | No miembro · zona remota | Miembro · zona estándar | Miembro · zona remota |
| --- | ---: | ---: | ---: | ---: |
| 0 | 3000 | 7000 | 3000 | 7000 |
| 49 999 | 3000 | 7000 | 3000 | 7000 |
| 50 000 | 3000 | 7000 | 0 | 4000 |
| 50 001 | 3000 | 7000 | 0 | 4000 |

</div>

Guarda el código siguiente como `ShippingFeeDemo.java` y ejecútalo con JDK 21. Para cada uno de los 16 casos de la tabla, `main` compara lo que devuelve cada método con el importe esperado.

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

En Zulu OpenJDK 21.0.1, ambos métodos coincidieron con los 16 valores esperados. La salida real fue `Both methods matched all 16 expected fees.`. La comprobación falló al cambiar `>=` por `>` en una copia del código refactorizado. Para un miembro cuyo pedido de 50 000 wones iba a una zona estándar, el método devolvió 3000 wones en lugar de cero.

Al aplicar la refactorización a código existente, conserva la firma de la API que ya usan sus clientes. Trata por separado cualquier cambio en el umbral de exención o en la política de tarifas.

## Artículo relacionado

- [Retorno temprano en Java — Procesar primero los fallos de los if anidados](/es/posts/2026-12-02-java-early-return/)

## Fuentes

- [Definición de refactorización de Martin Fowler](https://martinfowler.com/bliki/DefinitionOfRefactoring.html)
- [Operadores de comparación numérica en la especificación del lenguaje Java](https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.20.1)
