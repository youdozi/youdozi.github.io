---
{
  "title": "Retorno temprano en Java — Procesar primero los fallos de los if anidados",
  "description": "Un ejemplo de cancelación de pedidos muestra cómo reducir la anidación con cláusulas de guarda y verificar la prioridad de fallos y los valores devueltos con cinco entradas.",
  "language": "es",
  "translationKey": "2026-12-02-java-early-return",
  "routeSlug": "2026-12-02-java-early-return",
  "kind": "post",
  "publishedAt": "2026-12-02T07:54:34+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "refactoring"
  ],
  "reviewedAt": "2026-12-02",
  "reviewStatus": "source-audited",
  "reviewScope": "Se verificó la instrucción return en la especificación de Java y se compararon ambos métodos con cinco resultados esperados en Zulu OpenJDK 21.0.1.",
  "reviewSources": [
    "https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17"
  ]
}
---

Si el método devuelve al principio el motivo por el que no se puede cancelar un pedido, las comprobaciones se pueden leer de arriba abajo. Un **retorno temprano** (*early return*) usa `return` para salir de un método antes de llegar al final. Una **cláusula de guarda** (*guard clause*) trata una condición que impide pasar al paso siguiente. En este ejemplo, cada cláusula devuelve de inmediato el motivo por el que se rechaza la cancelación. [Java Language Specification §14.17](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.17)

## Sustituir los `if` anidados por cláusulas de guarda

`canCancelBefore` devuelve `ALLOWED` desde el bloque más interno si el pedido existe, se ha pagado y aún no se ha enviado. Si falla una comprobación, el método devuelve el motivo correspondiente en ese nivel. `canCancel` comprueba las mismas tres condiciones de arriba abajo y devuelve el primer motivo de fallo que encuentra. La cantidad de condiciones se mantiene. Cambian la profundidad de la anidación y el orden de lectura.

![Recibe un pedido y comprueba, por orden, si es null, si está sin pagar y si ya se ha enviado. La primera condición verdadera devuelve respectivamente NOT_FOUND, NOT_PAID o ALREADY_SHIPPED. Si las tres son falsas, devuelve ALLOWED.](/assets/img/architecture/java-early-return-es.svg)

Si la condición es falsa, el recorrido sigue hacia abajo por la izquierda. Para llegar a `ALLOWED` hay que pasar las tres comprobaciones.

## Conservar el orden de las comprobaciones de fallo

Comprobar `order == null` primero evita llamar a `order.status()` o `order.shipped()` cuando no hay pedido. La comprobación del pago va antes que la del envío. Aunque los datos sean incoherentes y el estado sea `PENDING` con `shipped` en `true`, el método original devuelve `NOT_PAID`. Si se invierte el orden, devuelve `ALREADY_SHIPPED`, lo que puede cambiar el comportamiento del código que asigna el resultado a un error de API.

## Verificar ambos métodos con cinco entradas

Guarda el código siguiente en `OrderCancellation.java` y ejecuta `java OrderCancellation.java` con Java 21. Para cada entrada, `main` compara por separado ambos resultados con el mismo valor esperado y lanza un `AssertionError` si alguno difiere.

```java
public class OrderCancellation {
    enum Status { PENDING, PAID }

    enum Result { NOT_FOUND, NOT_PAID, ALREADY_SHIPPED, ALLOWED }

    record Order(Status status, boolean shipped) {}

    static Result canCancelBefore(Order order) {
        if (order != null) {
            if (order.status() == Status.PAID) {
                if (!order.shipped()) {
                    return Result.ALLOWED;
                }
                return Result.ALREADY_SHIPPED;
            }
            return Result.NOT_PAID;
        }
        return Result.NOT_FOUND;
    }

    static Result canCancel(Order order) {
        if (order == null) {
            return Result.NOT_FOUND;
        }
        if (order.status() != Status.PAID) {
            return Result.NOT_PAID;
        }
        if (order.shipped()) {
            return Result.ALREADY_SHIPPED;
        }
        return Result.ALLOWED;
    }

    public static void main(String[] args) {
        check(null, Result.NOT_FOUND);
        check(new Order(Status.PENDING, false), Result.NOT_PAID);
        check(new Order(Status.PENDING, true), Result.NOT_PAID);
        check(new Order(Status.PAID, true), Result.ALREADY_SHIPPED);
        check(new Order(Status.PAID, false), Result.ALLOWED);
        System.out.println("Both methods passed all 5 cases.");
    }

    private static void check(Order order, Result expected) {
        Result before = canCancelBefore(order);
        Result after = canCancel(order);
        if (before != expected || after != expected) {
            throw new AssertionError(
                "%s: expected %s, before %s, after %s"
                    .formatted(order, expected, before, after)
            );
        }
    }
}
```

| Pedido de entrada | Resultado esperado |
| --- | --- |
| `null` | `NOT_FOUND` |
| `PENDING, false` | `NOT_PAID` |
| `PENDING, true` | `NOT_PAID` |
| `PAID, true` | `ALREADY_SHIPPED` |
| `PAID, false` | `ALLOWED` |

En Zulu OpenJDK 21.0.1, ambos métodos coincidieron con los cinco resultados esperados de la tabla. La salida observada fue `Both methods passed all 5 cases.`

## Cuándo convienen las cláusulas de guarda

Las cláusulas de guarda encajan en la validación de entradas, las búsquedas sin resultado y el rechazo de transiciones de estado si el proceso puede terminar con el primer fallo. Si un método debe recopilar todos los errores de validación, el retorno temprano puede dejar fuera los errores posteriores. Si hay un registro de auditoría común para éxitos y fallos, comprueba si al mover el `return` aparece una ruta que omite ese registro.

## Lectura relacionada

- [Representar una búsqueda sin resultado con Java Optional](/es/posts/2026-11-30-java-optional/)
