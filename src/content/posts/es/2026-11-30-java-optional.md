---
{
  "title": "Java Optional: cuándo usar orElseGet si falta un resultado",
  "description": "Usa Java Optional para indicar que una búsqueda válida no tuvo resultados, conserva los errores y compara orElse y orElseGet con una búsqueda de compradores.",
  "language": "es",
  "translationKey": "2026-11-30-java-optional",
  "routeSlug": "2026-11-30-java-optional",
  "kind": "post",
  "publishedAt": "2026-11-30T14:00:59+09:00",
  "categories": [
    "java"
  ],
  "tags": [
    "java",
    "optional"
  ],
  "reviewSources": [
    "https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html",
    "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier)"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Contratos y versiones contrastados con las API de Oracle Java 8 y 25. Ejemplo ejecutado en Zulu OpenJDK 21.0.1.",
  "updatedAt": "2026-12-01T01:10:36.493Z"
}
---

Devuelve un `Optional` cuando una búsqueda puede realizarse correctamente y no encontrar coincidencias. El ejemplo usa `Optional<String>` para el nombre del comprador. Usa `orElse` si ya tienes el valor predeterminado y `orElseGet` si solo quieres calcularlo cuando el resultado esté vacío. Propaga los fallos de búsqueda o validación como excepciones o resultados de error explícitos y devuelve siempre una instancia de `Optional`. [Java SE 21 Optional.orElseGet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html#orElseGet(java.util.function.Supplier))

## Crear con `empty`, `of` y `ofNullable`

Usa `Optional.empty()` si sabes que no hay resultado y `Optional.of(value)` si el valor es obligatorio. `of(null)` lanza de inmediato una `NullPointerException`. Usa `ofNullable(value)` en el límite con una interfaz que puede devolver `null`, como la búsqueda de abajo para un ID desconocido.

## Comprobar y extraer con `isPresent`, `isEmpty` y `get`

`isPresent()` devuelve verdadero si hay valor. `isEmpty()`, de Java 11, hace lo contrario. Comprobar `isPresent()` y luego usar `get()` funciona sobre la misma instancia. Para una transformación o un valor alternativo sencillo, `map` y `orElseGet` expresan directamente la intención. Si hay varios pasos en cada rama, suele ser más clara una condición explícita que comprueba y extrae la misma variable local. Llamar a `get()` sobre una instancia vacía lanza `NoSuchElementException`.

## Transformar con `filter`, `map` y `flatMap`

`filter` conserva un valor si cumple la condición. Por ejemplo, `filter(name -> !name.trim().isEmpty())` descarta nombres que quedan vacíos al recortar sus extremos. `map(String::trim)` transforma el valor. Si una transformación devuelve `null`, el resultado es un `Optional` vacío. Si la siguiente consulta ya devuelve un `Optional`, usa `flatMap` para evitar el anidamiento. Esa consulta debe devolver `Optional.empty()` cuando no haya resultado. Si la función de `flatMap` devuelve `null`, se lanza `NullPointerException`. Con una entrada vacía, ninguna de las tres funciones se ejecuta, aunque los tres métodos exigen una función distinta de `null`. Las excepciones de esas funciones se propagan a quien llama. Por eso `Optional` no evita todas las NPE.

## Ejecutar acciones con `ifPresent` o `ifPresentOrElse`

Usa `ifPresent` para mostrar el nombre solo si existe. `ifPresentOrElse`, de Java 9, acepta además una acción para cuando falte el nombre. Solo usa la función de la rama elegida. Los efectos secundarios, como un registro o una notificación, se ven mejor en estos métodos o en una rama explícita que dentro de `map`. Si una cadena larga oculta una regla de negocio, nombra cada paso con un método o una variable local.

## Elegir una alternativa con `or`, `orElse` y `orElseGet`

`or`, de Java 9, sirve cuando la alternativa también devuelve un `Optional`, por ejemplo al consultar un segundo almacén. El proveedor se ejecuta si el original está vacío. Un proveedor `null` o un resultado `null` provoca `NullPointerException`. `orElse("Guest")` encaja si el valor predeterminado ya está disponible. En `orElse(guest("eager"))`, Java evalúa el argumento antes de la llamada, así que `guest` se ejecuta incluso si se encuentra al comprador. El cuerpo de la lambda de `orElseGet(() -> guest("lazy"))` solo se ejecuta si falta el valor. La llamada a `makeSupplier()` en `orElseGet(makeSupplier())` sí sigue las reglas normales de evaluación de argumentos. `orElse(null)` es válido. Fuera de un límite explícito con código anterior, obliga al siguiente consumidor a tratar de nuevo con `null`.

## Exigir un valor con las dos sobrecargas de `orElseThrow`

Si la ausencia es un error en la operación actual, `orElseThrow()`, de Java 10, lanza la misma `NoSuchElementException` que `get()` y hace visible ese camino en el lugar de la llamada. `orElseThrow(supplier)`, de Java 8, permite crear una excepción adecuada para la operación. El proveedor solo se ejecuta si falta el valor. En ese caso, un proveedor o un resultado `null` provoca `NullPointerException`.

## Combinar búsquedas con `stream`

`stream()`, de Java 9, devuelve un flujo secuencial con un elemento o sin elementos. Si una búsqueda por lotes produce un `Stream<Optional<T>>`, `flatMap(Optional::stream)` conserva los resultados presentes en su orden de recorrido.

## Contratos de objeto: `equals`, `hashCode`, `toString`

Dos instancias vacías son iguales. Si las dos contienen valores, la igualdad sigue el `equals` de los valores. El hash es el del valor o `0` si la instancia está vacía. `Optional` es una clase basada en valores. Evita comparar con `==` para comprobar ausencia o igualdad y evita usar las instancias como bloqueos. `toString()` se usa para depurar y su formato no está especificado. No lo uses como formato de almacenamiento ni como regla de análisis.

## Ejecutar la búsqueda de compradores

![Tras buscar el ID 7 u 8, devolver el nombre si existe o llamar a guest y devolver Guest si no hay resultado.](/assets/img/architecture/2026-11-30-java-optional-es.svg)

El diagrama muestra las dos rutas de `orElseGet` en el ejemplo. El ID 7 usa directamente el nombre. Solo el ID 8 llama a `guest`. El código también compara `orElse` y comprueba otros métodos.

Guarda el código como `OptionalDemo.java`. El ejemplo completo requiere JDK 11 o posterior.

```java
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class OptionalDemo {
    static Optional<String> findBuyer(int id) {
        String name = id == 7 ? "Mina" : null;
        return Optional.ofNullable(name);
    }

    static String guest(String label) {
        System.out.println("fallback: " + label);
        return "Guest";
    }

    public static void main(String[] args) {
        Optional<String> buyer = findBuyer(7);
        Optional<String> missing = findBuyer(8);

        System.out.println("eager: " + buyer.orElse(guest("eager")));
        System.out.println("lazy: " +
                buyer.orElseGet(() -> guest("lazy")));
        System.out.println("missing: " +
                missing.orElseGet(() -> guest("missing")));

        System.out.println("map null is empty: " +
                buyer.map(name -> null).isEmpty());
        try {
            buyer.flatMap(name -> null);
        } catch (NullPointerException e) {
            System.out.println("flatMap: NullPointerException");
        }
        try {
            missing.get();
        } catch (NoSuchElementException e) {
            System.out.println("get: NoSuchElementException");
        }
        try {
            missing.orElseThrow();
        } catch (NoSuchElementException e) {
            System.out.println("orElseThrow: NoSuchElementException");
        }
        try {
            missing.orElseThrow(() -> new IllegalStateException("buyer 8"));
        } catch (IllegalStateException e) {
            System.out.println("custom: " + e.getMessage());
        }

        String names = Stream.of(buyer, missing)
                .flatMap(Optional::stream)
                .collect(Collectors.joining(", "));
        System.out.println("stream: " + names);
    }
}
```

```sh
javac -version
java -version
javac --release 11 OptionalDemo.java
java OptionalDemo
```

Esta salida se obtuvo con Zulu OpenJDK 21.0.1. En pruebas de compilación independientes, `javac --release` del mismo JDK comprobó los límites de disponibilidad de las API de Java 8, 9, 10 y 11. También se compiló y ejecutó en Java 8 un ejemplo pequeño de la sobrecarga con proveedor de excepciones.

```text
fallback: eager
eager: Mina
lazy: Mina
fallback: missing
missing: Guest
map null is empty: true
flatMap: NullPointerException
get: NoSuchElementException
orElseThrow: NoSuchElementException
custom: buyer 8
stream: Mina
```

Para el ID 7, se imprime `fallback: eager` aunque existe `Mina`. Con ese mismo ID, `orElseGet` imprime `lazy: Mina` sin llamar a `guest`. Solo para el ID 8, `orElseGet` imprime `fallback: missing` y devuelve `Guest`.

## Referencia de métodos

El número entre paréntesis es la versión de Java que introdujo el método. Para los métodos de fábrica, la última columna describe el resultado o una entrada `null`.

| Método | Uso y comportamiento sin valor |
| --- | --- |
| `empty()` (8) | Devuelve un resultado vacío. |
| `of(value)` (8) | Envuelve un valor obligatorio. NPE con `null`. |
| `ofNullable(value)` (8) | Envuelve un valor que admite `null`. Vacío con `null`. |
| `isPresent()` (8) | Comprueba presencia. Falso si está vacío. |
| `isEmpty()` (11) | Comprueba ausencia. Verdadero si está vacío. |
| `get()` (8) | Extrae el valor. `NoSuchElementException` si está vacío. |
| `filter(predicate)` (8) | Conserva el valor que cumple la condición. Vacío con entrada vacía. |
| `map(mapper)` (8) | Transforma el valor. Vacío sin valor o con resultado `null`. |
| `flatMap(mapper)` (8) | Encadena una búsqueda que devuelve `Optional`. Vacío con entrada vacía. |
| `ifPresent(action)` (8) | Actúa si hay valor. Sin acción si está vacío. |
| `ifPresentOrElse(…)` (9) | Ejecuta una de dos acciones. Si está vacío, usa la acción para ese caso. |
| `or(supplier)` (9) | Elige un `Optional` alternativo. Si está vacío, llama al proveedor. |
| `orElse(value)` (8) | Elige un valor alternativo. Si está vacío, devuelve el argumento recibido. |
| `orElseGet(supplier)` (8) | Calcula un valor alternativo. Si está vacío, llama al proveedor. |
| `orElseThrow()` (10) | Exige un valor. `NoSuchElementException` si está vacío. |
| `orElseThrow(supplier)` (8) | Exige un valor. Si está vacío, lanza la excepción suministrada. |
| `stream()` (9) | Devuelve un flujo secuencial. Sin elementos si está vacío. |
| `equals(other)` (8) | Compara el contenido. Una instancia vacía equivale a otro `Optional` vacío. |
| `hashCode()` (8) | Calcula el hash del contenido. Devuelve `0` si está vacío. |
| `toString()` (8) | Produce texto de depuración. Si está vacío, indica la ausencia. |

## Elegir el contrato de retorno

Si la búsqueda de pedidos tiene éxito y el comprador no tiene pedidos, basta una lista vacía. Usa `Optional<List<T>>` si una lista ausente y una lista encontrada con cero elementos tienen significados distintos. Por ejemplo, devuelve un `Optional` vacío si el comprador no existe y un `Optional` con una lista vacía si existe pero no tiene pedidos.

El JDK diseñó `Optional` sobre todo como tipo de retorno. Los campos y parámetros pueden expresar ausencia mediante el tipo, pero obligan a envolver los valores de entrada y aún permiten pasar una referencia `null`. En DTO y entidades, comprueba cómo lee y escribe el serializador o el ORM los campos omitidos, los `null` explícitos y los valores. Si la omisión y `null` tienen significados distintos en la API, usa un modelo que conserve ambos estados.

## Referencias

- [Java SE 8 Optional API](https://docs.oracle.com/javase/8/docs/api/java/util/Optional.html)
- [Java SE 25 Optional API](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html)
